import { isoDay } from '../growth/contracts.ts'
import { audienceConfig, type CategoryKind, type State } from './contracts.ts'
import type { DistributionSummary } from './distribution.ts'
import type { Meta } from './normalization.ts'
import { jensenShannon, representation, totalVariation, type RatioStatus } from './statistics.ts'
export interface Side { meta: Meta; summary: DistributionSummary }
export type Relation = 'population' | 'history'
export interface Segment {
  id: string
  label: string
  kind: CategoryKind
  /** Shares in 0–1 on the comparison basis; null when the category was not reported on a partial side. */
  baseline: number | null
  comparison: number | null
  baselineValue: number | null
  comparisonValue: number | null
  /** Percentage points, comparison minus baseline. */
  difference: number | null
  ratio: number | null
  ratioStatus: RatioStatus | 'not reported'
}
type Timing = { ok: true; description: string } | { ok: false; reason: string }
const ok = (description: string): Timing => ({ ok: true, description })
const no = (reason: string): Timing => ({ ok: false, reason })
const dated = (m: Meta) => m.startDay !== null && m.endDay !== null
/** Checks that two populations were observed with a known, suitable time relationship. */
export function populationTiming(a: Meta, b: Meta): Timing {
  if (a.kind === 'period' && b.kind === 'period') {
    if (dated(a) && dated(b)) return a.startDay === b.startDay && a.endDay === b.endDay ? ok('same reporting window') : no('the reporting windows differ')
    if (a.timeframe !== 'unspecified' && a.timeframe === b.timeframe && a.collectedDay !== null && a.collectedDay === b.collectedDay)
      return ok('same provider timeframe (' + a.timeframe + ') collected on ' + isoDay(a.collectedDay))
    return no(a.timeframe === 'unspecified' || b.timeframe === 'unspecified' ? 'a reporting window was not recorded' : 'the reporting windows differ or are not dated')
  }
  const [snapshot, period] = a.kind === 'snapshot' ? [a, b] : [b, a]
  if (period.kind !== 'period') return no('two follower snapshots form a history comparison, not a population comparison')
  if (snapshot.collectedDay === null) return no('the follower snapshot has no collection date')
  if (dated(period)) return snapshot.collectedDay >= period.startDay! && snapshot.collectedDay <= period.endDay!
    ? ok('follower snapshot collected ' + isoDay(snapshot.collectedDay) + ', within or at the end of the reporting window')
    : no('the follower snapshot was collected outside the reporting window')
  if (period.timeframe !== 'unspecified' && period.collectedDay === snapshot.collectedDay) return ok('both collected on ' + isoDay(snapshot.collectedDay))
  return no('the relationship between the follower snapshot and the reporting window is unknown')
}
/** Earlier `a` versus later `b` of the same population. Overlapping rolling windows are not compared. */
export function historyTiming(a: Meta, b: Meta): Timing {
  if (a.provider !== b.provider || a.metric !== b.metric) return no('different provider metrics')
  if (a.kind === 'snapshot') {
    if (a.collectedDay === null || b.collectedDay === null) return no('a snapshot has no collection date')
    return b.collectedDay > a.collectedDay ? ok('snapshots collected ' + isoDay(a.collectedDay) + ' and ' + isoDay(b.collectedDay)) : no('snapshots share a collection day')
  }
  if (a.timeframe !== b.timeframe) return no('different provider timeframes')
  if (!dated(a) || !dated(b)) return no('reporting windows are not dated')
  if (b.endDay! - b.startDay! !== a.endDay! - a.startDay!) return no('reporting windows have different lengths')
  if (b.startDay! < a.endDay!) return no('reporting windows overlap, so the populations are not independent observations')
  return ok('non-overlapping windows ' + isoDay(a.startDay!) + ' to ' + isoDay(a.endDay! - 1) + ' and ' + isoDay(b.startDay!) + ' to ' + isoDay(b.endDay! - 1))
}
export function result(relation: Relation, state: State, reason: string | null, extra: Partial<Omit<Comparison, 'relation' | 'state' | 'reason'>> = {}) {
  return { relation, state, reason, timing: null, basis: null, segments: [], distances: null, changes: null, ...extra } as Comparison
}
export interface Comparison {
  relation: Relation
  state: State
  /** Why the comparison is unavailable or limited. */
  reason: string | null
  timing: string | null
  /** complete: both distributions are closed, so absent categories are zero.
   *  population-shares: limited comparison of full-population shares where both sides report the category. */
  basis: 'complete' | 'population-shares' | null
  segments: Segment[]
  distances: { jsDivergence: number; jsDistance: number; totalVariation: number; similarity: number } | null
  changes: { top1: number | null; hhi: number | null; shannonDiversity: number | null } | null
}
const delta = (a: number | null, b: number | null) => a !== null && b !== null ? b - a : null
/** Compares baseline `a` with `b`. Linear in the union of categories. */
export function compare(a: Side, b: Side, relation: Relation): Comparison {
  const fail = (reason: string) => result(relation, 'incompatible comparison', reason)
  if (a.meta.account !== b.meta.account) return fail('different accounts')
  if ((a.meta.provenance === 'simulated') !== (b.meta.provenance === 'simulated')) return fail('measured and simulated records cannot be compared')
  if (a.meta.breakdown.join('+') !== b.meta.breakdown.join('+')) return fail('different demographic breakdowns')
  if (a.meta.unit !== b.meta.unit || a.meta.percentBase !== b.meta.percentBase) return fail('different units or denominators')
  if ((relation === 'population') === (a.meta.population === b.meta.population)) return fail(relation === 'population' ? 'same population' : 'different populations')
  const timing = relation === 'population' ? populationTiming(a.meta, b.meta) : historyTiming(a.meta, b.meta)
  if (!timing.ok) return fail(timing.reason)
  const left = new Map(a.summary.shares.map(s => [s.id, s]))
  const right = new Map(b.summary.shares.map(s => [s.id, s]))
  const ids = [...new Set([...left.keys(), ...right.keys()])].sort()
  const complete = a.summary.basis === 'complete' && b.summary.basis === 'complete'
  const populationShares = [a, b].every(side => side.summary.shares.every(s => s.populationShare !== null))
  if (!complete && !populationShares) return fail('category coverage is incomplete and no compatible population denominator is known')
  const share = (map: typeof left, id: string) => {
    const s = map.get(id)
    if (complete) return s ? s.reportedShare : 0
    return s ? s.populationShare : null
  }
  const policy = { minShare: audienceConfig.ratioMinBaselineShare, minCount: audienceConfig.ratioMinBaselineCount }
  const segments = ids.map((id): Segment => {
    const s = left.get(id) ?? right.get(id)!
    const p = share(left, id), q = share(right, id)
    const counts = a.meta.unit === 'count'
    const r = p !== null && q !== null ? representation(p, q, { ...policy, baselineCount: counts ? left.get(id)?.value ?? 0 : null }) : null
    return {
      id, label: s.label, kind: s.kind, baseline: p, comparison: q,
      baselineValue: left.get(id)?.value ?? (complete ? 0 : null), comparisonValue: right.get(id)?.value ?? (complete ? 0 : null),
      difference: r?.difference ?? null, ratio: r?.ratio ?? null, ratioStatus: r?.ratioStatus ?? 'not reported',
    }
  }).sort((x, y) => (y.difference === null ? -1 : Math.abs(y.difference)) - (x.difference === null ? -1 : Math.abs(x.difference)) || (x.id < y.id ? -1 : 1))
  if (complete) {
    const P = ids.map(id => share(left, id)!), Q = ids.map(id => share(right, id)!)
    const js = jensenShannon(P, Q)!, tv = totalVariation(P, Q)!
    const changes = relation === 'history' ? {
      top1: delta(a.summary.known.top[1], b.summary.known.top[1]), hhi: delta(a.summary.known.hhi, b.summary.known.hhi),
      shannonDiversity: delta(a.summary.known.shannonDiversity, b.summary.known.shannonDiversity),
    } : null
    return result(relation, 'available', null, { timing: timing.description, basis: 'complete', segments, changes,
      distances: { jsDivergence: js.divergence, jsDistance: js.distance, totalVariation: tv, similarity: 1 - tv } })
  }
  if (!segments.some(s => s.difference !== null)) return result(relation, 'insufficient data', 'no category is reported in both distributions')
  return result(relation, 'available', 'limited comparison: categories reported on only one side are shown as not reported, not as zero, and overall distances are unavailable',
    { timing: timing.description, basis: 'population-shares', segments })
}
