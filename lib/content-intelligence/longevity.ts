import { contentConfig, type PaidScope } from './contracts.ts'
import type { NormalizedContent } from './normalization.ts'
import type { Item } from './performance.ts'
import { intervals, median, type Interval } from './statistics.ts'
export interface ItemLongevity {
  id: string
  snapshots: number
  views: Interval[]
  interactions: Interval[]
  corrections: number
  latestViews: number | null
  /** Share of the latest cumulative views gained after the last snapshot at or before 7 days of age. */
  afterWeekShare: number | null
  firstVelocity: number | null
  lastVelocity: number | null
}
/**
 * Interval velocities from actual cumulative snapshots (lifetime and fixed-age) of one scope. Snapshots are never added
 * together; at least two are required. Nothing is fitted or forecast.
 */
export function longevity(n: NormalizedContent, items: readonly Item[], scope: PaidScope) {
  const week = contentConfig.longevityWeekHours
  const rows: ItemLongevity[] = items.map(item => {
    const snaps = (n.byMedia.get(item.id) ?? []).filter(o => o.paidScope === scope && o.kind !== 'interval')
    const points = (k: 'views' | 'totalInteractions') => {
      const byTime = new Map<number, number>()
      for (const s of snaps) { const v = s.counts[k]; if (typeof v === 'number' && !byTime.has(s.collected)) byTime.set(s.collected, v) }
      return [...byTime].map(([at, value]) => ({ at, value }))
    }
    const vp = points('views'), views = intervals(vp), interactions = intervals(points('totalInteractions'))
    const latest = vp.length ? [...vp].sort((a, b) => b.at - a.at)[0] : null
    const atWeek = item.published === null ? null : vp.filter(p => (p.at - item.published!) / 3600000 <= week + 1).sort((a, b) => b.at - a.at)[0] ?? null
    const velocities = views.filter(v => v.velocity !== null)
    return { id: item.id, snapshots: snaps.length, views, interactions, corrections: views.filter(v => v.correction).length + interactions.filter(v => v.correction).length,
      latestViews: latest?.value ?? null,
      afterWeekShare: latest && atWeek && latest.at > atWeek.at && latest.value > 0 && latest.value >= atWeek.value ? (latest.value - atWeek.value) / latest.value : null,
      firstVelocity: velocities[0]?.velocity ?? null, lastVelocity: velocities.at(-1)?.velocity ?? null }
  })
  const tracked = rows.filter(r => r.views.length > 0), afterWeek = rows.filter(r => r.afterWeekShare !== null)
  return { rows, tracked: tracked.length, single: rows.filter(r => r.snapshots === 1).length, corrections: rows.reduce((s, r) => s + r.corrections, 0),
    afterWeek: afterWeek.length, medianAfterWeekShare: median(afterWeek.map(r => r.afterWeekShare)),
    continuing: afterWeek.filter(r => r.afterWeekShare! >= contentConfig.longevityMinGainShare).length }
}
