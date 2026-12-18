import { dayNumber } from '../growth/contracts.ts'
import { quantile } from '../growth/statistics.ts'
import type { FollowerPoint } from '../growth-forecasting/contracts.ts'

export const feasibilityThresholds = { comfortable: 0.8, comparable: 1.2, challenging: 1.75 } as const
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const validCount = (value: number) => Number.isSafeInteger(value) && value >= 0

export interface FollowerGoal {
  baseline: number
  target: number
  start: string
  deadline: string
}

export function goalProgress(goal: FollowerGoal, current: number, asOf: string) {
  const start = dayNumber(goal.start), deadline = dayNumber(goal.deadline), today = dayNumber(asOf)
  if (!validCount(goal.baseline) || !validCount(goal.target) || !validCount(current) ||
      goal.target <= goal.baseline || !Number.isFinite(start) || !Number.isFinite(deadline) ||
      !Number.isFinite(today) || deadline <= start || today < start) return { state: 'invalid' as const }

  const raw = 100 * (current - goal.baseline) / (goal.target - goal.baseline)
  const remaining = Math.max(0, goal.target - current)
  const days = Math.max(0, deadline - today)
  const daily = days > 0 ? remaining / days : null
  const urgency = clamp(clamp((today - start) / (deadline - start), 0, 1) - clamp(raw / 100, 0, 1), 0, 1)
  return { state: 'available' as const, raw, displayed: clamp(raw, 0, 100), remaining, days,
    daily, weekly: daily === null ? null : 7 * daily, urgency }
}

/** Uses consecutive daily balances from the latest 28 completed changes. */
export function followerPace(points: readonly FollowerPoint[], asOf: string) {
  const cutoff = dayNumber(asOf)
  if (!Number.isFinite(cutoff) || points.some(point => !Number.isInteger(point.day) || !validCount(point.followers))) return { state: 'invalid' as const }
  const ordered = [...points].sort((a, b) => a.day - b.day)
  if (ordered.some((point, index) => index > 0 && point.day === ordered[index - 1].day)) return { state: 'invalid' as const }
  const eligible = ordered.filter(point => point.day <= cutoff && point.day >= cutoff - 30)
  const latest = eligible.at(-1)
  if (!latest) return { state: 'unavailable' as const }
  if (cutoff - latest.day > 2) return { state: 'stale' as const, latest }
  const start = latest.day - 28
  const recent = eligible.filter(point => point.day >= start)
  const changes = recent.slice(1).flatMap((point, index) =>
    point.day === recent[index].day + 1 ? [point.followers - recent[index].followers] : [])
  const expected = Math.min(28, latest.day - recent[0].day)
  if (changes.length < 14 || expected === 0 || changes.length / expected < 0.75)
    return { state: 'insufficient' as const, latest, observed: changes.length, expected }
  return { state: 'available' as const, latest, observed: changes.length, expected,
    median: quantile(changes, 0.5)!, low: quantile(changes, 0.25)!, high: quantile(changes, 0.75)! }
}

export function paceProjection(current: number, horizon: number, pace: { median: number; low: number; high: number }) {
  if (!validCount(current) || !Number.isInteger(horizon) || horizon < 0 || horizon > 30 ||
      ![pace.median, pace.low, pace.high].every(Number.isFinite) || pace.low > pace.median || pace.median > pace.high)
    return { state: 'invalid' as const }
  return { state: 'available' as const, central: Math.max(0, current + horizon * pace.median),
    low: Math.max(0, current + horizon * pace.low), high: Math.max(0, current + horizon * pace.high) }
}

export function assessPace(required: number, historical: number) {
  if (!Number.isFinite(required) || required < 0 || !Number.isFinite(historical)) return 'unavailable' as const
  if (required === 0) return 'achieved' as const
  if (historical <= 0) return 'needs improvement' as const
  const ratio = required / historical
  if (ratio <= feasibilityThresholds.comfortable) return 'comfortable' as const
  if (ratio <= feasibilityThresholds.comparable) return 'comparable' as const
  if (ratio <= feasibilityThresholds.challenging) return 'challenging' as const
  return 'very ambitious' as const
}
