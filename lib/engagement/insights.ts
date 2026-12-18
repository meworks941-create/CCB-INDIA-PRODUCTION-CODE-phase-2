import { basisLabels, engagementConfig, formatLabels, rateDefinitions, scopeLabels } from './contracts.ts'
import type { EngagementAnalysis } from './engine.ts'
import { tierLabels } from './media.ts'
export type InsightCategory = 'concentration' | 'typical' | 'intensity' | 'consistency' | 'format' | 'period' | 'data-limitation'
export interface EngagementInsight {
  id: string
  category: InsightCategory
  title: string
  evidence: { label: string; value: string }[]
  definition: string
  period: string
  sample: string
  explanation: string
  action: string
  limitations: string[]
  priority: number
  provenance: string
}
export const num = (v: number | null, digits = 2) => v === null ? 'Unavailable' : v.toLocaleString('en-IN', { maximumFractionDigits: digits })
export const pctText = (v: number | null, digits = 2) => v === null ? 'Unavailable' : num(v, digits) + '%'
export const ppText = (v: number) => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + num(Math.abs(v)) + ' pp'
export const relText = (v: number | null) => v === null ? 'undefined (zero baseline)' : (v > 0 ? '+' : v < 0 ? '\u2212' : '') + num(Math.abs(v), 1) + '%'
const noCause = 'Observational and descriptive: it does not establish cause, statistical significance, audience authenticity or purchase intent.'
/** Deterministic, prioritized insights. Overlapping findings are merged so one fact never fills several cards. */
export function engagementInsights(a: EngagementAnalysis): EngagementInsight[] {
  if (!a.account) return []
  const provenance = a.provenance === 'simulated' ? 'Simulated example data' : 'Measured provider sample'
  const def = rateDefinitions[a.options.definition]
  const out: EngagementInsight[] = []
  const add = (i: Omit<EngagementInsight, 'provenance' | 'definition'> & { definition?: string }) => out.push({ definition: def.label + ': ' + def.formula, ...i, provenance })
  const c = a.current, cmp = a.cohortComparison
  const cohortPeriod = c ? c.label + ' · ' + basisLabels[String(c.basis)] + ' · ' + scopeLabels[c.scope] : 'No cohort'
  const sample = c ? c.eligible.length + ' of ' + c.items.length + ' published items eligible (' + tierLabels[c.tier].toLowerCase() + ')' : 'No published items'
  const unequal = c && c.basis === 'lifetime' && !c.ages.compatible ? ['Lifetime totals of posts with unequal ages are compared; newer posts have had less time to accumulate interactions.'] : []
  let concentrated = false
  if (c?.concentration && c.dependency && c.eligible.length >= engagementConfig.concentrationMinPosts && (c.concentration.top1 ?? 0) >= engagementConfig.concentrationNotable) {
    concentrated = true
    const d = c.dependency
    add({ id: 'concentration', category: 'concentration', priority: 10, title: 'Interactions are concentrated in one post',
      evidence: [{ label: 'Top post share', value: pctText(100 * c.concentration.top1!, 1) }, { label: 'Effective contributing posts', value: num(c.concentration.effective, 1) },
        { label: 'Weighted rate, all posts', value: pctText(c.aggregate.weighted) }, { label: 'Weighted rate without top post', value: pctText(d.weightedWithout) }],
      period: cohortPeriod, sample,
      explanation: (d.top.title ?? d.top.id) + ' contributed ' + pctText(100 * c.concentration.top1!, 1) + ' of the ' + num(c.concentration.total, 0) + ' interactions observed in this cohort. ' +
        'The median post had ' + num(d.medianInteractions, 0) + ' interactions and a median rate of ' + pctText(c.stats.median) + '.' +
        (d.weightedWithout !== null ? ' Without that post, the exposure-weighted rate is ' + pctText(d.weightedWithout) + ' instead of ' + pctText(c.aggregate.weighted) + '.' : ''),
      action: 'Plan from your typical post performance, and review what was different about the top post before trying to repeat it.',
      limitations: ['A large contribution is not evidence of manipulation or of poor performance elsewhere.', 'The difference with and without the top post is descriptive, not a forecast.', ...unequal] })
  }
  if (!concentrated && c && c.eligible.length >= engagementConfig.descriptiveMax + 1 && c.stats.mean !== null && c.stats.median !== null &&
      Math.abs(c.stats.mean - c.stats.median) > Math.max(c.stats.mad ?? 0, 1e-9))
    add({ id: 'typical-vs-mean', category: 'typical', priority: 20, title: 'Typical post engagement differs from the average',
      evidence: [{ label: 'Median post rate', value: pctText(c.stats.median) }, { label: 'Mean post rate', value: pctText(c.stats.mean) }, { label: 'MAD', value: num(c.stats.mad) + ' pp' }],
      period: cohortPeriod, sample,
      explanation: 'The mean post rate (' + pctText(c.stats.mean) + ') is further from the median (' + pctText(c.stats.median) + ') than the typical deviation of ' + num(c.stats.mad) + ' percentage points, so a few posts pull the average.',
      action: 'Use the median when setting expectations for your next post.', limitations: [noCause, ...unequal] })
  const pc = a.periodComparison
  if (pc.state === 'available') {
    const ch = pc.changes, label = rateDefinitions.reach.label
    const both = (x: typeof ch.intensity, y: typeof ch.reach) => x && y
    if (both(ch.intensity, ch.reach) && ch.intensity!.absolute > 0 && ch.reach!.absolute < 0)
      add({ id: 'rate-up-reach-down', category: 'period', priority: 15, title: 'Interactions per reach increased while reach declined', definition: label + ': ' + rateDefinitions.reach.formula,
        evidence: [{ label: label, value: pctText(ch.intensity!.previous) + ' → ' + pctText(ch.intensity!.current) }, { label: 'Rate change', value: ppText(ch.intensity!.absolute) + ' (' + relText(ch.intensity!.relative) + ')' },
          { label: 'Accounts reached', value: num(ch.reach!.previous, 0) + ' → ' + num(ch.reach!.current, 0) }],
        period: pc.previous!.label + ' versus ' + pc.current!.label, sample: 'Account-level totals for two complete, non-overlapping ' + pc.period + '-day periods',
        explanation: 'Fewer accounts were reached, and each reached account generated more interactions on average.',
        action: 'Check whether reach fell outside your usual audience. Your content may be engaging the accounts it still reaches, so test ways to widen distribution.',
        limitations: ['A smaller, closer audience often interacts at a higher rate, so the rate rise may partly reflect who was reached.', noCause] })
    else if (both(ch.intensity, ch.totalInteractions) && ch.totalInteractions!.absolute > 0 && ch.intensity!.absolute < 0)
      add({ id: 'interactions-up-rate-down', category: 'period', priority: 15, title: 'Total interactions increased while interactions per reach declined', definition: label + ': ' + rateDefinitions.reach.formula,
        evidence: [{ label: 'Total interactions', value: num(ch.totalInteractions!.previous, 0) + ' → ' + num(ch.totalInteractions!.current, 0) }, { label: label, value: pctText(ch.intensity!.previous) + ' → ' + pctText(ch.intensity!.current) },
          { label: 'Rate change', value: ppText(ch.intensity!.absolute) + ' (' + relText(ch.intensity!.relative) + ')' }],
        period: pc.previous!.label + ' versus ' + pc.current!.label, sample: 'Account-level totals for two complete, non-overlapping ' + pc.period + '-day periods',
        explanation: 'Reach grew faster than interactions: more accounts saw your content, and a smaller share of that exposure produced interactions.',
        action: 'Review which content drove the extra reach and whether it suits your core audience before changing your plan.', limitations: [noCause] })
    else if (ch.intensity && Math.abs(ch.intensity.absolute) > 0)
      add({ id: 'period-rate', category: 'period', priority: 30, title: 'Interactions per reach ' + (ch.intensity.absolute > 0 ? 'increased' : 'decreased') + ' from the previous period', definition: label + ': ' + rateDefinitions.reach.formula,
        evidence: [{ label: label, value: pctText(ch.intensity.previous) + ' → ' + pctText(ch.intensity.current) }, { label: 'Change', value: ppText(ch.intensity.absolute) + ' (' + relText(ch.intensity.relative) + ')' }],
        period: pc.previous!.label + ' versus ' + pc.current!.label, sample: 'Account-level totals for two complete, non-overlapping ' + pc.period + '-day periods',
        explanation: 'The rate moved ' + ppText(ch.intensity.absolute) + '. The relative change is ' + relText(ch.intensity.relative) + '. Percentage points and percent are different measures.',
        action: 'Compare the content published in each period to see what differed.', limitations: [noCause] })
  }
  if (cmp?.state === 'available' && c) {
    const save = cmp.saves, share = cmp.shares, threshold = 100 * engagementConfig.intensityRelativeChange
    const strong = [['saves', save], ['shares', share]].filter(([, x]) => x && typeof x === 'object' && x.relative !== null && Math.abs(x.relative) >= threshold) as [string, NonNullable<typeof save>][]
    if (strong.length)
      add({ id: 'action-intensity', category: 'intensity', priority: 25, definition: 'Median saves and shares per 1,000 accounts reached, per post',
        title: (strong.length === 2 && Math.sign(strong[0][1].absolute) === Math.sign(strong[1][1].absolute)
          ? 'Save and share intensity ' + (strong[0][1].absolute > 0 ? 'rose' : 'fell')
          : strong.map(([k, x], n) => (n ? k.slice(0, -1) : k === 'saves' ? 'Save' : 'Share') + ' intensity ' + (x.absolute > 0 ? 'rose' : 'fell')).join(' and ')) + ' compared with your previous period',
        evidence: strong.map(([k, x]) => ({ label: 'Median ' + k + ' per 1,000 reached', value: num(x.previous) + ' → ' + num(x.current) + ' (' + relText(x.relative) + ')' })),
        period: a.previous!.label + ' versus ' + c.label, sample: c.eligible.length + ' current and ' + a.previous!.eligible.length + ' previous eligible posts',
        explanation: 'Compared with your own previous cohort, the typical post received ' + strong.map(([k, x]) => (x.absolute > 0 ? 'more ' : 'fewer ') + k).join(' and ') + ' per 1,000 accounts reached.',
        action: strong.some(([, x]) => x.absolute > 0) ? 'Note the topics and formats of the recent posts with the highest save and share intensity, and test more of them.'
          : 'Review whether recent posts offer as much to save or share, such as practical checklists or references.',
        limitations: ['Saves and shares count actions, not unique people, purchases or verified intent.', 'Only posts that report the metric are included; unsupported formats are excluded, not counted as zero.', ...unequal] })
    if (cmp.mad && cmp.iqr && cmp.mad.previous > 0 && Math.abs(cmp.mad.relative ?? 0) >= threshold && Math.sign(cmp.mad.absolute) === Math.sign(cmp.iqr.absolute))
      add({ id: 'consistency', category: 'consistency', priority: 35, title: 'Post-to-post engagement became ' + (cmp.mad.absolute < 0 ? 'more' : 'less') + ' consistent',
        evidence: [{ label: 'MAD', value: num(cmp.mad.previous) + ' → ' + num(cmp.mad.current) + ' pp' }, { label: 'IQR', value: num(cmp.iqr.previous) + ' → ' + num(cmp.iqr.current) + ' pp' },
          { label: 'Posts above previous median', value: pctText(100 * (cmp.aboveBaseline ?? 0), 0) }],
        period: a.previous!.label + ' versus ' + c.label, sample: c.eligible.length + ' current and ' + a.previous!.eligible.length + ' previous eligible posts',
        explanation: 'Both the median absolute deviation and the interquartile range of post rates ' + (cmp.mad.absolute < 0 ? 'narrowed' : 'widened') + ' compared with your previous cohort.',
        action: cmp.mad.absolute < 0 ? 'Keep the publishing practices that produced the steadier results.' : 'Look at the posts at both ends of the range to see what separates them.',
        limitations: ['Compared only with your own previous cohort; no universal consistency standard is applied.', noCause] })
  }
  if (c) {
    const groups = c.formats.filter(f => f.count >= 4 && f.median !== null).sort((x, y) => y.median! - x.median! || (x.format < y.format ? -1 : 1))
    if (groups.length >= 2 && groups[0].median! > groups.at(-1)!.median!) {
      const [hi, lo] = [groups[0], groups.at(-1)!]
      add({ id: 'format-' + hi.format, category: 'format', priority: 40, title: formatLabels[hi.format] + ' show the highest observed median ' + def.label.toLowerCase() + ' in this cohort',
        evidence: groups.map(g => ({ label: formatLabels[g.format] + ' (' + g.count + ')', value: 'median ' + pctText(g.median) + ' · weighted ' + pctText(g.weighted) })),
        period: cohortPeriod, sample: groups.map(g => g.count + ' ' + formatLabels[g.format].toLowerCase()).join(', '),
        explanation: formatLabels[hi.format] + ' had a median of ' + pctText(hi.median) + ' against ' + pctText(lo.median) + ' for ' + formatLabels[lo.format].toLowerCase() + '.',
        action: 'Run a planned experiment: publish comparable topics as ' + formatLabels[hi.format].toLowerCase() + ' and ' + formatLabels[lo.format].toLowerCase() + ' over the next period and compare at the same post age.',
        limitations: ['Formats differ in topic, timing and distribution; the comparison does not show that a format causes higher engagement.',
          ...(groups.some(g => g.limited) ? ['At least one format has fewer than ' + engagementConfig.formatMinPosts + ' eligible posts, so treat the values as observations.'] : []), ...unequal] })
    }
  }
  if (!out.length && c && c.eligible.length > engagementConfig.descriptiveMax && c.stats.median !== null) {
    const steady = pc.state === 'available' && pc.changes.intensity ? pc.changes.intensity.absolute === 0
      ? ' Account-level interactions per reach were unchanged from the previous period.' : ' Account-level interactions per reach moved ' + ppText(pc.changes.intensity.absolute) + ' from the previous period.' : ''
    add({ id: 'typical-baseline', category: 'typical', priority: 45, title: 'Your typical post engagement',
      evidence: [{ label: 'Median post rate', value: pctText(c.stats.median) }, { label: 'Middle half of posts', value: pctText(c.stats.q1) + ' to ' + pctText(c.stats.q3) },
        { label: 'Exposure-weighted rate', value: pctText(c.aggregate.weighted) }],
      period: cohortPeriod, sample,
      explanation: 'Half of your eligible posts had a rate between ' + pctText(c.stats.q1) + ' and ' + pctText(c.stats.q3) + ', and no single post dominated interactions.' + steady,
      action: 'Use this range as your own baseline when reviewing the next posts you publish.', limitations: ['A baseline describes past posts; future posts can differ.', ...unequal] })
  }
  // Data limitations: combined into at most two cards.
  const limits: string[] = []
  if (pc.state !== 'available') limits.push('Period comparison: ' + pc.reason + '.')
  if (cmp && cmp.state !== 'available') limits.push('Cohort comparison: ' + cmp.reason + '.')
  if (!c) limits.push(a.options.basis === 'lifetime' ? 'No media observations are available.' : 'No ' + basisLabels[String(a.options.basis)].toLowerCase() + ' fixed-age snapshots are available, so posts cannot be compared at the same age.')
  else if (c.state !== 'available') limits.push('Content cohort: ' + c.reason + '.')
  else if (c.tier === 'descriptive') limits.push('Only ' + c.eligible.length + ' eligible post' + (c.eligible.length === 1 ? '' : 's') + ': results are descriptive observations only.')
  if (c && c.basis === 'lifetime' && !c.ages.compatible && c.ages.min !== null && c.ages.max !== null)
    limits.push('Posts in this cohort are ' + num(c.ages.min / 24, 1) + ' to ' + num(c.ages.max / 24, 1) + ' days old, so lifetime totals favour older posts' +
      (a.fixedAge.length ? '; select a fixed-age basis to compare posts at the same age.' : '; no fixed-age snapshots were collected, so same-age comparison is unavailable.'))
  if (c?.excluded.length) limits.push('Excluded posts: ' + c.excluded.map(e => e.count + ' × ' + e.reason).join('; ') + '.')
  const conflicts = a.issues.accountConflicts + a.issues.mediaConflicts
  if (a.rejected.length || conflicts) limits.push((a.rejected.length ? a.rejected.length + ' record' + (a.rejected.length === 1 ? '' : 's') + ' failed validation (' + [...new Set(a.rejected.map(r => r.reason))].sort().join('; ') + '). ' : '') +
    (conflicts ? conflicts + ' conflicting duplicate record' + (conflicts === 1 ? ' was' : 's were') + ' removed rather than averaged.' : ''))
  const engagedConflict = [...a.windows, ...a.undated].find(w => w.engagedShare.exceedsReach)
  if (engagedConflict) limits.push('Accounts engaged exceed accounts reached in ' + engagedConflict.label + ', which conflicts with the subset definition; the share is shown unclamped and flagged.')
  if (limits.length) add({ id: 'data-limitations', category: 'data-limitation', priority: 50, title: 'Some engagement comparisons are unavailable or limited', definition: 'Data availability and validation',
    evidence: [{ label: 'Eligible posts', value: c ? c.eligible.length + ' / ' + c.items.length : '0' }, { label: 'Period comparison', value: pc.state }],
    period: cohortPeriod, sample, explanation: limits.join(' '), action: 'Collect complete, dated account and post observations for consecutive periods to enable these comparisons.',
    limitations: ['Missing values are never replaced with zero.'] })
  const exceeding = [...a.windows, ...a.undated].find(w => (w.intensity.value ?? 0) > 100)
  if (exceeding) add({ id: 'intensity-above-100', category: 'data-limitation', priority: 55, title: 'Interactions exceed accounts reached', definition: rateDefinitions.reach.label + ': ' + rateDefinitions.reach.formula,
    evidence: [{ label: rateDefinitions.reach.label, value: pctText(exceeding.intensity.value) }], period: exceeding.label, sample: 'Account-level totals',
    explanation: 'Interactions per reach is ' + pctText(exceeding.intensity.value) + '. This is valid: one account can like, comment, share and save, so the rate can exceed 100%.',
    action: 'Read this as interaction intensity, not as the share of people who engaged. Use accounts engaged ÷ accounts reached for that.', limitations: ['The value is not clamped.'] })
  return out.sort((x, y) => x.priority - y.priority || (x.id < y.id ? -1 : 1)).slice(0, engagementConfig.maxInsights).map((i, n) => ({ ...i, priority: n + 1 }))
}
