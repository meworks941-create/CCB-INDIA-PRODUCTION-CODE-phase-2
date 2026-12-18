// Pure distribution statistics. Every function is O(n) in the number of categories except
// topShare, which sorts (O(n log n)). Invalid inputs return null instead of a misleading number.
const epsilon = 1e-9
const valid = (values: readonly number[]) => values.length > 0 && values.every(v => Number.isFinite(v) && v >= 0)
export const total = (values: readonly number[]) => values.reduce((sum, v) => sum + v, 0)
/** p_i = x_i / N. Null when empty, invalid or N = 0. */
export function proportions(values: readonly number[]): number[] | null {
  if (!valid(values)) return null
  const n = total(values)
  return n > 0 ? values.map(v => v / n) : null
}
function isDistribution(p: readonly number[]) {
  return valid(p) && Math.abs(total(p) - 1) <= 1e-6
}
/** Sum of the k largest shares. Ties do not affect the sum, so the result is order independent. */
export function topShare(p: readonly number[], k: number): number | null {
  if (!isDistribution(p) || !Number.isInteger(k) || k < 1) return null
  return total([...p].sort((a, b) => b - a).slice(0, k))
}
/** Herfindahl–Hirschman index in 0–1 form: sum of squared shares. */
export function hhi(p: readonly number[]): number | null {
  return isDistribution(p) ? total(p.map(x => x * x)) : null
}
/** Effective number of categories from HHI (inverse Simpson concentration). */
export function inverseHhi(p: readonly number[]): number | null {
  const h = hhi(p)
  return h && h > 0 ? 1 / h : null
}
/** Shannon entropy H = -sum p ln p in nats; zero-probability terms contribute zero. */
export function shannonEntropy(p: readonly number[]): number | null {
  if (!isDistribution(p)) return null
  const h = -total(p.map(x => x > 0 ? x * Math.log(x) : 0))
  return h < epsilon ? 0 : h
}
/** Shannon effective diversity exp(H) (Hill number of order 1). */
export function shannonDiversity(p: readonly number[]): number | null {
  const h = shannonEntropy(p)
  return h === null ? null : Math.exp(h)
}
/** H / ln K for a fixed category universe of size K. Undefined for K < 2. */
export function normalizedEntropy(p: readonly number[], universe: number): number | null {
  const h = shannonEntropy(p)
  if (h === null || !Number.isInteger(universe) || universe < 2 || p.length > universe) return null
  return h / Math.log(universe)
}
function pair(p: readonly number[], q: readonly number[]) {
  return p.length === q.length && isDistribution(p) && isDistribution(q)
}
/** Jensen–Shannon divergence and distance with base-2 logarithms, so both lie in [0, 1]. */
export function jensenShannon(p: readonly number[], q: readonly number[]): { divergence: number; distance: number } | null {
  if (!pair(p, q)) return null
  let divergence = 0
  for (let i = 0; i < p.length; i++) {
    const m = (p[i] + q[i]) / 2
    if (p[i] > 0) divergence += 0.5 * p[i] * Math.log2(p[i] / m)
    if (q[i] > 0) divergence += 0.5 * q[i] * Math.log2(q[i] / m)
  }
  divergence = Math.min(1, Math.max(0, divergence))
  return { divergence: divergence < epsilon ? 0 : divergence, distance: divergence < epsilon ? 0 : Math.sqrt(divergence) }
}
/** Total variation distance: half the L1 distance between two distributions, in [0, 1]. */
export function totalVariation(p: readonly number[], q: readonly number[]): number | null {
  if (!pair(p, q)) return null
  const tv = Math.min(1, 0.5 * total(p.map((x, i) => Math.abs(x - q[i]))))
  return tv < epsilon ? 0 : tv
}
export type RatioStatus = 'available' | 'zero baseline' | 'small baseline'
/** Percentage-point difference 100 × (q − p) and representation ratio q / p under the stability policy. */
export function representation(p: number, q: number, policy: { minShare: number; minCount: number; baselineCount?: number | null }) {
  if (![p, q].every(v => Number.isFinite(v) && v >= 0 && v <= 1 + epsilon)) return null
  const difference = 100 * (q - p)
  const status: RatioStatus = p === 0 ? 'zero baseline'
    : p < policy.minShare || (policy.baselineCount != null && policy.baselineCount < policy.minCount) ? 'small baseline' : 'available'
  return { difference, ratio: status === 'available' ? q / p : null, ratioStatus: status }
}
/** Coverage R / T and residual T − R for mutually exclusive categories with a compatible known total. */
export function coverage(reported: number, populationTotal: number | null, tolerance: number) {
  if (populationTotal === null || !Number.isFinite(populationTotal) || populationTotal <= 0 || !Number.isFinite(reported) || reported < 0)
    return { state: 'unavailable' as const, coverage: null, residual: null }
  if (reported > populationTotal + tolerance) return { state: 'inconsistent' as const, coverage: null, residual: null }
  const residual = Math.max(0, populationTotal - reported)
  return { state: 'available' as const, coverage: Math.min(1, reported / populationTotal), residual }
}
