// Pure quality statistics. Distances and concentration reuse C02/C03 unchanged; quantiles reuse C01.
import { quantile } from '../growth/statistics.ts'
import { jensenShannon, totalVariation } from '../audience/statistics.ts'
import { concentration } from '../engagement/statistics.ts'
import { qualityConfig } from './contracts.ts'
export { concentration, jensenShannon, quantile, totalVariation }
export type ZResult =
  | { state: 'score'; z: number; median: number; mad: number; n: number }
  /** Raw MAD is zero: no numeric score. `outside` is true when x lies outside every baseline value. */
  | { state: 'flat'; median: number; deviation: number; outside: boolean; n: number }
  | { state: 'insufficient'; n: number }
/**
 * Modified Z-score M = 0.67448975 · (x − median) ÷ MAD with the raw (unscaled) MAD of the baseline. The evaluated value must
 * not be in the baseline. With MAD = 0 no score is produced; the result is a labelled deviation from a flat baseline.
 */
export function modifiedZ(x: number, baseline: readonly number[], minBaseline = 1): ZResult {
  const b = baseline.filter(Number.isFinite)
  if (!Number.isFinite(x) || b.length < Math.max(1, minBaseline)) return { state: 'insufficient', n: b.length }
  const m = quantile(b, 0.5)!, mad = quantile(b.map(v => Math.abs(v - m)), 0.5)!
  if (mad === 0) return { state: 'flat', median: m, deviation: x - m, outside: x < Math.min(...b) || x > Math.max(...b), n: b.length }
  return { state: 'score', z: qualityConfig.zConstant * (x - m) / mad, median: m, mad, n: b.length }
}
/** Observed net change, reported net flow and the residual between them. Null inputs make the result unavailable. */
export function reconcile(opening: number | null, closing: number | null, follows: number | null, unfollows: number | null) {
  if ([opening, closing, follows, unfollows].some(v => v === null || !Number.isFinite(v))) return null
  const observed = closing! - opening!, reported = follows! - unfollows!
  return { observed, reported, residual: observed - reported }
}
/** Tolerance max(absolute, relative × gross flows) within which a residual is treated as matching. */
export const reconciliationTolerance = (follows: number, unfollows: number) =>
  Math.max(qualityConfig.reconciliationTolerance.absolute, qualityConfig.reconciliationTolerance.relative * (follows + unfollows))
/**
 * Descriptive persistence over non-overlapping intervals. Entries: true flagged, false evaluated and not flagged, null not
 * evaluated (missing). Missing intervals are neither normal nor flagged, and they break consecutive runs.
 */
export function persistence(flags: readonly (boolean | null)[]) {
  const evaluated = flags.filter(f => f !== null).length, flagged = flags.filter(f => f === true).length
  let run = 0, longest = 0
  for (const f of flags) { run = f === true ? run + 1 : 0; longest = Math.max(longest, run) }
  return { evaluated, flagged, fraction: evaluated ? flagged / evaluated : null, longestRun: longest }
}
