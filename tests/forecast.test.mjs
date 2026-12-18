import test from 'node:test'
import assert from 'node:assert/strict'
import { dayNumber, isoDay } from '../lib/growth/contracts.ts'
import { accountHistory, exampleHistory, forecastExamples } from '../lib/growth-forecasting/adapters.ts'
import { prepareForecast } from '../lib/growth-forecasting/engine.ts'
import { evaluateHorizon, prepareOrigins, replaySelections, score, selectModel } from '../lib/growth-forecasting/evaluation.ts'
import { estimateMilestone } from '../lib/growth-forecasting/milestones.ts'
import { prepareModels, project, smoothChange } from '../lib/growth-forecasting/models.ts'
import { growthMomentum } from '../lib/growth-forecasting/recommendations.ts'
import { historicalRange } from '../lib/growth-forecasting/uncertainty.ts'
import { prepareHistory } from '../lib/growth-forecasting/validation.ts'

const points = values => values.map((followers, day) => ({ day, followers }))
const model = (values, id) => prepareModels(points(values)).find(candidate => candidate.id === id)
const analyze = (data) => prepareForecast(data.records, data.context, data.asOf)
const example = (name) => analyze(exampleHistory(name))
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`)

test('naive count stays at 1000 after seven days', () => assert.equal(project(model([900, 1000], 'naive'), 7), 1000))
test('drift slope is 10 and forecasts 210 after seven days', () => {
  const drift = model([100, 110, 120, 130, 140], 'drift')
  assert.equal(drift.trend, 10)
  assert.equal(project(drift, 7), 210)
})
test('median daily change is robust against a single spike', () => {
  const median = model([100, 102, 104, 106, 156, 158], 'median')
  assert.equal(median.trend, 2)
  assert.equal(project(median, 7), 172)
})
test('EWMA update and both registered candidates', () => {
  assert.equal(smoothChange(10, 20, 0.3), 13)
  assert.equal(model([100, 110, 130], 'ewma-02').trend, 12)
  assert.equal(model([100, 110, 130], 'ewma-05').trend, 15)
})
test('anchored Theil–Sen slope is two', () => {
  const robust = model([100, 102, 104, 106, 108], 'theil-sen')
  assert.equal(robust.trend, 2)
  assert.equal(project(robust, 7), 122)
})
test('damped trend sums three future terms', () => {
  near(project({ id: 'damped', latest: 1000, trend: 10, damping: 0.9 }, 3), 1024.39)
})
test('negative trends remain possible and cannot project below zero', () => {
  const drift = model([20, 15, 10], 'drift')
  assert.equal(project(drift, 1), 5)
  assert.equal(project(drift, 7), 0)
  const result = example('declining').forHorizon(7)
  assert.equal(result.change, -21)
  assert.equal(result.count, 1799)
})
test('MAE, RMSE, signed bias and MASE use independently calculated outputs', () => {
  const actual = [100, 110, 120], predicted = [98, 114, 120]
  const errors = actual.map((value, index) => value - predicted[index])
  const metrics = score(errors, [2, 4, 1])
  assert.equal(metrics.mae, 2)
  near(metrics.rmse, 2.5819889)
  near(metrics.bias, -0.6666667)
  near(metrics.mase, 2 / 3)
  assert.equal(score(errors, [2, 0, 1]).mase, null)
  assert.equal(score([]), null)
})
test('range quantiles and floors require 20 signed historical errors', () => {
  const errors = [...Array(10).fill(-40), ...Array(10).fill(60)]
  assert.deepEqual(historicalRange(1200, errors), [1160, 1260])
  assert.deepEqual(historicalRange(15, errors), [0, 75])
  assert.equal(historicalRange(1200, errors.slice(1)), null)
})
test('milestone crosses on the first supported day and handles bounds', () => {
  const path = [1010, 1020, 1030, 1040, 1050, 1060]
  assert.deepEqual(estimateMilestone(1000, path, 1050), { target: 1050, status: 'projected', day: 5 })
  assert.deepEqual(estimateMilestone(1000, path, 990), { target: 990, status: 'achieved', day: 0 })
  assert.deepEqual(estimateMilestone(1000, path, 1061), { target: 1061, status: 'beyond', day: null })
  assert.equal(example('milestone').forHorizon(7).milestone.day, 5)
})
test('all candidates use identical horizon-specific origins and targets', () => {
  const history = points(Array.from({ length: 60 }, (_, index) => 100 + index * 4))
  const origins = prepareOrigins(history)
  for (const [horizon, count] of [[7, 40], [14, 33], [30, 17]]) {
    const rows = evaluateHorizon(history, origins, horizon)
    assert.equal(rows.length, count)
    assert.equal(rows[0].origin, 13)
    assert.equal(rows.at(-1).target, 59)
    for (const row of rows) {
      assert.equal(row.target - row.origin, horizon)
      assert.equal(row.errors.length, 7)
      assert.equal(row.errors[0], 4 * horizon)
      assert.equal(row.errors[1], 0)
    }
  }
})
test('selection uses naive fallback, five origins and the 5% improvement gate', () => {
  const history = points(Array.from({ length: 25 }, (_, index) => 100 + index * 4))
  const origins = prepareOrigins(history)
  const rows = evaluateHorizon(history, origins, 7)
  const early = selectModel(origins[23], rows, 23)
  assert.equal(early.originCount, 4)
  assert.equal(early.preliminary, true)
  assert.equal(early.model.id, 'naive')
  const selected = selectModel(origins[24], rows, 24)
  assert.equal(selected.model.id, 'drift')
  assert.equal(selected.originCount, 5)
  assert.equal(selected.preliminary, false)
  const narrow = rows.map(row => ({ ...row, errors: [100, 96, 96, 96, 96, 96, 96] }))
  assert.equal(selectModel(origins[24], narrow, 24).model.id, 'naive')
  const tied = narrow.map(row => ({ ...row, errors: [100, 95, 95, 95, 95, 95, 95] }))
  assert.equal(selectModel(origins[24], tied, 24).model.id, 'drift')
  const close = narrow.map(row => ({ ...row, errors: [100, 60, 59, 90, 90, 90, 90] }))
  assert.equal(selectModel(origins[24], close, 24).model.id, 'drift')
  const clear = close.map(row => ({ ...row, errors: [100, 60, 50, 90, 90, 90, 90] }))
  assert.equal(selectModel(origins[24], clear, 24).model.id, 'median')
})
test('future observations and unfinished errors cannot alter historical model choices', () => {
  const original = points(Array.from({ length: 60 }, (_, index) => 100 + index * 4))
  const modified = original.map((point, index) => index > 30 ? { ...point, followers: 4000 - index * 30 } : point)
  const replay = (history) => {
    const origins = prepareOrigins(history)
    return replaySelections(origins, evaluateHorizon(history, origins, 7), 7)
      .filter(row => row.origin <= 30)
  }
  assert.deepEqual(replay(original), replay(modified))
  assert.deepEqual(replay(original).slice(0, -1), replay(original.slice(0, 31)))
  assert.equal(replay(original)[0].model.id, 'naive')
  assert.equal(replay(original).at(-1).model.id, 'drift')
})
test('60 snapshots support a seven-day range while 14 and 30-day ranges are suppressed', () => {
  const prepared = example('linear')
  assert.equal(prepared.points.length, 60)
  const short = prepared.forHorizon(7)
  assert.equal(short.count, 2268)
  assert.deepEqual(short.range, [2268, 2296])
  assert.equal(short.rangeErrors, 40)
  assert.ok(short.path.every(point => point.range !== null))
  for (const [horizon, eligibleErrors] of [[14, 19], [30, 0]]) {
    const forecast = prepared.forHorizon(horizon)
    assert.equal(forecast.rangeErrors, eligibleErrors)
    assert.equal(forecast.range, null)
    assert.ok(forecast.path.every(point => point.range === null))
  }
})
test('horizon eligibility boundaries and preliminary fallback', () => {
  const data = exampleHistory('linear')
  for (const [n, expected] of [[13, []], [14, [7]], [27, [7]], [28, [7, 14]], [44, [7, 14]], [45, [7, 14, 30]]]) {
    assert.deepEqual(analyze({ ...data, records: data.records.slice(-n) }).available, expected)
  }
  const early = analyze({ ...data, records: data.records.slice(-14) }).forHorizon(7)
  assert.equal(early.selection.preliminary, true)
  assert.equal(early.change, 0)
  const adaptiveEarly = analyze({ ...data, records: data.records.slice(-27) }).forHorizon(7)
  assert.equal(adaptiveEarly.selection.model.id, 'drift')
  assert.equal(adaptiveEarly.preliminary, true)
  assert.equal(analyze({ ...data, records: data.records.slice(-28) }).forHorizon(7).preliminary, false)
})
test('missing dates stop the series at the latest contiguous run', () => {
  const forecast = example('gap')
  assert.equal(forecast.points.length, 27)
  assert.deepEqual(forecast.available, [7])
  assert.equal(forecast.forHorizon(14), null)
  for (const [index, point] of forecast.points.entries()) {
    assert.equal(point.day, forecast.points[0].day + index)
  }
})
test('stale forecast starts at its last recorded date', () => {
  const prepared = example('stale')
  assert.equal(prepared.age, 12)
  assert.equal(prepared.points.length, 48)
  const forecast = prepared.forHorizon(7)
  assert.equal(forecast.path[0].date, isoDay(prepared.latest.day + 1))
  assert.equal(forecast.path.at(-1).date, isoDay(prepared.latest.day + 7))
  assert.ok(forecast.actions.some(action => action.id === 'freshness'))
})
test('exact duplicates collapse and shuffled input preserves output', () => {
  const data = exampleHistory('volatile')
  const reordered = analyze({ ...data, records: [...data.records.toReversed(), data.records[0]] })
  assert.deepEqual(reordered.points, analyze(data).points)
  assert.deepEqual(reordered.forHorizon(7), analyze(data).forHorizon(7))
})
test('invalid counts, conflicts, dates and incompatible definitions fail closed', () => {
  const data = exampleHistory('linear'), original = data.records.at(-1)
  for (const patch of [{ value: -1 }, { value: Infinity }, { value: 1.5 }, { value: NaN },
    { value: original.value + 1 }, { observedAt: original.start + 'T12:00:00Z' }, { version: 2 }, { zone: 'Asia/Kolkata' }]) {
    const result = analyze({ ...data, records: [...data.records, { ...original, ...patch }] })
    assert.equal(result.status, 'invalid')
    assert.equal(result.forHorizon(7), null)
  }
  const rolledTimestamp = { ...original, start: '2026-11-01', end: '2026-11-01', observedAt: '2026-10-31T24:00:00Z' }
  assert.equal(analyze({ ...data, records: [rolledTimestamp] }).status, 'invalid')
})
test('measured, simulated and cross-account inputs remain separate', () => {
  const data = exampleHistory('linear'), row = data.records.at(-1)
  for (const patch of [{ account: 'different-account' }, { provenance: 'measured' }]) {
    assert.equal(analyze({ ...data, records: [...data.records, { ...row, ...patch }] }).status, 'invalid')
  }
  const own = accountHistory('creator-account', [], data.asOf)
  assert.equal(analyze(own).forHorizon(7), null)
  assert.equal(analyze({ ...own, records: data.records }).status, 'invalid')
  const date = data.asOf
  const measured = { ...row, ...own.context, observedAt: date + 'T00:00:00+05:30' }
  assert.equal(analyze({ ...own, records: [measured] }).latest.followers, row.value)
})
test('old and future observations are excluded, unavailable days are never zero', () => {
  const data = exampleHistory('stable'), row = data.records.at(-1)
  const cutoff = dayNumber(data.asOf)
  const boundary = (day, value) => {
    const date = isoDay(day)
    return { ...row, start: date, end: date, observedAt: date + 'T00:00:00Z', value }
  }
  const history = prepareHistory([...data.records, boundary(cutoff - 60, 50), boundary(cutoff + 1, 50)], data.context, data.asOf)
  assert.equal(history.points.length, 60)
  assert.equal(history.points.at(-1).day, cutoff)
  const missing = { ...row, availability: 'unavailable', value: null }
  assert.equal(analyze({ ...data, records: [...data.records.slice(0, -1), missing] }).age, 1)
})
test('weekly momentum uses complete windows and a variability-aware deadband', () => {
  const history = (previous, recent) => {
    const counts = [1000]
    for (const delta of [...previous, ...recent]) counts.push(counts.at(-1) + delta)
    return points(counts)
  }
  const same = delta => Array(7).fill(delta)
  assert.deepEqual(growthMomentum(history(same(2), same(5))), { state: 'improving', recent: 5, previous: 2 })
  assert.equal(growthMomentum(history(same(5), same(2))).state, 'slowing')
  assert.equal(growthMomentum(history(same(-2), same(-2))).state, 'declining')
  assert.equal(growthMomentum(history([-4, -1, 1, 2, 5, 7, 9], same(3))).state, 'stable')
  assert.equal(growthMomentum(history(same(2), same(5)).slice(1)).state, 'insufficient')
})
test('every example has a distinct account, deterministic output and at most three actions', () => {
  const accounts = new Set()
  for (const { value } of forecastExamples) {
    const data = exampleHistory(value)
    assert.deepEqual(data, exampleHistory(value))
    assert.equal(data.context.provenance, 'simulated')
    accounts.add(data.context.account)
    const prepared = analyze(data)
    for (const horizon of prepared.available) assert.ok(prepared.forHorizon(horizon).actions.length <= 3)
  }
  assert.equal(accounts.size, 12)
})
