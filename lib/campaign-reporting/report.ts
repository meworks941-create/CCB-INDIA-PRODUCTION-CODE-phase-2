import type { CollaborationRecord } from '../professional-data.ts'
import type { StudioState } from '../content-studio/storage.ts'
import type { Campaign } from '../ccb-data.ts'
import { instagramReference } from '../portfolio-references.ts'
import type { SafeMetric } from '../portfolio-disclosure.ts'
import { localDateAt, validTimezone } from '../collaborations/scheduling.ts'
import { countMetrics, type CountMetric } from '../content-intelligence/contracts.ts'
import { deliverySummary, descriptiveComparison, evaluateTarget, evidenceCoverage } from './calculations.ts'
import { resolveCampaignEvidence, type EvidenceRequest } from './evidence.ts'
import { evaluateOutcomes, type OutcomeSources } from './outcomes.ts'
import { allowsReportDisclosure, safeReportMetrics } from './projection.ts'
import { compareCompatibleContent, summarizeCampaign } from './summary.ts'
import { restoreReport, type ReportSettings } from './settings.ts'

export type CampaignSource = Pick<EvidenceRequest, 'ownerId' | 'accountId' | 'profile' | 'associations' | 'receipts' | 'provider' | 'apiVersion' | 'fixture'> & {
  outcomes?: OutcomeSources
  /** Source policy overrides the creator's local choices. */
  confidentialIds?: ReadonlySet<string>
}
export const metricLabels: Record<CountMetric, string> = {
  views: 'Content views', reach: 'Summed content reach', totalInteractions: 'Content interactions',
  likes: 'Likes', shares: 'Shares', comments: 'Comments', saves: 'Saves', reposts: 'Reposts', replies: 'Replies',
}
export const basisLabels = {
  interval: 'Exact reporting period', increment: 'Change between cumulative snapshots',
  lifetime: 'Latest lifetime snapshots in period', 'first-seven-days': 'First seven days after publication',
}
const countTargets = new Map<string, CountMetric>([['views', 'views'], ['summed-content-reach', 'reach'], ['total-interactions', 'totalInteractions']])
export function reportCollaborations(records: readonly CollaborationRecord[], ownerId: string) {
  const counts = new Map<string, number>()
  for (const row of records) counts.set(row.id, (counts.get(row.id) ?? 0) + 1)
  return records.filter(r => r.workflow?.ownerCreatorId === ownerId && counts.get(r.id) === 1 &&
    ((r.workflow.sourceKind === 'external' && r.workflow.provenance === 'manual-entry') ||
      (r.workflow.sourceKind === 'internal' && r.workflow.provenance === 'accepted-application' && !!r.applicationId)))
}

function deliveryRows(record: CollaborationRecord, studio: StudioState | undefined, accountId: string) {
  const drafts = new Set(studio?.drafts.filter(d => d.accountId === accountId).map(d => d.id))
  const published = new Set(studio?.history.filter(d => d.accountId === accountId && d.status === 'published' && d.publishedAt).map(d => d.source.id))
  return (record.workflow?.deliverables ?? []).filter(d => d.collaborationId === record.id).map(d => {
    const submission = d.submissionHistory.at(-1)
    const link = instagramReference(submission?.url)
    const studioId = d.submissionHistory.findLast(s => s.source === 'creator-submission')?.contentItemId
    const referenceStatus = d.state === 'published' ? published.has(studioId ?? '') ? 'Studio demo publication' :
      link ? 'Recorded publication link' : 'Publication recorded without a verified post' :
      d.state === 'approved' ? 'Approved, publication unconfirmed' :
      drafts.has(studioId ?? '') ? 'Studio draft' : studioId ? 'Studio item unavailable' : link ? 'Unverified reference' : null
    return { id: d.id, title: d.title, state: d.state, required: d.mandatory, due: d.dueDate, referenceStatus, link }
  })
}

export function generateReport(input: { settings: ReportSettings; record: CollaborationRecord; source: CampaignSource; now: string; studio?: StudioState; timezone?: string; opportunity?: Campaign }) {
  const { record, source, now } = input
  const settings = restoreReport(input.settings, source.ownerId, source.accountId)
  const asOf = localDateAt(now, source.profile.zone)
  if (!settings || !asOf || settings.collaborationId !== record.id || !reportCollaborations([record], settings.ownerId).length) return null
  const workflow = record.workflow!
  const opportunity = input.opportunity
  const listedObjective = workflow.sourceKind === 'internal' && opportunity && opportunity.id === record.campaignId &&
    opportunity.brand === record.brand ? opportunity.objective?.trim().slice(0, 1000) : undefined
  const request: EvidenceRequest = { ...source, record, asOf, windowStart: settings.start, windowEnd: settings.end, paidScope: settings.scope,
    basis: settings.basis, selectedMediaIds: settings.contentIds ?? source.associations.map(a => a.providerMediaId) }
  const evidence = resolveCampaignEvidence(request)
  const final = workflow.lifecycle === 'completed' && settings.end <= asOf
  const outcomes = evaluateOutcomes({ ownerId: settings.ownerId, accountId: settings.accountId, collaborationId: record.id,
    campaignId: record.campaignId, start: settings.start, end: settings.end, asOf }, workflow.scopeConfirmed ? source.outcomes ?? {} : {}, source.fixture)
  const summary = evidence ? summarizeCampaign(evidence, null, final) : null
  const metrics = countMetrics.flatMap(metric => {
    const total = evidence?.totals[metric]
    const applicable = evidence?.content.filter(c => !c.unsupported.includes(metric)) ?? []
    const coverage = evidenceCoverage(applicable.map(c => c.mediaId), applicable.filter(c => c.counts[metric] !== undefined).map(c => c.mediaId))
    if (!total && !coverage.applicable) return []
    return [{ metric, label: metricLabels[metric], value: total?.value ?? null, coverage }]
  })
  const includesFullCampaign = settings.contentIds === null
  const scopeComplete = !!evidence && evidence.content.length > 0 &&
    !['conflicting-association', 'missing-published-metadata', 'unmapped-publication'].some(code => evidence.diagnostics[code])
  const targets = settings.targets.map(target => {
    const total = metrics.find(m => countTargets.get(target.metric) === m.metric)
    let value = total?.coverage.percent === 100 && scopeComplete ? total.value : null
    if (target.metric === 'interaction-rate' && scopeComplete && summary?.interaction.pairedCoveragePercent === 100) value = summary.interaction.weightedPercent
    if (settings.basis === 'interval' && workflow.scopeConfirmed) {
      if (target.metric === 'conversions') value = outcomes.conversions
      if (target.metric === 'unique-reach') value = outcomes.uniqueReach
    }
    const observed = value !== null && includesFullCampaign && settings.basis === target.basis &&
      // Unique and conversion contract is campaign-wide and has no organic/paid breakdown.
      (!['conversions', 'unique-reach'].includes(target.metric) || settings.scope === 'unknown') ?
      { metric: target.metric, unit: target.unit, scope: settings.scope, windowStart: settings.start, windowEnd: settings.end, value } : null
    return { target, observed: observed?.value ?? null, ...evaluateTarget(target, observed, final) }
  })
  const cohorts = new Map<string, { id: string; value: number; format: string; ageHours: number }[]>()
  for (const row of evidence?.content ?? []) {
    if (row.counts.views === undefined || row.observedAt === null) continue
    const ageHours = settings.basis === 'first-seven-days' ? 168 : (row.observedAt - row.publishedAt) / 3600000
    const key = JSON.stringify([row.format, ageHours])
    const group = cohorts.get(key) ?? []
    group.push({ id: row.mediaId, value: row.counts.views, format: row.format, ageHours })
    cohorts.set(key, group)
  }
  const rankings = [...cohorts.values()].filter(group => group.length > 1).map(group => ({
    format: group[0].format, ageHours: group[0].ageHours, ...compareCompatibleContent(group, group[0].format, group[0].ageHours),
  }))
  const baselines = new Map(evidence?.baselines.map(b => [b.format, b]))
  const comparisons = (evidence?.content ?? []).flatMap(row => {
    const baseline = baselines.get(row.format)
    if (!baseline) return []
    const { reach, totalInteractions } = row.counts
    const rate = reach && totalInteractions !== undefined ? totalInteractions / reach * 100 : null
    const viewDifference = descriptiveComparison(row.counts.views ?? null, baseline.views, false)
    const rateDifference = descriptiveComparison(rate, baseline.rate, true)
    return viewDifference || rateDifference ? [{ id: row.mediaId, title: row.title, baseline, viewDifference, rateDifference }] : []
  })
  const timezone = input.timezone && validTimezone(input.timezone) ? input.timezone : source.profile.zone
  const delivery = deliverySummary(record, settings.ownerId, localDateAt(now, timezone) ?? '', timezone)
  const limitations = [
    ...(evidence?.limitations ?? ['No eligible campaign observations are available for this period.']),
    ...(!workflow.scopeConfirmed ? ['Collaboration scope has not been confirmed.'] : []),
    ...(evidence?.diagnostics['unmapped-publication'] ? ['Some recorded publications have no verified Instagram association.'] : []),
    ...(evidence?.diagnostics['provider-revision'] ? ['Some cumulative counts decreased after a provider revision and were excluded.'] : []),
    ...(evidence?.diagnostics['missing-boundary'] ? ['Some cumulative counts have no compatible opening snapshot.'] : []),
    ...(outcomes.uniqueReach === null ? ['Unique campaign reach is unavailable.'] : []),
    'Account follower changes are contextual. Campaign attribution requires separate evidence.',
  ]
  return { settings, generatedAt: new Date(now).toISOString(), final, lifecycle: workflow.lifecycle, sourceKind: workflow.sourceKind,
    example: source.fixture === true, listedObjective, evidence, summary, targets, delivery, deliverables: deliveryRows(record, input.studio, source.accountId),
    metrics, rankings, comparisons, outcomes, limitations, scopeComplete }
}

export type GeneratedReport = NonNullable<ReturnType<typeof generateReport>>

/** Report-specific consent applies to one campaign and one aggregate. No subsets, ratios, components or baseline values leave this boundary. */
export function projectReport(report: GeneratedReport, source: CampaignSource) {
  const config = report.settings
  if (!allowsReportDisclosure(config.ownerId, source.ownerId, config.shared, config.confidential) || config.accountId !== source.accountId ||
      source.confidentialIds?.has(config.collaborationId) || !report.delivery || report.lifecycle === 'cancelled') return null
  const selected = config.shareMetric
  const metric = selected && report.scopeComplete && config.sections.includes('performance') && config.contentIds === null && !report.evidence?.diagnostics['overlapping-campaign-content'] ?
    report.metrics.find(m => m.metric === (selected === 'interactions' ? 'totalInteractions' : selected) && m.coverage.percent === 100) : null
  const observedAt = metric ? report.evidence?.content.reduce((max, row) =>
    row.counts[metric.metric] === undefined ? max : Math.max(max, row.observedAt ?? 0), 0) : undefined
  const safe: SafeMetric[] = metric && metric.value !== null && selected ? [{
    id: selected, label: metric.label, value: metric.value, unit: selected === 'reach' ? 'accounts per post, summed' : selected,
    observedOn: observedAt ? new Date(observedAt).toISOString().slice(0, 10) : config.end,
    context: basisLabels[config.basis],
  }] : []
  const delivery = config.shareDelivery && config.sections.includes('delivery') ? {
    completed: report.delivery.requiredCompleted, required: report.delivery.requiredTotal, percent: report.delivery.progressPercent,
  } : undefined
  return { title: config.title, from: config.start, until: config.end, scope: config.scope, basis: basisLabels[config.basis], timezone: source.profile.zone,
    generatedAt: report.generatedAt, lifecycle: report.lifecycle, example: report.example, metrics: safeReportMetrics(safe),
    ...(delivery ? { delivery } : {}), ...(config.shareCommentary && config.sections.includes('commentary') && config.commentary ? { commentary: config.commentary } : {}),
  }
}
export type SharedReport = NonNullable<ReturnType<typeof projectReport>>
export function currentShareableReport(input: Parameters<typeof generateReport>[0]) {
  const report = generateReport(input)
  return report ? projectReport(report, input.source) : null
}
