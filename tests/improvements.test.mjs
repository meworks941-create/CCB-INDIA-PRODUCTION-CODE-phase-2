import test from 'node:test'
import assert from 'node:assert/strict'
import { shortfall, trend, allocation, pairedRate, interactionComposition, interactionDifference, allocationGap, publicationCadence,
  decompose, adjustedShortfall, priority, progress, robustSummary } from '../lib/improvements/math.ts'
import { analyzeContent, prepareContent } from '../lib/content-intelligence/engine.ts'
import { campaignShortfalls, fulfillment, revisionIncidence, measured, metric } from '../lib/improvements/operations.ts'
import { contentDiagnostics } from '../lib/improvements/analytics.ts'
import { improvementExample } from '../lib/improvements/example.ts'
import { evaluateImprovements, explainFinding, progressFor } from '../lib/improvements/engine.ts'
import { confirmImprovementExperiment, confirmImprovementPlan, experimentDates, proposeImprovementPlan, restoreImprovements, writeImprovement,
  readImprovementPreferences, writeImprovementPreferences } from '../lib/improvements/workflow.ts'
import { weekStart } from '../lib/growth-planner/planner.ts'
import { plannerCalendar } from '../lib/growth-planner/constraints.ts'
import { validatePlacements } from '../lib/growth-planner/schedule.ts'
import { dayNumber, isoDay } from '../lib/growth/contracts.ts'
import { verifiedCreatorProfile } from '../lib/ccb-data.ts'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { composeMediaKit, initialPortfolioSettings, projectPortfolio, publishPortfolio } from '../lib/portfolio-projection.ts'
import { readExperiments } from '../lib/content-experiments/contracts.ts'

const owner = verifiedCreatorProfile.id, asOf = '2026-12-09', now = asOf + 'T04:00:00Z'
const day = offset => isoDay(dayNumber(asOf) + offset)
const period = (offset, days = 7) => ({ start: day(offset), end: day(offset + days) })
const ex = (followup = false) => improvementExample(owner, asOf, now, followup)
const close = (actual, expected) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-9, actual + ' != ' + expected)
const find = (input, name) => evaluateImprovements(input).all.find(row => row.definition.label === name)
const memory = () => {
  const map = new Map()
  return { map, getItem: id => map.get(id) ?? null, setItem: (id, value) => map.set(id, value) }
}
const ctxOf = input => ({ identity: input.identity, asOf: input.asOf, now: input.now })
const rows = values => values.map((value, index) => ({ value, coverage: 1, window: period(-values.length * 7 + index * 7) }))
const planCalendar = (input, limits = 120) => plannerCalendar({ account: input.identity.accountId, week: weekStart(asOf),
  start: Date.parse(asOf + 'T09:00:00+05:30'), collaborations: [], availability: {
    timezone: 'Asia/Kolkata', availableDays: ['Wednesday', 'Thursday', 'Friday'], maxDailyWorkMinutes: limits, maxWeeklyWorkMinutes: 240,
    weeklyIntervals: Object.fromEntries(['Wednesday', 'Thursday', 'Friday'].map(d => [d, [{ start: '09:00', end: '13:00' }]])),
  } })

test('B1 C18 percentage-point and relative engagement shortfall use the actual consumer model', () => {
  const row = find(ex().input, 'Review interactions per reach for Reels')
  assert.equal(row.current.value, 3.4)
  assert.equal(row.baseline.value, 5.2)
  close(row.measurement.absolute, 1.8)
  close(row.measurement.relative, 1.8 / 5.2)
  assert.equal(row.grade, 'Supported finding')
  assert.match(explainFinding(row).absolute, /1.8 percentage points/)
})

test('B2 C18 lower is better is direction aware', () => {
  const gap = shortfall(16, { direction: 'lower', value: 10 })
  assert.equal(gap.absolute, 6)
  assert.equal(gap.relative, .6)
  assert.equal(shortfall(5, { direction: 'lower', value: 8 }).positive, 0)
})

test('B3 C18 range shortfalls preserve direction and use the violated positive bound', () => {
  const bounds = { direction: 'range', lower: 3, upper: 6 }
  assert.deepEqual(shortfall(8, bounds), { absolute: 2, relative: 2 / 6, positive: 2, side: 'above' })
  assert.deepEqual(shortfall(2, bounds), { absolute: 1, relative: 1 / 3, positive: 1, side: 'below' })
  assert.equal(shortfall(4, bounds).absolute, 0)
  assert.equal(shortfall(4, { ...bounds, upper: 1 }), null)
})

test('B4 C18 zero and signed baselines withhold relative division while retaining absolute change', () => {
  assert.equal(shortfall(10, { direction: 'higher', value: 0 }).absolute, -10)
  assert.equal(shortfall(10, { direction: 'higher', value: 0 }).relative, null)
  assert.equal(shortfall(-10, { direction: 'higher', value: -5 }).absolute, 5)
  assert.equal(shortfall(-10, { direction: 'higher', value: -5 }).relative, null)
})

test('B5 C18 median and IQR resist the supplied outlier', () => {
  const x = robustSummary([4, 5, 6, 7, 100])
  assert.equal(x.median, 6)
  assert.equal(x.iqr, 2)
  assert.equal(robustSummary([3, 5]).median, 4)
})

test('B6 C18 directional trend requires compatible nonoverlapping periods', () => {
  const x = trend(rows([5.8, 5.6, 5.9, 5.1, 4.7, 4.2, 3.9, 3.4]), { direction: 'higher', practical: .001 })
  assert.equal(x.transitions, 7)
  assert.equal(x.deteriorated, 6)
  close(x.consistency, 6 / 7)
  assert.equal(x.streak, 5)
  close(x.net.absolute, 2.4)
  close(x.net.relative, 2.4 / 5.8)
  assert.equal(x.persistent, true)
})

test('B7 C18 one abrupt fluctuation stays in the data and does not establish a persistent decline', () => {
  const p = rows([5.0, 5.1, 4.9, 5.0, 3.0, 5.1])
  const x = trend(p, { direction: 'higher', practical: .001 })
  assert.equal(x.transitions, 5)
  assert.equal(x.persistent, false)
  assert.equal(p[4].value, 3)
  assert.equal(trend([p[0], p[3], p[4], p[5]], { direction: 'higher', practical: .001 }).transitions, 2)
})

test('B8 and B9 C18 concentration, effective categories and dominant allocation use normalized primary labels', () => {
  const x = allocation([70, 20, 10].map((count, i) => ({ id: 'g' + i, count })))
  close(x.concentration, .54)
  close(x.effective, 1 / .54)
  close(x.dominantShare, .7)
  assert.equal(x.active, 3)
  const balanced = allocation(Array.from({ length: 4 }, (_, i) => ({ id: 'g' + i, count: 1 })))
  assert.equal(balanced.concentration, .25)
  assert.equal(balanced.effective, 4)
  assert.equal(allocation([{ id: 'same', count: 2 }, { id: 'same', count: 1 }]), null)
})

test('B10 C18 intentional specialization is not classified as a weakness in the absence of a goal', () => {
  const x = ex()
  const profile = { ...x.profile, metadata: x.profile.metadata.map(row => ({ ...row, category: 'Specialty' })) }
  const ctx = ctxOf(x.input)
  const a = contentDiagnostics(ctx, { ownerId: owner, profile, provider: 'controlled-improvement-example', apiVersion: '1', scope: 'organic', age: 168 })
  assert.equal(a.observations.some(row => row.definition.family === 'strategy'), false)
  assert.equal(allocation([{ id: 'specialty', count: 7 }]).concentration, 1)
  assert.equal(allocation([{ id: 'specialty', count: 7 }]).effective, 1)
  const canonical = analyzeContent(prepareContent(profile, asOf), { period: 60, basis: 168, scope: 'organic' })
  assert.equal(canonical.account, ctx.identity.accountId)
})

test('B11 and B12 C18 paired interactions preserve weighted, mean, median and missing denominator coverage', () => {
  const a = { id: 'a', reach: 1000, numerator: 100 }, b = { id: 'b', reach: 9000, numerator: 450 }
  const paired = pairedRate([a, b, a])
  close(paired.weighted, 5.5)
  assert.equal(paired.mean, 7.5)
  assert.equal(paired.median, 7.5)
  const partial = pairedRate([a, { ...b, reach: null }])
  assert.equal(partial.eligible, 1)
  assert.equal(partial.applicable, 2)
  assert.equal(partial.interactions, 100)
  assert.equal(partial.reach, 1000)
  assert.equal(pairedRate([{ ...a, numerator: 1200 }]).weighted, 120)
  assert.equal(interactionComposition([{ key: 'saves', value: 10 }], false), null)
  assert.equal(interactionComposition([{ key: 'saves', value: 10 }, { key: 'shares', value: 30 }], true)[0].share, .25)
  assert.deepEqual(interactionDifference(pairedRate([a]), pairedRate([{ ...a, numerator: 25, reach: 500 }])),
    { exposureChange: -50, rateChange: -25 })
})

test('B13 C18 allocation gap requires explicit directly compatible interest classification', () => {
  const interest = { share: .30, dimension: 'topic', definition: 'explicit-tutorial-interest' }
  close(allocationGap(interest, { ...interest, share: .10 }), 20)
  assert.equal(allocationGap(interest, { ...interest, dimension: 'city', share: .10 }), null)
  const x = find(ex().input, 'Review the allocation for tutorial interests')
  close(x.measurement.absolute, 20)
})

test('B14 C18 publishing commitments count due records once, reject simulated provider fulfillment and honor due status', () => {
  const { input } = ex()
  const ctx = ctxOf(input), accountId = ctx.identity.accountId
  const w = period(-14, 14)
  const eligible = Array.from({ length: 12 }, (_, i) => ({ id: 'due-' + i, ownerId: owner, accountId, due: day(-10), state: 'confirmed',
    receipt: i < 7 ? { accountId, at: day(-8) + 'T00:00:00Z', kind: 'controlled-example' } : i === 8 ?
      { accountId, at: day(-8) + 'T00:00:00Z', kind: 'simulated' } : undefined }))
  const x = fulfillment(ctx, w, [...eligible, eligible[0], { ...eligible[0], id: 'future', due: day(1) },
    { ...eligible[0], id: 'cancelled', state: 'cancelled' }, { ...eligible[0], id: 'foreign', ownerId: 'foreign' }])
  assert.equal(x.fulfilled, 7)
  assert.equal(x.eligible, 12)
  assert.equal(x.missing, 5)
  close(x.rate, 100 * 7 / 12)
  assert.equal(publicationCadence([0, 86400000, 3 * 86400000]).median, 1.5)
})

test('B15 C18 reviewed deliverable revision incidence and revision events remain separate', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ id: 'd' + i, reviewed: true, revisionIds: i === 0 ? ['a', 'b', 'c', 'c'] :
    i < 3 ? ['a', 'b'] : [] }))
  const x = revisionIncidence([...rows, rows[0], { id: 'pending', reviewed: false, revisionIds: [] }])
  assert.deepEqual(x, { reviewed: 10, revised: 3, events: 7, rate: 30 })
})

test('B16 C18 delegates KPI target direction to C15 and retains assessment coverage', () => {
  const { input } = ex(), base = ctxOf(input), accountId = base.identity.accountId
  const w = period(-20, 20)
  const target = { direction: 'maximum', metric: 'views', basis: 'interval', scope: 'organic', unit: 'views',
    windowStart: w.start, windowEnd: w.end, value: 100 }
  const rows = [20, 40, 80, 110, null].map((value, i) => ({ id: 't' + i, ownerId: owner, accountId,
    target, final: true, observed: value === null ? null : { ...target, value } }))
  const [x] = campaignShortfalls(base, rows)
  assert.equal(x.comparable, 5)
  assert.equal(x.assessed, 4)
  assert.equal(x.missed, 1)
  assert.equal(x.incidence, 25)
  assert.equal(x.coverage, .8)
})

test('B17 C18 separates within-group and composition changes for a valid weighted comparison', () => {
  const p = [{ key: 'A', n: 5, weight: .8, mean: 10 }, { key: 'B', n: 5, weight: .2, mean: 5 }]
  const q = [{ ...p[0], weight: .2 }, { ...p[1], weight: .8 }]
  const x = decompose(p, q, 'comparable-weighted-mean')
  close(x.before, 9)
  close(x.after, 6)
  close(x.change, -3)
  close(x.within, 0)
  close(x.composition, -3)
  assert.equal(decompose(p, q, 'median'), null)
  assert.equal(decompose(p, [q[0], { ...q[1], key: 'unknown' }], 'comparable-weighted-mean'), null)
  assert.ok(ex().patterns.some(text => text.includes('reach mix')))
})

test('B18 C18 regularization and baseline requirements separate sparse posts from supported findings', () => {
  close(adjustedShortfall(2, .4).lift, .4 * 2 / 7)
  close(adjustedShortfall(10, .4).lift, .4 * 10 / 15)
  const x = ex().input
  x.observations = x.observations.map(r => r.definition.metric.id === 'engagement' && r.window.end === asOf
    ? { ...r, sample: { known: 2, applicable: 2 } } : r)
  const row = find(x, 'Review interactions per reach for Reels')
  assert.equal(row.grade, 'Exploratory investigation')
  assert.equal(confirmImprovementExperiment(x, row.id, true, undefined, experimentDates(asOf)).ok, false)
})

test('B19 C18 initial priority is 77 with full applicable coverage', () => {
  const x = priority(.8, .6, .75, 1, true)
  close(x.numerator, .77)
  close(x.coverage, 1)
  close(x.priority, 77)
})

test('B20 C18 missing persistence lowers coverage; inapplicable persistence is excluded', () => {
  const absent = priority(.8, .6, null, 1, true)
  close(absent.known, .8)
  close(absent.numerator, .62)
  close(absent.signal, .775)
  close(absent.coverage, .8)
  close(absent.priority, 62)
  const inapplicable = priority(.8, .6, null, 1, false)
  close(inapplicable.coverage, 1)
  close(inapplicable.priority, 77.5)
})

test('B21 C18 later comparable observations show 0.8 points and 23.529% descriptive improvement', () => {
  const x = progress(3.4, 4.2, { direction: 'higher', practical: .25 })
  close(x.absolute, .8)
  close(x.relative, .8 / 3.4)
  assert.equal(x.state, 'Improving')
  const before = find(ex().input, 'Review your tracked Reel interaction rate')
  const after = find(ex(true).input, 'Review your tracked Reel interaction rate')
  assert.equal(progressFor(before, before.current.window).state, 'Awaiting comparable evidence')
  assert.equal(progressFor(after, before.current.window).state, 'Improving')
})

test('B22 and B23 expired data removes assessed status while preserving metadata; no evidence produces no weakness', () => {
  const { input } = ex(), before = find(input, 'Review your tracked Reel interaction rate')
  const storage = memory()
  writeImprovement(storage, input, before.id, true)
  const late = { ...input, asOf: day(65), now: day(65) + 'T04:00:00Z' }
  const restored = restoreImprovements(storage, input.identity, owner).get(before.id)
  assert.ok(restored)
  assert.doesNotMatch([...storage.map.values()][0], /"value"|median|priority|observations/)
  assert.equal(progressFor(evaluateImprovements(late).all.find(row => row.id === before.id), restored.anchor).state, 'No longer supported')
  assert.equal(evaluateImprovements({ ...input, observations: [] }).groups.length, 0)
  assert.equal(evaluateImprovements({ ...input, observations: [] }).unavailable.length, 8)
  const key = [...storage.map.keys()][0]
  storage.map.set(key, '{broken')
  assert.equal(restoreImprovements(storage, input.identity, owner).size, 0)
})

test('C18 combined fixture uses actual C08 checks and C09 state only after approval', () => {
  const { input } = ex()
  const result = evaluateImprovements(input)
  assert.equal(result.groups.length, 8)
  const row = find(input, 'Review interactions per reach for Reels')
  const calendar = planCalendar(input)
  const duration = { review: 20, followup: 25 }
  const proposed = proposeImprovementPlan(input, row.id, undefined, calendar, duration)
  assert.equal(proposed.feasible, true)
  assert.equal(proposed.proposed[1].placement.start, proposed.proposed[0].placement.end)
  assert.equal(proposed.proposed[1].dependencies.length, 1)
  assert.equal(confirmImprovementPlan(input, row.id, false, undefined, calendar, duration).ok, false)
  assert.equal(confirmImprovementPlan(input, row.id, true, undefined, planCalendar(input, 10), duration).ok, false)
  const plan = confirmImprovementPlan(input, row.id, true, undefined, calendar, duration)
  assert.equal(plan.ok, true)
  assert.deepEqual(validatePlacements(plan.state.plans[0], calendar), new Map())
  assert.equal(confirmImprovementPlan(input, row.id, true, plan.state, calendar, duration).created, false)
  assert.equal(confirmImprovementExperiment(input, row.id, false, undefined, experimentDates(asOf)).ok, false)
  const experiment = confirmImprovementExperiment(input, row.id, true, undefined, experimentDates(asOf))
  assert.equal(readExperiments(experiment.state)[0].account, input.identity.accountId)
  assert.equal(experiment.entry.assignments.length, 0)
  assert.equal(confirmImprovementExperiment(input, row.id, true, experiment.state, experimentDates(asOf)).created, false)
  const format = find(input, 'Review reach for Reels')
  const formatExperiment = confirmImprovementExperiment(input, format.id, true, undefined, experimentDates(asOf))
  assert.deepEqual(formatExperiment.entry.variants.map(variant => variant.format), ['reel', 'carousel'])
  const storage = memory()
  writeImprovement(storage, input, row.id, true, { experiment: experiment.entry.id, plan: { week: calendar.week, ids: plan.ids } })
  assert.equal(restoreImprovements(storage, input.identity, owner).get(row.id).experiment, experiment.entry.id)
  assert.equal(restoreImprovements(storage, input.identity, 'someone-else').size, 0)
  assert.equal(evaluateImprovements({ ...input, role: 'brand' }).all.length, 0)
  assert.equal(evaluateImprovements({ ...input, actorId: 'someone-else' }).all.length, 0)
  assert.equal(evaluateImprovements({ ...input, connected: false }).all.some(value => value.definition.family === 'engagement'), false)
  const policy = initialPortfolioSettings(owner)
  const publication = publishPortfolio(initialPortfolio, policy, { id: owner, handle: verifiedCreatorProfile.handle }, [])
  assert.equal(publication.ok, true)
  const view = projectPortfolio({ profile: { ...publication.value, c18: result }, policy, expectedOwnerId: owner,
    viewerRole: 'brand', surface: 'brand-profile', evidence: [], collaborations: [], asOf })
  assert.ok(view)
  assert.doesNotMatch(JSON.stringify([view, composeMediaKit(view, [], [])]), /Review interactions|shortfall|controlled-improvement/)
})

test('C18 indexed mixed observations reject invalid accounts, future or expired dates and repeated snapshots deterministically', () => {
  const { input } = ex()
  const sample = input.observations.find(r => r.definition.unitOfAnalysis === 'post' && r.definition.aggregation === 'median')
  const observations = input.observations.slice()
  for (let i = 0; i < 2400; i++) {
    const record = { ...sample, unitId: 'mixed-' + i, accountId: i % 4 ? input.identity.accountId : 'elsewhere' }
    observations.push(record)
    if (i % 9 === 0) observations.push(record)
  }
  observations.push({ ...sample, unitId: 'future', observedAt: day(2) + 'T00:00:00Z' },
    { ...sample, unitId: 'expired', window: period(-70) }, { ...sample, unitId: 'invalid', sample: { known: 3, applicable: 2 } })
  const result = evaluateImprovements({ ...input, observations })
  assert.deepEqual(result, evaluateImprovements({ ...input, observations: observations.slice().reverse() }))
  assert.ok(result.exclusions['duplicate-unit'] > 100)
  assert.ok(result.exclusions['invalid-source'] >= 600)
  assert.equal(result.exclusions['invalid-observation-time'], 1)
  assert.equal(result.exclusions['invalid-denominator'], 1)
  assert.equal(result.exclusions['missing-incompatible-or-expired-window'], 1)
})

test('C18 private intent targets round-trip, reject cross-owner writes and validate country identity', () => {
  const storage = memory(), identity = { ownerId: owner, accountId: owner, mode: 'account' }
  const expected = { maxFormatShare: .8, country: { label: 'IN', share: .6 } }
  assert.deepEqual(writeImprovementPreferences(storage, identity, owner, { ...expected, country: { label: 'India', share: .6 } }), expected)
  assert.deepEqual(readImprovementPreferences(storage, identity, owner), expected)
  assert.deepEqual(readImprovementPreferences(storage, identity, 'other'), {})
  assert.throws(() => writeImprovementPreferences(storage, identity, owner, { country: { label: 'unknown', share: .6 } }))
  assert.throws(() => writeImprovementPreferences(storage, identity, owner, { maxFormatShare: 1.5 }))
})
