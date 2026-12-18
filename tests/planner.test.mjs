import test from 'node:test'
import assert from 'node:assert/strict'
import { assessPace, followerPace, goalProgress, paceProjection } from '../lib/growth-planner/calculations.ts'


import { profileActions } from '../lib/growth-planner/evidence.ts'
test('profile-visit recommendation requires compatible dated periods and positive denominators', () => {
  const metric = (value, metricId) => ({ value, metricId, availability:'available' })
  const previous = { paidScope:'organic', values:{reach:metric(1000,'reach'), profileVisits:metric(100,'visits')} }
  const current = { paidScope:'organic', values:{reach:metric(1000,'reach'), profileVisits:metric(50,'visits')} }
  const analysis = { account:'a', status:'available', periodComparison:{state:'available', current, previous} }
  assert.equal(profileActions(analysis, 'a')[0].opportunity, .5)
  assert.deepEqual(profileActions(analysis, 'other'), [])
  assert.deepEqual(profileActions({...analysis, periodComparison:{...analysis.periodComparison, previous:{...previous,values:{...previous.values,reach:metric(0,'reach')}}}}, 'a'), [])
  assert.deepEqual(profileActions({...analysis, periodComparison:{...analysis.periodComparison, previous:{...previous,values:{...previous.values,profileVisits:metric(100,'different')}}}}, 'a'), [])
})

import { measuredEvidence } from '../lib/growth-planner/evidence.ts'

test('measured account passes through canonical engines without generating unsupported actions', () => {
  assert.deepEqual(measuredEvidence('2026-12-07'), [])
})
test('scheduling respects creator availability, excluded dates and week rollover', () => {
  const options = { availableDays: ['Saturday', 'Sunday'], unavailableDates: ['2026-12-12'] }
  const plan = generatePlan('a', '2026-12-11', [], null, null, null, [], options)
  assert.ok(plan.actions.length)
  assert.ok(plan.actions.every(action => action.date === '2026-12-13'))
  const blocked = generatePlan('a', '2026-12-11', [], null, null, null, [], { availableDays: ['Monday'] })
  assert.deepEqual(blocked.actions, [])
  assert.equal(generatePlan('a', '2026-12-14', [], null, null, null).week, '2026-12-14')
})
test('state recovery preserves valid records alongside malformed entries', () => {
  const goal = { id: 'one', account: 'a', baseline: 10, target: 20, start: '2026-12-01', deadline: '2026-12-30', createdAt: '2026-12-01T00:00:00Z', completedAt: null }
  const action = { id:'routine', title:'Routine', description:'Plan a routine', date:'2026-12-08', minutes:30, complete:true }
  const recovered = readPlanner({ version: 1, goals: [goal, null], plans: [{ account:'a', week:'2026-12-07', actions:[action, {...action,id:'forged'}] }] })
  assert.equal(recovered.goals.length, 1)
  assert.deepEqual(recovered.plans[0].actions, [action])
  assert.equal(readPlanner({ version:1, goals:[goal] }).goals.length, 1)
})

import { contentActions, engagementActions, publishingActions, exampleEvidence } from '../lib/growth-planner/evidence.ts'
import { prepareContent, analyzeContent } from '../lib/content-intelligence/engine.ts'
import { makeContentScenario, contentDemoAsOf } from '../lib/content-intelligence/scenarios.ts'

test('canonical content analysis admits strong comparable formats and rejects unsupported evidence', () => {
  const profile = makeContentScenario('Balanced content performance')
  const reels = new Set(profile.metadata.filter(row => row.format === 'reel').map(row => row.mediaId))
  profile.observations = profile.observations.map(row => reels.has(row.mediaId) && typeof row.metrics.views === 'number'
    ? { ...row, metrics: { ...row.metrics, views: row.metrics.views * 3 } } : row)
  const prep = prepareContent(profile, contentDemoAsOf)
  const analysis = analyzeContent(prep, { period: 60, basis: 168, scope: 'organic' })
  assert.ok(contentActions(analysis, profile.account).some(a => a.id === 'content-format'))
  assert.deepEqual(contentActions(analysis, 'another-account'), [])
  assert.deepEqual(contentActions(analyzeContent(prep, { period: 60, basis: 'lifetime' }), profile.account), [])
  assert.deepEqual(contentActions(null, profile.account), [])
})
test('engagement and posting adapters require canonical eligible evidence and account match', () => {
  for (const [name, id] of [['engagement-example','engagement-strength'], ['posting-example','posting-window']]) {
    const evidence = exampleEvidence(name)
    assert.ok(evidence.actions.some(action => action.id === id))
    assert.ok(evidence.actions.every(action => action.opportunity >= 0 && action.opportunity <= 1))
    const plan = generatePlan(evidence.account, evidence.asOf, [], null, null, null, evidence.actions)
    assert.ok(plan.actions.some(action => action.id === id))
  }
  assert.deepEqual(engagementActions(null, 'a'), [])
  assert.deepEqual(publishingActions(null, 'a'), [])
})
test('stored plans reject duplicate IDs and unknown actions while preserving valid goals', () => {
  const goal = { id: 'one', account: 'a', baseline: 10, target: 20, start: '2026-12-01', deadline: '2026-12-30', createdAt: '2026-12-01T00:00:00Z', completedAt: null }
  const bad = { account: 'a', week: '2026-12-07', actions: [{ id: 'forged', title: 'x', description: 'x', date: '2026-12-07', minutes: 10, complete: false }] }
  assert.deepEqual(readPlanner({ version: 1, goals: [goal, goal], plans: [bad] }), { version: 1, goals: [goal], plans: [] })
})

import { generatePlan, goalStatus, rankScore, readPlanner, weekStart, weeklyCompletion } from '../lib/growth-planner/planner.ts'

test('goal lifecycle uses dated observations and preserves completion', () => {
  const g = { id: 'one', account: 'a', baseline: 100, target: 150, start: '2026-12-01', deadline: '2026-12-10', createdAt: '2026-12-01T00:00:00Z', completedAt: null }
  assert.equal(goalStatus(g, 150, null, '2026-12-05'), 'active')
  assert.equal(goalStatus(g, 150, '2026-12-10', '2026-12-12'), 'completed')
  assert.equal(goalStatus(g, 150, '2026-12-11', '2026-12-12'), 'expired')
  assert.equal(goalStatus(g, 150, '2026-12-10', '2026-12-05'), 'active')
  assert.equal(goalStatus({ ...g, completedAt: '2026-12-10' }, 90, '2026-12-12', '2026-12-12'), 'completed')
})
test('plan ranking, scheduling and weekly completion are deterministic', () => {
  assert.equal(rankScore(1, .5, .7, .8), 76)
  const g = { id: 'one', account: 'a', baseline: 100, target: 200, start: '2026-12-01', deadline: '2026-12-31', createdAt: '2026-12-01T00:00:00Z', completedAt: null }
  const plan = generatePlan('a', '2026-12-09', [g], 120, '2026-12-09', { median: 2, previous: 4 })
  assert.deepEqual(plan, generatePlan('a', '2026-12-09', [g], 120, '2026-12-09', { median: 2, previous: 4 }))
  assert.equal(plan.week, '2026-12-07')
  assert.ok(plan.actions.some(a => a.id === 'pace'))
  assert.ok(plan.actions.every(a => a.date >= '2026-12-09' && a.date <= '2026-12-13'))
  assert.equal(new Set(plan.actions.map(a => a.id)).size, plan.actions.length)
  assert.equal(weeklyCompletion([]), null)
  assert.deepEqual(weeklyCompletion(plan.actions.map((a, i) => ({...a, complete: i === 0}))), { completed: 1, total: plan.actions.length, percent: 100 / plan.actions.length })
  assert.equal(weekStart('2026-12-14'), '2026-12-14')
  assert.equal(generatePlan('b', '2026-12-09', [g], 120, null, null).actions.some(a => a.id === 'review'), false)
})
test('malformed saved planner data is rejected', () => {
  assert.deepEqual(readPlanner({ version: 2, goals: [], plans: [] }), { version: 1, goals: [], plans: [] })
  assert.deepEqual(readPlanner({ version: 1, goals: [null, { id: 'bad' }], plans: [null] }), { version: 1, goals: [], plans: [] })
})
test('multiple goals use the highest urgency and invalid evidence is excluded', () => {
  const base = { account: 'a', baseline: 100, start: '2026-12-01', deadline: '2026-12-21', createdAt: '2026-12-01T00:00:00Z', completedAt: null }
  const goals = [{...base, id: 'one', target: 150}, {...base, id: 'two', target: 200}]
  const without = generatePlan('a', '2026-12-11', goals, 100, null, null)
  assert.ok(without.actions.every(action => action.id !== 'pace'))
  assert.ok(without.actions.some(action => action.id === 'baseline'))
  assert.equal(generatePlan('a', 'bad-date', goals, 100, null, null), null)
  assert.deepEqual(generatePlan('a', '2026-12-11', goals, 100, null, null),
    generatePlan('a', '2026-12-11', goals, 149, null, null))
})
test('negative growth quantiles and zero projections are bounded', () => {
  const first = Date.parse('2026-11-08T00:00:00Z') / 86400000
  const changes = Array.from({ length: 28 }, (_, i) => [-4, -2, 0, 2][i % 4])
  let count = 200
  const points = [{ day: first, followers: count }]
  for (const [index, change] of changes.entries()) {
    count += change
    points.push({ day: first + index + 1, followers: count })
  }
  const pace = followerPace(points, '2026-12-06')
  assert.equal(pace.median, -1); assert.equal(pace.low, -2.5); assert.equal(pace.high, .5)
  assert.deepEqual(paceProjection(10, 10, pace), { state: 'available', low: 0, central: 0, high: 15 })
})
test('progress distinguishes regression, completion and remaining pace', () => {
  const goal = { baseline: 1000, target: 1200, start: '2026-12-01', deadline: '2026-12-21' }
  const result = goalProgress(goal, 1100, '2026-12-11')
  assert.equal(result.raw, 50); assert.equal(result.displayed, 50)
  assert.equal(result.daily, 10); assert.equal(result.weekly, 70); assert.equal(result.urgency, 0)
  const regression = goalProgress(goal, 900, '2026-12-11')
  assert.equal(regression.raw, -50); assert.equal(regression.displayed, 0)
  assert.equal(goalProgress(goal, 1300, '2026-12-11').raw, 150)
  assert.equal(goalProgress(goal, 1100, '2026-12-21').daily, null)
  assert.equal(goalProgress({ ...goal, target: 1000 }, 1100, '2026-12-11').state, 'invalid')
  assert.equal(goalProgress(goal, Infinity, '2026-12-11').state, 'invalid')
})
test('pace estimates only consecutive changes and suppresses stale or sparse data', () => {
  const first = Date.parse('2026-11-08T00:00:00Z') / 86400000
  const points = Array.from({ length: 29 }, (_, i) => ({ day: first + i, followers: 1000 + 3 * i }))
  const pace = followerPace(points, '2026-12-06')
  assert.equal(pace.state, 'available'); assert.equal(pace.median, 3)
  assert.equal(pace.low, 3); assert.equal(pace.high, 3)
  assert.equal(followerPace(points, '2026-12-09').state, 'stale')
  assert.equal(followerPace(points.filter((_, i) => i % 2 === 0), '2026-12-06').state, 'insufficient')
  assert.equal(followerPace([...points, points[0]], '2026-12-06').state, 'invalid')
  assert.deepEqual(paceProjection(1000, 7, { median: 3, low: -2, high: 5 }), { state: 'available', central: 1021, low: 986, high: 1035 })
  assert.equal(paceProjection(1000, 31, { median: 3, low: 1, high: 5 }).state, 'invalid')
})
test('feasibility thresholds and nonpositive baselines', () => {
  assert.equal(assessPace(8, 10), 'comfortable')
  assert.equal(assessPace(12, 10), 'comparable')
  assert.equal(assessPace(17.5, 10), 'challenging')
  assert.equal(assessPace(18, 10), 'very ambitious')
  assert.equal(assessPace(5, 0), 'needs improvement')
  assert.equal(assessPace(0, -1), 'achieved')
})
