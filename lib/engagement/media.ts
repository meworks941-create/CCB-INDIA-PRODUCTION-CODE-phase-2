import { components, engagementConfig, formatLabels, isoDay, localDay, rateDefinitions, scopeLabels, type Basis, type MediaFormat, type MetricValue, type PaidScope, type RateDefinition, type State, type Zone } from './contracts.ts'
import type { MediaRecord } from './normalization.ts'
import { aggregateRates, change, concentration, midrankPercentile, quantile, rate, robust, total, type Change, type Concentration, type RateAggregate, type Robust } from './statistics.ts'
export interface MediaItem {
  id: string
  title: string | null
  format: MediaFormat
  published: number | null
  collected: number
  ageHours: number | null
  paidScope: PaidScope
  interactions: number | null
  interactionsBasis: 'provider total' | 'derived total' | null
  denominator: number | null
  rate: number | null
  saves1000: number | null
  shares1000: number | null
  savesStatus: 'available' | 'unsupported' | 'unavailable'
  eligible: boolean
  reason: string | null
}
const describeMissing = (v: MetricValue, label: string, format: MediaFormat) =>
  v === 'unsupported' ? label + ' is unsupported for ' + formatLabels[format].toLowerCase() : v === 'withheld' ? label + ' was withheld by the provider' : label + ' was not collected'
function interactionsOf(r: MediaRecord, semantics: 'exhaustive' | 'partial') {
  const t = r.metrics.totalInteractions
  if (typeof t === 'number') return { value: t, basis: 'provider total' as const, reason: null }
  const closed = components.every(c => typeof r.metrics[c] === 'number' || r.metrics[c] === 'unsupported')
  if (semantics === 'exhaustive' && closed && components.some(c => typeof r.metrics[c] === 'number'))
    return { value: total(components.map(c => typeof r.metrics[c] === 'number' ? r.metrics[c] as number : 0)), basis: 'derived total' as const, reason: null }
  return { value: null, basis: null, reason: components.some(c => typeof r.metrics[c] === 'number') ? 'only a classified subtotal of interactions is available'
    : describeMissing(t, 'Total interactions', r.format) }
}
function denominatorOf(r: MediaRecord, definition: RateDefinition): { value: number | null; reason: string | null } {
  if (definition === 'followers') {
    if (r.followers === null) return { value: null, reason: 'no follower count was recorded with this observation' }
    if (r.followersBasis !== 'at-observation') return { value: null, reason: 'the follower count is a current snapshot, not a count at observation' }
    return r.followers > 0 ? { value: r.followers, reason: null } : { value: null, reason: 'follower count is zero' }
  }
  const v = r.metrics[definition], label = definition === 'reach' ? 'Reach' : 'Views'
  if (typeof v !== 'number') return { value: null, reason: describeMissing(v, label, r.format) }
  return v > 0 ? { value: v, reason: null } : { value: null, reason: label + ' is zero, so the rate is undefined' }
}
/** Per-item eligibility for one rate definition. Built once per analysis and reused by every cohort. */
export function mediaItems(records: readonly MediaRecord[], definition: RateDefinition, semantics: 'exhaustive' | 'partial'): MediaItem[] {
  return records.map((r): MediaItem => {
    const i = interactionsOf(r, semantics), d = denominatorOf(r, definition)
    const reach = typeof r.metrics.reach === 'number' ? r.metrics.reach : null
    const per = (v: MetricValue) => typeof v === 'number' ? rate(v, reach, 1000) : null
    const reason = i.reason ?? d.reason
    return { id: r.mediaId, title: r.title, format: r.format, published: r.published, collected: r.collected, ageHours: r.actualAgeHours, paidScope: r.paidScope,
      interactions: i.value, interactionsBasis: i.basis, denominator: d.value, rate: reason ? null : rate(i.value, d.value), saves1000: per(r.metrics.saves), shares1000: per(r.metrics.shares),
      savesStatus: r.metrics.saves === 'unsupported' ? 'unsupported' : typeof r.metrics.saves === 'number' ? 'available' : 'unavailable', eligible: !reason, reason }
  }).sort((a, b) => (a.published ?? 0) - (b.published ?? 0) || (a.id < b.id ? -1 : 1))
}
export type Tier = 'descriptive' | 'provisional' | 'distribution'
export const tierOf = (n: number): Tier => n <= engagementConfig.descriptiveMax ? 'descriptive' : n <= engagementConfig.provisionalMax ? 'provisional' : 'distribution'
export const tierLabels: Record<Tier, string> = { descriptive: 'Descriptive observations only', provisional: 'Provisional descriptive baseline', distribution: 'Descriptive distribution' }
export interface FormatSummary {
  format: MediaFormat
  items: number
  count: number
  median: number | null
  weighted: number | null
  mad: number | null
  iqr: number | null
  saveMedian: number | null
  shareMedian: number | null
  savesUnsupported: boolean
  ageSpreadHours: number | null
  limited: boolean
}
export interface Cohort {
  state: State
  reason: string | null
  basis: Basis
  definition: RateDefinition
  label: string
  scope: PaidScope
  items: MediaItem[]
  eligible: MediaItem[]
  excluded: { reason: string; count: number }[]
  coverage: number | null
  tier: Tier
  aggregate: RateAggregate
  stats: Robust
  concentration: Concentration | null
  dependency: { top: MediaItem; share: number | null; medianInteractions: number | null; weightedWithout: number | null; remaining: number } | null
  ages: { min: number | null; max: number | null; spread: number | null; compatible: boolean }
  formats: FormatSummary[]
  saveMedian: number | null
  shareMedian: number | null
}
const median = (v: (number | null)[]) => quantile(v.filter((x): x is number => x !== null), 0.5)
function ageRange(items: readonly MediaItem[], basis: Basis) {
  const ages = items.map(i => i.ageHours).filter((x): x is number => x !== null)
  const min = ages.length ? Math.min(...ages) : null, max = ages.length ? Math.max(...ages) : null
  const spread = min !== null && max !== null ? max - min : null
  return { min, max, spread, compatible: basis !== 'lifetime' || spread !== null && spread <= engagementConfig.equalAgeToleranceHours }
}
/** Content published in [start, end) in the reporting zone, restricted to one paid scope. */
export function cohort(pool: readonly MediaItem[], o: { basis: Basis; definition: RateDefinition; start: number; end: number; zone: Zone; scope: PaidScope }): Cohort {
  const inWindow = pool.filter(i => i.published !== null && localDay(i.published, o.zone) >= o.start && localDay(i.published, o.zone) < o.end)
  const items = inWindow.map(i => i.paidScope === o.scope ? i : { ...i, eligible: false, rate: null, reason: 'different paid or organic scope (' + scopeLabels[i.paidScope].toLowerCase() + ')' })
  const eligible = items.filter(i => i.eligible)
  const reasons = new Map<string, number>()
  for (const i of items) if (!i.eligible) reasons.set(i.reason!, (reasons.get(i.reason!) ?? 0) + 1)
  const aggregate = aggregateRates(eligible.map(i => ({ numerator: i.interactions!, denominator: i.denominator! })))
  const conc = concentration(eligible.map(i => i.interactions!))
  const ranked = [...eligible].sort((a, b) => b.interactions! - a.interactions! || (a.id < b.id ? -1 : 1))
  const others = ranked.slice(1)
  const dependency = conc && ranked.length ? { top: ranked[0], share: conc.top1, medianInteractions: quantile(eligible.map(i => i.interactions!), 0.5),
    remaining: others.length, weightedWithout: others.length >= engagementConfig.viralMinRemaining ? aggregateRates(others.map(i => ({ numerator: i.interactions!, denominator: i.denominator! }))).weighted : null } : null
  const formats = [...new Set(items.map(i => i.format))].sort().map((format): FormatSummary => {
    const all = items.filter(i => i.format === format), ok = eligible.filter(i => i.format === format)
    const agg = aggregateRates(ok.map(i => ({ numerator: i.interactions!, denominator: i.denominator! }))), s = robust(agg.rates)
    return { format, items: all.length, count: ok.length, median: s.median, weighted: agg.weighted, mad: s.mad, iqr: s.iqr,
      saveMedian: median(ok.map(i => i.saves1000)), shareMedian: median(ok.map(i => i.shares1000)), savesUnsupported: all.some(i => i.savesStatus === 'unsupported'),
      ageSpreadHours: ageRange(ok, o.basis).spread, limited: ok.length < engagementConfig.formatMinPosts }
  })
  const state: State = !items.length ? 'not collected' : eligible.length ? 'available' : 'insufficient data'
  return { state, reason: state === 'not collected' ? 'no content was published in this period' : state === 'insufficient data' ? 'no published item has an eligible ' + rateDefinitions[o.definition].label.toLowerCase() : null,
    basis: o.basis, definition: o.definition, scope: o.scope, label: 'Content published ' + isoDay(o.start) + ' to ' + isoDay(o.end - 1),
    items, eligible, excluded: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count || (a.reason < b.reason ? -1 : 1)),
    coverage: items.length ? eligible.length / items.length : null, tier: tierOf(eligible.length), aggregate, stats: robust(aggregate.rates),
    concentration: conc, dependency, ages: ageRange(eligible, o.basis), formats,
    saveMedian: median(eligible.map(i => i.saves1000)), shareMedian: median(eligible.map(i => i.shares1000)) }
}
export interface CohortComparison {
  state: State
  reason: string | null
  median: Change | null
  mad: Change | null
  iqr: Change | null
  /** Share of current posts above the previous cohort median. */
  aboveBaseline: number | null
  saves: Change | null
  shares: Change | null
  unequalExposure: boolean
}
/** Current versus previous non-overlapping publication cohort, judged against the creator's own history only. */
export function compareCohorts(current: Cohort, previous: Cohort | null): CohortComparison {
  const none = (state: State, reason: string): CohortComparison => ({ state, reason, median: null, mad: null, iqr: null, aboveBaseline: null, saves: null, shares: null, unequalExposure: false })
  if (!previous) return none('unsupported', 'a previous 60-day cohort lies outside the rolling 60-day retention window')
  const min = engagementConfig.comparisonMinPosts
  if (current.eligible.length < min || previous.eligible.length < min)
    return none('insufficient data', 'each period needs at least ' + min + ' eligible posts (current ' + current.eligible.length + ', previous ' + previous.eligible.length + ')')
  const base = previous.stats.median!
  return { state: 'available', reason: null, median: change(previous.stats.median, current.stats.median, 'rate'), mad: change(previous.stats.mad, current.stats.mad, 'rate'),
    iqr: change(previous.stats.iqr, current.stats.iqr, 'rate'), aboveBaseline: current.aggregate.rates.filter(r => r > base).length / current.aggregate.rates.length,
    saves: change(previous.saveMedian, current.saveMedian, 'count'), shares: change(previous.shareMedian, current.shareMedian, 'count'), unequalExposure: current.basis === 'lifetime' }
}
export interface Percentile { state: State; reason: string | null; item: MediaItem | null; baseline: number; percentile: number | null }
/**
 * Personal historical percentile of one item. The baseline excludes the item itself and uses only eligible items
 * published earlier whose observation existed by the time the item was observed, so later data cannot leak in.
 * Cost O(n log n) for one item.
 */
export function personalPercentile(pool: readonly MediaItem[], mediaId: string, scope: PaidScope): Percentile {
  const item = pool.find(i => i.id === mediaId) ?? null
  if (!item || !item.eligible || item.published === null) return { state: 'insufficient data', reason: item ? item.reason ?? 'publication time not recorded' : 'item not found', item, baseline: 0, percentile: null }
  if (item.paidScope !== scope) return { state: 'incompatible comparison', reason: 'the item uses a different paid or organic scope', item, baseline: 0, percentile: null }
  const baseline = pool.filter(i => i.eligible && i.id !== item.id && i.paidScope === scope && i.published !== null && i.published < item.published! && i.collected <= item.collected)
    .map(i => i.rate!).sort((a, b) => a - b)
  if (baseline.length < engagementConfig.percentileMinBaseline)
    return { state: 'insufficient data', reason: 'needs at least ' + engagementConfig.percentileMinBaseline + ' earlier eligible posts (found ' + baseline.length + ')', item, baseline: baseline.length, percentile: null }
  return { state: 'available', reason: null, item, baseline: baseline.length, percentile: midrankPercentile(baseline, item.rate!) }
}
