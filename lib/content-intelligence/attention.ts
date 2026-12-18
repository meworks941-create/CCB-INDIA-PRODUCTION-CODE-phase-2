import { attentionFormats, contentConfig, objectives, type ObjectiveId } from './contracts.ts'
import type { Item } from './performance.ts'
import { median, pareto, quantile, spearman, type ParetoResult } from './statistics.ts'
export type ContrastKind = 'discovery-over-attention' | 'attention-over-discovery' | 'sharing-beyond-reach' | 'attention-without-interaction'
export const contrastLabels: Record<ContrastKind, string> = {
  'discovery-over-attention': 'High discovery, relatively weak attention',
  'attention-over-discovery': 'Lower discovery, stronger attention',
  'sharing-beyond-reach': 'Strong sharing despite limited reach',
  'attention-without-interaction': 'Strong attention, limited observable interaction',
}
const rules: { kind: ContrastKind; high: ObjectiveId; low: ObjectiveId }[] = [
  { kind: 'discovery-over-attention', high: 'views', low: 'watchRatio' },
  { kind: 'attention-over-discovery', high: 'watchRatio', low: 'views' },
  { kind: 'sharing-beyond-reach', high: 'shares', low: 'reach' },
  { kind: 'attention-without-interaction', high: 'watchRatio', low: 'engagement' },
]
/**
 * Reel attention summary and contrasting outcomes. A contrast needs the item at or above the upper quartile on one
 * objective and at or below the lower quartile on another, using the other Reels only (leave-one-out). O(n² log n) for
 * n Reels, bounded by the cohort. Below the minimum cohort, only descriptive medians are returned.
 */
export function attention(items: readonly Item[]) {
  const reels = items.filter(i => attentionFormats.includes(i.format) && i.observed)
  const has = (k: ObjectiveId) => reels.filter(r => r.values[k] !== null)
  const medians = Object.fromEntries((['avgWatchTime', 'watchRatio', 'skipRate', 'views', 'reach', 'shares', 'saves'] as const).map(k => [k, median(reels.map(r => r.values[k]))])) as Record<string, number | null>
  const coverage = { reels: reels.length, avgWatchTime: has('avgWatchTime').length, watchRatio: has('watchRatio').length, skipRate: has('skipRate').length,
    duration: reels.filter(r => r.duration !== null).length }
  const contrasts: { id: string; kind: ContrastKind; high: number; low: number; highMedian: number; lowMedian: number }[] = []
  const enough = (k: ObjectiveId) => has(k).length >= contentConfig.attentionMinCohort
  for (const rule of rules) {
    if (!enough(rule.high) || !enough(rule.low)) continue
    for (const r of reels) {
      const h = r.values[rule.high], l = r.values[rule.low]
      if (h === null || l === null) continue
      const others = (k: ObjectiveId) => reels.filter(o => o.id !== r.id && o.values[k] !== null).map(o => o.values[k]!)
      const hs = others(rule.high), ls = others(rule.low)
      const q3 = quantile(hs, 0.75), q1 = quantile(ls, 0.25)
      // Quartile position plus a 25% relative gap from the other Reels' medians on both sides, so ordinary spread is not labeled.
      const mh = median(hs), ml = median(ls)
      if (q3 !== null && q1 !== null && mh !== null && ml !== null && h >= q3 && l <= q1 && h >= 1.25 * mh && l <= 0.8 * ml)
        contrasts.push({ id: r.id, kind: rule.kind, high: h, low: l, highMedian: mh, lowMedian: ml })
    }
  }
  contrasts.sort((a, b) => a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.id < b.id ? -1 : 1)
  return { reels: reels.length, medians, coverage, contrasts, descriptiveOnly: !enough('watchRatio') && !enough('skipRate') }
}
/** Duration associations on Reels with a recorded duration. Watch-time ratio has duration in its denominator, so that pair is mathematically coupled. */
export function durationCorrelations(items: readonly Item[]) {
  const reels = items.filter(i => attentionFormats.includes(i.format) && i.duration !== null)
  return (['watchRatio', 'skipRate', 'views', 'shares'] as const).map(k => {
    const pairs = reels.filter(r => r.values[k] !== null)
    const r = spearman(pairs.map(p => p.duration!), pairs.map(p => p.values[k]!))
    return { objective: k, n: pairs.length, rho: r, interpretable: r !== null && pairs.length >= contentConfig.correlationMinPairs, coupled: k === 'watchRatio' }
  })
}
/** Pareto frontier for two or more objectives within one format. Bounded by `maxParetoItems`. */
export function frontier(items: readonly Item[], chosen: readonly ObjectiveId[]): ParetoResult & { state: 'available' | 'unsupported' | 'insufficient data'; reason: string | null } {
  if (items.length > contentConfig.maxParetoItems) return { frontier: [], dominated: [], excluded: [], state: 'unsupported', reason: 'cohort exceeds ' + contentConfig.maxParetoItems + ' items' }
  const result = pareto(items.map(i => ({ id: i.id, values: chosen.map(k => i.values[k]) })), chosen.map(k => objectives[k].direction))
  const eligible = items.length - result.excluded.length
  return { ...result, excluded: result.excluded.map(e => ({ id: e.id, reason: items.find(i => i.id === e.id)!.reasons[chosen.find(k => items.find(i => i.id === e.id)!.values[k] === null)!] ?? e.reason })),
    state: eligible >= 2 ? 'available' : 'insufficient data', reason: eligible >= 2 ? null : 'fewer than two items have every selected objective' }
}
