import test from 'node:test'
import assert from 'node:assert/strict'
import { deliverySummary, interactionSummary, evaluateTarget, descriptiveComparison, evidenceCoverage } from '../lib/campaign-reporting/calculations.ts'

const pair = (contentId, reach, interactions) => ({ contentId, reach, interactions })
test('weighted and unweighted interaction rates use matched content', () => {
  const result = interactionSummary([pair('a', 1000, 100), pair('b', 9000, 450)])
  assert.equal(result.weightedPercent, 5.5)
  assert.equal(result.meanPercent, 7.5)
  assert.equal(result.medianPercent, 7.5)
  const partial = interactionSummary([pair('a', 1000, 100), pair('b', null, 200)])
  assert.equal(partial.weightedPercent, 10)
  assert.equal(partial.pairedCoveragePercent, 50)
  assert.equal(interactionSummary([pair('a', 100, 120)]).weightedPercent, 120)
  assert.equal(interactionSummary([pair('a', 100, 0)]).weightedPercent, 0)
  assert.equal(interactionSummary([pair('a', 0, 0)]).weightedPercent, null)
  assert.equal(interactionSummary([pair('a', 100, 20), pair('a', 100, 30)]).weightedPercent, null)
})
test('targets require matching context and preserve zero thresholds', () => {
  const context = { metric: 'views', unit: 'views', scope: 'organic', windowStart: '2026-12-01', windowEnd: '2026-12-08' }
  const minimum = { ...context, direction: 'minimum', value: 20000 }
  assert.deepEqual(evaluateTarget(minimum, { ...context, value: 25000 }, true), { status: 'achieved', achievementPercent: 125 })
  assert.equal(evaluateTarget({ ...minimum, value: 0 }, { ...context, value: 0 }, true).achievementPercent, null)
  assert.equal(evaluateTarget(minimum, { ...context, unit: 'accounts', value: 25000 }, true).status, 'not-assessable')
  assert.equal(evaluateTarget({ ...minimum, direction: 'maximum', value: 10 }, { ...context, value: 12 }, false).status, 'in-progress')
  assert.equal(evaluateTarget({ ...minimum, direction: 'range', value: 3, upper: 5 }, { ...context, value: 4 }, true).status, 'achieved')
})
test('comparison and coverage remain descriptive', () => {
  const result = descriptiveComparison(6, 4, true)
  assert.equal(result.percentagePoints, 2)
  assert.equal(result.relativePercent, 50)
  assert.equal(descriptiveComparison(6, 0, true).relativePercent, null)
  assert.equal(evidenceCoverage(['1','2','3','4','5'], ['1','2','3']).percent, 60)
  assert.equal(evidenceCoverage([], []).percent, null)
})
test('C13 completion is reused and date-only deadlines use local dates', () => {
  const mk = (id, mandatory, state, dueDate, completedAt) => ({ id, collaborationId: 'c', mandatory, state, dueDate, completedAt, requiresApproval: false, requiresPublication: false, submissionHistory: [], plannedIntervals: [], dependencies: [] })
  const record = { workflow: { ownerCreatorId: 'owner', scopeConfirmed: true, sourceKind: 'external', deliverables: [
    mk('1', true, 'completed', '2026-12-01', '2026-12-01T19:00:00Z'),
    mk('2', true, 'completed', '2026-12-02', '2026-12-02T10:00:00Z'),
    mk('3', true, 'completed', '2026-12-01', '2026-12-02T10:00:00Z'),
    mk('4', true, 'pending', '2026-12-01'), mk('5', false, 'completed') ] } }
  const result = deliverySummary(record, 'owner', '2026-12-05', 'Asia/Kolkata')
  assert.equal(result.progressPercent, 75)
  assert.equal(result.onTimeEligible, 3)
  assert.equal(result.onTime, 1)
  assert.equal(result.overdueOutstanding, 1)
  assert.equal(deliverySummary(record, 'other', '2026-12-05', 'Asia/Kolkata'), null)
})

