import type { EngagementAnalysis } from '../engagement/engine.ts'
import { basisLabels } from '../engagement/contracts.ts'
import { qualityConfig, type Indicator } from './contracts.ts'
import { fmt, indicator, pct } from './indicator.ts'
const noPenalty = 'Engagement levels are never used to judge whether followers are genuine: high engagement does not prove it and low engagement does not disprove it.'
/** Engagement indicators reuse C03 results; all are descriptive except the engaged-account subset consistency check. */
export function engagementIndicators(a: EngagementAnalysis | null, base: { account: string; provenance: string }, rejection: string | null): Indicator[] {
  if (!a || !a.account) return [indicator(base, { id: 'engagement', dimension: 'engagement', family: 'engagement-level', kind: 'descriptive', metric: 'Engagement', definition: 'C03 engagement results', algorithm: 'C03 engine',
    window: 'Not available', state: rejection ? 'invalid' : 'unavailable', interpretation: rejection ? 'Engagement records were rejected: ' + rejection + '.' : 'No engagement records were supplied.', action: 'Collect account and post insights with their reporting windows.' })]
  const out: Indicator[] = [], pc = a.periodComparison, w = pc.current ?? a.undated.find(x => x.intensity.value !== null) ?? null
  out.push(indicator(base, { id: 'engagement-rate', dimension: 'engagement', family: 'engagement-level', kind: 'descriptive', metric: 'Interactions per reach (account level)', definition: '100 × interactions ÷ accounts reached in one window (C03)',
    algorithm: 'C03 account window and period comparison', window: w?.label ?? 'No window', baseline: pc.state === 'available' ? pc.previous!.label : null, state: w?.intensity.value != null ? 'available' : 'unavailable',
    values: { rate: w?.intensity.value ?? null, change: pc.changes.intensity?.absolute ?? null }, sampleCount: w ? 1 : 0,
    evidence: [{ label: 'Interactions per reach', value: w?.intensity.value != null ? fmt(w.intensity.value, 2) + '%' : 'Unavailable' }, ...(pc.changes.intensity ? [{ label: 'Change from previous period', value: fmt(pc.changes.intensity.absolute, 2) + ' pp' }] : [])],
    interpretation: w?.intensity.value != null ? 'Your account-level interaction intensity is ' + fmt(w.intensity.value, 2) + '%' + (pc.changes.intensity ? ', ' + fmt(pc.changes.intensity.absolute, 2) + ' pp from the previous period.' : w.start === null ? ' in a record without a reporting window, so it has no comparison.' : '.') : 'Account-level interaction intensity is unavailable: ' + (w?.intensity.reason ?? pc.reason) + '.',
    limitations: [noPenalty, 'Interaction counts are actions, not distinct people.'], action: 'See Engagement Analytics for the full engagement view.' }))
  const subsetWindows = [...a.windows, ...a.undated].filter(x => x.engagedShare.value !== null)
  const conflict = subsetWindows.find(x => x.engagedShare.exceedsReach)
  out.push(indicator(base, { id: 'engaged-subset', dimension: 'engagement', family: 'engaged-subset', kind: 'check', metric: 'Accounts engaged within accounts reached', definition: 'Accounts engaged ÷ accounts reached should not exceed 100% under the provider definition',
    algorithm: 'Definition consistency check (C03 engaged-account share)', window: subsetWindows.map(x => x.label).join('; ') || 'No window', state: !subsetWindows.length ? 'unavailable' : conflict ? 'investigate' : 'no-unusual',
    values: { windows: subsetWindows.length, share: conflict?.engagedShare.value ?? null }, sampleCount: subsetWindows.length,
    evidence: [{ label: 'Windows checked', value: String(subsetWindows.length) }, ...(conflict ? [{ label: 'Engaged-account share', value: fmt(conflict.engagedShare.value, 1) + '% in ' + conflict.label }] : [])],
    interpretation: !subsetWindows.length ? 'Accounts engaged and accounts reached are not both available in any window.' : conflict ? 'Accounts engaged exceed accounts reached in ' + conflict.label + ', which conflicts with the provider definition.' : 'Accounts engaged stay within accounts reached in every checked window.',
    alternatives: conflict ? ['Metrics collected at different times', 'Different paid or organic scopes', 'A provider reporting correction'] : [], limitations: ['A reporting-consistency check, not an audience judgement.'],
    action: conflict ? 'Check that both metrics come from the same export, window and scope.' : !subsetWindows.length ? 'Collect accounts engaged alongside accounts reached.' : 'No action needed from this check.' }))
  const c = a.current
  if (!c || c.state !== 'available' || !c.concentration) {
    out.push(indicator(base, { id: 'engagement-concentration', dimension: 'engagement', family: 'engagement-concentration', kind: 'descriptive', metric: 'Interaction concentration across posts', definition: 'C03 contribution shares of eligible posts', algorithm: 'C03 concentration (reused)',
      window: c?.label ?? 'No post cohort', state: 'unavailable', interpretation: 'Post-level concentration is unavailable: ' + (c?.reason ?? 'no timestamped post observations were supplied') + '.', limitations: [noPenalty], action: 'Collect post insights with publication and observation times.' }))
    return out
  }
  const k = c.concentration, d = c.dependency, notable = (k.top1 ?? 0) >= qualityConfig.concentrationNotable && c.eligible.length >= 3
  const win = c.label + ' · ' + basisLabels[String(c.basis)]
  const shared = { dimension: 'engagement' as const, family: 'engagement-concentration', kind: 'descriptive' as const, algorithm: 'C03 concentration (reused)', window: win, state: 'available' as const, notable, sampleCount: c.eligible.length, coverage: c.coverage,
    alternatives: notable ? ['One post reached far more people (normal for social distribution)', 'A post promoted or shared widely'] : [], limitations: ['Top-post share and HHI describe the same concentration; together they are one piece of evidence.', 'Concentration is not a sign of manipulation.', noPenalty] }
  out.push(indicator(base, { ...shared, id: 'engagement-top-share', metric: 'Leading post contribution', definition: 'Interactions of the top post (and top three) ÷ all eligible-post interactions',
    values: { top1: k.top1, top3: k.top3, weighted: c.aggregate.weighted, weightedWithout: d?.weightedWithout ?? null, median: c.stats.median },
    evidence: [{ label: 'Top post', value: pct(k.top1) }, { label: 'Top three posts', value: pct(k.top3) }, { label: 'Weighted rate with / without top post', value: fmt(c.aggregate.weighted, 2) + '% / ' + fmt(d?.weightedWithout ?? null, 2) + '%' }, { label: 'Median post rate', value: fmt(c.stats.median, 2) + '%' }],
    interpretation: notable ? 'One post accounts for ' + pct(k.top1) + ' of observed interactions; your typical post had a median rate of ' + fmt(c.stats.median, 2) + '%.' : 'Interactions are spread across several posts.',
    action: notable ? 'Plan from your typical post and review what made the top post different.' : 'No action needed.' }))
  out.push(indicator(base, { ...shared, id: 'engagement-hhi', metric: 'Interaction concentration index', definition: 'HHI = Σ shareᵢ² and effective contributing posts = 1 ÷ HHI',
    values: { hhi: k.hhi, effective: k.effective }, evidence: [{ label: 'HHI', value: fmt(k.hhi, 3) }, { label: 'Effective contributing posts', value: fmt(k.effective, 1) + ' of ' + c.eligible.length }],
    interpretation: 'Interactions behave as if spread across ' + fmt(k.effective, 1) + ' equally contributing posts.', action: 'No separate action; see the leading-post contribution.' }))
  out.push(indicator(base, { id: 'engagement-variability', dimension: 'engagement', family: 'engagement-consistency', kind: 'descriptive', metric: 'Post-to-post engagement variability', definition: 'Median, MAD and IQR of post interactions per reach, against the previous cohort (C03)',
    algorithm: 'C03 robust baseline and cohort comparison', window: win, baseline: a.previous?.label ?? null, state: 'available', sampleCount: c.eligible.length, coverage: c.coverage,
    values: { median: c.stats.median, mad: c.stats.mad, iqr: c.stats.iqr, madChange: a.cohortComparison?.mad?.absolute ?? null },
    evidence: [{ label: 'Median / MAD / IQR', value: fmt(c.stats.median, 2) + '% / ' + fmt(c.stats.mad, 2) + ' / ' + fmt(c.stats.iqr, 2) + ' pp' }, ...(a.cohortComparison?.state === 'available' ? [{ label: 'MAD change vs previous cohort', value: fmt(a.cohortComparison.mad!.absolute, 2) + ' pp' }] : [])],
    interpretation: 'Typical post interaction intensity is ' + fmt(c.stats.median, 2) + '% with a MAD of ' + fmt(c.stats.mad, 2) + ' points.' + (a.cohortComparison?.state === 'available' ? '' : ' A previous-cohort comparison is unavailable: ' + (a.cohortComparison?.reason ?? 'no previous cohort') + '.'),
    limitations: [noPenalty], action: 'See Engagement Analytics for the full distribution.' }))
  return out
}
