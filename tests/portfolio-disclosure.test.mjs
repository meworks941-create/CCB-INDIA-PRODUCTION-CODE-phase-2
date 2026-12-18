import test from 'node:test'
import assert from 'node:assert/strict'
import { discloseMetrics, eligibleMetric } from '../lib/portfolio-disclosure.ts'

const follower = { metric: 'followers', accountId: 'creator-a', provenance: 'measured', value: 100, observedOn: '2026-12-01' }
const reach = { metric: 'reach', accountId: 'creator-a', provenance: 'measured', value: 500, windowStart: '2026-11-09', windowEndExclusive: '2026-12-09', windowDays: 30, observedOn: '2026-12-08', scope: 'organic' }

test('disclosure is private by default and contains only explicitly selected eligible fields', () => {
  const input = { ownerId: 'creator-a', viewerRole: 'brand', surface: 'portfolio', published: true, selected: [], evidence: [follower, reach], asOf: '2026-12-09' }
  assert.deepEqual(discloseMetrics(input), [])
  assert.deepEqual(discloseMetrics({ ...input, selected: ['followers'] }).map(row => [row.id, row.value]), [['followers', 100]])
  assert.deepEqual(discloseMetrics({ ...input, selected: ['followers'], published: false }), [])
  assert.deepEqual(discloseMetrics({ ...input, selected: ['followers'], viewerRole: 'unknown' }), [])
  assert.deepEqual(discloseMetrics({ ...input, selected: ['followers'], ownerId: 'creator-b' }), [])
})

test('metric eligibility rejects undated, stale, invalid, simulated and incompatible evidence while retaining zero', () => {
  assert.equal(eligibleMetric({ ...follower, value: 0 }, 'creator-a', '2026-12-09').value, 0)
  for (const row of [{ ...follower, observedOn: null }, { ...follower, observedOn: '2026-01-01' }, { ...follower, value: NaN }, { ...follower, provenance: 'simulated' }, { ...reach, windowDays: 7 }, { ...reach, scope: 'unknown' }]) assert.equal(eligibleMetric(row, 'creator-a', '2026-12-09'), null)
  assert.equal(eligibleMetric(reach, 'creator-a', '2026-12-09').value, 500)
})
