'use client'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { CalendarClock, Clock3, Info, Target } from 'lucide-react'
import { initialContent, verifiedContentPerformance, verifiedCreatorProfile } from '@/lib/ccb-data'
import { legacyContentProfile } from '@/lib/content-intelligence/adapters'
import { legacyPublishingProfile } from '@/lib/publishing-intelligence/adapters'
import { defaultPreferences, formatLabels, isoDay, mediaFormats, periods, publishingConfig, slotObjectives, weekdayLabels, weekdayShort,
  type Basis, type EvidenceClass, type MediaFormat, type ObjectiveId, type Period, type SchedulePreferences } from '@/lib/publishing-intelligence/contracts'
import { analyzePublishing, normalizePreferences, preparePublishing, type PublishingAnalysis } from '@/lib/publishing-intelligence/engine'
import { publishingInsights, slotLabel, type PublishingInsight } from '@/lib/publishing-intelligence/insights'
import { verifyPlan } from '@/lib/publishing-intelligence/plan'
import { makePublishingScenario, publishingDemoAsOf, publishingScenarioNames, type PublishingScenario } from '@/lib/publishing-intelligence/scenarios'
import type { SlotEvidence, Tier } from '@/lib/publishing-intelligence/slots'
import { clock, isValidZone, zoneLabel } from '@/lib/publishing-intelligence/timezone'
import { DataSelect, EmptyState, Explainer, Footnote, Headline, Insights, Metrics, PeriodSelect, Section, kolkataToday, niceDate, type InsightItem, type MetricItem, type Tone } from './insight-kit'
import css from './publishing-intelligence.module.css'

// The creator's own account, built from existing local records. They carry calendar dates only (no publishing times) and
// there are no hourly activity records, so the engine returns honest "not enough data" states rather than estimates.
const ownProfile = legacyPublishingProfile({
  account: verifiedCreatorProfile.id, label: 'Your account',
  content: legacyContentProfile({ account: verifiedCreatorProfile.id, label: 'Your account',
    legacy: verifiedContentPerformance.map(p => { const c = initialContent.find(x => x.id === p.id)
      return { id: p.id, title: p.title, format: p.format, date: c?.date ?? null, caption: c?.caption ?? null, views: p.views, reach: p.reach, suppliedRate: p.interactionRate } }), reported: [] }),
  notes: [],
})
const exampleLabels: Record<PublishingScenario, string> = {
  'Clear morning activity peak': 'Morning audience', 'Clear evening activity peak': 'Evening audience', 'Two activity peaks': 'Morning and evening audience',
  'Midnight-crossing peak': 'Late-night audience', 'Flat activity profile': 'Audience online all day', 'Missing hourly activity': 'Gaps in activity data',
  'Unknown timezone': 'Activity without a timezone', 'Weekday and weekend differences': 'Different weekend routine', 'Strong historical performance slot': 'One standout posting time',
  'One high-performing post with limited support': 'One lucky post', 'Conflicting activity and performance signals': 'Audience and results disagree',
  'Irregular publishing frequency': 'Irregular posting', 'Restrictive scheduling constraints': 'Tight posting schedule', 'Insufficient historical evidence': 'New account, few posts',
}
const examples = publishingScenarioNames.map(value => ({ value, label: exampleLabels[value] }))
const zones = ['Asia/Kolkata', 'UTC', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Kathmandu', 'Europe/London', 'America/New_York', 'Australia/Sydney']
const bases: Basis[] = [168, 24, 'lifetime']
const basisText: Record<string, string> = { 168: 'First 7 days', 24: 'First 24 hours', lifetime: 'Lifetime' }
export const publishingPreferenceStorageKey = (account: string) => 'ccb-publishing-preferences:' + account
const goals: Record<ObjectiveId, { label: string; noun: string; meaning: string }> = {
  views: { label: 'Views', noun: 'views', meaning: 'how many times your posts were played or shown.' },
  reach: { label: 'Reach', noun: 'reach', meaning: 'how many different people saw your posts.' },
  engagement: { label: 'Engagement', noun: 'engagement', meaning: 'likes, comments, shares and saves for every 100 people reached.' },
  shares: { label: 'Shares', noun: 'shares', meaning: 'how often people sent your posts to others, for every 1,000 reached.' },
  saves: { label: 'Saves', noun: 'saves', meaning: 'how often people saved your posts, for every 1,000 reached.' },
  watchRatio: { label: 'Watch time', noun: 'watch time', meaning: 'how much of each video people watched on average. Videos and reels only.' },
  avgWatchTime: { label: 'Average watch time', noun: 'watch time', meaning: 'the average seconds people spent watching each video.' },
  skipRate: { label: 'Skip rate', noun: 'skip rate', meaning: 'how often people swiped away quickly. Lower is better.' },
}
const evidenceWhy: Record<EvidenceClass, string> = {
  'supported-both': 'Followers are active at this time, and your posts here have done better than usual.',
  'performance-candidate': 'Your posts here have done better than usual, although fewer followers are online.',
  'activity-candidate': 'Followers are active at this time, but your results here don\u2019t stand out yet.',
  experimental: 'A few posts did well at this time. Worth testing before you rely on it.',
  insufficient: 'There isn\u2019t enough information about this time yet.',
}
const evidenceTag: Record<EvidenceClass, string> = { 'supported-both': 'Busy audience + strong results', 'performance-candidate': 'Strong results', 'activity-candidate': 'Busy audience', experimental: 'Early result', insufficient: '' }
const supportText: Record<Tier, string> = { eligible: 'enough posts to compare', exploratory: 'early signal', insufficient: 'too few posts to judge' }
const caveat = 'Timing is one of many things that affect results, alongside topic, format, creative and promotion. This describes your past posts and doesn\u2019t promise future results.'

type Kind = 'ratio' | 'difference'
const kindOf = (a: PublishingAnalysis): Kind => a.objectiveDef.direction === 'min' ? 'difference' : 'ratio'
const n1 = (v: number | null | undefined, d = 1) => v === null || v === undefined ? '—' : v.toLocaleString('en-IN', { maximumFractionDigits: d })
/** Short signed result against the creator's usual: "+60%" (higher-is-better) or "+2.1 pts" less skipping (skip rate). */
const shortResult = (v: number | null, kind: Kind) => {
  if (v === null) return '—'
  const d = kind === 'ratio' ? Math.round((v - 1) * 100) : Math.round(v * 10) / 10
  return (d > 0 ? '+' : d < 0 ? '\u2212' : '\u00b1') + n1(Math.abs(d), 1) + (kind === 'ratio' ? '%' : ' pts')
}
/** Plain-sentence result: "60% more views than usual" / "2.1 points less skipping than usual". */
const resultText = (v: number | null, kind: Kind, noun: string) => {
  if (v === null) return 'no comparable result yet'
  if (kind === 'difference') { const d = Math.round(v * 10) / 10; return d === 0 ? 'about your usual skip rate' : n1(Math.abs(d)) + ' points ' + (d > 0 ? 'less' : 'more') + ' skipping than usual' }
  const p = Math.round((v - 1) * 100)
  return p === 0 ? 'about your usual ' + noun : Math.abs(p) + '% ' + (p > 0 ? 'more' : ['views', 'shares', 'saves'].includes(noun) ? 'fewer' : 'less') + ' ' + noun + ' than usual'
}
const delta = (v: number | null, kind: Kind) => v === null ? null : kind === 'ratio' ? v - 1 : v
const hourLabel = (a: PublishingAnalysis, h: number) => a.activity.frame?.kind === 'local' ? clock(h * 60 + a.phase) : clock(h * 60)
const days = (v: number | null) => v === null ? '—' : v < 1 ? Math.max(1, Math.round(v * 24)) + (Math.round(v * 24) <= 1 ? ' hour' : ' hours') : n1(v, 1) + (v === 1 ? ' day' : ' days')

/** Measures its box and renders a fixed-size chart, so charts repaint reliably when the layout changes. */
function Sized({ className, label, children }: { className: string; label: string; children: (width: number, height: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), [size, setSize] = useState<[number, number]>([0, 0])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setSize(s => s[0] === el.clientWidth && s[1] === el.clientHeight ? s : [el.clientWidth, el.clientHeight])
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return <div ref={ref} className={className} role="img" aria-label={label}>{size[0] > 0 && size[1] > 0 ? children(size[0], size[1]) : null}</div>
}

function ActivityChart({ a }: { a: PublishingAnalysis }) {
  const act = a.activity, win = new Set(act.windows?.windows.flatMap(w => w.positions) ?? [])
  const data = act.rows.map(r => ({ h: r.position, label: hourLabel(a, r.position), value: r.median === null ? null : act.relative[r.position] ?? 0,
    gap: r.median === null ? 100 : null, online: r.median, busy: win.has(r.position) }))
  const peak = act.raw.reduce<number | null>((b, v, h) => v !== null && (b === null || v > act.raw[b]!) ? h : b, null)
  const missing = act.rows.filter(r => r.n === 0).length
  return <>
    <div className={css.legend} aria-hidden="true"><span><i />Busiest hours</span><span><i className={css.soft} />Other hours</span>{missing > 0 && <span><i className={css.none} />No data</span>}</div>
    <Sized className={'ix-chart ' + css.tall} label={'Followers online by hour, compared with the busiest hour. Busiest at ' + (peak === null ? 'no hour' : hourLabel(a, peak)) + '. ' + missing + ' hours have no data.'}>{(width, height) =>
      <BarChart width={width} height={height} data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="14%">
        <defs><pattern id="pub-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#f4f3f8" /><line x1="0" y1="0" x2="0" y2="6" stroke="#d6d3e0" strokeWidth="3" /></pattern></defs>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={14} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
        <YAxis width={34} tickLine={false} axisLine={false} domain={[0, 100]} ticks={[0, 50, 100]} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
        <Tooltip cursor={{ fill: 'color-mix(in srgb, var(--purple) 6%, transparent)' }} content={({ active, payload }) => {
          if (!active || !payload?.length) return null
          const d = payload[0].payload as (typeof data)[number]
          return <div className={css.tip}><strong>{d.label}</strong><span>{d.online === null ? 'No data for this hour' : 'Typically ' + n1(d.online, 0) + ' followers online (' + n1(d.value, 0) + ' of 100)'}</span></div>
        }} />
        <Bar dataKey="value" stackId="h" radius={[4, 4, 0, 0]} isAnimationActive={false}>{data.map(d => <Cell key={d.h} fill={d.busy ? 'var(--purple)' : 'color-mix(in srgb, var(--purple) 32%, var(--white))'} />)}</Bar>
        <Bar dataKey="gap" stackId="h" radius={[4, 4, 0, 0]} fill="url(#pub-hatch)" isAnimationActive={false} />
      </BarChart>}</Sized>
  </>
}

function Heatmap({ a }: { a: PublishingAnalysis }) {
  const w = a.activity.weekly!
  const max = Math.max(0, ...w.cells.flat().map(c => c.median ?? 0))
  return <>
    <div className={css.heat} role="grid" aria-label={'Typical followers online by weekday and hour, ' + (a.activity.frame?.kind === 'local' ? a.zone : 'in reported hours')}>
      <div className={css.heatRow} role="row"><span role="columnheader" />{Array.from({ length: 24 }, (_, h) => <span key={h} role="columnheader" className={css.heatHour}>{h % 6 === 0 ? hourLabel(a, h) : ''}</span>)}</div>
      {w.cells.map((row, d) => <div key={d} className={css.heatRow} role="row"><span role="rowheader" className={css.heatDay}>{weekdayShort[d]}</span>
        {row.map(c => { const label = weekdayLabels[d] + ' ' + hourLabel(a, c.position) + ': ' + (c.median === null ? 'no data' : 'typically ' + n1(c.median, 0) + ' followers online')
          return <span key={c.position} role="gridcell" title={label} aria-label={label} className={css.heatCell + (c.median === null ? ' ' + css.missing : '')}
            style={{ '--heat': c.median === null || !max ? '0%' : Math.round(8 + 92 * c.median / max) + '%' } as CSSProperties} /> })}</div>)}
    </div>
    <div className={css.heatScale} aria-hidden="true"><span>Fewer <b /> More followers online</span>{w.cells.flat().some(c => c.median === null) && <span><i className={css.hatch} />No data</span>}</div>
  </>
}

interface DivRow { id: string; label: string; d: number | null; display: string; note: string; muted: boolean; busy?: boolean }
function Diverging({ rows, label, kind }: { rows: readonly DivRow[]; label: string; kind: Kind }) {
  const scaleRows = rows.filter(r => !r.muted && r.d !== null)
  const max = Math.max(kind === 'ratio' ? 0.05 : 1, ...(scaleRows.length ? scaleRows : rows).map(r => Math.abs(r.d ?? 0)))
  return <>
    <div className={css.divScale} aria-hidden="true"><span /><span><span>Below your usual</span><span>Above your usual</span></span><span /></div>
    <ul className={css.div} aria-label={label}>{rows.map(r => { const w = r.d === null ? 0 : Math.min(50, 50 * Math.abs(r.d) / max)
      return <li key={r.id} className={(r.muted ? css.muted : '') + (r.busy ? ' ' + css.busy : '')}>
        <span className={css.divLabel}>{r.label}</span>
        <span className={css.divTrack} aria-hidden="true">{r.d !== null && <b className={r.d < 0 ? css.below : ''} style={r.d >= 0 ? { left: '50%', width: Math.max(1, w) + '%' } : { left: 50 - w + '%', width: Math.max(1, w) + '%' }} />}</span>
        <span className={css.divValue}><strong>{r.display}</strong><small>{r.note}</small></span>
      </li> })}</ul>
  </>
}

function SlotPerformance({ a, view }: { a: PublishingAnalysis; view: 'time' | 'day' }) {
  const kind = kindOf(a), local = a.activity.frame?.kind === 'local'
  const note = (posts: number, n: number, tier: Tier) => !posts?'No posts yet':n<2?'Not enough posts to compare':n+' posts · '+supportText[tier]
  if (view === 'day') {
    const rows: DivRow[] = a.weekdays.map((w, d) => ({ id: 'd' + d, label: weekdayLabels[d], d: delta(w.median, kind), display: w.n ? shortResult(w.median, kind) : '—', note: note(w.posts, w.n, w.tier), muted: w.tier === 'insufficient' }))
    const combos = [...a.weekdaySlots].sort((x, y) => (y.median ?? -Infinity) - (x.median ?? -Infinity)).slice(0, 5)
    return <>
      <Diverging rows={rows} kind={kind} label="Results by weekday compared with your usual" />
      {combos.length > 0 && <div className={css.combos}><h3>Strongest day-and-time combinations</h3><ul className="ix-list">{combos.map(g =>
        <li key={g.key}><span>{weekdayLabels[g.weekday]}, {slotLabel(publishingConfig.slotHours * 60 * g.slot + a.phase)}<small>{g.n} posts · {supportText[g.tier]}</small></span><strong>{shortResult(g.median, kind)}</strong></li>)}</ul></div>}
    </>
  }
  const rows: DivRow[] = a.slots.filter(s => s.posts > 0 || s.inWindow).map(s => ({ id: 's' + s.slot, label: slotLabel(s.startMinutes), d: s.n ? delta(s.median, kind) : null, display: s.n ? shortResult(s.median, kind) : '—',
    note: note(s.posts, s.n, s.tier) + (s.inWindow && local ? ' · busy time' : ''), muted: s.tier === 'insufficient', busy: s.inWindow && local }))
  return <Diverging rows={rows} kind={kind} label="Results by posting time compared with your usual" />
}

function WindowCard({ a, s, role }: { a: PublishingAnalysis; s: SlotEvidence; role: 'Best window' | 'Alternative' | 'Worth testing' }) {
  const kind = kindOf(a)
  return <li className={css.win + (role === 'Best window' ? ' ' + css.best : '')}>
    <div className={css.winHead}><span className={'ix-pill ' + (role === 'Best window' ? 'ok' : role === 'Worth testing' ? 'attention' : 'muted')}>{role}</span><span>{evidenceTag[s.evidence]}</span></div>
    <strong className={css.winTime}>{slotLabel(s.startMinutes)}</strong>
    <p>{evidenceWhy[s.evidence]}</p>
    <dl className={css.winFacts}>
      <div><dt>Audience activity</dt><dd>{s.activity === null ? 'No data' : n1(s.activity, 0) + ' of 100'}</dd></div>
      <div><dt>Your results</dt><dd>{s.n ? shortResult(s.median, kind) + ' · ' + s.n + ' post' + (s.n === 1 ? '' : 's') : s.posts ? 'Too few posts' : 'No posts yet'}</dd></div>
    </dl>
  </li>
}

function Windows({ a }: { a: PublishingAnalysis }) {
  const r = a.recommendation
  const list = [...(r.primary ? [{ s: r.primary, role: 'Best window' as const }] : []), ...r.alternatives.map(s => ({ s, role: 'Alternative' as const })), ...r.experimental.map(s => ({ s, role: 'Worth testing' as const }))]
  const active = r.conflicts.find(s => s.conflict === 'activity-high-performance-low'), performing = r.conflicts.find(s => s.conflict === 'performance-high-activity-low')
  if (!list.length) return <EmptyState compact title="No posting windows yet" body="No time has enough audience activity or post history behind it to suggest yet." />
  return <>
    <ul className={css.windows}>{list.map(x => <WindowCard key={x.role + x.s.slot} a={a} s={x.s} role={x.role} />)}</ul>
    {(active || performing) && <p className={css.tradeoff}><strong>Trade-off to consider</strong>
      {active ? 'Followers are very active at ' + slotLabel(active.startMinutes) + ', but posts there did worse than usual. ' : ''}
      {performing ? 'Posts at ' + slotLabel(performing.startMinutes) + ' did better than usual while fewer followers were online.' : ''}</p>}
  </>
}

function Frequency({ a }: { a: PublishingAnalysis }) {
  const f = a.frequency
  const formats = (Object.keys(f.formats) as MediaFormat[]).map(k => f.formats[k] + ' ' + formatLabels[k].toLowerCase()).join(' · ')
  if (f.state !== 'available') return <EmptyState compact title="Posting rhythm isn&rsquo;t available yet" body={'We need a complete record of when you published to measure the gaps between posts.' + (f.postsInPeriod ? ' We found ' + f.postsInPeriod + ' posts in this period.' : '')} />
  const rel = f.relationship, rho = rel?.state === 'available' ? rel.rho : null
  const chart = f.weeks.map(w => ({ label: niceDate(isoDay(w.start), false), posts: w.posts }))
  return <><div className={css.freq}>
    <ul className="ix-list">
      <li><span>Posts per week<small>Over {f.weeks.length} completed week{f.weeks.length === 1 ? '' : 's'}</small></span><strong>{n1(f.perWeek, 1)}{f.target !== null && <small>Goal {f.target}</small>}</strong></li>
      <li><span>Typical gap between posts<small>{f.intervals.length} gaps measured</small></span><strong>{days(f.medianGap)}</strong></li>
      <li><span>Longest gap</span><strong>{days(f.longestGap)}</strong></li>
      <li><span>Days with a post</span><strong>{f.activeDays ?? '—'}</strong></li>
      {f.sinceLast !== null && <li><span>Since your last post</span><strong>{days(f.sinceLast)}</strong></li>}
      {f.previous && <li><span>Compared with the previous {a.options.period} days</span><strong>{f.previous.current} posts<small>{f.previous.posts} before</small></strong></li>}
    </ul>
    {chart.length >= 2 && <Sized className={css.weekChart} label={'Posts per week for ' + chart.length + ' weeks' + (f.target !== null ? ', against a goal of ' + f.target : '')}>{(width, height) =>
      <BarChart width={width} height={height} data={chart} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
        <YAxis width={28} allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
        <Tooltip formatter={v => [String(v), 'Posts']} labelFormatter={l => 'Week from ' + l} labelStyle={{ fontWeight: 700 }} />
        {f.target !== null && <ReferenceLine y={f.target} stroke="var(--blue)" strokeDasharray="4 4" label={{ value: 'Goal', position: 'insideTopRight', fontSize: 12, fill: 'var(--blue)' }} />}
        <Bar dataKey="posts" fill="var(--purple)" radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false} />
      </BarChart>}</Sized>}
    </div>
    <p className="ix-note">{formats ? 'In this period: ' + formats + '.' : 'No posts in this period.'}
      {rho !== null ? ' Weeks when you posted more ' + (rho >= 0.3 ? 'tended to have stronger results per post.' : rho <= -0.3 ? 'tended to have weaker results per post.' : 'showed no clear link with how well each post did.') : ''}</p>
  </>
}

function PlanView({ a, prefs, onChange }: { a: PublishingAnalysis; prefs: SchedulePreferences; onChange: (p: SchedulePreferences, cadenceEdited?: boolean) => void }) {
  const p = a.plan, check = verifyPlan(p.posts, a.prefs)
  const set = <K extends keyof SchedulePreferences>(k: K, v: SchedulePreferences[K]) => onChange({ ...prefs, [k]: v }, k === 'postsPerWeek')
  const hours = Array.from({ length: 24 }, (_, h) => h)
  const tagFor = (e: EvidenceClass) => e === 'supported-both' ? 'Best window' : e === 'experimental' ? 'Test' : e === 'performance-candidate' ? 'Strong results' : 'Busy audience'
  return <>
    <fieldset className={css.prefs}><legend className="sr-only">Posting preferences</legend>
      <label className="ix-field" htmlFor="pub-ppw"><span>Posts per week</span><input id="pub-ppw" className={'ix-select ' + css.num} type="number" min={1} max={publishingConfig.maxPlanPosts} value={prefs.postsPerWeek}
        onChange={e => set('postsPerWeek', Math.max(1, Math.min(publishingConfig.maxPlanPosts, Math.round(Number(e.target.value) || 1))))} /></label>
      <label className="ix-field" htmlFor="pub-from"><span>Earliest time</span><select id="pub-from" className="ix-select" value={prefs.startHour} onChange={e => set('startHour', Number(e.target.value))}>{hours.map(h => <option key={h} value={h}>{clock(h * 60)}</option>)}</select></label>
      <label className="ix-field" htmlFor="pub-until"><span>Latest time</span><select id="pub-until" className="ix-select" value={prefs.endHour} onChange={e => set('endHour', Number(e.target.value))}>{hours.map(h => <option key={h} value={h}>{clock(h * 60)}</option>)}</select></label>
      <label className="ix-field" htmlFor="pub-gap"><span>Minimum gap (hours)</span><input id="pub-gap" className={'ix-select ' + css.num} type="number" min={0} max={168} value={prefs.minGapHours}
        onChange={e => set('minGapHours', Math.max(0, Math.min(168, Math.round(Number(e.target.value) || 0))))} /></label>
      <label className="ix-field" htmlFor="pub-max"><span>Most posts per day</span><select id="pub-max" className="ix-select" value={prefs.maxPerDay} onChange={e => set('maxPerDay', Number(e.target.value))}>{[1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
      <label className="ix-field" htmlFor="pub-format"><span>Format</span><select id="pub-format" className="ix-select" value={prefs.preferredFormat ?? ''} onChange={e => set('preferredFormat', (e.target.value || null) as MediaFormat | null)}>
        <option value="">All formats</option>{mediaFormats.map(f => <option key={f} value={f}>{formatLabels[f]}</option>)}</select></label>
    </fieldset>
    <div className={css.days} role="group" aria-label="Days you can post"><span>Days you can post</span>{weekdayShort.map((d, i) => <label key={d} className={css.dayChip}>
      <input type="checkbox" checked={prefs.availableDays.includes(i)} aria-label={weekdayLabels[i]}
        onChange={e => { const next = e.target.checked ? [...prefs.availableDays, i] : prefs.availableDays.filter(x => x !== i); if (next.length) set('availableDays', next.sort((x, y) => x - y)) }} /><span>{d}</span></label>)}</div>
    {p.state !== 'available' ? <p className="ix-note" role="status">A weekly plan needs a supported local posting time that fits your preferences.</p> : <>
      <ul className={css.week} aria-label={'Suggested weekly plan, times in ' + a.zone}>{weekdayShort.map((d, i) => { const off = !a.prefs.availableDays.includes(i), posts = p.posts.filter(x => x.weekday === i)
        return <li key={d} className={css.weekDay + (off ? ' ' + css.off : '')}><span>{d}</span>
          {posts.map(x => <div key={x.at} className={css.chip}><strong>{slotLabel(x.startMinutes)}</strong><em>{tagFor(x.evidence)}</em></div>)}
          {!posts.length && <small>{off ? 'Not available' : 'No post'}</small>}</li> })}</ul>
      <p className={css.status} role="status">
        {check.ok && !p.shortfall ? <><span className="ix-pill ok">Plan fits your preferences</span><span>{p.posts.length} post{p.posts.length === 1 ? '' : 's'} a week, times in {a.zone}.</span></>
          : <><span className="ix-pill attention">{p.shortfall ? 'Only ' + p.posts.length + ' of ' + p.requested + ' posts fit' : 'Check your preferences'}</span>
            <span>{p.shortfall ? 'Your available days, hours and minimum gap leave room for ' + p.posts.length + ' of the ' + p.requested + ' posts you want each week. Add days, widen your hours or shorten the gap to fit more.' : ''}
              {!check.ok ? ' Some planned times don\u2019t match your preferences (' + check.violations.join(', ') + ').' : ''}</span></>}
        {p.experimentalOnly && <span>Every time in this plan is still being tested, so treat it as a trial week.</span>}
      </p></>}
    {a.preferenceIssues.length > 0 && <p className="ix-note">Some saved preferences couldn&apos;t be read and were reset to the defaults.</p>}
    <p className="ix-note">Preferences are saved in this browser for this account. The plan picks your best-supported times first and spreads posts across the week.</p>
  </>
}

/** Engine insights mapped to plain-language cards. Values come from the same analysis the engine used. */
function toItems(list: readonly PublishingInsight[], a: PublishingAnalysis, showTimezone: boolean): InsightItem[] {
  const kind = kindOf(a), noun = goals[a.objective].noun, win = a.activity.windows?.windows ?? [], f = a.frequency, rec = a.recommendation
  return list.filter(i => i.id !== 'no-recommendation' && (showTimezone || i.id !== 'timezone-unverified')).map((i): InsightItem => {
    switch (i.id) {
      case 'timezone-unverified': return { id: i.id, kind: 'gap', title: 'Your activity data has no confirmed timezone', body: 'Activity is reported in its source\u2019s own hours. Without a confirmed timezone those hours can\u2019t be converted to your local time, so we don\u2019t suggest local times from them.',
        action: 'Check the source time zone before using these hours to schedule posts.' }
      case 'activity-window': { const w = win[0]
        return { id: i.id, kind: 'context', title: 'Followers are most active ' + slotLabel(w.start * 60 + a.phase, w.length) + (w.crossesMidnight ? ', across midnight' : ''),
          body: 'This is the busiest stretch of your day' + (win[1] ? ', followed by ' + slotLabel(win[1].start * 60 + a.phase, win[1].length) : '') + '. Busy times are a good starting point, but they don\u2019t guarantee better results.',
          action: i.action, facts: [{ label: 'Busiest stretch', value: w.length + ' hours' }], why: ['The same follower can be online in many hours, so hourly numbers show when people are around, not how many followers you have.'] } }
      case 'supported-slot': { const s = rec.primary!
        return { id: i.id, kind: 'opportunity', title: 'Posts at ' + slotLabel(s.startMinutes) + ' beat your usual ' + noun, body: 'Followers are active then, and your posts in this window got ' + resultText(s.median, kind, noun) + ' across ' + s.n + ' posts.',
          action: i.action, facts: [{ label: 'Result', value: shortResult(s.median, kind) }, { label: 'Posts', value: String(s.n) }, { label: 'Audience activity', value: n1(s.activity, 0) + ' of 100' }],
          why: ['Times with only a few posts are pulled toward your usual result, so one lucky post can\u2019t make a time look best.', caveat] } }
      case 'trade-off': { const c = a.slots.find(s => s.conflict === 'activity-high-performance-low'), p = a.slots.find(s => s.conflict === 'performance-high-activity-low')
        return { id: i.id, kind: 'attention', title: 'Your audience and your results point to different times',
          body: (c ? 'Followers are most active at ' + slotLabel(c.startMinutes) + ', but posts there got ' + resultText(c.adjusted, kind, noun) + '. ' : '') + (p ? 'Posts at ' + slotLabel(p.startMinutes) + ' got ' + resultText(p.adjusted, kind, noun) + ' while fewer followers were online.' : ''),
          action: i.action, why: ['We show both sides rather than hiding the disagreement in a single score.', caveat] } }
      case 'untested-window': { const t = a.slots.filter(s => s.inWindow && s.tier !== 'eligible').sort((x, y) => (y.activity ?? 0) - (x.activity ?? 0) || x.slot - y.slot)[0]
        return { id: i.id, kind: 'opportunity', title: 'Try posting at ' + slotLabel(t.startMinutes), body: 'Followers are active then, but ' + (t.posts ? 'only ' + t.posts + ' of your posts went out in this window, too few to judge how it works for you.' : 'you haven\u2019t posted in this window yet.'),
          action: i.action, facts: [{ label: 'Audience activity', value: n1(t.activity, 0) + ' of 100' }, { label: 'Posts so far', value: String(t.posts) }], why: ['A busy audience on its own doesn\u2019t show how posts will do.'] } }
      case 'limited-sample': { const l = a.slots.find(s => s.tier !== 'eligible' && s.n > 0 && s.n <= 2 && s.median !== null && (kind === 'ratio' ? s.median >= 1.5 : s.median >= 5))!
        return { id: i.id, kind: 'context', title: 'One strong result isn\u2019t enough to favour ' + slotLabel(l.startMinutes),
          body: l.n + ' post' + (l.n === 1 ? '' : 's') + ' at this time got ' + resultText(l.median, kind, noun) + '. With so few posts, we don\u2019t recommend this time yet.', action: i.action,
          why: ['A single post can do well for reasons that have nothing to do with timing.'] } }
      case 'below-frequency': return { id: i.id, kind: 'attention', title: 'You\u2019re posting less than your weekly goal',
        body: 'You averaged ' + n1(f.perWeek, 1) + ' posts a week over ' + f.weeks.length + ' weeks, against a goal of ' + f.target + '.', action: i.action,
        facts: [{ label: 'Posts per week', value: n1(f.perWeek, 1) }, { label: 'Goal', value: String(f.target) }], why: ['Posting more doesn\u2019t necessarily make each post do better.'] }
      case 'irregular-gaps': return { id: i.id, kind: 'context', title: 'The gaps between your posts vary a lot', body: 'Your typical gap was ' + days(f.medianGap) + ', but the longest was ' + days(f.longestGap) + '.', action: i.action,
        facts: [{ label: 'Typical gap', value: days(f.medianGap) }, { label: 'Longest gap', value: days(f.longestGap) }] }
      case 'weekday-weekend': { const g = a.activity.weekly!.groups
        return { id: i.id, kind: 'opportunity', title: 'Your weekend audience peaks at a different time', body: 'On weekdays activity peaks around ' + clock(g.weekdays! * 60 + a.phase) + '. At weekends it peaks around ' + clock(g.weekend! * 60 + a.phase) + '.',
          action: i.action, facts: [{ label: 'Weekday peak', value: clock(g.weekdays! * 60 + a.phase) }, { label: 'Weekend peak', value: clock(g.weekend! * 60 + a.phase) }] } }
      case 'plan-shortfall': return { id: i.id, kind: 'attention', title: 'Your preferences fit ' + a.plan.posts.length + ' of ' + a.plan.requested + ' weekly posts',
        body: 'With your available days, hours and minimum gap, there aren\u2019t enough suitable times for your full weekly goal.', action: i.action }
      case 'flat-activity': return { id: i.id, kind: 'context', title: 'Your followers are online fairly evenly all day', body: 'No hour stands out, so audience activity gives little reason to prefer one time over another.', action: i.action }
      default: return { id: i.id, kind: 'context', title: i.title, body: i.explanation, action: i.action }
    }
  })
}

import {useInstagram} from './instagram-context'
export function PublishingIntelligence({ period, onPeriod, persist }: { persist?:(preferences:SchedulePreferences)=>void; period: Period; onPeriod: (period: Period) => void }) {
  const live=useInstagram()
  const [source, setSource] = useState<PublishingScenario | ''>('')
  const [basis, setBasis] = useState<Basis>(live?'lifetime':168)
  const [objective, setObjective] = useState<ObjectiveId>(live?.publishing.preferences?.objective??'views')
  const [prefs, setPrefs] = useState<SchedulePreferences>(defaultPreferences)
  const [slotView, setSlotView] = useState<'time' | 'day'>('time')
  const profile = useMemo(() => live?.publishing ?? (source ? makePublishingScenario(source) : ownProfile), [source,live])
  const asOf = useMemo(() => source ? publishingDemoAsOf : kolkataToday(), [source])
  const prep = useMemo(() => preparePublishing(profile, asOf), [profile, asOf])
  // Preferences: profile defaults, then this browser's saved values for the account (loaded after mount for stable hydration).
  useEffect(() => {
    if(live){setPrefs(normalizePreferences(profile.preferences).prefs);return}
    let saved: unknown = null
    try { saved = JSON.parse(localStorage.getItem(publishingPreferenceStorageKey(profile.account)) ?? 'null') } catch { saved = null }
    setPrefs(normalizePreferences({ ...profile.preferences, ...(saved && typeof saved === 'object' ? saved : {}) }).prefs)
  }, [profile,live])
  const updatePrefs = (p: SchedulePreferences, cadenceEdited = false) => {
    setPrefs(p)
    if(live)return
    try {
      const key = publishingPreferenceStorageKey(profile.account)
      let previouslyDeclared = false
      try { previouslyDeclared = JSON.parse(localStorage.getItem(key) ?? 'null')?.cadenceTargetDeclared === true } catch { /* Invalid old preference. */ }
      localStorage.setItem(key, JSON.stringify({ ...p, cadenceTargetDeclared: cadenceEdited || previouslyDeclared }))
    } catch { /* Storage unavailable. */ }
  }
  const a = useMemo(() => prep ? analyzePublishing(prep, { period, basis, objective, preferences: prefs }) : null, [prep, period, basis, objective, prefs])
  const insights = useMemo(() => a ? publishingInsights(a) : [], [a])
  const now = Date.now()
  const controls = <>
    {!live&&<DataSelect id="pub-data" value={source} onChange={setSource} examples={examples} />}
    <PeriodSelect id="pub-period" value={period} onChange={onPeriod} options={periods} />
    <label className="ix-field" htmlFor="pub-zone"><span>Timezone</span><select id="pub-zone" className="ix-select" value={prefs.zone} onChange={e => isValidZone(e.target.value) && updatePrefs({ ...prefs, zone: e.target.value })}>
      {[...new Set([prefs.zone, ...zones])].map(z => <option key={z} value={z}>{zoneLabel(z, now)}</option>)}</select></label>
    <label className="ix-field" htmlFor="pub-goal"><span>Goal</span><select id="pub-goal" className="ix-select" value={objective} onChange={e => setObjective(e.target.value as ObjectiveId)}>
      {slotObjectives.map(k => <option key={k} value={k}>{goals[k].label}</option>)}</select></label>
    <label className="ix-field" htmlFor="pub-basis"><span>Measure posts over</span><select id="pub-basis" className="ix-select" value={String(basis)} onChange={e => setBasis(e.target.value === 'lifetime' ? 'lifetime' : Number(e.target.value) as Basis)}>
      {bases.map(b => <option key={String(b)} value={String(b)}>{basisText[String(b)]}</option>)}</select></label>
  </>
  if (!a) return <div className="ix-root" aria-label="Publishing intelligence"><Headline tone="empty" label="Posting intelligence" controls={controls} example={!!source} title="We couldn&rsquo;t read this posting data"
    why="The records could not be validated, so no posting times are suggested." next="Check that all records come from the same account, then refresh." /></div>

  const act = a.activity, local = act.frame?.kind === 'local', rec = a.recommendation, f = a.frequency, kind = kindOf(a), goal = goals[objective]
  const hasActivity = act.state === 'available', hasPosts = a.posts.length > 0, hasFreq = f.state === 'available'
  const grid=live?.online
  const reported=!hasActivity&&grid?.peak
  // The provider reports clock bins without an offset. Never schedule from them.
  const trial = reported && grid && reported.days > 1 && (reported.average ?? 0) > 0 &&
    grid.hours.some(h => h.days === reported.days && h.average !== null && h.average < reported.average!) &&
    grid.hours.every(h => h.hour === reported.hour || h.average !== reported.average)
    ? String(reported.hour).padStart(2,'0')+':00–'+String((reported.hour+1)%24).padStart(2,'0')+':00' : null
  const nothing = !reported && !hasActivity && !hasPosts && !hasFreq
  const flat = act.windows?.flat ?? false
  const best = rec.primary ?? rec.alternatives[0] ?? rec.experimental[0] ?? null
  const zoneText = zoneLabel(a.zone, now)

  let tone: Tone, title: string, why: string, next: string
  if (rec.primary) {
    const p = rec.primary
    tone = 'positive'; title = 'Your best time to post is ' + slotLabel(p.startMinutes)
    why = 'Followers are ' + (p.activity !== null && p.activity >= 80 ? 'very ' : '') + 'active then, and posts published in this window got ' + resultText(p.median, kind, goal.noun) + ' across ' + p.n + ' posts.'
    next = 'Keep publishing some posts in this window, and compare them with posts at other times.'
  } else if (best) {
    tone = 'neutral'; title = best.evidence === 'experimental' ? slotLabel(best.startMinutes) + ' is worth testing' : slotLabel(best.startMinutes) + ' is your most promising time to post so far'
    why = evidenceWhy[best.evidence] + ' It needs more support before we can call it your best time.'
    next = 'Publish a few similar posts at ' + slotLabel(best.startMinutes) + ' and compare them with posts at other times.'
  } else {
    tone = 'empty'; title = 'No posting-time recommendation yet'
    why = nothing ? 'To find your best time we need to know when your followers are online and when each of your posts was published.'
      : hasActivity && !local ? 'Your activity data has no confirmed timezone, so we can\u2019t turn it into local posting times.'
      : flat ? 'Your followers are online fairly evenly through the day, and no posting time has clearly beaten the others.'
      : 'There isn\u2019t enough audience activity or post history yet to favour one time.'
    next = nothing ? 'Recommendations appear automatically once hourly follower activity and post publishing times are recorded for your account.'
      : hasActivity && !local ? 'Check the source time zone before using these hours to schedule posts.'
      : flat ? 'Post at times that suit your routine, and compare how posts do across them.' : 'Keep posting at a few different times. We\u2019ll compare them as your history builds.'
  }

  const peak = act.raw.reduce<number | null>((b, v, h) => v !== null && (b === null || v > act.raw[b]!) ? h : b, null)
  if(reported&&!best){
    tone='neutral'
    title=trial ? 'Try posting at '+trial+' in reported hours' : 'Follower activity · Reported hour '+reported.hour
    why='Highest average across '+reported.days+' measured days. The provider time zone is unverified.'
    next=trial ? 'Confirm the source time zone before scheduling. Compare similar posts inside and outside this hour.' : 'There is no clear, comparable peak yet. Keep monitoring reported activity.'
  }
  const shown = best && best.n ? best : null
  const metrics: MetricItem[] = [
    ...(hasActivity && peak !== null ? [{ label: 'Busiest hour', value: hourLabel(a, peak), note: flat ? 'Activity is fairly even all day' : local ? 'Most followers online' : 'In reported hours, timezone unknown' }] : []),
    ...(shown ? [{ label: rec.primary ? 'Best window result' : 'Promising window result', value: shortResult(shown.median, kind), note: goal.label + ' vs your usual · ' + shown.n + ' posts at ' + slotLabel(shown.startMinutes), trend: (delta(shown.median, kind) ?? 0) > 0 ? 'up' as const : null }] : []),
    ...(hasFreq && f.perWeek !== null ? [{ label: 'Posts per week', value: n1(f.perWeek, 1), note: f.target !== null ? 'Your goal is ' + f.target : 'Completed weeks only' }] : []),
    ...(hasFreq && f.medianGap !== null ? [{ label: 'Typical gap', value: days(f.medianGap), note: 'Longest ' + days(f.longestGap) }] : []),
    ...(hasFreq && f.sinceLast !== null ? [{ label: 'Since last post', value: days(f.sinceLast) }] : []),
  ]
  const items = toItems(insights, a, !!best)
  const needs = [
    !reported && !hasActivity && 'Hourly follower activity, with the timezone it was recorded in',
    !hasPosts && 'The date and time each post was published',
    !hasPosts && 'Post results measured at a fixed age, such as the first 7 days',
    !hasFreq && 'A complete list of your posts, so gaps between them can be measured',
  ].filter((x): x is string => !!x)
  const h = a.holdout, hm = h.state === 'available' ? h.methods[0] : null
  const holdoutNote = hm && hm.slot !== null && hm.median !== null && h.overall !== null
    ? 'As a check, we picked a time using only your earlier ' + h.train + ' posts. Your ' + hm.posts + ' later posts at that time (' + slotLabel(publishingConfig.slotHours * 60 * hm.slot + a.phase) + ') got ' + shortResult(hm.median, kind) + ' against your usual, compared with ' + shortResult(h.overall, kind) + ' for all later posts.' : null
  const winList = act.windows?.state === 'available' && !flat ? act.windows.windows : []

  return <div className="ix-root" aria-label="Publishing intelligence">
    <Headline tone={tone} label="Posting intelligence" controls={controls} example={!!source} title={title} why={why} next={next} />
    <div className={css.context}>
      <p><Clock3 size={15} aria-hidden="true" /><span>Planning time zone · <strong>{zoneText}</strong>{reported || (hasActivity && !local) ? '. Follower activity stays in reported hours because its time zone is unknown.' : ''}</span></p>
      <p><Target size={15} aria-hidden="true" /><span><strong>{goal.label}:</strong> {goal.meaning}</span></p>
      <p><CalendarClock size={15} aria-hidden="true" /><span>Each post is measured over its <strong>{basisText[String(basis)].toLowerCase()}</strong>{basis === 'lifetime' ? <span className={css.caution}>. Older posts have had longer to collect results, so &ldquo;First 7 days&rdquo; gives a fairer comparison.</span> : ', so older and newer posts are compared fairly.'}</span></p>
      <p className={css.quiet}><Info size={15} aria-hidden="true" /><span>Suggestions only. Nothing is scheduled or published.</span></p>
    </div>
    {metrics.length > 0 && <Metrics label="Posting summary" items={metrics.slice(0, 5)} />}

    {nothing ? <Section id="pub-needs" title="What we need to suggest posting times">
      <EmptyState title="Not enough data yet" body="Your posts have dates but no publishing times, and hourly follower activity isn&rsquo;t recorded yet. To suggest your best posting times we need:" list={needs}
        hint="Nothing is estimated in the meantime. This page fills in automatically as data arrives." />
    </Section> : <>
      <div className="ix-row">
        <Section id="pub-activity" title="When your followers are online" subtitle={hasActivity ? (local ? 'Typical followers online each hour, compared with your busiest hour (100).' : 'Shown in the hours it was reported in. The timezone is unknown, so these are not your local times.') + (act.aggregation === 'date-hour' ? ' Based on ' + act.dates + ' of ' + act.expectedDates + ' days.' : '') : undefined}>
          {hasActivity ? <>
            <ActivityChart a={a} />
            {winList.length > 0 && <div className={css.pills}><span>Busiest times{local ? '' : ' (reported hours)'}</span>{winList.map(w => <span key={w.start} className="ix-pill ok">{slotLabel(w.start * 60 + a.phase, w.length)}</span>)}</div>}
            {flat && <p className="ix-note">No hour stands out. Your followers are online fairly evenly through the day.</p>}
            {!flat && act.windows?.state !== 'available' && <p className="ix-note">Too few hours have data to pick out your busiest times.</p>}
            {act.partial && <p className="ix-note">{act.rows.filter(r => r.n === 0).length} hours have no data and are shown hatched. They are left empty, not counted as zero.</p>}
            <Explainer>
              <p>Each bar shows how many followers are typically online in that hour, compared with your busiest hour, which scores 100.</p>
              <p>Highlighted bars are your busiest stretch of the day, found after evening out small hour-to-hour swings. Hatched bars are hours with no data.</p>
              <p>The same follower can be online in many hours, so these numbers show when people are around and are never added up into a follower count.</p>
            </Explainer>
          </> : reported&&grid ? <>
           <p>Highest average at reported hour {reported.hour} · {reported.days} measured days. Hours are not converted to local time.</p>
           <div className="reported-hours">{grid.hours.map(h=><div key={h.hour} title={h.days+' measured days'}>
            <span>{String(h.hour).padStart(2,'0')}</span>{h.average===null?'—':<><meter max={Math.max(1,reported.average??0)} value={h.average} aria-label={'Reported hour '+h.hour}/><b>{Math.round(h.average)}</b></>}
           </div>)}</div></> : <EmptyState compact title="No audience activity for this period" body="We don&rsquo;t have hourly follower activity for these days, so this chart is empty rather than estimated." />}
        </Section>
        <Section id="pub-windows" title="Your posting windows" subtitle="Your best-supported times, plus alternatives and times worth testing.">
          {reported && !best ? <p>{trial ? 'Test '+trial+' in the source time zone. This is an activity peak, not a proven local posting time.' : 'A local posting window needs comparable post results or activity with a verified time zone.'}</p> : <Windows a={a} />}
        </Section>
      </div>
      {hasActivity && act.weekly?.state === 'available' && <Section id="pub-weekly" title="Activity by day and hour" subtitle={'Darker squares mean more followers online' + (local ? ' (' + a.zone + ').' : ', in reported hours.')}>
          <Heatmap a={a} />
        </Section>}
      <Section id="pub-frequency" title="How often you post" subtitle="Your posting rhythm in this period, from actual publishing times.">
        <Frequency a={a} />
        {hasFreq && <Explainer><p>Gaps are measured between actual publishing times, only within the stretch where your posts were fully recorded, so missing records never count as a break.</p></Explainer>}
      </Section>
      <Section id="pub-slots" title="How your posting times have performed" subtitle={'Your ' + goal.noun + ' by when you posted, compared with your usual. Each post is measured over its ' + basisText[String(basis)].toLowerCase() + '.'}
        actions={hasPosts ? <div className="segmented" role="group" aria-label="Group results by">{(['time', 'day'] as const).map(v => <button key={v} type="button" aria-pressed={slotView === v} className={slotView === v ? 'selected' : ''} onClick={() => setSlotView(v)}>{v === 'time' ? 'Time of day' : 'Day of week'}</button>)}</div> : undefined}>
        {hasPosts ? <>
          <SlotPerformance a={a} view={slotView} />
          <Explainer>
            <p>Each post is compared with your own earlier posts of the same format, measured at the same age, so a naturally stronger format doesn&rsquo;t skew the result.</p>
            <p>Times with only a few posts are pulled toward your usual result, so one lucky post can&rsquo;t make a time look best. A time becomes your best window only when followers are active then and your posts there did better than usual.</p>
            {holdoutNote && <p>{holdoutNote}</p>}
            <p>{caveat}</p>
          </Explainer>
        </> : <EmptyState compact title="No posts with publishing times in this period" body={'Results by time appear once posts with a publishing time and a ' + basisText[String(basis)].toLowerCase() + ' result are recorded.'} />}
      </Section>
    </>}

    <Section id="pub-plan" title="Suggested weekly plan" subtitle={'Planning preferences use ' + a.zone + '.'}>
      <PlanView a={a} prefs={prefs} onChange={updatePrefs} />
      {live&&persist&&<button className="small-button primary" onClick={()=>persist({...prefs,objective})}>Save planning preferences</button>}
    </Section>
    {!nothing && <Section id="pub-insights" title="What to try next" subtitle="The most useful observations for this period, in priority order.">
      <Insights items={items} empty={{ title: 'Nothing stands out yet', body: 'Keep posting at a few different times. New suggestions appear as your history builds.' }} />
    </Section>}
    <Footnote>{source ? 'Example data for a fictional account, shown to preview this page. ' : ''}Posting analytics are private to this workspace. They are not shown on your public portfolio or media kit.</Footnote>
  </div>
}
