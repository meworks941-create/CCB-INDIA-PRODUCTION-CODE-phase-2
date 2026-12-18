import { publishingConfig, type EvidenceClass, type SchedulePreferences, type State } from './contracts.ts'
export interface Candidate {
  weekday: number
  startMinutes: number
  durationMinutes: number
  evidence: EvidenceClass
  /** Lower is preferred: 0 both dimensions, 1 performance only, 2 activity only, 3 experimental. */
  rank: number
  primary: number | null
  secondary: number | null
  /** Weekday-specific activity where genuine weekday-hour data exists. */
  weekdayScore: number | null
}
export interface PlannedPost extends Candidate { at: number }
const WEEK = 7 * 1440
/** Minutes between two week positions on the circular week (Sunday wraps to Monday). */
export const circularGap = (a: number, b: number) => { const d = Math.abs(a - b) % WEEK; return Math.min(d, WEEK - d) }
const desc = (a: number | null, b: number | null) => (b ?? -Infinity) - (a ?? -Infinity)
/** True when the start hour lies in [startHour, endHour), which may cross midnight; equal bounds allow the whole day. */
export function permitted(startMinutes: number, startHour: number, endHour: number) {
  const h = Math.floor(startMinutes / 60) % 24
  return startHour === endHour || (startHour < endHour ? h >= startHour && h < endHour : h >= startHour || h < endHour)
}
/**
 * Deterministic greedy plan. Candidates are taken in evidence order; among equally supported slots the day that best spreads
 * posts (largest minimum gap to already chosen posts) is preferred. Every constraint is enforced; a shortfall is reported, never
 * filled with unavailable hours. Heuristic only: not claimed to be globally optimal.
 */
export function buildPlan(candidates: readonly Candidate[], prefs: SchedulePreferences) {
  const pool = candidates.filter(c => prefs.availableDays.includes(c.weekday) && permitted(c.startMinutes, prefs.startHour, prefs.endHour)).map(c => ({ ...c, at: c.weekday * 1440 + c.startMinutes }))
  const outside = candidates.length - pool.length
  const want = Math.min(prefs.postsPerWeek, publishingConfig.maxPlanPosts), gapMin = prefs.minGapHours * 60
  const chosen: PlannedPost[] = []
  const feasible = (c: PlannedPost) => !chosen.some(x => x.at === c.at) && chosen.filter(x => x.weekday === c.weekday).length < prefs.maxPerDay && chosen.every(x => circularGap(x.at, c.at) >= gapMin)
  const minGap = (c: PlannedPost) => chosen.length ? Math.min(...chosen.map(x => circularGap(x.at, c.at))) : 0
  while (chosen.length < want) {
    const open = pool.filter(feasible)
    if (!open.length) break
    open.sort((a, b) => a.rank - b.rank || desc(a.primary, b.primary) || desc(a.secondary, b.secondary) || desc(a.weekdayScore, b.weekdayScore) || minGap(b) - minGap(a) || a.at - b.at)
    chosen.push(open[0])
  }
  chosen.sort((a, b) => a.at - b.at)
  const reasons: string[] = []
  if (chosen.length < want) {
    if (!candidates.length) reasons.push('no time slot has enough activity or historical evidence to be a candidate')
    if (outside) reasons.push(outside + ' candidate times fall outside the available days or hours')
    reasons.push('with at most ' + prefs.maxPerDay + ' post' + (prefs.maxPerDay === 1 ? '' : 's') + ' per day and at least ' + prefs.minGapHours + ' hours between posts, only ' + chosen.length + ' of ' + want + ' requested posts fit the ' + pool.length + ' available candidate times')
  }
  const state: State = !candidates.length ? 'insufficient data' : 'available'
  return { state, posts: chosen, requested: want, shortfall: want - chosen.length, reasons, candidates: pool.length, experimentalOnly: chosen.length > 0 && chosen.every(c => c.evidence === 'experimental') }
}
/** Independent constraint check used by tests and the UI. */
export function verifyPlan(posts: readonly { weekday: number; startMinutes: number }[], prefs: SchedulePreferences) {
  const v: string[] = [], at = posts.map(p => p.weekday * 1440 + p.startMinutes)
  for (const p of posts) {
    if (!prefs.availableDays.includes(p.weekday)) v.push('unavailable day')
    if (!permitted(p.startMinutes, prefs.startHour, prefs.endHour)) v.push('outside permitted hours')
  }
  for (let d = 0; d < 7; d++) if (posts.filter(p => p.weekday === d).length > prefs.maxPerDay) v.push('too many posts on one day')
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) if (circularGap(at[i], at[j]) < prefs.minGapHours * 60) v.push('minimum gap violated')
  return { ok: !v.length, violations: [...new Set(v)] }
}
