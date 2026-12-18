import { median } from '../content-intelligence/statistics.ts'
import { descriptiveComparison, evidenceCoverage, interactionSummary, evaluateTarget, type Target } from './calculations.ts'
import type { resolveCampaignEvidence } from './evidence.ts'

type Evidence = NonNullable<ReturnType<typeof resolveCampaignEvidence>>
/** Applies only to the exact interval/source/scope already selected by A01. */
export function summarizeCampaign(evidence: Evidence, target: Target | null, final: boolean) {
  const rows = evidence.content
  const applicable = rows.filter(row => !row.unsupported.includes('reach') && !row.unsupported.includes('totalInteractions'))
  const pairs = applicable.map(row => ({ contentId: row.mediaId, reach: row.counts.reach ?? null, interactions: row.counts.totalInteractions ?? null }))
  const interaction = interactionSummary(pairs)
  const reachCoverage = evidenceCoverage(rows.map(r => r.mediaId), rows.filter(r => r.counts.reach !== undefined).map(r => r.mediaId))
  const total = target?.metric === 'views' ? evidence.totals.views : target?.metric === 'summed-content-reach' ? evidence.totals.reach : target?.metric === 'total-interactions' ? evidence.totals.totalInteractions : undefined
  const compatibleUnit = target?.metric === 'views' ? 'views' : target?.metric === 'summed-content-reach' ? 'accounts' : target?.metric === 'total-interactions' ? 'interactions' : null
  // An incomplete count does not establish a campaign total target outcome.
  const observed = target && total && total.count === rows.length && compatibleUnit ? {
    metric: target.metric, unit: compatibleUnit, scope: evidence.context.scope, windowStart: evidence.context.start, windowEnd: evidence.context.end, value: total.value,
  } : null
  const assessments = evaluateTarget(target, observed, final)
  return { interaction, reachCoverage, target: assessments, uniqueCampaignReach: null, campaignAttributedGrowth: null, conversions: null, roi: null,
    limitations: [...evidence.limitations, 'Coverage is not statistical confidence.', 'Campaign-attributed follower growth, conversions and ROI are unavailable without attributable evidence.'] }
}

/** Descriptive comparison only, with compatibility established by the caller. */
export function compareCompatibleContent(rows: readonly { id: string; value: number; format: string; ageHours: number }[], format: string, ageHours: number) {
  const eligible = rows.filter(row => row.format === format && row.ageHours === ageHours && Number.isFinite(row.value) && row.value >= 0 && row.id)
  const counts = new Map<string, number>()
  for (const row of eligible) counts.set(row.id, (counts.get(row.id) ?? 0) + 1)
  const ranked = eligible.filter(row => counts.get(row.id) === 1).sort((a, b) => b.value - a.value || a.id.localeCompare(b.id))
  const values = ranked.map(row => row.value), sum = values.reduce((a, b) => a + b, 0)
  return { ranked, count: values.length, mean: values.length && Number.isFinite(sum) ? sum / values.length : null, median: median(values), min: ranked.length ? ranked[ranked.length - 1].value : null, max: ranked.length ? ranked[0].value : null,
    limitation: 'Descriptive comparison only; it does not establish causation.' }
}
export { descriptiveComparison }

