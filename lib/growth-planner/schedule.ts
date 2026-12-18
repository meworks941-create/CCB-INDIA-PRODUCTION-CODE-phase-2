import { dayNumber } from '../growth/contracts.ts'
import type { Action, Plan } from './planner.ts'

export type Interval = { start: number; end: number }
export type CalendarDay = { date: string; boundary: Interval; available: readonly Interval[]; capacity: number | null; reserved: number; unknown?: boolean }
export type Calendar = { account: string; week: string; start: number; days: readonly CalendarDay[]; weeklyCapacity: number | null; weeklyReserved: number; unknown?: boolean }
export type ScheduleReason = 'invalid-activity' | 'invalid-dependency' | 'missing-prerequisite' | 'prerequisite-not-scheduled' |
  'dependency-cycle' | 'calendar-unverified' | 'daily-capacity' | 'weekly-capacity' | 'no-placement' | 'locked-conflict'
export type Placement = Interval & { date: string }
export type ScheduleResult = {
  plan: Plan
  state: 'feasible' | 'partial' | 'constraint-violation' | 'unverified' | 'no-placement'
  issues: ReadonlyMap<string, ScheduleReason>
}
const minute = 60_000
const hasTime = (x: Interval | undefined): x is Interval =>
  !!x && Number.isFinite(x.start) && Number.isFinite(x.end) && x.end > x.start
export const overlapMinutes = (a: Interval, b: Interval) =>
  hasTime(a) && hasTime(b) ? Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start)) / minute : null
const contains = (outer: Interval, inner: Interval) => outer.start <= inner.start && inner.end <= outer.end
const dateOk = (date: string) => Number.isFinite(dayNumber(date))
const belongs = (a: Action, plan: Plan) => (!a.account || a.account === plan.account) && (!a.planWeek || a.planWeek === plan.week)
const finiteLimit = (x: number | null) => x === null || Number.isFinite(x) && x >= 0
const validDuration = (x: number) => Number.isInteger(x) && x > 0 && x <= 480
const within = (a: Action, date: string) => (!a.releaseDate || a.releaseDate <= date) && (!a.deadline || date <= a.deadline)
const stable = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0
const isActivity = (a: Action, plan: Plan) => a && typeof a.id === 'string' && a.id.length > 0 && belongs(a, plan) &&
  typeof a.complete === 'boolean' && validDuration(a.minutes) && (!a.releaseDate || dateOk(a.releaseDate)) &&
  (a.releaseAt === undefined || Number.isFinite(a.releaseAt)) &&
  (!a.deadline || dateOk(a.deadline)) && (!a.releaseDate || !a.deadline || a.releaseDate <= a.deadline)

function dependencies(plan: Plan) {
  const rows = new Map<string, Action>()
  const invalid = new Map<string, ScheduleReason>()
  const children = new Map<string, string[]>()
  const missing = new Map<string, number>()
  for (const row of plan.actions) {
    if (!row?.id) continue
    if (rows.has(row.id) || !isActivity(row, plan)) invalid.set(row.id, 'invalid-activity')
    if (!rows.has(row.id)) rows.set(row.id, row)
  }
  for (const row of rows.values()) {
    const list = row.dependencies ?? []
    if (!Array.isArray(list) || new Set(list).size !== list.length || list.includes(row.id)) {
      invalid.set(row.id, 'invalid-dependency')
      continue
    }
    let degree = 0
    for (const id of list) {
      const parent = rows.get(id)
      if (!parent || !belongs(parent, plan) || parent.cancelled) {
        invalid.set(row.id, 'missing-prerequisite')
        continue
      }
      const next = children.get(id) ?? []
      next.push(row.id)
      children.set(id, next)
      degree++
    }
    missing.set(row.id, degree)
  }
  return { rows, invalid, children, missing }
}

const calendarValid = (c: Calendar, p: Plan) => c.account === p.account && c.week === p.week && Number.isFinite(c.start) &&
  finiteLimit(c.weeklyCapacity) && Number.isFinite(c.weeklyReserved) && c.weeklyReserved >= 0 && c.days.length <= 7 &&
  new Set(c.days.map(day => day.date)).size === c.days.length && c.days.every(d => dateOk(d.date) && d.date >= p.week &&
    dayNumber(d.date) - dayNumber(p.week) < 7 && hasTime(d.boundary) && finiteLimit(d.capacity) &&
    Number.isFinite(d.reserved) && d.reserved >= 0 && d.available.every(i => hasTime(i) && contains(d.boundary, i)))

export function validatePlacements(plan: Plan, calendar: Calendar) {
  const { rows, invalid } = dependencies(plan)
  const reasons = new Map(invalid)
  if (!calendarValid(calendar, plan)) {
    for (const row of rows.values()) if (!row.complete && !row.cancelled) reasons.set(row.id, 'calendar-unverified')
    return reasons
  }
  const days = new Map(calendar.days.map(day => [day.date, day]))
  const used = new Map<string, number>()
  let weekly = calendar.weeklyReserved
  const sorted = [...rows.values()].filter(a => !a.complete && !a.cancelled && a.placement).sort((a, b) =>
    a.placement!.start - b.placement!.start || stable(a.id, b.id))
  let furthest: Action | undefined
  for (const row of sorted) {
    const p = row.placement!, day = days.get(p.date)
    for (const id of Array.isArray(row.dependencies) ? row.dependencies : []) {
      const before = rows.get(id)
      const finish = before?.complete ? before.completedAt : before?.placement?.end
      if (finish === undefined || finish > p.start || reasons.has(id)) reasons.set(row.id, 'prerequisite-not-scheduled')
    }
    if (!day || !hasTime(p) || p.end - p.start !== row.minutes * minute || !within(row, p.date) ||
        (!row.locked && p.start < calendar.start) || p.start < (row.releaseAt ?? -Infinity) || !day.available.some(i => contains(i, p))) {
      reasons.set(row.id, row.locked ? 'locked-conflict' : 'no-placement')
      continue
    }
    if (furthest && furthest.placement!.end > p.start) {
      reasons.set(row.id, row.locked ? 'locked-conflict' : 'no-placement')
      reasons.set(furthest.id, furthest.locked ? 'locked-conflict' : 'no-placement')
    }
    if (!furthest || furthest.placement!.end < p.end) furthest = row
    const total = (used.get(p.date) ?? day.reserved) + row.minutes
    used.set(p.date, total)
    weekly += row.minutes
    if (calendar.unknown || day.unknown || day.capacity === null || calendar.weeklyCapacity === null)
      reasons.set(row.id, 'calendar-unverified')
    else if (total > day.capacity) reasons.set(row.id, 'daily-capacity')
    else if (weekly > calendar.weeklyCapacity) reasons.set(row.id, 'weekly-capacity')
  }
  return reasons
}

/** Stable dependency-first scheduling over C13's available intervals and remaining workload. */
export function schedulePlan(plan: Plan, calendar: Calendar): ScheduleResult {
  const graph = dependencies(plan)
  const issues = new Map(graph.invalid)
  const configured = calendarValid(calendar, plan)
  const days = configured ? [...calendar.days].sort((a, b) => stable(a.date, b.date)).map(day => ({
    ...day, free: [...day.available].sort((a, b) => a.start - b.start), remaining: (day.capacity ?? 0) - day.reserved,
  })) : []
  let weekly = configured ? (calendar.weeklyCapacity ?? 0) - calendar.weeklyReserved : 0
  const fixed = new Map<string, Placement>()
  const result = new Map<string, Action>()
  const ends = new Map<string, number>()
  const reserve = (day: typeof days[number], p: Placement, cost: number) => {
    day.remaining -= cost
    weekly -= cost
    day.free = day.free.flatMap(i => (overlapMinutes(i, p) ?? 0) > 0
      ? [{ start: i.start, end: Math.min(i.end, p.start) }, { start: Math.max(i.start, p.end), end: i.end }].filter(hasTime)
      : [i])
  }
  for (const a of graph.rows.values()) {
    if (a.complete || a.cancelled || !a.locked || !hasTime(a.placement)) continue
    fixed.set(a.id, a.placement)
    for (const day of days) {
      const range = overlapMinutes(day.boundary, a.placement) ?? 0
      if (range > 0) reserve(day, a.placement, range)
    }
  }
  const order = [...graph.rows.values()].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) ||
    stable(a.deadline ?? '9999', b.deadline ?? '9999') || a.minutes - b.minutes || stable(a.id, b.id))
  const rank = new Map(order.map((a, i) => [a.id, i]))
  const heap: string[] = []
  const push = (id: string) => {
    let index = heap.length
    heap.push(id)
    while (index > 0) {
      const parent = (index - 1) >> 1
      if (rank.get(heap[parent])! <= rank.get(id)!) break
      heap[index] = heap[parent]
      index = parent
    }
    heap[index] = id
  }
  const pop = () => {
    const first = heap[0], tail = heap.pop()!
    if (!heap.length) return first
    let index = 0
    for (;;) {
      let child = index * 2 + 1
      if (child >= heap.length) break
      if (child + 1 < heap.length && rank.get(heap[child + 1])! < rank.get(heap[child])!) child++
      if (rank.get(tail)! <= rank.get(heap[child])!) break
      heap[index] = heap[child]
      index = child
    }
    heap[index] = tail
    return first
  }
  for (const id of graph.rows.keys()) if (!graph.missing.get(id)) push(id)
  while (heap.length) {
    const id = pop()
    const a = graph.rows.get(id)!
    const prerequisites = (Array.isArray(a.dependencies) ? a.dependencies : []).map(parent => ends.get(parent))
    let reason = issues.get(id)
    let placement = fixed.get(id)
    if (a.complete || a.cancelled) {
      if (a.complete && !a.cancelled && !reason && Number.isFinite(a.completedAt)) ends.set(id, a.completedAt!)
      result.set(id, a)
    } else {
      if (!reason && prerequisites.some(end => end === undefined)) reason = 'prerequisite-not-scheduled'
      const earliest = Math.max(calendar.start, a.releaseAt ?? -Infinity, ...prerequisites.flatMap(x => x === undefined ? [] : [x]))
      if (!reason && (!configured || calendar.unknown || calendar.weeklyCapacity === null)) reason = 'calendar-unverified'
      if (!reason && placement) {
        const dependencyEnd = Math.max(-Infinity, ...prerequisites.flatMap(x => x === undefined ? [] : [x]))
        if (placement.start < Math.max(dependencyEnd, a.releaseAt ?? -Infinity)) reason = 'locked-conflict'
      } else if (!reason && a.locked) reason = 'locked-conflict'
      if (!reason && !placement) {
        if (a.minutes > weekly) reason = 'weekly-capacity'
        else {
          let capacityBlocked = false, configurationMissing = false
          for (const day of days) {
            if (!within(a, day.date) || day.boundary.end <= earliest) continue
            if (day.unknown || day.capacity === null) { configurationMissing = true; continue }
            const interval = day.free.find(i => Math.max(i.start, earliest) + a.minutes * minute <= i.end)
            if (!interval) continue
            if (a.minutes > day.remaining) { capacityBlocked = true; continue }
            const start = Math.max(interval.start, earliest)
            placement = { start, end: start + a.minutes * minute, date: day.date }
            reserve(day, placement, a.minutes)
            break
          }
          if (!placement) reason = configurationMissing ? 'calendar-unverified' : capacityBlocked ? 'daily-capacity' : 'no-placement'
        }
      }
      if (reason) issues.set(id, reason)
      if (placement && !reason) ends.set(id, placement.end)
      result.set(id, { ...a, placement, date: placement?.date ?? a.date, scheduleReason: reason })
    }
    for (const child of graph.children.get(id) ?? []) {
      const count = graph.missing.get(child)
      if (count === undefined) continue
      graph.missing.set(child, count - 1)
      if (count === 1) push(child)
    }
  }
  for (const [id, a] of graph.rows) if (!result.has(id)) {
    const reason = issues.get(id) ?? 'dependency-cycle'
    issues.set(id, reason)
    result.set(id, a.complete || a.cancelled ? a : { ...a, placement: fixed.get(id), scheduleReason: reason })
  }
  const candidate = { ...plan, actions: order.map(a => result.get(a.id)!) }
  const verified = validatePlacements(candidate, calendar)
  const queue: string[] = []
  for (const [id, reason] of verified) if (!issues.has(id)) { issues.set(id, reason); queue.push(id) }
  for (const id of issues.keys()) queue.push(id)
  for (let i = 0; i < queue.length; i++) for (const child of graph.children.get(queue[i]) ?? []) {
    if (!issues.has(child) && !graph.rows.get(child)?.complete) {
      issues.set(child, 'prerequisite-not-scheduled')
      queue.push(child)
    }
  }
  const actions = candidate.actions.map(a => {
    const scheduleReason = issues.get(a.id)
    return a.complete || a.cancelled || !scheduleReason ? a :
      { ...a, placement: a.locked ? a.placement : undefined, scheduleReason }
  })
  const pending = actions.filter(a => !a.complete && !a.cancelled)
  const placed = pending.filter(a => a.placement && !a.scheduleReason).length
  const invalidLocked = pending.some(a => a.locked && a.scheduleReason)
  const structural = [...issues.values()].some(reason => ['invalid-activity', 'invalid-dependency', 'missing-prerequisite', 'dependency-cycle'].includes(reason))
  const state = invalidLocked || structural ? 'constraint-violation' : placed === pending.length ? 'feasible' : placed > 0 ? 'partial' :
    pending.some(a => a.scheduleReason === 'calendar-unverified') ? 'unverified' : 'no-placement'
  return { plan: { ...candidate, actions }, state, issues }
}
