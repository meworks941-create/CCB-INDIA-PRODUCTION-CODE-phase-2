import { aggregateRates, quantile, robust, total } from '../engagement/statistics.ts'
import { spearman } from '../content-intelligence/statistics.ts'
import { dayMs, dayNumber, isoDay, publishingConfig, type MediaFormat, type Period, type State } from './contracts.ts'
import type { NormPost } from './slots.ts'
import { localParts, zonedToUtc } from './timezone.ts'
/** Consecutive elapsed gaps in days between sorted instants (ms). */
export function gaps(instants: readonly number[]) {
  const s = [...instants].sort((a, b) => a - b)
  return s.slice(1).map((t, i) => (t - s[i]) / dayMs)
}
export interface Week { start: number; end: number; posts: number; medianNorm: number | null; interactions: number | null; weighted: number | null }
/**
 * Frequency and consistency from actual publication instants. Only time inside the recorded publishing coverage counts:
 * without coverage, gaps and weekly rates are unavailable because uncollected periods are not inactivity.
 */
export function frequency(o: { published: readonly { id: string; at: number; format: MediaFormat }[]; coverage: { start: number; end: number } | null; zone: string; end: number; period: Period;
  target: number | null; normalized: readonly NormPost[] }) {
  const days = new Map(o.published.map(p => [p.at, localParts(p.at, o.zone).day]))
  const local = (ms: number) => days.get(ms)!
  const inPeriod = o.published.filter(p => local(p.at) >= o.end - o.period && local(p.at) < o.end)
  const formats: Partial<Record<MediaFormat, number>> = {}
  for (const p of inPeriod) formats[p.format] = (formats[p.format] ?? 0) + 1
  const base = { postsInPeriod: inPeriod.length, formats }
  if (!o.coverage) return { ...base, state: 'insufficient data' as State, reason: 'the completeness of the publication list was not recorded, so gaps could include uncollected time', weeks: [] as Week[],
    perWeek: null, activeDays: null, intervals: [] as number[], medianGap: null, iqr: null, longestGap: null, sinceLast: null, target: o.target, previous: null, relationship: null }
  const cov = o.coverage, from = Math.max(o.end - o.period, cov.start), to = Math.min(o.end, cov.end)
  const covered = o.published.filter(p => local(p.at) >= cov.start && local(p.at) < cov.end)
  const window = covered.filter(p => local(p.at) >= from && local(p.at) < to)
  const intervals = gaps(window.map(p => p.at)), s = robust(intervals)
  const weekOf = (startDay: number): Week => {
    const posts = covered.filter(p => local(p.at) >= startDay && local(p.at) < startDay + 7), ids = new Set(posts.map(p => p.id))
    const norms = o.normalized.filter(n => ids.has(n.id) && n.norm !== null), exposure = norms.filter(n => n.interactions !== null && n.reach !== null)
    return { start: startDay, end: startDay + 7, posts: posts.length, medianNorm: robust(norms.map(n => n.norm!)).median,
      interactions: exposure.length ? total(exposure.map(n => n.interactions!)) : null, weighted: aggregateRates(exposure.map(n => ({ numerator: n.interactions!, denominator: n.reach! }))).weighted }
  }
  // Completed 7-day weeks counted back from the analysis date, inside both the period and the coverage.
  const weeks: Week[] = []
  for (let e = to; e - 7 >= from; e -= 7) weeks.unshift(weekOf(e - 7))
  const allWeeks: Week[] = []
  for (let e = Math.min(o.end, cov.end); e - 7 >= cov.start && allWeeks.length < 8; e -= 7) allWeeks.unshift(weekOf(e - 7))
  const last = covered.at(-1)?.at ?? null, cutoff = zonedToUtc(isoDay(o.end), 0, 0, o.zone)[0] ?? o.end * dayMs
  let previous: null | { posts: number; current: number } = null
  if (o.period !== 60 && cov.start <= o.end - 2 * o.period && cov.end >= o.end)
    previous = { posts: covered.filter(p => local(p.at) >= o.end - 2 * o.period && local(p.at) < o.end - o.period).length, current: covered.filter(p => local(p.at) >= o.end - o.period).length }
  const usable = allWeeks.filter(w => w.medianNorm !== null)
  const relationship = allWeeks.length < publishingConfig.frequencyMinWeeks ? { state: 'insufficient data' as State, reason: 'needs ' + publishingConfig.frequencyMinWeeks + ' complete covered weeks (have ' + allWeeks.length + ')', weeks: allWeeks, rho: null }
    : { state: 'available' as State, reason: null, weeks: allWeeks, rho: usable.length >= publishingConfig.frequencyCorrelationWeeks ? spearman(usable.map(w => w.posts), usable.map(w => w.medianNorm!)) : null }
  return { ...base, state: 'available' as State, reason: null, weeks, perWeek: weeks.length ? total(weeks.map(w => w.posts)) / weeks.length : null,
    activeDays: new Set(window.map(p => local(p.at))).size, intervals, medianGap: quantile(intervals, 0.5), iqr: intervals.length >= 4 ? s.iqr : null,
    longestGap: intervals.length ? Math.max(...intervals) : null, sinceLast: last !== null && cov.end >= o.end ? (cutoff - last) / dayMs : null, target: o.target, previous, relationship }
}
export { dayNumber }
