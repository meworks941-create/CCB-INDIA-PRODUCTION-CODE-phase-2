import { mediaItems, type MediaItem as EngagementItem } from '../engagement/media.ts'
import type { MediaRecord } from '../engagement/normalization.ts'
import { attentionFormats, contentConfig, durationBands, formatLabels, localDay, objectiveIds, objectives, type Basis, type DurationBandId, type MediaFormat, type MetricValue, type ObjectiveId, type PaidScope, type Zone } from './contracts.ts'
import type { Meta, NormalizedContent, Obs } from './normalization.ts'
import { midrankPercentile, robust, uplift, watchRatio, type Robust } from './statistics.ts'
export interface Item {
  id: string
  title: string | null
  format: MediaFormat
  productType: string | null
  category: string | null
  tags: string[]
  hashtags: string[]
  permalink: string | null
  published: number | null
  duration: number | null
  band: DurationBandId | null
  /** The observation used for this basis, or null with a reason. */
  observed: boolean
  observationReason: string | null
  collected: number | null
  ageHours: number | null
  views: number | null
  reach: number | null
  interactions: number | null
  values: Record<ObjectiveId, number | null>
  reasons: Record<ObjectiveId, string | null>
  /** C03 engagement record for the same observation; format analysis reuses it. */
  engagement: EngagementItem | null
}
export const bandOf = (seconds: number | null): DurationBandId | null => seconds === null ? null : durationBands.find(b => seconds <= b.upper)!.id
const missing = (v: MetricValue | number, label: string, format: MediaFormat) => v === 'unsupported' ? label + ' is unsupported for ' + formatLabels[format].toLowerCase()
  : v === 'withheld' ? label + ' was withheld by the provider' : label + ' was not collected'
/** The snapshot answering the basis: the latest lifetime snapshot, or the fixed-age snapshot at exactly that age. */
function pick(list: readonly Obs[], basis: Basis, scope: PaidScope) {
  const s = list.filter(o => o.paidScope === scope)
  return basis === 'lifetime' ? s.filter(o => o.kind === 'lifetime').at(-1) ?? null : s.find(o => o.kind === 'fixed-age' && o.ageHours === basis) ?? null
}
const toRecord = (m: Meta, o: Obs): MediaRecord => ({ mediaId: m.mediaId, title: m.title, format: m.format, published: m.published, collected: o.collected,
  observation: o.kind === 'fixed-age' ? 'fixed-age' : 'lifetime', ageHours: o.ageHours, actualAgeHours: m.published === null ? null : (o.collected - m.published) / 3600000, paidScope: o.paidScope,
  metrics: { reach: o.counts.reach, views: o.counts.views, totalInteractions: o.counts.totalInteractions, likes: o.counts.likes, comments: o.counts.comments,
    shares: o.counts.shares, saves: o.counts.saves, replies: o.counts.replies, reposts: o.counts.reposts }, followers: null, followersBasis: null, provenance: o.provenance })
/** Builds one item per content record for a basis and scope. Engagement and action intensity come from C03 `mediaItems`. */
export function buildItems(n: NormalizedContent, basis: Basis, scope: PaidScope, semantics: 'exhaustive' | 'partial'): Item[] {
  const chosen = [...n.metas.values()].map(m => ({ m, o: pick(n.byMedia.get(m.mediaId) ?? [], basis, scope) }))
  const engaged = new Map(mediaItems(chosen.filter(c => c.o).map(c => toRecord(c.m, c.o!)), 'reach', semantics).map(i => [i.id, i]))
  return chosen.map(({ m, o }): Item => {
    const values = Object.fromEntries(objectiveIds.map(k => [k, null])) as Record<ObjectiveId, number | null>
    const reasons = Object.fromEntries(objectiveIds.map(k => [k, null])) as Record<ObjectiveId, string | null>
    const e = engaged.get(m.mediaId) ?? null
    const base = { id: m.mediaId, title: m.title, format: m.format, productType: m.productType, category: m.category, tags: m.tags, hashtags: m.hashtags, permalink: m.permalink,
      published: m.published, duration: m.duration, band: bandOf(m.duration), values, reasons, engagement: e }
    if (!o) {
      const other = (n.byMedia.get(m.mediaId) ?? []).some(x => x.paidScope !== scope && x.kind !== 'interval')
      const reason = other ? 'observed only with a different paid or organic scope' : 'no ' + (basis === 'lifetime' ? 'lifetime' : basis + '-hour fixed-age') + ' observation'
      for (const k of objectiveIds) reasons[k] = reason
      return { ...base, observed: false, observationReason: reason, collected: null, ageHours: null, views: null, reach: null, interactions: null }
    }
    const num = (v: MetricValue | number) => typeof v === 'number' ? v : null
    const set = (k: ObjectiveId, v: number | null, reason: string) => { values[k] = v; reasons[k] = v === null ? reason : null }
    set('reach', num(o.counts.reach), missing(o.counts.reach, 'Reach', m.format))
    set('views', num(o.counts.views), missing(o.counts.views, 'Views', m.format))
    const video = attentionFormats.includes(m.format), notVideo = 'attention metrics are not available for ' + formatLabels[m.format].toLowerCase()
    const avg = num(o.attention.avgWatchTime)
    set('avgWatchTime', avg, video ? missing(o.attention.avgWatchTime, 'Average watch time', m.format) : notVideo)
    const ratio = watchRatio(avg, m.duration)
    set('watchRatio', ratio === null ? null : 100 * ratio, !video ? notVideo : avg === null ? missing(o.attention.avgWatchTime, 'Average watch time', m.format) : m.durationIssue ?? 'duration not recorded')
    set('skipRate', num(o.attention.skipRate), video ? missing(o.attention.skipRate, 'Skip rate', m.format) : notVideo)
    set('engagement', e?.rate ?? null, e?.reason ?? 'engagement unavailable')
    const reach = num(o.counts.reach)
    const intensity = (v: number | null, raw: MetricValue, label: string) => v ?? (typeof raw !== 'number' ? missing(raw, label, m.format) : reach === null ? missing(o.counts.reach, 'Reach', m.format) : 'Reach is zero, so the rate is undefined')
    const shares = e?.shares1000 ?? null, saves = e?.saves1000 ?? null
    set('shares', shares, String(intensity(shares, o.counts.shares, 'Shares'))); set('saves', saves, String(intensity(saves, o.counts.saves, 'Saves')))
    return { ...base, observed: true, observationReason: null, collected: o.collected, ageHours: m.published === null ? null : (o.collected - m.published) / 3600000,
      views: num(o.counts.views), reach, interactions: e?.interactions ?? null }
  }).sort((a, b) => (a.published ?? 0) - (b.published ?? 0) || (a.id < b.id ? -1 : 1))
}
/** Content published in [start, end) in the reporting zone. Items without a publication time are excluded and listed. */
export function cohortOf(items: readonly Item[], start: number, end: number, zone: Zone) {
  const inside = items.filter(i => i.published !== null && localDay(i.published, zone) >= start && localDay(i.published, zone) < end)
  return { items: inside, undated: items.filter(i => i.published === null).length }
}
export type Tier = 'descriptive' | 'limited' | 'broad'
export const tierOf = (n: number): Tier => n < contentConfig.descriptiveBelow ? 'descriptive' : n < contentConfig.limitedBelow ? 'limited' : 'broad'
export const tierLabels: Record<Tier, string> = { descriptive: 'Descriptive results only', limited: 'Limited personal baseline', broad: 'Broader descriptive baseline' }
export interface Benchmark {
  item: Item
  objective: ObjectiveId
  value: number | null
  reason: string | null
  n: number
  tier: Tier
  stats: Robust
  percentile: number | null
  difference: number | null
  relative: number | null
  /** Direction-adjusted: positive means better on this objective. */
  improvement: number | null
}
/**
 * Personal historical benchmark: same format, eligible, published earlier and observed no later than the item, and the
 * item itself excluded. Relative uplift needs a positive median and at least the limited-baseline sample.
 */
export function benchmark(pool: readonly Item[], item: Item, objective: ObjectiveId): Benchmark {
  const value = item.values[objective]
  const baseline = item.published === null || item.collected === null ? [] : pool.filter(p => p.id !== item.id && p.format === item.format && p.values[objective] !== null &&
    p.published !== null && p.published < item.published! && p.collected !== null && p.collected <= item.collected!).map(p => p.values[objective]!).sort((a, b) => a - b)
  const stats = robust(baseline), n = baseline.length, tier = tierOf(n)
  const up = value !== null && n ? uplift(value, stats.median) : null
  const dir = objectives[objective].direction === 'max' ? 1 : -1
  return { item, objective, value, reason: value === null ? item.reasons[objective] : item.published === null ? 'publication time not recorded' : null, n, tier, stats,
    percentile: value !== null && n ? midrankPercentile(baseline, value) : null, difference: up?.absolute ?? null,
    relative: up && tier !== 'descriptive' ? up.relative : null, improvement: up ? dir * up.absolute : null }
}
/** Deterministic ranking on one objective: direction-aware value, then newest first, then ID. Ineligible items follow, unranked. */
export function rank(items: readonly Item[], objective: ObjectiveId) {
  const dir = objectives[objective].direction === 'max' ? -1 : 1
  const eligible = items.filter(i => i.values[objective] !== null)
    .sort((a, b) => dir * (a.values[objective]! - b.values[objective]!) || (b.published ?? 0) - (a.published ?? 0) || (a.id < b.id ? -1 : 1))
  return { ranked: eligible, excluded: items.filter(i => i.values[objective] === null) }
}
/** Lifetime cohorts are age-compatible only when publication ages differ by at most the C03 tolerance. */
export function ageCompatibility(items: readonly Item[], basis: Basis, toleranceHours: number) {
  const ages = items.map(i => i.ageHours).filter((a): a is number => a !== null)
  const min = ages.length ? Math.min(...ages) : null, max = ages.length ? Math.max(...ages) : null
  return { min, max, compatible: basis !== 'lifetime' || min !== null && max! - min <= toleranceHours }
}
