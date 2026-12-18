import { comparisonPairs, findCell, findComparison, type AudienceAnalysis } from '../audience/engine.ts'
import { describeWindow } from '../audience/distribution.ts'
import { dimensionLabels, populationLabels, type Dimension as AudienceDimension, type State } from '../audience/contracts.ts'
import { qualityConfig, type Indicator, type IndicatorState } from './contracts.ts'
import { fmt, indicator } from './indicator.ts'
const fromC02 = (s: State): IndicatorState => s === 'available' ? 'available' : s === 'incompatible comparison' ? 'incompatible' : s === 'invalid data' ? 'invalid' : s === 'insufficient data' ? 'insufficient' : 'unavailable'
const limits = ['Demographic distribution similarity is not user-level overlap.', 'Country, age and gender differences are never used as an authenticity penalty.']
/**
 * Composition indicators reuse C02 comparisons and history unchanged. They are descriptive: a reached audience in a different
 * country from existing followers can be a growth opportunity, so differences are marked notable, never flagged.
 */
export function compositionIndicators(a: AudienceAnalysis | null, base: { account: string; provenance: string }, rejection: string | null): Indicator[] {
  const dims: AudienceDimension[] = ['country', 'age']
  if (!a || !a.account) return [indicator(base, { id: 'composition', dimension: 'composition', family: 'composition', kind: 'descriptive', metric: 'Audience composition', definition: 'C02 population comparisons',
    algorithm: 'C02 total variation and Jensen–Shannon distance', window: 'Not available', state: rejection ? 'invalid' : 'unavailable', interpretation: rejection ? 'Audience records were rejected: ' + rejection + '.' : 'No audience demographics were supplied.', action: 'Collect follower and reached-audience demographics with their reporting windows.' })]
  const out: Indicator[] = []
  for (const dim of dims) {
    for (const [x, y] of comparisonPairs) {
      const c = findComparison(a, x, y, dim)?.result
      if (!c) continue
      const d = c.distances, top = c.segments.find(s => s.kind === 'known' && s.difference !== null)
      const collected = [findCell(a, x, dim)?.current?.meta?.collectedAt, findCell(a, y, dim)?.current?.meta?.collectedAt].filter((v): v is string => !!v).sort().at(-1) ?? null
      const notable = !!d && d.totalVariation >= qualityConfig.compositionNotableTv
      out.push(indicator(base, { id: 'composition-' + x + '-' + y + '-' + dim, dimension: 'composition', family: 'composition-' + x + '-' + y + '-' + dim, kind: 'descriptive',
        metric: populationLabels[x] + ' vs ' + populationLabels[y].toLowerCase() + ' · ' + dimensionLabels[dim].toLowerCase(), definition: 'C02 aligned category shares; total variation and Jensen–Shannon distance describe the same difference',
        algorithm: 'C02 comparison (reused)', window: populationLabels[x] + ': ' + describeWindow(findCell(a, x, dim)?.current?.meta ?? null) + '; ' + populationLabels[y] + ': ' + describeWindow(findCell(a, y, dim)?.current?.meta ?? null),
        state: fromC02(c.state), notable, collectedAt: collected, sampleCount: c.segments.length,
        values: { totalVariation: d?.totalVariation ?? null, jsDistance: d?.jsDistance ?? null, topDifference: top?.difference ?? null },
        evidence: d ? [{ label: 'Total variation distance', value: fmt(d.totalVariation, 3) }, { label: 'Jensen–Shannon distance', value: fmt(d.jsDistance, 3) },
          ...(top ? [{ label: 'Largest difference', value: top.label + ' ' + (top.difference! > 0 ? '+' : '') + fmt(top.difference, 1) + ' pp' }] : [])] : top ? [{ label: 'Largest difference (limited comparison)', value: top.label + ' ' + fmt(top.difference, 1) + ' pp' }] : [],
        interpretation: c.state !== 'available' ? 'Comparison unavailable: ' + c.reason + '.' : notable ? populationLabels[y] + ' differ noticeably from ' + populationLabels[x].toLowerCase() + ' by ' + dimensionLabels[dim].toLowerCase() + (top ? ', led by ' + top.label + ' (' + (top.difference! > 0 ? '+' : '') + fmt(top.difference, 1) + ' pp)' : '') + '.'
          : 'The two compositions are broadly similar by ' + dimensionLabels[dim].toLowerCase() + '.',
        alternatives: notable ? ['Content reaching new markets or age groups', 'Reach from shares, Explore or promotion', 'Different reporting windows for the two populations'] : [],
        limitations: [...limits, ...(c.reason && c.state === 'available' ? [c.reason] : [])], action: notable ? 'Review which content reached the new audience; it may be a growth opportunity.' : c.state !== 'available' ? 'Collect both populations with dated, matching reporting windows.' : 'No action needed.' }))
    }
    for (const p of ['followers', 'reached'] as const) {
      const cell = findCell(a, p, dim)
      if (!cell || cell.state !== 'available') continue
      const h = cell.history, d = h.distances, overlap = !!h.reason && /overlap/.test(h.reason)
      const top = h.segments.find(s => s.kind === 'known' && s.difference !== null)
      out.push(indicator(base, { id: 'stability-' + p + '-' + dim, dimension: 'composition', family: 'stability-' + p + '-' + dim, kind: 'descriptive', metric: populationLabels[p] + ' composition over time · ' + dimensionLabels[dim].toLowerCase(),
        definition: 'C02 comparison of the current and latest earlier comparable snapshot', algorithm: 'C02 history (reused)', window: h.timing ?? describeWindow(cell.current?.meta ?? null), baseline: h.state === 'available' ? 'Earlier comparable snapshot' : null,
        state: h.state === 'available' ? 'available' : overlap ? 'incompatible' : h.state === 'insufficient data' ? 'insufficient' : fromC02(h.state), notable: !!d && d.totalVariation >= qualityConfig.compositionChangeTv,
        collectedAt: cell.current?.meta?.collectedAt ?? null, sampleCount: cell.observations, values: { totalVariation: d?.totalVariation ?? null, jsDistance: d?.jsDistance ?? null },
        evidence: d ? [{ label: 'Total variation distance', value: fmt(d.totalVariation, 3) }, ...(top ? [{ label: 'Largest change', value: top.label + ' ' + (top.difference! > 0 ? '+' : '') + fmt(top.difference, 1) + ' pp' }] : [])] : [{ label: 'Snapshots', value: String(cell.observations) }],
        interpretation: h.state === 'available' ? (d && d.totalVariation >= qualityConfig.compositionChangeTv ? 'The ' + populationLabels[p].toLowerCase() + ' composition changed between comparable periods' + (top ? ', most for ' + top.label : '') + '.' : 'The composition was similar between comparable periods.')
          : overlap ? 'Snapshots use overlapping windows, so they are dependent and are not compared as independent samples.' : 'Composition stability is unavailable: ' + (h.reason ?? 'only one snapshot exists') + '.',
        alternatives: d && d.totalVariation >= qualityConfig.compositionChangeTv ? ['New followers from different content or markets', p === 'reached' ? 'A change in who was reached, not follower turnover' : 'Changes in which followers were counted'] : [],
        limitations: ['Aggregate shares changed; this does not mean individual followers changed characteristics.', ...limits], action: h.state === 'available' ? 'Review recent content if the shift matters for your positioning.' : 'Keep collecting dated snapshots to compare composition over time.' }))
    }
  }
  return out
}
