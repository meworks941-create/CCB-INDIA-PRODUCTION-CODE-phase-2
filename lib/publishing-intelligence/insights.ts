import { basisLabels, evidenceLabels, publishingConfig, weekdayLabels } from './contracts.ts'
import type { PublishingAnalysis } from './engine.ts'
import type { SlotEvidence } from './slots.ts'
import { clock } from './timezone.ts'
export interface PublishingInsight {
  id: string
  category: 'activity' | 'performance' | 'trade-off' | 'experiment' | 'frequency' | 'plan' | 'data-limitation'
  title: string
  evidence: { label: string; value: string }[]
  period: string
  objective: string
  timezone: string
  sample: string
  explanation: string
  action: string
  limitations: string[]
  priority: number
  provenance: string
}
export const num = (v: number | null, d = 1) => v === null ? 'Unavailable' : v.toLocaleString('en-IN', { maximumFractionDigits: d })
export const slotLabel = (startMinutes: number, hours: number = publishingConfig.slotHours) => clock(startMinutes) + '–' + clock(startMinutes + hours * 60)
/** Normalized performance text: ×ratio for higher-is-better objectives, percentage points below baseline for skip rate. */
export const perfText = (v: number | null, kind: 'ratio' | 'difference') => v === null ? 'Unavailable' : kind === 'ratio' ? num(v, 2) + '× baseline' : (v >= 0 ? '' : '−') + num(Math.abs(v), 1) + ' pp ' + (v >= 0 ? 'below' : 'above') + ' baseline skip rate'
const noCause = 'Observational: publishing time is one of many influences (topic, format, creative, promotion, audience), and the comparison does not show that the time caused the result.'
const circularHours = (a: number, b: number) => { const d = Math.abs(a - b) % 24; return Math.min(d, 24 - d) }
/** Deterministic, prioritized publishing insights; each finding produces at most one card. */
export function publishingInsights(a: PublishingAnalysis): PublishingInsight[] {
  const out: PublishingInsight[] = []
  const act = a.activity, frame = act.frame, local = frame?.kind === 'local'
  const kind = a.objectiveDef.direction === 'min' ? 'difference' : 'ratio'
  const tz = local ? a.zone : frame?.zone ? 'Source zone ' + frame.zone + ' (not converted)' : 'Source timezone unverified'
  const objective = a.objectiveDef.label + ' · ' + basisLabels[String(a.options.basis)] + ' · normalized to each post\'s own earlier same-format median'
  const period = 'Last ' + a.options.period + ' days to ' + a.asOf
  const provenance = a.provenance === 'simulated' ? 'Simulated example data' : 'Measured provider sample'
  const add = (i: Omit<PublishingInsight, 'provenance' | 'timezone' | 'objective' | 'period'> & Partial<Pick<PublishingInsight, 'timezone' | 'objective' | 'period'>>) =>
    out.push({ timezone: tz, objective, period, ...i, provenance })
  const shift = a.phase, win = act.windows?.windows ?? [], flat = act.windows?.flat ?? false
  const activitySample = act.dates + ' observed dates of ' + act.expectedDates + ' in the window'
  const slotSample = (s: SlotEvidence) => s.n + ' normalized posts on ' + s.dates + ' dates (' + s.posts + ' published in the slot)'
  const rec = a.recommendation
  if (act.state === 'available' && !local) add({ id: 'timezone-unverified', category: 'data-limitation', priority: 5, title: 'Local posting-time recommendations are unavailable',
    evidence: [{ label: 'Source timezone', value: frame?.zone ?? 'Unverified' }, { label: 'Peak source hour', value: win[0] ? String(win[0].start).padStart(2, '0') : 'Unavailable' }], sample: activitySample,
    explanation: 'Activity is reported in source hours, but ' + (frame?.reason ?? 'the source timezone is not verified') + '. Source hour ' + (win[0] ? String(win[0].start).padStart(2, '0') : '—') + ' is not the same as that hour in your timezone.',
    action: 'Confirm the timezone of the activity export, or collect activity through an authorized sync that records it, before choosing posting times from it.',
    limitations: ['The timezone is never inferred from audience geography.'] })
  if (local && win.length && !flat) {
    const w = win[0]
    add({ id: 'activity-window', category: 'activity', priority: 10, title: 'Followers are most active around ' + slotLabel(w.start * 60 + shift, w.length) + (w.crossesMidnight ? ' (crossing midnight)' : ''),
      evidence: [{ label: 'Mean smoothed relative activity', value: num(w.meanRelative, 0) + ' of 100' }, { label: 'Window length', value: w.length + ' hours' }, ...(win[1] ? [{ label: 'Second window', value: slotLabel(win[1].start * 60 + shift, win[1].length) }] : [])],
      sample: activitySample, objective: 'Audience activity (online followers per hour, relative to the busiest hour)',
      explanation: 'Hourly follower activity, smoothed across neighbouring hours, is in the top quarter of the day from ' + slotLabel(w.start * 60 + shift, w.length) + ' in ' + a.zone + '.',
      action: 'Use this window as a starting point and check it against how your own posts perform when published there.',
      limitations: ['Relative activity is not a share of followers, and hourly counts include the same followers many times.', 'The upper-quartile window is a selection heuristic, not a significance test.'] })
  }
  if (rec.primary) {
    const s = rec.primary
    add({ id: 'supported-slot', category: 'performance', priority: 15, title: 'Posts published ' + slotLabel(s.startMinutes) + ' performed above your baseline in an active window',
      evidence: [{ label: 'Median normalized ' + a.objectiveDef.label.toLowerCase(), value: perfText(s.median, kind) }, { label: 'Adjusted slot index', value: num(s.adjusted, 2) + ' (k = ' + publishingConfig.shrinkageK + ')' },
        { label: 'Relative activity', value: num(s.activity, 0) + ' of 100' }, { label: 'Eligible posts', value: String(s.n) }],
      sample: slotSample(s), explanation: 'This slot is supported by both evidence dimensions: audience activity is in a high window, and posts published there had a median of ' + perfText(s.median, kind) + '.',
      action: 'Keep publishing some posts in ' + slotLabel(s.startMinutes) + ' and compare them with posts at other times at the same age.',
      limitations: ['The adjusted index is a regularized ranking heuristic, not a probability or guaranteed uplift.', noCause] })
  }
  const conflict = a.slots.find(s => s.conflict === 'activity-high-performance-low'), perfHigh = a.slots.find(s => s.conflict === 'performance-high-activity-low')
  if (conflict || perfHigh) {
    const ev = [conflict && { label: slotLabel(conflict.startMinutes) + ' (active)', value: num(conflict.activity, 0) + ' activity · ' + perfText(conflict.adjusted, kind) },
      perfHigh && { label: slotLabel(perfHigh.startMinutes) + ' (performing)', value: num(perfHigh.activity, 0) + ' activity · ' + perfText(perfHigh.adjusted, kind) }].filter((x): x is { label: string; value: string } => !!x)
    add({ id: 'trade-off', category: 'trade-off', priority: 20, title: 'Audience activity and historical performance favour different windows', evidence: ev,
      sample: [conflict, perfHigh].filter((x): x is SlotEvidence => !!x).map(slotSample).join('; '),
      explanation: (conflict ? 'Followers are most active in ' + slotLabel(conflict.startMinutes) + ', yet posts there performed below your baseline. ' : '') +
        (perfHigh ? 'Posts in ' + slotLabel(perfHigh.startMinutes) + ' performed above your baseline while fewer followers were online.' : ''),
      action: 'Run a planned comparison: publish similar posts in both windows over the next few weeks and compare them at the same age.',
      limitations: ['Neither signal is hidden or combined into a single score.', noCause] })
  }
  const thin = a.slots.filter(s => s.inWindow && s.tier !== 'eligible').sort((x, y) => (y.activity ?? 0) - (x.activity ?? 0) || x.slot - y.slot)[0]
  if (local && thin && !flat) add({ id: 'untested-window', category: 'experiment', priority: 25, title: 'An active window has little publishing history: ' + slotLabel(thin.startMinutes),
    evidence: [{ label: 'Relative activity', value: num(thin.activity, 0) + ' of 100' }, { label: 'Posts with a baseline', value: thin.n + ' (' + thin.posts + ' published)' }],
    sample: slotSample(thin), explanation: 'Followers are active in this slot, but too few of your posts were published there to compare their performance.',
    action: 'Schedule a few comparable posts in this slot as a small experiment and review them at the same age as other posts.',
    limitations: ['Activity alone does not show how posts will perform.'] })
  const lucky = a.slots.find(s => s.tier !== 'eligible' && s.n > 0 && s.n <= 2 && s.median !== null && (kind === 'ratio' ? s.median >= 1.5 : s.median >= 5))
  if (lucky) add({ id: 'limited-sample', category: 'experiment', priority: 30, title: 'One strong result is not enough to favour ' + slotLabel(lucky.startMinutes),
    evidence: [{ label: 'Raw median', value: perfText(lucky.median, kind) }, { label: 'Adjusted index', value: num(lucky.adjusted, 2) }, { label: 'Eligible posts', value: String(lucky.n) }],
    sample: slotSample(lucky), explanation: lucky.n + ' post' + (lucky.n === 1 ? '' : 's') + ' in this slot reached ' + perfText(lucky.median, kind) + '. With so few posts, shrinkage pulls the index to ' + num(lucky.adjusted, 2) + ' and the slot is not recommended.',
    action: 'If you want to test this time, publish several comparable posts there before drawing a conclusion.', limitations: ['A single post can be strong for reasons unrelated to timing.'] })
  const f = a.frequency
  if (f.state === 'available' && f.perWeek !== null && f.target !== null && f.perWeek < f.target - 0.5)
    add({ id: 'below-frequency', category: 'frequency', priority: 35, title: 'You published below your weekly goal', objective: 'Posts per completed week',
      evidence: [{ label: 'Observed', value: num(f.perWeek, 1) + ' posts/week' }, { label: 'Goal', value: f.target + ' posts/week' }, { label: 'Completed weeks', value: String(f.weeks.length) }],
      sample: f.weeks.length + ' completed weeks', explanation: 'Across ' + f.weeks.length + ' completed weeks you averaged ' + num(f.perWeek, 1) + ' posts against a goal of ' + f.target + '.',
      action: 'Use the weekly plan below to place posts in advance, or adjust the goal to a pace you can sustain.', limitations: ['More posts do not necessarily improve per-post performance.'] })
  if (f.state === 'available' && f.medianGap !== null && f.longestGap !== null && f.intervals.length >= 4 && (f.longestGap >= 3 * Math.max(f.medianGap, 0.5) || (f.iqr ?? 0) >= 2))
    add({ id: 'irregular-gaps', category: 'frequency', priority: 40, title: 'Gaps between posts vary considerably', objective: 'Elapsed days between consecutive posts',
      evidence: [{ label: 'Median gap', value: num(f.medianGap, 1) + ' days' }, { label: 'Longest gap', value: num(f.longestGap, 1) + ' days' }, { label: 'IQR', value: f.iqr === null ? 'Unavailable' : num(f.iqr, 1) + ' days' }],
      sample: f.intervals.length + ' gaps within the recorded publishing coverage', explanation: 'Your typical gap was ' + num(f.medianGap, 1) + ' days, but the longest was ' + num(f.longestGap, 1) + ' days.',
      action: 'If consistency matters to you, plan posts ahead so long gaps are deliberate.', limitations: ['Gaps are measured only inside recorded publishing coverage.'] })
  const g = act.weekly?.groups
  if (local && !flat && g && g.weekdays !== null && g.weekend !== null && circularHours(g.weekdays, g.weekend) >= 3)
    add({ id: 'weekday-weekend', category: 'activity', priority: 45, title: 'Weekend activity peaks at a different time from weekdays',
      evidence: [{ label: 'Weekday peak hour', value: clock(g.weekdays * 60 + shift) }, { label: 'Weekend peak hour', value: clock(g.weekend * 60 + shift) }],
      sample: g.datesWeekday + ' weekday and ' + g.datesWeekend + ' weekend dates', objective: 'Smoothed median activity by local hour',
      explanation: 'On weekdays activity peaks around ' + clock(g.weekdays * 60 + shift) + '; at weekends around ' + clock(g.weekend * 60 + shift) + '.',
      action: 'Consider a different posting time on Saturdays and Sundays, and compare results.', limitations: ['Built only from dated weekday-hour observations, never copied from a daily profile.'] })
  if (a.plan.shortfall > 0 && a.plan.state === 'available')
    add({ id: 'plan-shortfall', category: 'plan', priority: 48, title: 'Your scheduling constraints allow ' + a.plan.posts.length + ' of ' + a.plan.requested + ' weekly posts',
      evidence: [{ label: 'Available days', value: a.prefs.availableDays.map(d => weekdayLabels[d].slice(0, 3)).join(', ') }, { label: 'Hours', value: clock(a.prefs.startHour * 60) + '–' + clock(a.prefs.endHour * 60) },
        { label: 'Minimum gap', value: a.prefs.minGapHours + ' h' }], sample: a.plan.candidates + ' candidate times', objective: 'Weekly plan constraints',
      explanation: a.plan.reasons.map(r => r[0].toUpperCase() + r.slice(1)).join('. ') + '.', action: 'Widen the available days or hours, or reduce the minimum gap, if you want the full weekly goal.', limitations: ['The plan never fills unavailable hours.'] })
  if (local && flat) add({ id: 'flat-activity', category: 'activity', priority: 50, title: 'Follower activity is spread evenly through the day',
    evidence: [{ label: 'Hours observed', value: String(act.rows.filter(r => r.n).length) }], sample: activitySample, objective: 'Audience activity',
    explanation: 'No hour stands out after smoothing, so audience activity gives little reason to prefer one time.', action: 'Choose times that suit your routine, and compare post performance across them.', limitations: ['A flat profile is a valid outcome, not missing data.'] })
  if (!rec.primary && !rec.alternatives.length && !rec.experimental.length)
    add({ id: 'no-recommendation', category: 'data-limitation', priority: 55, title: 'Available evidence cannot support a local posting-time recommendation',
      evidence: [{ label: 'Activity', value: act.state === 'available' ? (local ? 'Verified local' : 'Unverified timezone') : 'Not collected' }, { label: 'Posts with a baseline', value: String(a.posts.filter(p => p.norm !== null).length) }],
      sample: a.posts.length + ' posts in the period', explanation: 'Neither audience activity in your timezone nor compatible historical performance provides enough comparable evidence to favour a time.',
      action: 'Collect dated activity with its timezone and fixed-age post snapshots; recommendations will appear once evidence exists.', limitations: ['No schedule is generated from fabricated history.'] })
  return out.sort((x, y) => x.priority - y.priority || (x.id < y.id ? -1 : 1)).slice(0, publishingConfig.maxInsights).map((i, n) => ({ ...i, priority: n + 1 }))
}
export { evidenceLabels }
