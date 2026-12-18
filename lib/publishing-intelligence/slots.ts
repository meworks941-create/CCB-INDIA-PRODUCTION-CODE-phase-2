import { aggregateRates, robust } from '../engagement/statistics.ts'
import { pareto } from '../content-intelligence/statistics.ts'
import { benchmark, type Item } from '../content-intelligence/performance.ts'
import { evidenceLabels, objectives, publishingConfig, type EvidenceClass, type MediaFormat, type ObjectiveId, type State } from './contracts.ts'
import type { ActivityAnalysis } from './activity.ts'
import { localParts, type LocalTime } from './timezone.ts'
/** Regularized slot index S = w·m + (1 − w)·ref with w = n ÷ (n + k). A heuristic ranking index, not a probability or posterior. */
export function shrink(n: number, m: number, k: number = publishingConfig.shrinkageK, ref = 1) {
  const w = n / (n + k)
  return { weight: w, adjusted: w * m + (1 - w) * ref }
}
export interface NormPost {
  id: string
  title: string | null
  format: MediaFormat
  local: LocalTime
  slot: number
  value: number | null
  baseline: number | null
  baselineN: number
  /** ratio = value ÷ baseline median (higher-is-better); difference = baseline − value in points (lower-is-better). */
  norm: number | null
  kind: 'ratio' | 'difference'
  reason: string | null
  interactions: number | null
  reach: number | null
}
/** Index of the two-hour slot on the activity bucket grid (shifted by `phase` minutes). */
export const slotOf = (l: LocalTime, phase: number, slotHours: number = publishingConfig.slotHours) => Math.floor((((l.hour * 60 + l.minute - phase) % 1440) + 1440) % 1440 / (slotHours * 60))
export const slotCount = 24 / publishingConfig.slotHours
/**
 * Baseline-normalized performance per post. The baseline is the C04 personal benchmark: same account and format, same basis and
 * scope, published earlier and observed no later than the post, excluding the post itself.
 */
export function normalizePosts(pool: readonly Item[], posts: readonly Item[], objective: ObjectiveId, zone: string, phase: number): NormPost[] {
  const lower = objectives[objective].direction === 'min'
  return posts.filter(p => p.published !== null && p.observed).map((p): NormPost => {
    const local = localParts(p.published!, zone), b = benchmark(pool, p, objective), value = p.values[objective], median = b.stats.median
    const reason = value === null ? p.reasons[objective] : b.n < publishingConfig.baselineMin ? 'needs ' + publishingConfig.baselineMin + ' earlier same-format posts for a baseline (found ' + b.n + ')'
      : median === null ? 'no baseline' : !lower && !(median > 0) ? 'zero baseline, so a ratio is undefined' : null
    return { id: p.id, title: p.title, format: p.format, local, slot: slotOf(local, phase), value, baseline: median, baselineN: b.n,
      norm: reason ? null : lower ? median! - value! : value! / median!, kind: lower ? 'difference' : 'ratio', reason, interactions: p.interactions, reach: p.reach }
  }).sort((a, b) => a.local.ms - b.local.ms || (a.id < b.id ? -1 : 1))
}
export type Tier = 'insufficient' | 'exploratory' | 'eligible'
export const tierLabels: Record<Tier, string> = { insufficient: 'Insufficient support', exploratory: 'Exploratory', eligible: 'Eligible for descriptive recommendation' }
export interface GroupSummary {
  key: string
  posts: number
  n: number
  dates: number
  median: number | null
  iqr: number | null
  mad: number | null
  adjusted: number | null
  weight: number | null
  tier: Tier
  coverage: number | null
  formats: Partial<Record<MediaFormat, number>>
  weightedEngagement: number | null
}
export function summarize(key: string, group: readonly NormPost[]): GroupSummary {
  const ok = group.filter(p => p.norm !== null), s = robust(ok.map(p => p.norm!)), dates = new Set(ok.map(p => p.local.date)).size
  const tier: Tier = ok.length < publishingConfig.insufficientBelow ? 'insufficient' : ok.length < publishingConfig.exploratoryBelow || dates < publishingConfig.minDistinctDates ? 'exploratory' : 'eligible'
  const ref = group[0]?.kind === 'difference' ? 0 : 1, sh = s.median === null ? null : shrink(ok.length, s.median, publishingConfig.shrinkageK, ref)
  const formats: Partial<Record<MediaFormat, number>> = {}
  for (const p of group) formats[p.format] = (formats[p.format] ?? 0) + 1
  const exposure = aggregateRates(ok.filter(p => p.interactions !== null && p.reach !== null).map(p => ({ numerator: p.interactions!, denominator: p.reach! })))
  return { key, posts: group.length, n: ok.length, dates, median: s.median, iqr: ok.length >= 4 ? s.iqr : null, mad: ok.length >= 3 ? s.mad : null,
    adjusted: sh?.adjusted ?? null, weight: sh?.weight ?? null, tier, coverage: group.length ? ok.length / group.length : null, formats, weightedEngagement: exposure.weighted }
}
export interface SlotEvidence extends GroupSummary {
  slot: number
  startMinutes: number
  /** Mean smoothed relative activity of the slot's hours, in the same frame; null without verified local activity. */
  activity: number | null
  activityHours: number
  inWindow: boolean
  evidence: EvidenceClass
  conflict: 'activity-high-performance-low' | 'performance-high-activity-low' | null
}
/** Combines the two evidence dimensions without a weighted score. */
export function slotEvidence(posts: readonly NormPost[], activity: ActivityAnalysis | null, phase: number, objective: ObjectiveId): SlotEvidence[] {
  const local = activity?.frame?.kind === 'local' ? activity : null
  const windowHours = new Set(local?.windows?.windows.flatMap(w => w.positions) ?? [])
  const lower = objectives[objective].direction === 'min'
  const strong = (v: number | null) => v !== null && (lower ? v >= publishingConfig.strongSkipPp : v >= publishingConfig.strongPerformance)
  const weak = (v: number | null) => v !== null && (lower ? v <= -publishingConfig.strongSkipPp : v <= publishingConfig.weakPerformance)
  return Array.from({ length: slotCount }, (_, k) => {
    const s = summarize('slot-' + k, posts.filter(p => p.slot === k)), startMinutes = phase + k * publishingConfig.slotHours * 60
    const hours = Array.from({ length: publishingConfig.slotHours }, (_, i) => (Math.floor(startMinutes / 60) + i) % 24)
    const vals = local ? hours.map(h => local.smoothedRelative[h]).filter((v): v is number => v !== null) : []
    const act = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, inWindow = hours.some(h => windowHours.has(h))
    const perfStrong = s.tier === 'eligible' && strong(s.adjusted), perfWeak = s.tier === 'eligible' && weak(s.adjusted)
    const evidence: EvidenceClass = inWindow && perfStrong ? 'supported-both' : perfStrong ? 'performance-candidate'
      : inWindow && !perfWeak ? 'activity-candidate' : s.tier === 'exploratory' && strong(s.median) ? 'experimental' : inWindow ? 'activity-candidate' : 'insufficient'
    const conflict = inWindow && perfWeak ? 'activity-high-performance-low' as const : perfStrong && act !== null && !inWindow && act < 60 ? 'performance-high-activity-low' as const : null
    return { ...s, slot: k, startMinutes, activity: act, activityHours: vals.length, inWindow, evidence, conflict }
  })
}
/** Both dimensions first; then outcome evidence before activity-only evidence; then experiments. Classes never share a scale. */
export const evidenceRank: Record<EvidenceClass, number> = { 'supported-both': 0, 'performance-candidate': 1, 'activity-candidate': 2, experimental: 3, insufficient: 4 }
/** Ordering keys within a class: the dimension that qualified the slot comes first. */
export function classKeys(s: SlotEvidence): [number | null, number | null] {
  if (s.evidence === 'activity-candidate') return [s.activity, s.tier === 'insufficient' ? null : s.adjusted]
  if (s.evidence === 'experimental') return [s.median, s.activity]
  return [s.tier === 'insufficient' ? null : s.adjusted, s.activity]
}
/** Non-dominated slots on (relative activity, adjusted performance index); slots missing either dimension are excluded. Reuses C04 Pareto. */
export function slotFrontier(slots: readonly SlotEvidence[]) {
  return pareto(slots.map(s => ({ id: 'slot-' + s.slot, values: [s.activity, s.tier === 'insufficient' ? null : s.adjusted] })), ['max', 'max'])
}
export function recommend(slots: readonly SlotEvidence[]) {
  const order = (a: SlotEvidence, b: SlotEvidence) => { const [a1, a2] = classKeys(a), [b1, b2] = classKeys(b)
    return evidenceRank[a.evidence] - evidenceRank[b.evidence] || (b1 ?? -Infinity) - (a1 ?? -Infinity) || (b2 ?? -Infinity) - (a2 ?? -Infinity) || a.slot - b.slot }
  const ranked = slots.filter(s => s.evidence !== 'insufficient').sort(order)
  const primary = ranked.find(s => s.evidence === 'supported-both') ?? null
  return { primary, alternatives: ranked.filter(s => s !== primary && s.evidence !== 'experimental').slice(0, 2), experimental: ranked.filter(s => s.evidence === 'experimental').slice(0, 2),
    conflicts: slots.filter(s => s.conflict), state: (ranked.length ? 'available' : 'insufficient data') as State }
}
/**
 * Chronological holdout: slots are ranked on the earlier two thirds of normalized posts and described on the later third.
 * Normalization already uses only earlier posts. Descriptive comparison only; no accuracy score is produced.
 */
export function holdout(posts: readonly NormPost[], activityTop: number | null) {
  const ok = posts.filter(p => p.norm !== null)
  const split = Math.floor(ok.length * publishingConfig.holdout.trainShare), train = ok.slice(0, split), test = ok.slice(split)
  if (train.length < publishingConfig.holdout.minTrain || test.length < publishingConfig.holdout.minEval)
    return { state: 'insufficient data' as State, reason: 'needs at least ' + publishingConfig.holdout.minTrain + ' training and ' + publishingConfig.holdout.minEval + ' evaluation posts (have ' + train.length + ' and ' + test.length + ')', train: train.length, evaluation: test.length, methods: [], overall: null, range: null }
  const groups = Array.from({ length: slotCount }, (_, k) => summarize('slot-' + k, train.filter(p => p.slot === k)))
  const pick = (score: (g: GroupSummary) => number | null, eligible: (g: GroupSummary) => boolean) =>
    groups.map((g, k) => ({ g, k, s: score(g) })).filter(x => x.s !== null && eligible(x.g)).sort((a, b) => b.s! - a.s! || a.k - b.k)[0]?.k ?? null
  const describe = (label: string, slot: number | null) => {
    const hit = slot === null ? [] : test.filter(p => p.slot === slot)
    return { label, slot, posts: hit.length, median: robust(hit.map(p => p.norm!)).median, coverage: hit.length / test.length }
  }
  const methods = [describe('Adjusted slot index (shrinkage)', pick(g => g.adjusted, g => g.tier !== 'insufficient')), describe('Unadjusted slot median', pick(g => g.median, g => g.n > 0)),
    ...(activityTop === null ? [] : [describe('Activity only', activityTop)])]
  return { state: 'available' as State, reason: null, train: train.length, evaluation: test.length, methods, overall: robust(test.map(p => p.norm!)).median,
    range: { trainEnd: train.at(-1)!.local.date, testStart: test[0].local.date, testEnd: test.at(-1)!.local.date } }
}
export { evidenceLabels }
