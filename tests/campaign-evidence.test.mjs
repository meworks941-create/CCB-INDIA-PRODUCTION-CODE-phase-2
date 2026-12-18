import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveCampaignEvidence } from '../lib/campaign-reporting/evidence.ts'
import { interactionSummary } from '../lib/campaign-reporting/calculations.ts'

function fixture() {
  const account = 'fixture-account', common = { version: 'cr05-content-v1', account, provenance: 'simulated' }
  const metadata = ['a', 'b'].map(mediaId => ({ ...common, scope: 'metadata', mediaId, title: mediaId, format: 'reel', productType: 'REELS', publishedAt: '2026-11-01T00:00:00Z', caption: null, durationSeconds: null, durationSource: null, permalink: null, category: null, tags: [], collectedAt: '2026-12-08T00:00:00Z' }))
  const observation = (mediaId, reach, totalInteractions) => ({ ...common, scope: 'observation', mediaId, observation: 'interval', ageHours: null, intervalStart: '2026-12-01', intervalEnd: '2026-12-08', collectedAt: '2026-12-08T00:00:00Z', paidScope: 'organic', provider: 'fixture', apiVersion: '1', metrics: { reach, totalInteractions }, units: { watchTime: null, skipRate: null } })
  const deliverables = ['a','b'].map(id => ({ id, collaborationId: 'collab', state: 'published', submissionHistory: [{ contentItemId: 'studio-' + id }] }))
  const associations = ['a','b'].map(id => ({ ownerId: 'owner', accountId: account, collaborationId: 'collab', deliverableId: id, studioContentId: 'studio-' + id, providerMediaId: id, verification: 'controlled-fixture' }))
  const receipts = ['a','b'].map(id => ({ ownerId: 'owner', accountId: account, studioContentId: 'studio-' + id, providerMediaId: id, provider: 'fixture', confirmed: true, provenance: 'controlled-fixture' }))
  return { ownerId: 'owner', accountId: account, record: { id: 'collab', workflow: { ownerCreatorId: 'owner', scopeConfirmed: true, sourceKind: 'external', deliverables } }, associations, receipts, selectedMediaIds: ['a','b'], profile: { account, provenance: 'simulated', zone: 'UTC', componentSemantics: 'partial', label: 'Fixture', metadata, observations: [observation('a',1000,100), observation('b',9000,450)] }, asOf: '2026-12-09', windowStart: '2026-12-01', windowEnd: '2026-12-08', paidScope: 'organic', provider: 'fixture', apiVersion: '1', fixture: true }
}
test('explicit internal/provider identity resolves canonical observations', () => {
  const f = fixture(), result = resolveCampaignEvidence(f)
  assert.equal(result.totals.reach.value, 10000)
  assert.equal(result.totals.totalInteractions.value, 550)
  assert.equal(result.uniqueCampaignReach, null)
  assert.equal(interactionSummary(result.content.map(c => ({ contentId: c.mediaId, reach: c.counts.reach ?? null, interactions: c.counts.totalInteractions ?? null }))).weightedPercent, 5.5)
})
test('identity, publication, account and reporting window are required', () => {
  const f = fixture()
  f.receipts.pop()
  assert.equal(resolveCampaignEvidence(f).content.length, 1)
  f.record.workflow.deliverables[0].state = 'approved'
  assert.equal(resolveCampaignEvidence(f).content.length, 0)
  f.ownerId = 'other'
  assert.equal(resolveCampaignEvidence(f), null)
  const g = fixture(); g.profile.observations[0].account = 'other'
  assert.equal(resolveCampaignEvidence(g).totals.reach.value, 9000)
  g.windowStart = '2026-12-02'
  assert.equal(resolveCampaignEvidence(g).totals.reach, undefined)
})
test('duplicates do not add twice, conflicting snapshots are excluded', () => {
  const f = fixture(); f.associations.push({ ...f.associations[0] }); f.profile.observations.push({ ...f.profile.observations[0] })
  assert.equal(resolveCampaignEvidence(f).totals.reach.value, 10000)
  f.profile.observations.push({ ...f.profile.observations[0], metrics: { reach: 1100, totalInteractions: 100 } })
  assert.equal(resolveCampaignEvidence(f).totals.reach.value, 9000)
})

test('cumulative snapshots use exact matching boundaries and surface revisions', async () => {
  const { cumulativeIncrement } = await import('../lib/campaign-reporting/evidence.ts')
  const base = { accountId: 'account', mediaId: 'post', metric: 'views', provider: 'meta', apiVersion: '1', paidScope: 'organic', provenance: 'measured', collectedAt: '2026-12-01T00:00:00Z', value: 1000 }
  const end = { ...base, collectedAt: '2026-12-08T00:00:00Z', value: 1800 }
  assert.equal(cumulativeIncrement(base, end, base.collectedAt, end.collectedAt).value, 800)
  assert.equal(cumulativeIncrement(null, end, base.collectedAt, end.collectedAt).reason, 'missing-boundary')
  assert.equal(cumulativeIncrement(base, { ...end, value: 500 }, base.collectedAt, end.collectedAt).reason, 'provider-revision')
  assert.equal(cumulativeIncrement(base, { ...end, accountId: 'other' }, base.collectedAt, end.collectedAt).reason, 'incompatible-boundary')
})

test('shareable model rechecks authorization, freshness and omits private values', async () => {
  const { composeSharedReport } = await import('../lib/campaign-reporting/projection.ts')
  const f = fixture()
  f.fixture = false
  f.profile.provenance = 'measured'
  f.profile.metadata = f.profile.metadata.map(m => ({ ...m, provenance: 'measured' }))
  f.profile.observations = f.profile.observations.map(o => ({ ...o, provenance: 'measured' }))
  f.associations = f.associations.map(a => ({ ...a, verification: 'verified-provider-receipt' }))
  f.receipts = f.receipts.map(r => ({ ...r, provenance: 'verified-provider' }))
  f.record.notes = 'private note'
  const policy = { ownerId: 'owner', collaborationId: 'collab', authorized: true, confidential: false, includeDelivery: false, metric: 'views' }
  f.profile.observations[0].metrics.views = 25000
  const report = composeSharedReport(f, policy, '2026-12-09T12:00:00Z')
  assert.equal(report.metrics.length, 1)
  assert.equal(report.metrics[0].value, 25000)
  assert.deepEqual(composeSharedReport(f, { ...policy, metric: null }, '2026-12-09T12:00:00Z').metrics, [])
  assert.ok(!JSON.stringify(report).includes('private note'))
  assert.ok(!JSON.stringify(report).includes('9000'))
  assert.equal(composeSharedReport(f, { ...policy, authorized: false }, '2026-12-09T12:00:00Z'), null)
  assert.equal(composeSharedReport(f, { ...policy, confidential: true }, '2026-12-09T12:00:00Z'), null)
  assert.equal(composeSharedReport(f, { ...policy, ownerId: 'other' }, '2026-12-09T12:00:00Z'), null)
  assert.equal(composeSharedReport(f, policy, '2027-03-09T12:00:00Z'), null)
})

test('campaign summary pairs coverage and refuses partial or unique reach targets', async () => {
  const { summarizeCampaign, compareCompatibleContent } = await import('../lib/campaign-reporting/summary.ts')
  const f = fixture(); f.profile.observations[1].metrics.reach = null
  const evidence = resolveCampaignEvidence(f)
  const target = { metric: 'summed-content-reach', unit: 'accounts', scope: 'organic', windowStart: f.windowStart, windowEnd: f.windowEnd, direction: 'minimum', value: 1000 }
  const summary = summarizeCampaign(evidence, target, true)
  assert.equal(summary.interaction.weightedPercent, 10)
  assert.equal(summary.interaction.pairedCoveragePercent, 50)
  assert.equal(summary.target.status, 'not-assessable')
  assert.equal(summarizeCampaign(evidence, { ...target, metric: 'unique-reach' }, true).target.status, 'not-assessable')
  const comparison = compareCompatibleContent([{ id:'b', value:10, format:'reel', ageHours:168 }, { id:'a', value:10, format:'reel', ageHours:168 }, { id:'c', value:30, format:'reel', ageHours:24 }], 'reel', 168)
  assert.deepEqual(comparison.ranked.map(r => r.id), ['a','b'])
  assert.equal(comparison.median, 10)
})


