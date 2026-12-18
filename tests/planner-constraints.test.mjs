import test from 'node:test'
import assert from 'node:assert/strict'
import { schedulePlan, overlapMinutes, validatePlacements } from '../lib/growth-planner/schedule.ts'
import { plannerCalendar, eligiblePlannerContent, selectPlannerContent } from '../lib/growth-planner/constraints.ts'
import { readPlanner } from '../lib/growth-planner/planner.ts'
const week = '2026-12-07'
const time = (hour, minutes = 0, date = week) => Date.parse(date + 'T00:00:00Z') + (hour * 60 + minutes) * 60000
const day = (date = week, capacity = 240, reserved = 0, available = [{ start: time(9, 0, date), end: time(18, 0, date) }]) =>
  ({ date, capacity, reserved, boundary: { start: time(0, 0, date), end: time(24, 0, date) }, available })
const calendar = options => ({ account: 'a', week, start: time(9), days: [day()], weeklyCapacity: 600, weeklyReserved: 0, ...options })
const action = (id, minutes, rest = {}) => ({ id, title: id, description: 'Review work', date: week, minutes, complete: false, ...rest })
const plan = (...actions) => ({ account: 'a', week, actions })
const byId = (result, id) => result.plan.actions.find(a => a.id === id)

test('C08 A1 prerequisite precedes higher-priority dependent with adjacent placement', () => {
  const input = plan(action('b', 30, { dependencies: ['a'], priority: 100 }), action('a', 60))
  const result = schedulePlan(input, calendar())
  assert.equal(result.state, 'feasible')
  assert.deepEqual(byId(result, 'a').placement, { date: week, start: time(9), end: time(10) })
  assert.deepEqual(byId(result, 'b').placement, { date: week, start: time(10), end: time(10, 30) })
  assert.deepEqual(validatePlacements(result.plan, calendar()), new Map())
})

test('C08 A2 detects cycles and propagates them to downstream activities', () => {
  const x = schedulePlan(plan(action('a', 60, { dependencies: ['b'] }), action('b', 60, { dependencies: ['c'] }),
    action('c', 60, { dependencies: ['a'] }), action('downstream', 60, { dependencies: ['c'] })), calendar())
  assert.equal(x.state, 'constraint-violation')
  assert.ok(x.plan.actions.every(a => !a.placement && a.scheduleReason === 'dependency-cycle'))
})

test('C08 A3 preserves reasons for missing, foreign, duplicate, cancelled and self prerequisites', () => {
  const x = schedulePlan(plan(action('missing', 10, { dependencies: ['unknown'] }), action('dependent', 10, { dependencies: ['missing'] }),
    action('self', 10, { dependencies: ['self'] }), action('cancel', 10, { cancelled: true }),
    action('must', 10, { dependencies: ['cancel'] }), action('foreign', 10, { account: 'b' }),
    action('wrongAccount', 10, { dependencies: ['foreign'] }), action('duplicate', 10), action('duplicate', 10)), calendar())
  assert.equal(x.issues.get('missing'), 'missing-prerequisite')
  assert.equal(x.issues.get('dependent'), 'prerequisite-not-scheduled')
  assert.equal(x.issues.get('self'), 'invalid-dependency')
  assert.equal(x.issues.get('must'), 'missing-prerequisite')
  assert.equal(x.issues.get('wrongAccount'), 'missing-prerequisite')
  assert.equal(x.issues.get('duplicate'), 'invalid-activity')
})

test('C08 A4 overlap is half-open and rejects reversed or zero-duration intervals', () => {
  const occupied = { start: time(10), end: time(11) }
  assert.equal(overlapMinutes(occupied, { start: time(9), end: time(10) }), 0)
  assert.equal(overlapMinutes(occupied, { start: time(10, 30), end: time(11, 30) }), 30)
  assert.equal(overlapMinutes(occupied, { start: time(11), end: time(12) }), 0)
  assert.equal(overlapMinutes(occupied, { start: time(11), end: time(11) }), null)
})

test('C08 A5 and A6 enforce independent daily and weekly workload limits', () => {
  const daily = calendar({ days: [day(week, 240, 150)], weeklyReserved: 150 })
  const x = schedulePlan(plan(action('first', 60, { priority: 5 }), action('then', 45)), daily)
  assert.equal(x.state, 'partial')
  assert.equal(x.issues.get('then'), 'daily-capacity')
  assert.ok(byId(x, 'first').placement)
  const weekly = schedulePlan(plan(action('large', 90)), calendar({ weeklyReserved: 540 }))
  assert.equal(weekly.issues.get('large'), 'weekly-capacity')
  assert.equal(byId(weekly, 'large').placement, undefined)
})

test('C08 A7 uses C13 confirmed commitments once and chooses an alternate respecting them', () => {
  const item = { id: 'commitment', collaborationId: 'deal', ownerCreatorId: 'a', startAt: new Date(time(14)).toISOString(),
    endAt: new Date(time(16)).toISOString(), certainty: 'confirmed', state: 'scheduled', allocatedMinutes: 120 }
  const deal = { id: 'deal', workflow: { ownerCreatorId: 'a', lifecycle: 'confirmed', commitments: [item, item],
    deliverables: [] } }
  const c = plannerCalendar({ account: 'a', week, start: time(14), availability: { timezone: 'UTC',
    availableDays: ['Monday'], weeklyIntervals: { Monday: [{ start: '14:00', end: '18:00' }] },
    maxDailyWorkMinutes: 240, maxWeeklyWorkMinutes: 400 }, collaborations: [deal] })
  assert.equal(c.weeklyReserved, 120)
  assert.equal(c.days[0].reserved, 120)
  const result = schedulePlan(plan(action('a', 90)), c)
  assert.equal(byId(result, 'a').placement.start, time(16))
  assert.deepEqual(validatePlacements(result.plan, c), new Map())
  assert.equal(item.startAt, new Date(time(14)).toISOString())
})

test('C08 A8 completed prerequisites are usable without reserving their duration again', () => {
  const completed = action('done', 120, { complete: true, completedAt: time(8) })
  const x = schedulePlan(plan(completed, action('a', 30, { dependencies: ['done'] })), calendar({ weeklyCapacity: 30 }))
  assert.equal(x.state, 'feasible')
  assert.equal(byId(x, 'a').placement.start, time(9))
  assert.equal(byId(x, 'done').placement, undefined)
  assert.equal(schedulePlan(plan({ ...completed, completedAt: undefined }, action('a', 30, { dependencies: ['done'] })), calendar())
    .issues.get('a'), 'prerequisite-not-scheduled')
})

test('C08 A9 revalidates changed availability, retains locked commitments and removes invalid pending placement', () => {
  const original = schedulePlan(plan(action('routine', 60), action('baseline', 30, { dependencies: ['routine'] })), calendar())
  const locked = byId(original, 'routine')
  const edited = { ...original.plan, actions: original.plan.actions.map(a => a.id === 'routine' ? { ...a, locked: true } : a) }
  const next = calendar({ days: [day(week, 240, 0, [{ start: time(11), end: time(16) }])] })
  const x = schedulePlan(edited, next)
  assert.equal(x.state, 'constraint-violation')
  assert.deepEqual(byId(x, 'routine').placement, locked.placement)
  assert.equal(byId(x, 'baseline').placement, undefined)
  assert.equal(byId(x, 'baseline').scheduleReason, 'prerequisite-not-scheduled')
  assert.equal(x.plan.actions.length, 2)
})

test('C08 A10 unknown hours or capacity do not produce verified time placements', () => {
  const input = plan(action('a', 90))
  assert.equal(schedulePlan(input, calendar({ weeklyCapacity: null })).state, 'unverified')
  assert.equal(schedulePlan(input, calendar({ days: [day(week, null)] })).issues.get('a'), 'calendar-unverified')
  const restored = readPlanner({ version: 1, goals: [], plans: [plan(action('routine', 30, { contentId: 'local:published' }))] })
  assert.equal(restored.plans[0].actions[0].contentId, 'local:published')
})

test('C08 A11 ownership, eligibility, duplicate source and removed references fail closed', () => {
  const records = [{ id: 'one', ownerId: 'a', title: 'Published', format: 'Reel', eligible: true },
    { id: 'two', ownerId: 'a', title: 'Draft', format: 'Reel', eligible: false },
    { id: 'three', ownerId: 'b', title: 'Foreign', format: 'Reel', eligible: true },
    { id: 'four', ownerId: 'a', title: 'Duplicate', format: 'Reel', eligible: true }]
  const choices = eligiblePlannerContent([...records, records[3]], 'a')
  assert.deepEqual(selectPlannerContent(choices, 'a', 'one'), { ok: true, id: 'one' })
  for (const id of ['two', 'three', 'four', 'deleted']) assert.equal(selectPlannerContent(choices, 'a', id).ok, false)
  assert.equal(selectPlannerContent(choices, 'a', null).ok, true)
})

test('C08 A12 constrained schedule passes independent validation and identifies unplaced work', () => {
  const open = calendar({ days: [day(week, 180, 0, [{ start: time(9), end: time(12) }, { start: time(13), end: time(14) }])],
    weeklyCapacity: 180 })
  const locked = action('locked', 60, { locked: true, placement: { date: week, start: time(10), end: time(11) } })
  const input = plan(action('a', 60, { priority: 9 }), action('b', 60, { dependencies: ['a'], priority: 8 }),
    locked, action('large', 90, { dependencies: ['b'] }))
  const output = schedulePlan(input, open)
  assert.equal(output.state, 'partial')
  assert.equal(byId(output, 'a').placement.start, time(9))
  assert.equal(byId(output, 'b').placement.start, time(11))
  assert.equal(output.issues.get('large'), 'weekly-capacity')
  assert.deepEqual(validatePlacements(output.plan, open), new Map())
  const wrong = { ...output.plan, actions: output.plan.actions.map(a => a.id === 'b' ? { ...a, placement: { date: week, start: time(10), end: time(11) } } : a) }
  assert.ok(validatePlacements(wrong, open).has('b'))
  assert.deepEqual(output.plan, schedulePlan({ ...input, actions: [...input.actions].reverse() }, open).plan)
  const released = schedulePlan(plan(action('release', 30, { releaseAt: time(10, 30) })), calendar())
  assert.equal(byId(released, 'release').placement.start, time(10, 30))
})

test('C08 daylight-saving and local capacity clipping preserve elapsed minutes across midnight', () => {
  const sunday = '2026-11-01', monday = '2026-10-26'
  const availability = { timezone: 'America/New_York', availableDays: ['Saturday', 'Sunday'],
    weeklyIntervals: { Saturday: [{ start: '23:00', end: '05:00' }], Sunday: [] }, maxDailyWorkMinutes: 360, maxWeeklyWorkMinutes: 500 }
  const x = plannerCalendar({ account: 'a', week: monday, start: Date.parse('2026-10-31T22:00:00-04:00'), availability, collaborations: [] })
  const d = x.days.find(d => d.date === sunday)
  assert.equal((d.boundary.end - d.boundary.start) / 3600000, 25)
  assert.equal(d.available.reduce((minutes, i) => minutes + (i.end - i.start) / 60000, 0), 360)
})
