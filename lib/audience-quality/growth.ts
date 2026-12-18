import { analyzeGrowth } from '../growth/engine.ts'
import { dayNumber, isoDay, metricKey, normalize, type Context } from '../growth/contracts.ts'
import { localParts } from '../publishing-intelligence/timezone.ts'
import { midrankPercentile } from '../engagement/statistics.ts'
import type { Item } from '../content-intelligence/performance.ts'
import { qualityConfig, type ContextEvent, type Indicator, type Period } from './contracts.ts'
import { fmt, indicator, signed } from './indicator.ts'
import { modifiedZ, persistence, reconcile, reconciliationTolerance, type ZResult } from './statistics.ts'
export interface DayEvaluation {
  /** The day during which the change happened (between the snapshots of this day and the next). */
  date: string
  change: number
  baselineFrom: string | null
  baselineTo: string | null
  result: ZResult
  flagged: boolean
  context: { follows: number | null; unfollows: number | null; reach: number | null; posts: { id: string; title: string | null; views: number | null; percentile: number | null; paid: boolean }[]; events: ContextEvent[] }
}
const zoneOf = (c: Context) => c.zone
/**
 * Growth consistency from C01. Daily changes come from C01's 60-day series (only intervals with both boundary snapshots).
 * Each change in the selected period is screened against up to 28 preceding complete changes: the evaluated day and any later
 * day are never in its baseline. Context comes from explicit flows, daily reach, published content and creator events.
 */
export function prepareGrowth(input: { context: Context; records: readonly unknown[] } | null, cutoff: string, period: Period) {
  if (!input) return null
  const end = dayNumber(cutoff)
  return { context: input.context, g60: analyzeGrowth(input.records, input.context, cutoff, 60), gP: analyzeGrowth(input.records, input.context, cutoff, period), norm: normalize(input.records, input.context, end),
    collected: input.records.map(r => (r as { observedAt?: unknown }).observedAt).filter((v): v is string => typeof v === 'string').sort().at(-1) ?? null }
}
export type PreparedGrowth = ReturnType<typeof prepareGrowth>
export function growthIndicators(o: { input: PreparedGrowth; account: string; provenance: string; cutoff: string; period: Period;
  posts: readonly Item[]; events: readonly ContextEvent[] }) {
  const base = { account: o.account, provenance: o.provenance }, end = dayNumber(o.cutoff), window = 'Daily changes during the last ' + o.period + ' completed days to ' + isoDay(end - 1)
  const common = { dimension: 'growth' as const, window }
  if (!o.input) {
    const reason = 'no follower history was supplied'
    return { days: [] as DayEvaluation[], indicators: [
      indicator(base, { ...common, id: 'growth-screening', family: 'follower-series', kind: 'check', metric: 'Daily follower change', definition: 'Change between consecutive daily follower snapshots', algorithm: 'Modified Z-score screening', state: 'unavailable', interpretation: 'Recent growth cannot be screened because ' + reason + '.', action: 'Collect a dated daily follower count for at least ' + (qualityConfig.minBaseline + 1) + ' consecutive days.' }),
      indicator(base, { ...common, id: 'follower-flow', family: 'follower-flow', kind: 'check', metric: 'Follower-flow reconciliation', definition: 'Observed net change minus (follows − unfollows)', algorithm: 'Balance reconciliation', state: 'unavailable', interpretation: 'Reconciliation is unavailable because ' + reason + '.', action: 'Collect daily follower counts together with daily follows and unfollows.' }),
    ] }
  }
  const { context, g60, gP, norm, collected } = o.input
  if (!g60.data || !gP.data) {
    const st = g60.status === 'incompatible period' ? 'incompatible' as const : 'invalid' as const, why = 'C01 validation reported ' + g60.status + ' (' + Object.entries(g60.issues).filter(([, n]) => n).map(([k, n]) => n + ' ' + k).join(', ') + ')'
    return { days: [], indicators: [
      indicator(base, { ...common, id: 'growth-screening', family: 'follower-series', kind: 'check', metric: 'Daily follower change', definition: 'Change between consecutive daily follower snapshots', algorithm: 'Modified Z-score screening', state: st, collectedAt: collected, interpretation: 'Growth was not screened: ' + why + '. Partial results are not shown.', alternatives: [], limitations: ['Records from another account, source or provenance, and conflicting duplicates, stop the analysis instead of being mixed in.'], action: 'Review the follower records for mismatched accounts, sources, provenance or conflicting values.' }),
      indicator(base, { ...common, id: 'follower-flow', family: 'follower-flow', kind: 'check', metric: 'Follower-flow reconciliation', definition: 'Observed net change minus (follows − unfollows)', algorithm: 'Balance reconciliation', state: st, collectedAt: collected, interpretation: 'Reconciliation was not performed: ' + why + '.', action: 'Correct the follower records, then review again.' }),
    ] }
  }
  const get = (metric: 'follows' | 'unfollows' | 'dailyReach', d: number) => norm.records.get(metricKey(metric, d, d + 1)) ?? null
  const changes = g60.data.current.series.filter(s => s.change !== null).map(s => ({ boundary: dayNumber(s.date), activity: dayNumber(s.date) - 1, x: s.change! }))
  const viewsSorted = o.posts.map(p => p.values.views).filter((v): v is number => v !== null).sort((a, b) => a - b)
  const postDays = o.posts.filter(p => p.published !== null).map(p => ({ p, day: localParts(p.published!, zoneOf(context)).day }))
  const postsOn = (d: number) => postDays.filter(x => x.day === d || x.day === d - 1).map(x => x.p)
    .map(p => ({ id: p.id, title: p.title, views: p.values.views, percentile: p.values.views === null || !viewsSorted.length ? null : midrankPercentile(viewsSorted, p.values.views), paid: p.engagement?.paidScope === 'organic-and-paid' }))
  const days: DayEvaluation[] = changes.filter(c => c.activity >= end - o.period && c.activity < end).map(c => {
    const prior = changes.filter(b => b.boundary < c.boundary).slice(-qualityConfig.maxBaseline)
    const result = modifiedZ(c.x, prior.map(b => b.x), qualityConfig.minBaseline)
    const flagged = result.state === 'score' ? Math.abs(result.z) >= qualityConfig.zThreshold : result.state === 'flat' ? result.outside : false
    return { date: isoDay(c.activity), change: c.x, baselineFrom: prior[0] ? isoDay(prior[0].activity) : null, baselineTo: prior.at(-1) ? isoDay(prior.at(-1)!.activity) : null, result, flagged,
      context: { follows: get('follows', c.activity), unfollows: get('unfollows', c.activity), reach: get('dailyReach', c.activity), posts: postsOn(c.activity), events: o.events.filter(e => dayNumber(e.date) === c.activity || dayNumber(e.date) === c.activity - 1) } }
  })
  // Every day in the period is an interval; missing changes and short baselines are not evaluated (null), never "normal".
  const byDay = new Map(days.map(d => [d.date, d]))
  const flags = Array.from({ length: o.period }, (_, i) => { const d = byDay.get(isoDay(end - o.period + i)); return !d || d.result.state === 'insufficient' ? null : d.flagged })
  const p = persistence(flags), flaggedDays = days.filter(d => d.flagged), w = gP.data.current
  const scored = days.filter(d => d.result.state !== 'insufficient')
  const screeningState = !scored.length ? 'insufficient' as const : flaggedDays.length ? 'investigate' as const : 'no-unusual' as const
  const largest = [...flaggedDays].sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || (a.date < b.date ? -1 : 1))[0]
  const baseOf = (d: DayEvaluation) => d.result.state === 'insufficient' ? d.change : d.result.median
  const zText = (d: DayEvaluation) => d.result.state === 'score' ? 'modified Z ' + fmt(d.result.z, 2) : d.result.state === 'flat' ? 'flat baseline (MAD 0), deviation ' + signed(d.result.deviation) : 'not scored'
  const hasContext = (d: DayEvaluation) => d.context.posts.some(x => (x.percentile ?? 0) >= qualityConfig.highPerformingPercentile) || d.context.events.length > 0 || d.context.posts.some(x => x.paid)
  const indicators: Indicator[] = [
    indicator(base, { ...common, id: 'growth-screening', family: 'follower-series', kind: 'check', metric: 'Daily follower change', definition: 'Change between consecutive daily follower snapshots (C01)',
      algorithm: 'Modified Z-score M = 0.67448975·(x − median)/MAD against up to ' + qualityConfig.maxBaseline + ' preceding complete days; |M| ≥ ' + qualityConfig.zThreshold + ' flags (exploratory). With MAD 0, a change outside every baseline value is flagged as a flat-baseline deviation.',
      baseline: 'Up to ' + qualityConfig.maxBaseline + ' preceding complete daily changes, at least ' + qualityConfig.minBaseline + ', excluding the evaluated day', state: screeningState, collectedAt: collected,
      sampleCount: scored.length, coverage: o.period ? scored.length / o.period : null, values: { evaluated: scored.length, flagged: flaggedDays.length, largestChange: largest?.change ?? null },
      evidence: [{ label: 'Days screened', value: scored.length + ' of ' + o.period }, { label: 'Days outside the usual range', value: String(flaggedDays.length) },
        ...(largest ? [{ label: 'Largest flagged change', value: signed(largest.change) + ' followers on ' + largest.date + ' (' + zText(largest) + ')' }] : [])],
      interpretation: screeningState === 'insufficient' ? 'Recent growth could not be screened: each day needs ' + qualityConfig.minBaseline + ' earlier complete daily changes, and only ' + changes.length + ' complete changes exist in the retained history.'
        : flaggedDays.length ? flaggedDays.length + ' daily change' + (flaggedDays.length === 1 ? ' was' : 's were') + ' outside your recent range.' +
          (flaggedDays.some(d => d.change > baseOf(d)) ? ' Follower growth was higher than your recent baseline on ' + flaggedDays.filter(d => d.change > baseOf(d)).map(d => d.date).join(', ') + '.' : '') +
          (flaggedDays.some(d => d.change < baseOf(d)) ? ' Follower change was lower than your recent baseline on ' + flaggedDays.filter(d => d.change < baseOf(d)).map(d => d.date).join(', ') + '.' : '')
        : 'No daily change in the screened days was outside your recent range under the modified Z-score rule.',
      alternatives: flaggedDays.length ? ['A high-performing post or Reel', 'A promotion, collaboration or media mention', 'Seasonal interest', 'Platform corrections, account removals or reporting timing'] : [],
      limitations: ['A screening threshold of ' + qualityConfig.zThreshold + ' is exploratory, not a probability or a calibrated risk level.', 'Aggregate counts cannot show whether individual followers are genuine.', ...(flaggedDays.some(d => !hasContext(d)) ? ['No content, promotion or creator context was recorded for some flagged days.'] : [])],
      action: flaggedDays.length ? 'Review the content, promotions and acquisition records around the flagged dates.' : screeningState === 'insufficient' ? 'Keep collecting daily follower counts; screening starts once ' + qualityConfig.minBaseline + ' earlier complete days exist.' : 'No action needed from this check.' }),
    indicator(base, { ...common, id: 'growth-persistence', family: 'follower-series', kind: 'check', metric: 'Share of screened days flagged', definition: 'Flagged screened days ÷ screened days, over non-overlapping daily intervals',
      algorithm: 'Descriptive persistence fraction and longest consecutive run', baseline: 'Same screening as above', state: !p.evaluated ? 'insufficient' : p.flagged >= 2 ? 'investigate' : 'no-unusual', collectedAt: collected,
      sampleCount: p.evaluated, coverage: o.period ? p.evaluated / o.period : null, values: { evaluated: p.evaluated, flagged: p.flagged, fraction: p.fraction, longestRun: p.longestRun },
      evidence: [{ label: 'Flagged / screened days', value: p.flagged + ' / ' + p.evaluated }, { label: 'Fraction', value: p.fraction === null ? 'Unavailable' : fmt(100 * p.fraction, 1) + '%' }, { label: 'Longest consecutive run', value: String(p.longestRun) }],
      interpretation: !p.evaluated ? 'No day could be screened.' : p.flagged >= 2 ? 'Unusual daily changes repeated on ' + p.flagged + ' of ' + p.evaluated + ' screened days.' : p.flagged === 1 ? 'The flagged change was isolated.' : 'No screened day was flagged.',
      alternatives: p.flagged >= 2 ? ['A run of successful content', 'An ongoing campaign or collaboration', 'Repeated reporting corrections'] : [],
      limitations: ['A descriptive fraction, not the probability of any behaviour.', 'Unscreened days are excluded, not counted as normal.'], action: p.flagged >= 2 ? 'Compare the flagged dates with your publishing and campaign calendar.' : 'No action needed from this check.' }),
    indicator(base, { ...common, id: 'growth-summary', family: 'follower-series', kind: 'descriptive', metric: 'Follower growth summary', definition: 'C01 net change, median daily change, MAD, IQR and velocity for the period',
      algorithm: 'C01 growth engine', state: w.net === null && w.daily.n === 0 ? 'insufficient' : 'available', collectedAt: collected, sampleCount: w.daily.n, coverage: w.quality.dailyCoverage,
      values: { net: w.net, median: w.daily.median, mad: w.daily.mad, iqr: w.daily.iqr, velocity: w.velocity, concentration: w.daily.concentration },
      evidence: [{ label: 'Net change', value: w.net === null ? 'Unavailable' : signed(w.net) }, { label: 'Median daily change', value: fmt(w.daily.median, 1) }, { label: 'MAD / IQR', value: fmt(w.daily.mad, 1) + ' / ' + fmt(w.daily.iqr, 1) },
        { label: 'Snapshots', value: w.quality.snapshots + ' of ' + w.quality.expected }],
      interpretation: 'Context for the screening above, from the same follower series (not separate evidence).', limitations: ['Shares the follower series with the screening checks.'], action: 'See Growth Analytics for the full growth view.' }),
  ]
  // Reconciliation uses the selected period's opening and closing balances and C01's complete gross flows only.
  const r = reconcile(w.opening, w.closing, w.gross, w.losses)
  const tol = r ? reconciliationTolerance(w.gross!, w.losses!) : null
  indicators.push(indicator(base, { ...common, id: 'follower-flow', family: 'follower-flow', kind: 'check', metric: 'Follower-flow reconciliation', window: 'Snapshots ' + w.start + ' and ' + w.end,
    definition: 'Residual = (closing − opening followers) − (follows − unfollows), using C01 daily flows', algorithm: 'Balance reconciliation with tolerance max(' + qualityConfig.reconciliationTolerance.absolute + ', ' + 100 * qualityConfig.reconciliationTolerance.relative + '% of gross flows)',
    state: !r ? (w.net === null ? 'insufficient' : 'unavailable') : Math.abs(r.residual) > tol! ? 'investigate' : 'no-unusual', collectedAt: collected, sampleCount: w.quality.followDays, coverage: o.period ? Math.min(w.quality.followDays, w.quality.lossDays) / o.period : null,
    values: { opening: w.opening, closing: w.closing, follows: w.gross, unfollows: w.losses, observed: r?.observed ?? null, reported: r?.reported ?? null, residual: r?.residual ?? null, tolerance: tol, discrepancyDays: w.discrepancyDays },
    evidence: r ? [{ label: 'Observed net change', value: signed(r.observed) }, { label: 'Follows − unfollows', value: fmt(w.gross, 0) + ' − ' + fmt(w.losses, 0) + ' = ' + signed(r.reported) }, { label: 'Residual', value: signed(r.residual) + ' (tolerance ' + fmt(tol, 1) + ')' },
      { label: 'Days with a daily difference', value: String(w.discrepancyDays) }] : [{ label: 'Follow days / unfollow days', value: w.quality.followDays + ' / ' + w.quality.lossDays + ' of ' + o.period }],
    interpretation: !r ? (w.net === null ? 'Opening or closing balance is missing, so the period cannot be reconciled.' : 'Gross follows and unfollows are not available for every day, so the balance cannot be reconciled. Net change alone does not reveal gross flows.')
      : Math.abs(r.residual) > tol! ? 'The follower balance differs from the reported flows by ' + signed(r.residual) + '. This is a reconciliation difference.' : 'The follower balance matches the reported follows and unfollows within tolerance.',
    alternatives: r && Math.abs(r.residual) > tol! ? ['Reporting timing between the count and the flow metrics', 'Provider corrections', 'Accounts removed or deactivated by the platform', 'Different metric definitions'] : [],
    limitations: ['A residual is not evidence of purchased followers.', 'Balances are never adjusted to match.'], action: r && Math.abs(r.residual) > tol! ? 'Compare the daily differences with the provider export and check whether collection times align.' : !r ? 'Collect daily follows and unfollows with the follower count.' : 'No action needed from this check.' }))
  return { days, indicators }
}
