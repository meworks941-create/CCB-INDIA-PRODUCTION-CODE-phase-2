// Pure engagement statistics. Quantiles reuse C01 linear interpolation at rank (n − 1)p
// (Hyndman–Fan type 7); concentration reuses the C02 share functions unchanged.
import { quantile } from '../growth/statistics.ts'
import { hhi, inverseHhi, proportions, topShare, total } from '../audience/statistics.ts'
export { quantile, total }
const finite = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v)
/** scale × numerator ÷ denominator. Null for a missing value, a negative value or a nonpositive denominator. Never clamped. */
export function rate(numerator: number | null, denominator: number | null, scale = 100): number | null {
  return finite(numerator) && finite(denominator) && numerator >= 0 && denominator > 0 ? scale * numerator / denominator : null
}
export interface RateAggregate {
  count: number
  rates: number[]
  /** Unweighted mean of per-item rates. */
  mean: number | null
  median: number | null
  /** scale × ΣI ÷ ΣD over the same eligible items. */
  weighted: number | null
  numerator: number
  denominator: number
}
/** Per-item rates and their mean, median and exposure-weighted aggregate. Items with a nonpositive denominator are ignored. */
export function aggregateRates(items: readonly { numerator: number; denominator: number }[], scale = 100): RateAggregate {
  const eligible = items.filter(i => finite(i.numerator) && i.numerator >= 0 && finite(i.denominator) && i.denominator > 0)
  const rates = eligible.map(i => scale * i.numerator / i.denominator)
  const numerator = total(eligible.map(i => i.numerator)), denominator = total(eligible.map(i => i.denominator))
  return { count: eligible.length, rates, mean: rates.length ? total(rates) / rates.length : null, median: quantile(rates, 0.5),
    weighted: rate(numerator, denominator, scale), numerator, denominator }
}
export interface Robust {
  n: number; mean: number | null; median: number | null; mad: number | null
  q1: number | null; q3: number | null; iqr: number | null; min: number | null; max: number | null
  p10: number | null; p90: number | null
}
/** Robust descriptive summary. MAD is the raw (unscaled) median absolute deviation; a zero MAD is returned as 0. */
export function robust(values: readonly number[]): Robust {
  const v = values.filter(finite), n = v.length
  const median = quantile(v, 0.5)
  const q1 = quantile(v, 0.25), q3 = quantile(v, 0.75)
  return { n, mean: n ? total(v) / n : null, median, mad: median === null ? null : quantile(v.map(x => Math.abs(x - median)), 0.5),
    q1, q3, iqr: q1 !== null && q3 !== null ? q3 - q1 : null, min: n ? Math.min(...v) : null, max: n ? Math.max(...v) : null,
    p10: n >= 10 ? quantile(v, 0.1) : null, p90: n >= 10 ? quantile(v, 0.9) : null }
}
/** First index whose value is not less than x (strict = false) or greater than x (strict = true). O(log n). */
function bound(sorted: readonly number[], x: number, strict: boolean) {
  let lo = 0, hi = sorted.length
  while (lo < hi) { const mid = (lo + hi) >> 1; if (strict ? sorted[mid] <= x : sorted[mid] < x) lo = mid + 1; else hi = mid }
  return lo
}
/** Midrank percentile of x within an ascending baseline: 100 × (below + ½ × equal) ÷ n. */
export function midrankPercentile(sortedBaseline: readonly number[], x: number): number | null {
  if (!sortedBaseline.length || !finite(x)) return null
  const below = bound(sortedBaseline, x, false), equal = bound(sortedBaseline, x, true) - below
  return 100 * (below + 0.5 * equal) / sortedBaseline.length
}
export interface Concentration { total: number; top1: number | null; top3: number | null; top5: number | null; hhi: number | null; effective: number | null }
/** Contribution concentration of nonnegative counts. Unavailable when the total is zero. */
export function concentration(values: readonly number[]): Concentration | null {
  const p = proportions(values)
  if (!p) return null
  return { total: total(values), top1: topShare(p, 1), top3: topShare(p, 3), top5: topShare(p, 5), hhi: hhi(p), effective: inverseHhi(p) }
}
export interface Change { previous: number; current: number; absolute: number; relative: number | null; unit: 'count' | 'percentage points' }
/** Absolute change (percentage points for rates) and relative change; relative is undefined for a zero baseline. */
export function change(previous: number | null, current: number | null, kind: 'count' | 'rate'): Change | null {
  if (!finite(previous) || !finite(current)) return null
  return { previous, current, absolute: current - previous, relative: previous !== 0 ? 100 * (current - previous) / Math.abs(previous) : null,
    unit: kind === 'rate' ? 'percentage points' : 'count' }
}
