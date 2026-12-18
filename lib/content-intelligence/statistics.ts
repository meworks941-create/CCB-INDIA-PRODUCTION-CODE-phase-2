// Pure content statistics. Robust summaries, quantiles and percentiles reuse C01/C03; concentration and
// diversity reuse C02. New here: relative uplift, watch-time ratio, Spearman correlation, Pareto frontier, velocity.
import { change, midrankPercentile, quantile, rate, robust, total, type Change, type Robust } from '../engagement/statistics.ts'
import { hhi, inverseHhi, proportions, shannonDiversity, shannonEntropy, topShare } from '../audience/statistics.ts'
export { change, hhi, inverseHhi, midrankPercentile, proportions, quantile, rate, robust, shannonDiversity, shannonEntropy, topShare, total, type Change, type Robust }
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
export const median = (values: readonly (number | null | undefined)[]) => quantile(values.filter(finite), 0.5)
/** x − m and 100 × (x − m) ÷ m. Relative uplift is null unless the baseline is positive. */
export function uplift(x: number | null, baseline: number | null): { absolute: number; relative: number | null } | null {
  if (!finite(x) || !finite(baseline)) return null
  return { absolute: x - baseline, relative: baseline > 0 ? 100 * (x - baseline) / baseline : null }
}
/** Average watch time ÷ duration, both in seconds. Not clamped: replays can exceed 1. Null for a missing or zero duration. */
export function watchRatio(avgWatchSeconds: number | null, durationSeconds: number | null): number | null {
  return finite(avgWatchSeconds) && avgWatchSeconds >= 0 && finite(durationSeconds) && durationSeconds > 0 ? avgWatchSeconds / durationSeconds : null
}
/** Average (fractional) ranks, 1-based; tied values share the mean of their positions. O(n log n). */
export function averageRanks(values: readonly number[]): number[] {
  const order = values.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const ranks = new Array<number>(values.length)
  for (let i = 0; i < order.length;) {
    let j = i
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++
    const r = (i + j) / 2 + 1
    for (let k = i; k <= j; k++) ranks[order[k][1]] = r
    i = j + 1
  }
  return ranks
}
export function pearson(x: readonly number[], y: readonly number[]): number | null {
  if (x.length !== y.length || x.length < 2) return null
  const mx = total(x) / x.length, my = total(y) / y.length
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < x.length; i++) { const dx = x[i] - mx, dy = y[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy }
  if (sxx === 0 || syy === 0) return null
  return Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)))
}
/** Spearman rank correlation with average ranks for ties (Pearson on ranks). Null when a variable is constant. */
export function spearman(x: readonly number[], y: readonly number[]): number | null {
  if (x.length !== y.length || x.length < 2 || !x.every(finite) || !y.every(finite)) return null
  return pearson(averageRanks(x), averageRanks(y))
}
export interface ParetoInput { id: string; values: readonly (number | null)[] }
export interface ParetoResult {
  frontier: string[]
  dominated: { id: string; dominatedBy: number }[]
  excluded: { id: string; reason: string }[]
}
/**
 * Pareto frontier over explicitly directed objectives. A dominates B when A is at least as good on every objective
 * and strictly better on one. Equal vectors do not dominate each other. Items missing any objective are excluded,
 * never treated as zero. O(n² · k); callers bound n.
 */
export function pareto(items: readonly ParetoInput[], directions: readonly ('max' | 'min')[]): ParetoResult {
  const excluded: ParetoResult['excluded'] = []
  const ok: { id: string; v: number[] }[] = []
  for (const it of items) {
    if (it.values.length !== directions.length) { excluded.push({ id: it.id, reason: 'objective count mismatch' }); continue }
    const missing = it.values.findIndex(v => !finite(v))
    if (missing >= 0) { excluded.push({ id: it.id, reason: 'objective ' + (missing + 1) + ' is unavailable' }); continue }
    ok.push({ id: it.id, v: it.values.map((v, k) => directions[k] === 'max' ? v as number : -(v as number)) })
  }
  const dominates = (a: number[], b: number[]) => { let strict = false; for (let k = 0; k < a.length; k++) { if (a[k] < b[k]) return false; if (a[k] > b[k]) strict = true } return strict }
  const counts = ok.map(a => ok.filter(b => b !== a && dominates(b.v, a.v)).length)
  const sortId = (x: { id: string }, y: { id: string }) => x.id < y.id ? -1 : x.id > y.id ? 1 : 0
  return { frontier: ok.filter((_, i) => counts[i] === 0).map(a => a.id).sort(),
    dominated: ok.map((a, i) => ({ id: a.id, dominatedBy: counts[i] })).filter(d => d.dominatedBy > 0).sort(sortId), excluded: excluded.sort(sortId) }
}
export interface Interval { from: number; to: number; elapsedDays: number; delta: number; velocity: number | null; correction: boolean }
/**
 * Interval velocities between consecutive cumulative snapshots (time in ms, value cumulative). A decrease is flagged as a
 * possible provider correction and given no velocity; it is never clamped or read as negative new views.
 */
export function intervals(points: readonly { at: number; value: number }[]): Interval[] {
  const sorted = [...points].sort((a, b) => a.at - b.at)
  const out: Interval[] = []
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1], b = sorted[i], elapsedDays = (b.at - a.at) / 86400000, delta = b.value - a.value
    if (elapsedDays <= 0) continue
    out.push({ from: a.at, to: b.at, elapsedDays, delta, velocity: delta < 0 ? null : delta / elapsedDays, correction: delta < 0 })
  }
  return out
}
/** Distribution summary of mutually exclusive counts (C02 measures). */
export function distribution(counts: readonly number[]) {
  const p = proportions(counts)
  if (!p) return null
  return { shares: p, top1: topShare(p, 1), hhi: hhi(p), effective: inverseHhi(p), entropy: shannonEntropy(p), shannon: shannonDiversity(p) }
}
export const per1000 = (n: number | null, d: number | null) => rate(n, d, 1000)
