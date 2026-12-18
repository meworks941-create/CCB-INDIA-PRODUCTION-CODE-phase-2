import assert from 'node:assert/strict'
import test from 'node:test'
import { campaignExample } from '../lib/campaign-reporting/example.ts'
import { currentShareableReport, generateReport, reportCollaborations } from '../lib/campaign-reporting/report.ts'
import { resolveCampaignEvidence } from '../lib/campaign-reporting/evidence.ts'
import { evaluateOutcomes } from '../lib/campaign-reporting/outcomes.ts'
import { restoreReports, sections } from '../lib/campaign-reporting/settings.ts'

const today = '2026-12-09', now = today + 'T12:00:00Z'
function scenario() {
  const { source, record, start, end } = campaignExample(today)
  const target = { metric: 'views', unit: 'views', scope: 'organic', basis: 'interval', windowStart: start, windowEnd: end,
    direction: 'minimum', value: 20000, objective: 'Campaign exposure' }
  const settings = { version: 1, ownerId: source.ownerId, accountId: source.accountId, id: 'report', collaborationId: record.id,
    title: 'Example campaign report', start, end, scope: 'organic', basis: 'interval', contentIds: null, targets: [target],
    objective: 'Private campaign objective', commentary: 'Private report text', sections: [...sections], updatedAt: now,
    shared: false, confidential: true, shareDelivery: true, shareCommentary: false, shareMetric: 'views' }
  return { source, record, settings, now, timezone: 'UTC' }
}
test('accepted application to generated report using canonical delivery and measured-window calculations', () => {
  const input = scenario(), report = generateReport(input)
  assert.equal(input.record.applicationId, 'example-application')
  assert.equal(report.lifecycle, 'completed')
  assert.equal(report.delivery.requiredTotal, 3)
  assert.equal(report.delivery.approved, 1)
  assert.equal(report.deliverables.filter(row => row.state === 'published').length, 3)
  assert.equal(report.delivery.onTimeEligible, 3)
  assert.equal(report.delivery.onTimePercent, 2 / 3 * 100)
  assert.equal(report.evidence.totals.views.value, 25000)
  assert.equal(report.evidence.totals.reach.value, 10000)
  assert.equal(report.evidence.totals.totalInteractions.value, 550)
  assert.equal(report.summary.interaction.weightedPercent, 5.5)
  assert.equal(report.summary.interaction.pairedCoveragePercent, 2 / 3 * 100)
  assert.equal(report.targets[0].status, 'achieved')
  assert.equal(report.targets[0].achievementPercent, 125)
  assert.equal(report.outcomes.uniqueReach, null)
  assert.equal(report.outcomes.conversions, null)
  assert.equal(report.outcomes.campaignAttributedGrowth, null)
  assert.equal(currentShareableReport(input), null)
})

test('latest snapshots, cumulative deltas and compatible seven day history enter the same consumer', () => {
  const input = scenario()
  const make = basis => generateReport({ ...input, settings: { ...input.settings, basis } })
  assert.equal(make('lifetime').evidence.totals.views.value, 1800)
  const increment = make('increment')
  assert.equal(increment.evidence.totals.views.value, 800)
  assert.equal(increment.evidence.totals.reach, undefined)
  assert.equal(increment.summary.interaction.weightedPercent, null)
  const fixedAge = make('first-seven-days')
  assert.equal(fixedAge.rankings[0].ranked[0].value, 2000)
  assert.equal(fixedAge.rankings[0].median, 1600)
  assert.equal(fixedAge.comparisons[0].baseline.rateCount, 3)
  assert.equal(fixedAge.comparisons[0].rateDifference.percentagePoints, 2)
  assert.equal(fixedAge.comparisons[0].rateDifference.relativePercent, 50)
  assert.equal(fixedAge.targets[0].status, 'not-assessable')
})

test('partial or overlapping content cannot be exported as a campaign-wide aggregate', () => {
  const input = scenario()
  const allowed = { ...input.settings, shared: true, confidential: false }
  const read = settings => currentShareableReport({ ...input, settings })
  assert.deepEqual(read(allowed).metrics.map(metric => metric.value), [25000])
  assert.deepEqual(read({ ...allowed, shareMetric: 'reach' }).metrics, [])
  assert.deepEqual(read({ ...allowed, contentIds: ['example-media-0'] }).metrics, [])
  input.source.associations.push({ ...input.source.associations[0], collaborationId: 'other-campaign' })
  assert.deepEqual(read(allowed).metrics, [])
  assert.match(generateReport({ ...input, settings: allowed }).limitations.join(' '), /cannot be added across campaigns/)
  input.source.associations.pop()
  input.source.receipts.pop()
  assert.deepEqual(read(allowed).metrics, [])
  assert.equal(generateReport({ ...input, settings: allowed }).targets[0].status, 'not-assessable')
})

test('restore and regenerate only from current configuration, ownership and consent', () => {
  const input = scenario()
  const settings = { ...input.settings, shared: true, confidential: false }
  const raw = JSON.stringify([settings, { ...settings, id: 'invalid', start: '2026-11-31' }])
  const restore = (data = raw, owner = settings.ownerId) => restoreReports(data, owner, settings.accountId)
  assert.equal(restore().length, 1)
  assert.deepEqual(restore('{oops'), [])
  assert.deepEqual(restore(raw, 'wrong-owner'), [])
  assert.deepEqual(restore(JSON.stringify([settings, settings])), [])
  const shared = currentShareableReport({ ...input, settings: restore()[0] })
  assert.equal(shared.delivery.completed, 3)
  assert.equal(shared.metrics[0].value, 25000)
  assert.ok(!/Private|example-media|Target|9,?000|diagnostics/.test(JSON.stringify(shared)))
  assert.equal(currentShareableReport({ ...input, settings: { ...settings, shared: false } }), null)
  assert.equal(currentShareableReport({ ...input, settings, source: { ...input.source, confidentialIds: new Set([input.record.id]) } }), null)
  assert.deepEqual(currentShareableReport({ ...input, settings, now: '2027-03-18T12:00:00Z' }).metrics, [])
  assert.deepEqual(currentShareableReport({ ...input, settings: { ...settings, sections: [] } }).metrics, [])
  assert.equal(reportCollaborations([input.record, input.record], settings.ownerId).length, 0)
  assert.equal(generateReport({ ...input, settings: { ...settings, ownerId: 'wrong-owner' } }), null)
})

test('campaign attribution and unique reach require compatible evidence; follower growth stays contextual', () => {
  const context = { ownerId: 'owner', accountId: 'ig', collaborationId: 'deal', campaignId: 'campaign', start: '2026-12-01', end: '2026-12-08', asOf: today }
  const growth = { accountId: 'ig', provenance: 'measured', windowStart: context.start, windowEndExclusive: context.end,
    windowDays: 7, observedOn: context.end }
  const sources = { growth: [{ ...growth, metric: 'netGrowth', value: 100 }, { ...growth, metric: 'growthPercent', value: 10, denominator: 1000 }] }
  assert.deepEqual(evaluateOutcomes(context, sources).contextualGrowth, { followers: 100, percent: 10 })
  assert.equal(evaluateOutcomes(context, sources).campaignAttributedGrowth, null)
  const event = { ...context, event: 'conversion', id: 'one', rule: 'Recorded campaign click', source: 'verified tally', provenance: 'verified-provider',
    touchOn: '2026-12-01', eventOn: '2026-12-03' }
  sources.definitions = [{ event: 'conversion', source: event.source, rule: event.rule, lookbackDays: 3 }]
  sources.attribution = [event, { ...event }, { ...event, id: 'late', eventOn: '2026-12-06' }, { ...event, id: 'wrong', campaignId: 'other' }]
  const reach = { ...context, definition: 'deduplicated-campaign-accounts', provenance: 'verified-provider', observedOn: context.end, source: 'verified tally', value: 8000 }
  sources.uniqueReach = [reach, { ...reach, accountId: 'other', value: 14000 }]
  assert.equal(evaluateOutcomes(context, sources).conversions, 1)
  assert.equal(evaluateOutcomes(context, sources).uniqueReach, 8000)
  sources.attribution.push({ ...event, eventOn: '2026-12-04' })
  sources.uniqueReach.push({ ...reach, value: 9000 })
  assert.equal(evaluateOutcomes(context, sources).conversions, null)
  assert.equal(evaluateOutcomes(context, sources).uniqueReach, null)
})

test('indexed evidence on a substantial mixed-account fixture is bounded and order independent', () => {
  const { source, record, settings } = scenario()
  const count = 900
  const baseline = source.profile.observations[0]
  const template = source.associations[0], available = source.profile.metadata[0]
  const deliverable = record.workflow.deliverables[0]
  const associations = [], receipts = [], metadata = [], observations = [], deliverables = []
  for (let i = 0; i < count; i++) {
    const id = 'post-' + i, studioId = 'studio-item-' + i, deliveryId = 'delivery-item-' + i
    associations.push({ ...template, providerMediaId: id, studioContentId: studioId, deliverableId: deliveryId })
    receipts.push({ ...source.receipts[0], providerMediaId: id, studioContentId: studioId })
    deliverables.push({ ...deliverable, id: deliveryId, submissionHistory: [{ ...deliverable.submissionHistory[0], contentItemId: studioId }] })
    metadata.push({ ...available, mediaId: id })
    const row = { ...baseline, mediaId: id, metrics: { views: i % 2 } }
    observations.push(row, { ...row }, { ...row, account: 'different' }, { ...row, intervalStart: '2026-11-01' }, { ...row, metrics: { views: -1 } })
  }
  const request = { ...source, record: { ...record, workflow: { ...record.workflow, deliverables } }, asOf: today,
    profile: { ...source.profile, metadata, observations }, associations, receipts, selectedMediaIds: metadata.map(m => m.mediaId),
    windowStart: settings.start, windowEnd: settings.end, paidScope: 'organic' }
  const first = resolveCampaignEvidence(request)
  assert.equal(first.totals.views.value, count / 2)
  assert.equal(first.content.length, count)
  const reverse = resolveCampaignEvidence({ ...request, associations: [...associations].reverse(), profile: { ...request.profile, observations: [...observations].reverse() } })
  assert.deepEqual(reverse, first)
  assert.equal(resolveCampaignEvidence({ ...request, profile: { ...request.profile, observations: [...observations, ...observations, ...observations] } }), null)
})

test('replaced submissions cannot supply campaign evidence for the published revision', () => {
  const input = scenario()
  const deliverable = input.record.workflow.deliverables[0]
  deliverable.submissionHistory.push({ ...deliverable.submissionHistory[0], id: 'new', version: 2, contentItemId: 'new-studio-item', state: 'resubmitted' })
  deliverable.submissionHistory.push({ ...deliverable.submissionHistory[0], id: 'publication', version: 2, contentItemId: undefined,
    source: 'manual-publication', state: 'published' })
  const report = generateReport(input)
  assert.equal(report.evidence.totals.views.value, 15000)
  assert.equal(report.evidence.diagnostics['unmapped-publication'], 1)
  assert.equal(report.targets[0].status, 'not-assessable')
})

test('open reports stay provisional and cancelled or unconfirmed agreements cannot print', () => {
  const input = scenario()
  const settings = { ...input.settings, confidential: false, shared: true }
  input.record.workflow.lifecycle = 'in-progress'
  assert.equal(generateReport({ ...input, settings }).targets[0].status, 'provisionally-achieved')
  input.record.workflow.lifecycle = 'cancelled'
  assert.equal(currentShareableReport({ ...input, settings }), null)
  input.record.workflow.scopeConfirmed = false
  const report = generateReport({ ...input, settings })
  assert.equal(report.delivery, null)
  assert.equal(report.evidence, null)
  assert.equal(report.targets[0].status, 'not-assessable')
})
