import type { Segment } from './comparison.ts'
import { audienceConfig, dimensionLabels, populationLabels, populations, type Dimension, type Population } from './contracts.ts'
import { describeWindow } from './distribution.ts'
import { findCell, findComparison, targetMarkets, type AudienceAnalysis, type Cell } from './engine.ts'
export type InsightCategory = 'opportunity' | 'concentration' | 'diversity' | 'change' | 'data-limitation'
export interface Insight {
  id: string
  category: InsightCategory
  title: string
  metrics: { label: string; value: string }[]
  population: string
  dimension: string
  period: string
  explanation: string
  action: string
  limitations: string[]
  priority: number
  provenance: string
}
export const pct = (share: number) => (100 * share).toFixed(1) + '%'
export const pp = (points: number) => (points > 0 ? '+' : points < 0 ? '\u2212' : '') + Math.abs(points).toFixed(1) + ' pp'
const lower = (p: Population) => populationLabels[p].toLowerCase()
const noun = (p: Population) => ({ followers: 'follower', reached: 'reached-account', engaged: 'engaged-account' })[p]
const list = (items: string[]) => items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1)
const basisNote = (cell: Cell) => cell.summary?.basis === 'complete' ? 'Shares use all reported ' + lower(cell.population) + '.'
  : 'Shares use the reported categories only; the provider did not supply a complete breakdown.'
/** Aggregate observation only: never a statement about individuals, cause, quality or authenticity. */
const aggregateLimit = 'Describes aggregate composition; it does not show that individuals in a segment are more likely to follow, engage or buy.'
function eligible(s: Segment, dimension: Dimension, unit: string) {
  return s.kind === 'known' && s.difference !== null && s.comparison !== null && s.comparison >= audienceConfig.insightMinShare &&
    (unit !== 'count' || (s.comparisonValue ?? 0) >= audienceConfig.insightMinCount) &&
    // Age-band opportunities exclude minors; gender alone never drives content recommendations.
    !(dimension === 'age' && s.id === 'age:13-17') && dimension !== 'gender'
}
/** Deterministic, prioritized insights derived only from the calculated evidence. */
export function audienceInsights(analysis: AudienceAnalysis, options: { targets?: readonly string[] } = {}): Insight[] {
  if (!analysis.account) return []
  const provenance = analysis.provenance === 'simulated' ? 'Simulated example data' : 'Measured provider data'
  const out: Insight[] = []
  const add = (insight: Omit<Insight, 'provenance'>) => out.push({ ...insight, provenance })
  const cell = (p: Population, d: Dimension) => findCell(analysis, p, d)!
  const available = (p: Population, d: Dimension) => cell(p, d).state === 'available'
  if (analysis.rejected.length) add({ id: 'data-rejected', category: 'data-limitation', priority: 5, title: 'Some audience records were excluded',
    metrics: [{ label: 'Excluded datasets', value: String(analysis.rejected.length) }], population: 'All', dimension: 'All', period: 'Not applicable',
    explanation: 'Excluded before analysis: ' + list([...new Set(analysis.rejected.map(r => r.reason))]) + '.',
    action: 'Check the source export before relying on the affected breakdowns.', limitations: ['Excluded records are never mixed into the remaining results.'] })
  const invalid = analysis.cells.filter(c => c.state === 'invalid data')
  if (invalid.length) add({ id: 'data-invalid', category: 'data-limitation', priority: 6, title: 'Some breakdowns failed validation',
    metrics: invalid.map(c => ({ label: populationLabels[c.population] + ' \u00b7 ' + c.breakdown.map(d => dimensionLabels[d]).join(' \u00d7 '), value: c.reason ?? 'invalid' })),
    population: list([...new Set(invalid.map(c => populationLabels[c.population]))]), dimension: list([...new Set(invalid.map(c => c.breakdown.join(' \u00d7 ')))]),
    period: 'Not applicable', explanation: 'These breakdowns are shown as invalid instead of being partially calculated.',
    action: 'Review the source values for duplicates, conflicting totals or malformed categories.', limitations: ['Other breakdowns are unaffected.'] })
  // Representation opportunities: the strongest eligible segment per comparison and dimension.
  const opportunities: { insight: Omit<Insight, 'provenance'>; size: number; key: string }[] = []
  for (const [x, y] of [['followers', 'reached'], ['followers', 'engaged'], ['reached', 'engaged']] as const) for (const d of ['country', 'age', 'city'] as const) {
    const cmp = findComparison(analysis, x, y, d)?.result
    if (cmp?.state !== 'available') continue
    const unit = cell(y, d).current!.meta!.unit
    const best = cmp.segments.find(s => eligible(s, d, unit) && s.difference! >= audienceConfig.opportunityMinDifference)
    if (!best) continue
    const subject = d === 'age' ? 'The ' + best.label + ' age group' : best.label
    const content = d === 'age' ? 'topics relevant to the ' + best.label + ' age group' : 'content made for audiences in ' + best.label
    const ratio = best.ratio !== null ? best.ratio.toFixed(2) + '\u00d7' : best.ratioStatus === 'zero baseline' ? 'Not defined (zero baseline)' : 'Not shown (small baseline)'
    opportunities.push({ size: best.difference!, key: d + ':' + best.id, insight: {
      id: 'representation-' + x + '-' + y + '-' + best.id, category: 'opportunity', priority: y === 'reached' && x === 'followers' ? 10 : 12,
      title: subject + ' is a larger share of ' + lower(y) + ' than of ' + lower(x),
      metrics: [{ label: populationLabels[x], value: pct(best.baseline!) }, { label: populationLabels[y], value: pct(best.comparison!) },
        { label: 'Difference', value: pp(best.difference!) }, { label: 'Representation ratio', value: ratio }],
      population: populationLabels[x] + ' vs ' + populationLabels[y], dimension: dimensionLabels[d],
      period: populationLabels[x] + ': ' + describeWindow(cell(x, d).current!.meta) + '; ' + populationLabels[y] + ': ' + describeWindow(cell(y, d).current!.meta),
      explanation: subject + ' represents ' + pct(best.comparison!) + ' of ' + lower(y) + ' and ' + pct(best.baseline!) + ' of ' + lower(x) + ' (' + pp(best.difference!) + '). ' +
        (cmp.basis === 'complete' ? 'Both distributions are complete.' : 'This is a limited comparison of full-population shares.'),
      action: 'Consider testing more ' + content + ' and review whether the pattern persists in the next comparable period.',
      limitations: [aggregateLimit, populationLabels[x] + ' and ' + lower(y) + ' are different, overlapping populations. Timing: ' + cmp.timing + '.'],
    } })
  }
  opportunities.sort((a, b) => b.size - a.size || (a.insight.id < b.insight.id ? -1 : 1)).slice(0, 2).forEach(o => add(o.insight))
  const covered = new Set(opportunities.slice(0, 2).map(o => o.key))
  for (const t of targetMarkets(analysis, options.targets ?? []).filter(t => t.valid).slice(0, 2)) {
    if (covered.has('country:' + t.id)) continue
    const seg = t.reachedVsFollowers
    const shown = t.populations.filter(r => r.reportedShare !== null)
    const describe = (r: typeof shown[number]) => populationLabels[r.population] + ' ' + pct(r.populationShare ?? r.reportedShare!) + (r.populationShare === null ? ' of reported categories' : '')
    const missing = t.populations.filter(r => r.state === 'available' && r.reportedShare === null).map(r => lower(r.population))
    add({ id: 'target-' + t.id, category: 'opportunity', priority: 15, title: 'Target market: ' + t.label,
      metrics: [...shown.map(r => ({ label: populationLabels[r.population], value: pct(r.populationShare ?? r.reportedShare!) })),
        ...(seg?.difference != null ? [{ label: 'Reached vs followers', value: pp(seg.difference) }] : [])],
      population: 'Followers, reached and engaged accounts', dimension: 'Country', period: describeWindow(cell('followers', 'country').current?.meta ?? null),
      explanation: (shown.length ? t.label + ': ' + list(shown.map(describe)) + '. ' : t.label + ' has no reported share in the available country breakdowns. ') +
        (missing.length ? 'It is not among the reported ' + list(missing) + ' categories, which does not mean zero. ' : '') +
        (seg?.difference != null ? (seg.difference >= 0 ? 'It is a larger share of reached accounts than of followers.' : 'It is a smaller share of reached accounts than of followers.') : 'A followers-to-reached comparison is unavailable.'),
      action: seg?.difference != null && seg.difference < 0
        ? 'If this market matters to you, consider testing content made for it and compare the next period.'
        : 'Keep market-specific experiments small and compare comparable periods before changing your plan.',
      limitations: ['A target market is your own choice; this view does not estimate demand, brand fit or campaign return.', aggregateLimit] })
  }
  for (const c of analysis.cells) {
    const h = c.history
    if (c.breakdown.length !== 1 || h.state !== 'available') continue
    const top = h.segments.find(s => s.kind === 'known' && s.difference !== null && Math.abs(s.difference) >= audienceConfig.historyMinDifference)
    if (!top) continue
    add({ id: 'change-' + c.key, category: 'change', priority: 20,
      title: populationLabels[c.population] + ': ' + dimensionLabels[c.breakdown[0]].toLowerCase() + ' composition changed between comparable ' + (c.current!.meta!.kind === 'snapshot' ? 'snapshots' : 'windows'),
      metrics: [{ label: top.label, value: pct(top.baseline!) + ' \u2192 ' + pct(top.comparison!) }, { label: 'Change', value: pp(top.difference!) },
        ...(h.distances ? [{ label: 'Total variation distance', value: h.distances.totalVariation.toFixed(3) }] : [])],
      population: populationLabels[c.population], dimension: dimensionLabels[c.breakdown[0]], period: h.timing ?? describeWindow(c.current!.meta),
      explanation: top.label + ' moved from ' + pct(top.baseline!) + ' to ' + pct(top.comparison!) + ' of ' + lower(c.population) + ' (' + pp(top.difference!) + ').',
      action: 'Review what changed in your content and distribution between the two dates before acting on the shift.',
      limitations: ['Aggregate shares changed; this does not mean individual accounts changed their characteristics.', 'Provider demographic counts may be estimated.'] })
  }
  const geo = populations.filter(p => available(p, 'country') && cell(p, 'country').summary!.known.count > 0).map(p => {
    const s = cell(p, 'country').summary!
    const lead = s.shares.find(x => x.kind === 'known')!
    const exact = s.known.topPopulation[1]
    return { p, s, lead, share: exact ?? s.known.top[1]!, exact: exact !== null }
  })
  const shareText = (g: typeof geo[number]) => pct(g.share) + (g.exact ? ' of ' + lower(g.p) : ' of reported ' + noun(g.p) + ' country records')
  const concentrated = geo.filter(g => g.share >= audienceConfig.concentrationNotable)
  const spread = geo.filter(g => g.share < 0.4 && (g.s.known.shannonDiversity ?? 0) >= audienceConfig.spreadMinEffective)
  if (concentrated.length) {
    const leaders = [...new Set(concentrated.map(g => g.lead.label))]
    add({ id: 'geography-concentration', category: 'concentration', priority: 30,
      title: leaders.length === 1 ? 'Your reported audience is concentrated in ' + leaders[0] : 'Leading markets differ: ' + list(concentrated.map(g => g.lead.label + ' for ' + lower(g.p))),
      metrics: concentrated.map(g => ({ label: populationLabels[g.p] + ' \u00b7 ' + g.lead.label, value: pct(g.share) })),
      population: list(concentrated.map(g => populationLabels[g.p])), dimension: 'Country', period: list(concentrated.map(g => populationLabels[g.p] + ': ' + describeWindow(cell(g.p, 'country').current!.meta))),
      explanation: list(concentrated.map(g => g.lead.label + ' accounts for ' + shareText(g))) + (leaders.length === 1 ? '. Results depend heavily on this market.' : '. Each population depends heavily on its leading market.'),
      action: 'Content made for ' + list(leaders) + ' serves most of this audience. If you want to grow in other markets, test market-specific content and compare later periods.',
      limitations: ['Concentration is descriptive: a focused local audience and a broad audience can both be commercially valuable.', 'Country does not indicate income, nationality or any individual characteristic.'] })
  } else if (spread.length) add({ id: 'geography-spread', category: 'diversity', priority: 35, title: 'Your reported audience spans several markets',
    metrics: spread.map(g => ({ label: populationLabels[g.p] + ' \u00b7 effective countries', value: g.s.known.shannonDiversity!.toFixed(1) })),
    population: list(spread.map(g => populationLabels[g.p])), dimension: 'Country', period: describeWindow(cell(spread[0].p, 'country').current!.meta),
    explanation: list(spread.map(g => g.lead.label + ' leads with ' + shareText(g))) + '; the Shannon effective number of countries is at least ' + audienceConfig.spreadMinEffective + '.',
    action: 'Check which markets your current content serves best before narrowing or widening your focus.',
    limitations: ['Diversity is not a quality score.', 'Effective counts use reported categories with a known country.'] })
  const gender = populations.filter(p => available(p, 'gender') && cell(p, 'gender').summary!.unknownShare >= audienceConfig.dominantUnknownShare)
  if (gender.length) add({ id: 'gender-unspecified', category: 'data-limitation', priority: 40, title: 'Gender interpretation is limited',
    metrics: gender.map(p => ({ label: populationLabels[p] + ' unspecified', value: pct(cell(p, 'gender').summary!.unknownShare) })),
    population: list(gender.map(p => populationLabels[p])), dimension: 'Gender', period: describeWindow(cell(gender[0], 'gender').current!.meta),
    explanation: list(gender.map(p => pct(cell(p, 'gender').summary!.unknownShare) + ' of reported ' + noun(p) + ' gender records')) + ' are unspecified. Known-gender shares describe only the remaining records.',
    action: 'Avoid content or partnership decisions that depend on gender composition for this population.',
    limitations: ['Unspecified records are kept as their own category and never redistributed.'] })
  const blocked = analysis.comparisons.filter(c => c.result.state === 'incompatible comparison' && (c.breakdown[0] === 'country' || c.breakdown[0] === 'age') && c.breakdown.length === 1)
  if (blocked.length) {
    const first = blocked[0]
    const leads = [first.baseline, first.comparison].map(p => {
      const lead = cell(p, first.breakdown[0]).summary?.shares.find(s => s.kind === 'known')
      return lead ? lead.label + ' leads reported ' + noun(p) + ' ' + dimensionLabels[first.breakdown[0]].toLowerCase() + ' records' : null
    }).filter((x): x is string => x !== null)
    add({ id: 'comparison-incompatible', category: 'data-limitation', priority: 50,
      title: populationLabels[first.baseline] + ' and ' + lower(first.comparison) + ' cannot be compared yet',
      metrics: blocked.map(c => ({ label: populationLabels[c.baseline] + ' vs ' + lower(c.comparison) + ' \u00b7 ' + dimensionLabels[c.breakdown[0]], value: 'Unavailable' })),
      population: list([...new Set(blocked.flatMap(c => [populationLabels[c.baseline], populationLabels[c.comparison]]))]), dimension: list([...new Set(blocked.map(c => dimensionLabels[c.breakdown[0]]))]),
      period: 'Reason: ' + first.result.reason, explanation: (leads.length ? list(leads) + '. ' : '') + 'The shares are not compared because ' + first.result.reason + '.',
      action: 'Collect follower and reached demographics with dated reporting windows, with the follower snapshot inside the reached window.',
      limitations: ['Comparing distributions from unknown or different periods could suggest differences that come only from timing.'] })
  }
  const missing = populations.map(p => ({ p, cells: (['country', 'city', 'age', 'gender'] as const).map(d => cell(p, d)).filter(c => c.state !== 'available' && c.state !== 'invalid data') })).filter(m => m.cells.length)
  if (missing.length) {
    const withheld = missing.some(m => m.cells.some(c => c.state === 'provider withheld'))
    add({ id: 'breakdowns-unavailable', category: 'data-limitation', priority: 55, title: 'Some demographic breakdowns are unavailable',
      metrics: missing.map(m => ({ label: populationLabels[m.p], value: m.cells.length === 4 ? 'All breakdowns unavailable' : list(m.cells.map(c => dimensionLabels[c.breakdown[0]].toLowerCase())) + ' unavailable' })),
      population: list(missing.map(m => populationLabels[m.p])), dimension: 'Various', period: 'Not applicable',
      explanation: list(missing.map(m => populationLabels[m.p] + ': ' + (m.cells.length === 4 && new Set(m.cells.map(c => c.state)).size === 1 ? 'all breakdowns ' + m.cells[0].state : list(m.cells.map(c => dimensionLabels[c.breakdown[0]].toLowerCase() + ' ' + c.state))))) + '. No values are estimated for missing breakdowns.',
      action: withheld ? 'Meta does not return some demographics below activity thresholds (engaged-audience demographics need at least 100 engagements in the timeframe). Collect again after more activity.' : 'Collect these breakdowns in the next authorized provider sync.',
      limitations: ['Unavailable, withheld and zero are different states and are shown separately.'] })
  }
  return out.sort((a, b) => a.priority - b.priority || (a.id < b.id ? -1 : 1)).slice(0, audienceConfig.maxInsights).map((insight, i) => ({ ...insight, priority: i + 1 }))
}
