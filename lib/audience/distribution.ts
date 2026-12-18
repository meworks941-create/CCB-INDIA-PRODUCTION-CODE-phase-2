import { isoDay } from '../growth/contracts.ts'
import { audienceConfig, knownUniverse, type CategoryKind } from './contracts.ts'
import { sumTolerance, type Meta, type NormalizedDataset } from './normalization.ts'
import { coverage, hhi, inverseHhi, normalizedEntropy, proportions, shannonDiversity, shannonEntropy, total } from './statistics.ts'
export interface Share {
  id: string
  label: string
  kind: CategoryKind
  recognized: boolean
  /** Count, or provider percentage, exactly as reported. */
  value: number
  /** Share of the returned categories. Never a full-population share unless basis is complete. */
  reportedShare: number
  /** Share of the whole population, only when a compatible denominator is known. */
  populationShare: number | null
}
export type Basis = 'complete' | 'partial'
const ks = [1, 3, 5] as const
export type TopK = Record<typeof ks[number], number | null>
/**
 * Describes one valid distribution. Concentration and diversity use categories with a known value only:
 * provider Unknown and Other buckets are reported separately and never treated as one demographic group.
 */
export function summarize(d: NormalizedDataset) {
  if (d.state !== 'available' || !d.meta) return null
  const meta = d.meta
  const values = d.categories.map(c => c.value)
  const reportedTotal = total(values)
  const reported = proportions(values)!
  const percent = meta.unit === 'percentage'
  const basis: Basis = meta.completeness === 'exhaustive' && !meta.suppressed && !d.withheld.length ? 'complete' : 'partial'
  // Provider percentages keep their own denominator; they are never multiplied by an unrelated total.
  const cov = percent
    ? meta.percentBase === 'population' ? coverage(reportedTotal, 100, audienceConfig.percentRoundingPerCategory * values.length + 1e-9) : coverage(0, null, 0)
    : coverage(reportedTotal, meta.populationTotal, meta.populationTotal === null ? 0 : sumTolerance(meta.populationTotal))
  const denominator = percent && meta.percentBase === 'population' ? 100
    : !percent && meta.populationTotal !== null && meta.populationTotal > 0 ? Math.max(meta.populationTotal, reportedTotal)
    : basis === 'complete' ? reportedTotal : null
  const shares: Share[] = d.categories.map((c, i) => ({
    id: c.id, label: c.label, kind: c.kind, recognized: c.recognized, value: c.value, reportedShare: reported[i],
    populationShare: denominator ? c.value / denominator : null,
  })).sort((a, b) => b.value - a.value || (a.id < b.id ? -1 : 1))
  const known = shares.filter(s => s.kind === 'known')
  const knownShares = proportions(known.map(s => s.value))
  const prefix = (list: number[], k: number) => list.length ? total(list.slice(0, k)) : null
  const top = Object.fromEntries(ks.map(k => [k, knownShares ? prefix(knownShares, k) : null])) as TopK
  // Exact full-population concentration needs every larger category to be listed: true for complete
  // distributions, and for provider top-n truncation when k does not exceed the returned categories.
  const ordered = known.map(s => s.populationShare)
  const exactTop = ordered.every(s => s !== null) && (basis === 'complete' || meta.completeness === 'top-n' && !d.withheld.length)
  const topPopulation = Object.fromEntries(ks.map(k => [k, exactTop && (basis === 'complete' || k <= known.length) ? prefix(ordered as number[], k) : null])) as TopK
  const universe = meta.breakdown.length === 1 ? knownUniverse[meta.breakdown[0]] ?? null : null
  const fixedUniverse = basis === 'complete' && universe !== null && known.every(s => s.recognized)
  const kindShare = (kind: CategoryKind) => total(shares.filter(s => s.kind === kind).map(s => s.reportedShare))
  const residualShare = cov.state === 'available' ? percent ? cov.residual! / 100 : cov.residual! / meta.populationTotal! : null
  return {
    basis, unit: meta.unit, percentBase: meta.percentBase ?? null, shares, withheld: d.withheld,
    shareLabel: basis === 'complete' ? 'share of reported accounts' : 'share of reported categories',
    reportedTotal, populationTotal: meta.populationTotal, coverageState: cov.state, coverage: cov.coverage, residual: cov.residual, residualShare,
    unknownShare: kindShare('unknown'), otherShare: kindShare('other'),
    known: {
      count: known.length, top, topPopulation,
      hhi: knownShares ? hhi(knownShares) : null, effectiveHhi: knownShares ? inverseHhi(knownShares) : null,
      entropy: knownShares ? shannonEntropy(knownShares) : null, shannonDiversity: knownShares ? shannonDiversity(knownShares) : null,
      normalizedEntropy: knownShares && fixedUniverse ? normalizedEntropy(knownShares, universe!) : null, universe: fixedUniverse ? universe : null,
    },
  }
}
export type DistributionSummary = NonNullable<ReturnType<typeof summarize>>
/** Human-readable reporting window built only from stated metadata. */
export function describeWindow(meta: Meta | null): string {
  if (!meta) return 'Reporting window unavailable'
  const parts: string[] = []
  if (meta.kind === 'snapshot') parts.push('Follower snapshot')
  if (meta.timeframe !== 'unspecified') parts.push('Provider timeframe ' + meta.timeframe)
  if (meta.startDay !== null && meta.endDay !== null) parts.push(isoDay(meta.startDay) + ' to ' + isoDay(meta.endDay - 1))
  else if (meta.kind === 'period') parts.push('reporting dates not supplied')
  parts.push(meta.collectedDay !== null ? 'collected ' + isoDay(meta.collectedDay) : 'collection date not recorded')
  return parts.join(' \u00b7 ')
}
