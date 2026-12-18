import test from 'node:test'
import assert from 'node:assert/strict'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { composeMediaKit, projectPortfolio, restorePortfolioSettings, selectCollaborations, validatePortfolio } from '../lib/portfolio-projection.ts'

const draft = { ...initialPortfolio, name: 'Creator', handle: '@creator', headline: 'Creator headline', bio: '', location: '', categories: ['Education'], languages: ['English'], services: ['Reel'] }
const policy = { ownerId: 'creator-a', selectedMetrics: ['followers', 'reach'], selectedSections: ['about', 'expertise', 'services', 'projects', 'collaborations', 'analytics'], selectedCollaborationIds: ['complete', 'foreign'] }
const follower = { metric: 'followers', accountId: 'creator-a', provenance: 'measured', value: 100, observedOn: '2026-12-01' }
const records = [{ id: 'complete', brand: 'Private brand', notes: 'Private note', workflow: { ownerCreatorId: 'creator-a', lifecycle: 'completed', sourceKind: 'external' } }, { id: 'foreign', workflow: { ownerCreatorId: 'creator-b', lifecycle: 'completed', sourceKind: 'internal' } }]
const published = { ...draft, published: true, publishedSnapshot: { ...draft, published: true } }
const input = { profile: published, policy, expectedOwnerId: 'creator-a', viewerRole: 'brand', surface: 'portfolio', evidence: [follower], collaborations: records, asOf: '2026-12-09' }

test('portfolio validation computes six of eight applicable checks as 75 percent', () => {
  const result = validatePortfolio(draft, policy.selectedSections)
  assert.equal(result.applicable, 8)
  assert.equal(result.satisfied, 6)
  assert.equal(result.completeness, 75)
  assert.equal(result.valid, true)
  assert.equal(validatePortfolio({ ...draft, name: '' }, policy.selectedSections).valid, false)
  assert.equal(validatePortfolio(draft, ['about', 'about']).valid, false)
})

test('published projection excludes private deal fields and keeps draft edits separate', () => {
  const result = projectPortfolio({ ...input, profile: { ...published, headline: 'Unpublished draft edit' } })
  assert.equal(result.headline, 'Creator headline')
  assert.deepEqual(result.metrics.map(metric => metric.id), ['followers'])
  assert.deepEqual(result.collaborations, [{ id: 'complete', title: 'Completed collaboration', source: 'Creator-reported', status: 'Completed' }])
  assert.equal(JSON.stringify(result).includes('Private'), false)
  assert.equal(projectPortfolio({ ...input, expectedOwnerId: 'creator-b' }), null)
  assert.equal(projectPortfolio({ ...input, profile: { ...published, published: false } }), null)
  assert.deepEqual(selectCollaborations(records, ['complete', 'complete', 'foreign'], 'creator-a').map(item => item.id), ['complete'])
})

test('media kit takes only authorized sections and metrics and revocation affects new projections', () => {
  const result = projectPortfolio(input)
  const kit = composeMediaKit(result, ['analytics', 'projects'], ['followers', 'audienceCountries'])
  assert.deepEqual(kit.metrics.map(metric => metric.id), ['followers'])
  assert.equal(kit.email, undefined)
  const revoked = projectPortfolio({ ...input, policy: { ...policy, selectedMetrics: [] } })
  assert.deepEqual(composeMediaKit(revoked, ['analytics'], ['followers']).metrics, [])
  const stale = projectPortfolio({ ...input, asOf: '2027-03-01' })
  assert.deepEqual(stale.metrics, [])
})

test('malformed or cross-owner stored settings fail closed', () => {
  assert.deepEqual(restorePortfolioSettings({ ownerId: 'creator-b', selectedMetrics: ['followers'], selectedSections: ['contact'] }, 'creator-a').selectedMetrics, [])
  const restored = restorePortfolioSettings({ ownerId: 'creator-a', selectedMetrics: ['followers', 'private', 'followers'], selectedSections: ['about', 'invalid'], kitMetrics: null }, 'creator-a')
  assert.deepEqual(restored.selectedMetrics, ['followers'])
  assert.deepEqual(restored.selectedSections, ['about'])
  assert.deepEqual(restored.kitMetrics, [])
})
