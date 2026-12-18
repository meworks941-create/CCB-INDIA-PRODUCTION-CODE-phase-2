import { analyzeAudience, type AudienceAnalysis } from '../audience/engine.ts'
import { analyzeEngagement, type EngagementAnalysis } from '../engagement/engine.ts'
import { analyzeContent, prepareContent } from '../content-intelligence/engine.ts'
import type { Item } from '../content-intelligence/performance.ts'
import { compositionIndicators } from './composition.ts'
import { dayNumber, eventKinds, isoDay, periods, qualityConfig, retention, type ContextEvent, type Indicator, type Period, type QualityProfile } from './contracts.ts'
import { engagementIndicators } from './engagement.ts'
import { growthIndicators, prepareGrowth, type DayEvaluation, type PreparedGrowth } from './growth.ts'
import { indicator } from './indicator.ts'
import { synthesize } from './synthesis.ts'
const owned = (p: QualityProfile, c: { account?: unknown; provenance?: unknown } | null | undefined) =>
  !c ? null : c.account !== p.account ? 'account mismatch' : (c.provenance === 'simulated') !== (p.provenance === 'simulated') ? 'provenance mismatch: simulated and measured records cannot be combined' : null
/** Validates creator context events. Each is a creator statement with explicit provenance, not verification. */
export function validateEvents(input: readonly unknown[], end: number) {
  const events: ContextEvent[] = [], rejected: string[] = []
  for (const raw of input) {
    const e = raw as Record<string, unknown>, d = typeof e?.date === 'string' ? dayNumber(e.date) : NaN
    if (!e || typeof e !== 'object' || !Number.isFinite(d) || !(eventKinds as readonly unknown[]).includes(e.kind) || typeof e.note !== 'string' || e.note.length > 200 || e.source !== 'creator-provided') { rejected.push('invalid context event'); continue }
    if (d >= end || d < end - retention) { rejected.push('context event outside the retention window'); continue }
    events.push({ date: e.date as string, kind: e.kind as ContextEvent['kind'], note: e.note.trim(), source: 'creator-provided' })
  }
  return { events: events.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.note < b.note ? -1 : 1), rejected }
}
export interface QualityInputs {
  profile: QualityProfile
  asOf: string
  period: Period
  growth: PreparedGrowth
  audience: AudienceAnalysis | null
  engagement: EngagementAnalysis | null
  posts: Item[]
  events: ContextEvent[]
  rejections: { component: string; reason: string }[]
}
/** Runs or reuses the prerequisite C01–C04 engines once. Quality evaluation then composes their outputs. */
export function prepareQualityInputs(input: unknown, asOf: string, period: Period): QualityInputs | null {
  const p = input as QualityProfile, end = dayNumber(asOf)
  if (!p || typeof p !== 'object' || typeof p.account !== 'string' || !p.account.trim() || (p.provenance !== 'measured' && p.provenance !== 'simulated') || !Array.isArray(p.events) ||
      !Number.isFinite(end) || !periods.includes(period)) return null
  const rejections: { component: string; reason: string }[] = []
  const take = <T,>(component: string, c: T | null, owner: { account?: unknown; provenance?: unknown } | null) => {
    const why = owned(p, owner); if (why) rejections.push({ component, reason: why }); return why ? null : c
  }
  const growthIn = p.growth ? take('Follower history', p.growth, p.growth.context) : null
  const audienceIn = take('Audience demographics', p.audience, p.audience), engagementIn = take('Engagement', p.engagement, p.engagement), contentIn = take('Content', p.content, p.content)
  const tooMany = (growthIn?.records.length ?? 0) > qualityConfig.maxRecords
  if (tooMany) rejections.push({ component: 'Follower history', reason: 'more than ' + qualityConfig.maxRecords + ' records' })
  let engagement = engagementIn ? analyzeEngagement(engagementIn, { asOf, period, definition: 'reach', basis: 168 }) : null
  if (engagement && !engagement.current && engagementIn) engagement = analyzeEngagement(engagementIn, { asOf, period, definition: 'reach', basis: 'lifetime' })
  const contentPrep = contentIn ? prepareContent(contentIn, asOf) : null
  const posts = contentPrep ? analyzeContent(contentPrep, { period: 60, basis: 'lifetime' })?.pool ?? [] : []
  const ev = validateEvents(p.events, end)
  for (const r of ev.rejected) rejections.push({ component: 'Creator context', reason: r })
  return { profile: p, asOf, period, growth: tooMany ? null : prepareGrowth(growthIn, asOf, period), audience: audienceIn ? analyzeAudience(audienceIn, { asOf }) : null,
    engagement, posts, events: ev.events, rejections }
}
function dataIndicators(x: QualityInputs, base: { account: string; provenance: string }): Indicator[] {
  const g = x.growth?.gP.data?.current, a = x.audience, e = x.engagement
  const mainCells = a ? a.cells.filter(c => c.breakdown.length === 1 && ['country', 'age', 'gender'].includes(c.breakdown[0]) && c.population !== 'engaged') : []
  const availableCells = mainCells.filter(c => c.state === 'available').length
  const rejected = [...x.rejections.map(r => r.component + ': ' + r.reason), ...(a?.rejected.map(r => 'Audience dataset: ' + r.reason) ?? []), ...(e?.rejected.map(r => 'Engagement record: ' + r.reason) ?? [])]
  const common = { dimension: 'data' as const, kind: 'coverage' as const, window: 'Last ' + x.period + ' days to ' + isoDay(dayNumber(x.asOf) - 1) }
  return [
    indicator(base, { ...common, id: 'data-growth', family: 'data-growth', metric: 'Follower history coverage', definition: 'Daily follower snapshots and daily flows observed in the period (C01)', algorithm: 'C01 quality counts',
      state: !g ? 'unavailable' : g.quality.snapshots < 2 ? 'insufficient' : 'available', coverage: g ? g.quality.snapshots / g.quality.expected : null, sampleCount: g?.quality.snapshots ?? 0,
      values: { snapshots: g?.quality.snapshots ?? null, expected: g?.quality.expected ?? null, followDays: g?.quality.followDays ?? null },
      evidence: g ? [{ label: 'Daily snapshots', value: g.quality.snapshots + ' of ' + g.quality.expected }, { label: 'Days with follows / unfollows', value: g.quality.followDays + ' / ' + g.quality.lossDays }] : [{ label: 'Follower history', value: 'Not available' }],
      interpretation: !g ? 'No dated follower history is available.' : g.quality.missing ? g.quality.missing + ' daily snapshots are missing; missing days are excluded, never filled.' : 'Every daily snapshot in the period is present.', action: 'Sync follower counts daily.' }),
    indicator(base, { ...common, id: 'data-demographics', family: 'data-demographics', metric: 'Demographic breakdown availability', definition: 'Available follower and reached breakdowns by country, age and gender (C02)', algorithm: 'C02 cell states',
      state: !a ? 'unavailable' : availableCells ? 'available' : 'insufficient', coverage: mainCells.length ? availableCells / mainCells.length : null, sampleCount: availableCells,
      evidence: [{ label: 'Breakdowns available', value: availableCells + ' of ' + mainCells.length }, { label: 'Engaged-audience breakdowns', value: a ? String(a.cells.filter(c => c.population === 'engaged' && c.state === 'available').length) : '0' }],
      interpretation: !a ? 'No audience demographics were supplied.' : availableCells + ' of ' + mainCells.length + ' follower and reached breakdowns are available.', action: 'Collect demographics with collection dates and reporting windows.' }),
    indicator(base, { ...common, id: 'data-engagement', family: 'data-engagement', metric: 'Engagement data availability', definition: 'Dated account windows and eligible posts (C03)', algorithm: 'C03 availability',
      state: !e?.account ? 'unavailable' : e.windows.length || (e.current?.eligible.length ?? 0) ? 'available' : 'insufficient', sampleCount: e?.current?.eligible.length ?? 0,
      evidence: [{ label: 'Dated account windows', value: String(e?.windows.length ?? 0) }, { label: 'Undated records', value: String(e?.undated.length ?? 0) }, { label: 'Eligible posts', value: String(e?.current?.eligible.length ?? 0) }],
      interpretation: !e?.account ? 'No engagement records were supplied.' : e.windows.length ? 'Dated engagement windows are available.' : 'Engagement records have no reporting window, so they cannot be compared over time.', action: 'Collect account insights for exact, consecutive reporting windows.' }),
    indicator(base, { ...common, id: 'data-validation', family: 'data-validation', metric: 'Validation and compatibility', definition: 'Records refused for account, provenance, timezone, period or definition mismatches, and conflicting duplicates', algorithm: 'C01–C04 validation and component ownership checks',
      state: x.rejections.some(r => /mismatch/.test(r.reason)) ? 'invalid' : 'available', sampleCount: rejected.length,
      evidence: [{ label: 'Rejected components or records', value: String(rejected.length) }, ...(x.rejections.length ? [{ label: 'Components refused', value: x.rejections.map(r => r.component).join(', ') }] : [])],
      interpretation: rejected.length ? rejected.length + ' records or components were excluded: ' + [...new Set(rejected)].slice(0, 4).join('; ') + '.' : 'No records were rejected.',
      limitations: ['Excluded data is never mixed into results.'], action: rejected.length ? 'Review the excluded sources before relying on the affected indicators.' : 'No action needed.' }),
  ]
}
/** Incremental audience-quality evaluation over prepared inputs. */
export function evaluateQuality(x: QualityInputs) {
  const base = { account: x.profile.account, provenance: x.profile.provenance === 'simulated' ? 'Simulated example data' : 'Measured provider sample' }
  const rej = (c: string) => x.rejections.find(r => r.component === c)?.reason ?? null
  const growth = growthIndicators({ input: x.growth, account: base.account, provenance: base.provenance, cutoff: x.asOf, period: x.period, posts: x.posts, events: x.events })
  if (rej('Follower history')) for (const i of growth.indicators) if (i.kind === 'check') { i.state = 'invalid'; i.interpretation = 'Follower history was rejected: ' + rej('Follower history') + '.' }
  const indicators = [...growth.indicators, ...compositionIndicators(x.audience, base, rej('Audience demographics')), ...engagementIndicators(x.engagement, base, rej('Engagement')), ...dataIndicators(x, base)]
  return { account: base.account, provenance: x.profile.provenance, label: x.profile.label, asOf: x.asOf, period: x.period, indicators, days: growth.days as DayEvaluation[], events: x.events,
    notes: x.profile.notes ?? [], ...synthesize(indicators, growth.days) }
}
export type QualityAnalysis = ReturnType<typeof evaluateQuality>
export const analyzeQuality = (input: unknown, asOf: string, period: Period) => { const x = prepareQualityInputs(input, asOf, period); return x ? evaluateQuality(x) : null }
