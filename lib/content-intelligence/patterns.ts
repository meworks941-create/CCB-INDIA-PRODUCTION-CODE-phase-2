import { cohort as engagementCohort, type FormatSummary } from '../engagement/media.ts'
import { attentionFormats, contentConfig, durationBands, formatLabels, objectives, unclassified, type Basis, type DurationBandId, type MediaFormat, type ObjectiveId, type PaidScope, type Zone } from './contracts.ts'
import type { Item } from './performance.ts'
import { distribution, median, robust, total, uplift } from './statistics.ts'
const medians = (items: readonly Item[]) => ({
  views: median(items.map(i => i.values.views)), reach: median(items.map(i => i.values.reach)), engagement: median(items.map(i => i.values.engagement)),
  shares: median(items.map(i => i.values.shares)), saves: median(items.map(i => i.values.saves)),
  watchRatio: median(items.map(i => i.values.watchRatio)), skipRate: median(items.map(i => i.values.skipRate)),
})
export function durationBandsSummary(items: readonly Item[]) {
  const reels = items.filter(i => attentionFormats.includes(i.format) && i.observed)
  return { reels: reels.length, withDuration: reels.filter(r => r.band).length, bands: durationBands.map(b => {
    const group = reels.filter(r => r.band === b.id), ratios = group.map(g => g.values.watchRatio).filter((v): v is number => v !== null)
    return { id: b.id as DurationBandId, label: b.label, count: group.length, ...medians(group), ratioMad: robust(ratios).mad, ratioCount: ratios.length,
      enough: group.length >= contentConfig.durationMinPerBand }
  }) }
}
export interface FormatRow extends FormatSummary { viewsMedian: number | null; reachMedian: number | null; watchRatioMedian: number | null; skipMedian: number | null; attention: boolean }
/** Extends the C03 format summary (engagement rate, saves and shares) with discovery and Reel-only attention medians. */
export function formats(items: readonly Item[], o: { basis: Basis; start: number; end: number; zone: Zone; scope: PaidScope }): FormatRow[] {
  const pool = items.map(i => i.engagement).filter((e): e is NonNullable<Item['engagement']> => e !== null)
  const base = engagementCohort(pool, { basis: o.basis, definition: 'reach', start: o.start, end: o.end, zone: o.zone, scope: o.scope }).formats
  return base.map(f => {
    const group = items.filter(i => i.format === f.format && i.observed), video = attentionFormats.includes(f.format)
    return { ...f, viewsMedian: median(group.map(g => g.values.views)), reachMedian: median(group.map(g => g.values.reach)),
      watchRatioMedian: video ? median(group.map(g => g.values.watchRatio)) : null, skipMedian: video ? median(group.map(g => g.values.skipRate)) : null, attention: video }
  })
}
export interface Group {
  key: string
  label: string
  count: number
  eligible: number
  medians: ReturnType<typeof medians>
  objectiveMedian: number | null
  objectiveMad: number | null
  /** Group median minus the median of eligible content outside the group, on the selected objective. */
  versusRest: { absolute: number; relative: number | null } | null
  restCount: number
}
function groupStats(key: string, label: string, group: readonly Item[], rest: readonly Item[], objective: ObjectiveId): Group {
  const g = group.filter(i => i.values[objective] !== null), r = rest.filter(i => i.values[objective] !== null)
  const s = robust(g.map(i => i.values[objective]!))
  return { key, label, count: group.length, eligible: g.length, medians: medians(group), objectiveMedian: s.median, objectiveMad: s.mad,
    versusRest: g.length && r.length ? uplift(s.median, median(r.map(i => i.values[objective]))) : null, restCount: r.length }
}
/** Primary categories are mutually exclusive; unclassified content is its own group and never assigned a category. */
export function categories(items: readonly Item[], objective: ObjectiveId) {
  const keys = [...new Set(items.map(i => i.category ?? unclassified))].sort((a, b) => a === unclassified ? 1 : b === unclassified ? -1 : a < b ? -1 : 1)
  return keys.map(k => groupStats('category:' + k, k, items.filter(i => (i.category ?? unclassified) === k), items.filter(i => (i.category ?? unclassified) !== k), objective))
}
/** Multi-label tags overlap: a post appears in every tag it carries, so tag counts are never added together. */
export function tags(items: readonly Item[], objective: ObjectiveId) {
  const sources = [['tag', (i: Item) => i.tags, 'creator tag'], ['hashtag', (i: Item) => i.hashtags.map(h => '#' + h), 'caption hashtag']] as const
  const groups = sources.flatMap(([prefix, get, source]) => [...new Set(items.flatMap(get))].sort().map(t => ({ ...groupStats(prefix + ':' + t, t, items.filter(i => get(i).includes(t)), items.filter(i => !get(i).includes(t)), objective), source })))
  return { groups, multiLabelPosts: items.filter(i => i.tags.length + i.hashtags.length > 1).length, untagged: items.filter(i => !i.tags.length && !i.hashtags.length).length }
}
export interface Pattern {
  key: string
  attributes: string[]
  n: number
  restN: number
  median: number | null
  restMedian: number | null
  absolute: number | null
  relative: number | null
  /** Direction-adjusted absolute difference: positive is better on the objective. */
  improvement: number | null
  mad: number | null
  /** Share of group posts beating the overall cohort median, a threshold fixed before grouping. */
  aboveThreshold: number | null
  actionable: boolean
}
const attributeOf: Record<'format' | 'category' | 'band', (i: Item) => string | null> = {
  format: i => formatLabels[i.format],
  category: i => i.category,
  band: i => i.band ? durationBands.find(b => b.id === i.band)!.label : null,
}
/**
 * Bounded success-pattern search: three single attributes and two two-attribute combinations, never an exhaustive search.
 * A pattern is actionable only when both it and the comparison group have the minimum sample; otherwise it is exploratory.
 */
export function successPatterns(items: readonly Item[], objective: ObjectiveId) {
  const eligible = items.filter(i => i.values[objective] !== null)
  const threshold = median(eligible.map(i => i.values[objective]))
  const dir = objectives[objective].direction === 'max' ? 1 : -1
  const specs: (keyof typeof attributeOf)[][] = [['format'], ['category'], ['band'], ['format', 'category'], ['category', 'band']]
  const seen = new Map<string, Item[]>()
  for (const spec of specs) for (const i of eligible) {
    const parts = spec.map(a => attributeOf[a](i))
    if (parts.some(p => p === null)) continue
    const key = spec.map((a, n) => a + '=' + parts[n]).join(' & ')
    seen.set(key, [...seen.get(key) ?? [], i])
  }
  const patterns: Pattern[] = [...seen].map(([key, group]) => {
    const ids = new Set(group.map(g => g.id)), rest = eligible.filter(i => !ids.has(i.id))
    const m = median(group.map(g => g.values[objective])), rm = median(rest.map(r => r.values[objective])), up = rest.length ? uplift(m, rm) : null
    return { key, attributes: key.split(' & ').map(a => a.split('=')[1]), n: group.length, restN: rest.length, median: m, restMedian: rm,
      absolute: up?.absolute ?? null, relative: up?.relative ?? null, improvement: up ? dir * up.absolute : null, mad: robust(group.map(g => g.values[objective]!)).mad,
      aboveThreshold: threshold === null ? null : group.filter(g => dir * (g.values[objective]! - threshold) > 0).length / group.length,
      actionable: group.length >= contentConfig.patternMinGroup && rest.length >= contentConfig.patternMinGroup }
  }).filter(p => p.restN > 0)
    .sort((a, b) => Number(b.actionable) - Number(a.actionable) || (b.improvement ?? -Infinity) - (a.improvement ?? -Infinity) || (a.key < b.key ? -1 : 1))
  return { objective, threshold, candidates: patterns.length, patterns: patterns.slice(0, contentConfig.maxPatternGroups) }
}
/** Published-content share and observed-views share by mutually exclusive category and by format, reported separately. */
export function portfolio(items: readonly Item[]) {
  const by = (key: (i: Item) => string | null) => {
    const classified = items.filter(i => key(i) !== null)
    const labels = [...new Set(classified.map(i => key(i)!))].sort()
    const counts = labels.map(l => classified.filter(i => key(i) === l).length)
    const withViews = classified.filter(i => i.values.views !== null), viewTotal = total(withViews.map(i => i.values.views!))
    return { rows: labels.map((l, n) => ({ label: l, count: counts[n], publishedShare: counts[n] / classified.length,
      viewsShare: viewTotal > 0 ? total(withViews.filter(i => key(i) === l).map(i => i.values.views!)) / viewTotal : null }))
      .sort((a, b) => b.count - a.count || (a.label < b.label ? -1 : 1)),
      published: distribution(counts), unclassified: items.length - classified.length, viewsCoverage: withViews.length, viewTotal }
  }
  return { categories: by(i => i.category), formats: by(i => formatLabels[i.format as MediaFormat]) }
}
