'use client'
import { useMemo, useState } from 'react'
import { verifiedContentPerformance, verifiedCreatorProfile, verifiedInteractions, verifiedMetrics } from '@/lib/ccb-data'
import { legacyEngagementProfile } from '@/lib/engagement/adapters'
import type { AccountWindow, PeriodComparison, Rate } from '@/lib/engagement/account'
import { componentLabels, engagementConfig, formatLabels, isoDay, periods, scopeLabels, type AccountMetric, type Basis, type PaidScope, type Period, type RateDefinition } from '@/lib/engagement/contracts'
import { analyzeEngagement, type EngagementAnalysis } from '@/lib/engagement/engine'
import { engagementInsights, type EngagementInsight } from '@/lib/engagement/insights'
import { personalPercentile, type Cohort } from '@/lib/engagement/media'
import type { Change } from '@/lib/engagement/statistics'
import { engagementDemoAsOf, engagementScenarioNames, makeEngagementScenario, type EngagementScenario } from '@/lib/engagement/scenarios'
import { Bars, DataSelect, EmptyState, Explainer, Footnote, Headline, Insights, Metrics, PeriodSelect, Section, compact, kolkataToday, niceDate, sentence, signedNum, type BarRow, type InsightItem, type MetricItem, type Tone } from './insight-kit'
import s from './engagement-intelligence.module.css'

// The creator's own data is read from the existing local source once; nothing is retyped or overwritten.
/** Example accounts use generated post titles; present them as example posts. */
const postName = (t: string | null | undefined) => t ? t.replace(/^Demo post/, 'Example post') : null
const supplied = (label: string) => { const m = verifiedMetrics.find(x => x.label === label); return m ? Number(m.value.replace(/,/g, '')) : undefined }
const types = Object.fromEntries(verifiedInteractions.map(i => [i.label.toLowerCase(), i.value])) as Partial<Record<AccountMetric, number>>
const ownProfile = legacyEngagementProfile({
  account: verifiedCreatorProfile.id, label: 'Your account',
  snapshot: { reach: supplied('Reach'), views: supplied('Views'), totalInteractions: supplied('Interactions'), profileVisits: supplied('Profile visits'), followers: verifiedCreatorProfile.followers },
  interactionTypes: types,
  content: verifiedContentPerformance.map(p => ({ id: p.id, title: p.title, format: p.format, views: p.views, reach: p.reach, suppliedRate: p.interactionRate })),
})
const exampleLabels: Record<EngagementScenario, string> = {
  'Stable engagement': 'Steady engagement', 'Highly concentrated interactions': 'One post drives most interactions', 'Strong save and share intensity': 'Lots of saves and shares',
  'Different content formats': 'Mix of reels, carousels and images', 'Unequal content ages': 'Posts of different ages', 'Improving engagement': 'Improving engagement',
  'Declining engagement': 'Declining engagement', 'Zero denominators': 'Some posts with no reach', 'Missing and incompatible observations': 'Incomplete post data',
  'Interactions exceeding reach': 'Very active audience', 'Unsupported media metrics': 'Stories and images with fewer metrics',
}
const examples = engagementScenarioNames.map(value => ({ value, label: exampleLabels[value] }))
const rateNames: Record<RateDefinition, { button: string; name: string; short: string; meaning: string }> = {
  reach: { button: 'Per reach', name: 'Engagement per reach', short: 'per reach',
    meaning: 'Interactions for every 100 accounts that saw your content. It can pass 100% because one person can like, comment and save.' },
  views: { button: 'Per 100 views', name: 'Engagement per 100 views', short: 'per 100 views',
    meaning: 'Interactions for every 100 views. Views include repeat views, so this is not a share of people.' },
  followers: { button: 'Per follower', name: 'Engagement per follower', short: 'per follower',
    meaning: 'Interactions for every 100 followers you had when each post was measured. Non-followers interact too, so read it as a rough guide.' },
}
const bases: Basis[] = ['lifetime', 24, 168]
const basisNames: Record<string, string> = { lifetime: 'Lifetime', 24: 'First 24 hours', 168: 'First 7 days' }
const basisAt: Record<string, string> = { lifetime: 'results to date', 24: 'measured at 24 hours', 168: 'measured at 7 days' }

const n0 = (v: number | null | undefined) => v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toLocaleString('en-IN', { maximumFractionDigits: 0 })
const n1 = (v: number | null | undefined) => v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toLocaleString('en-IN', { maximumFractionDigits: 1 })
const pct = (v: number | null | undefined, digits = 1) => v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toLocaleString('en-IN', { maximumFractionDigits: digits }) + '%'
const round1 = (v: number) => { const r = Math.round(v * 10) / 10; return r === 0 ? 0 : r }
const pts = (v: number) => signedNum(round1(v), 1) + (Math.abs(round1(v)) === 1 ? ' point' : ' points')
const rel = (c: Change) => c.relative === null ? '' : ' (' + signedNum(c.relative, 0) + '%)'
const countChange = (c: Change) => signedNum(c.absolute) + rel(c)
const trend = (c: Change | null | undefined): MetricItem['trend'] => !c ? null : c.absolute > 0 ? 'up' : c.absolute < 0 ? 'down' : 'flat'
const lower = (t: string) => t ? t[0].toLowerCase() + t.slice(1) : t
const range = (w: AccountWindow) => w.start === null || w.end === null ? 'Latest summary' : niceDate(isoDay(w.start), false) + ' – ' + niceDate(isoDay(w.end - 1))
const scopeName = (p: PaidScope) => p === 'unknown' ? 'Not specified' : scopeLabels[p]

/** Engine exclusion reasons rewritten as short plain phrases. Nothing is recalculated. */
function plainReason(r: string) {
  const t = lower(r)
  if (t.startsWith('different paid or organic scope')) return 'they use a different paid or organic setting'
  if (t.includes('classified subtotal')) return 'only part of their interactions was reported'
  if (t.includes('is zero')) return lower(t.split(' is zero')[0]) + ' was zero, so no rate can be worked out'
  const unsupported = /^(.+) is unsupported for (.+)$/.exec(t)
  if (unsupported) return lower(unsupported[1]) + ' is not reported for ' + unsupported[2]
  const withheld = /^(.+) was withheld by the provider$/.exec(t)
  if (withheld) return 'Instagram withheld ' + lower(withheld[1])
  const missing = /^(.+) was not collected$/.exec(t)
  if (missing) return lower(missing[1]) + ' was not recorded'
  if (t.includes('current snapshot')) return 'their follower count was not recorded at the time'
  if (t.includes('no follower count')) return 'no follower count was recorded with them'
  return t.replace(/\.$/, '')
}
function pcReason(pc: PeriodComparison, period: Period, undatedOnly: boolean) {
  if (!pc.current) return undatedOnly ? 'Your account summary has no reporting dates, so it can\u2019t be compared with an earlier period' : 'There is no account summary for exactly the last ' + period + ' days'
  if (pc.state === 'unsupported') return 'We keep 60 days of history, so there is no earlier 60-day period to compare with'
  if (pc.state === 'incompatible comparison') return 'The previous period mixes organic and paid results differently, so it isn\u2019t comparable'
  if (pc.state === 'not collected') return 'There is no account summary for the previous ' + period + ' days'
  return 'No figure is available in both periods'
}
function cmpReason(a: EngagementAnalysis) {
  const c = a.current!
  if (!a.previous) return 'We keep 60 days of history, so there is no earlier 60-day period of posts to compare with'
  const min = engagementConfig.comparisonMinPosts
  return 'Comparing posts needs at least ' + min + ' measurable posts in each period (this period ' + c.eligible.length + ', previous ' + a.previous.eligible.length + ')'
}
function accountRate(w: AccountWindow, d: RateDefinition): Rate {
  if (d === 'followers') return { value: null, reason: 'per-follower engagement is measured per post' }
  return d === 'reach' ? w.intensity : w.per100Views
}
const rateChange = (pc: PeriodComparison, d: RateDefinition) => pc.state !== 'available' ? null : d === 'reach' ? pc.changes.intensity ?? null : d === 'views' ? pc.changes.per100Views ?? null : null

/** Each post's rate as a dot, with the middle half of posts shaded and the typical post marked. */
function Strip({ c, short }: { c: Cohort; short: string }) {
  const rates = c.aggregate.rates, st = c.stats
  if (!rates.length || st.min === null || st.max === null) return null
  const lo = Math.min(0, st.min), span = (st.max - lo) || 1, x = (v: number) => (100 * (v - lo) / span) + '%'
  return <><div className={s.strip} role="img" aria-label={'Your posts ranged from ' + pct(st.min) + ' to ' + pct(st.max) + ' ' + short + '. Typical post ' + pct(st.median) + (st.q1 !== null ? ', middle half ' + pct(st.q1) + ' to ' + pct(st.q3) : '') + '.'}>
    <span className={s.stripTrack} />
    {st.q1 !== null && st.q3 !== null && <span className={s.band} style={{ left: x(st.q1), width: Math.max(0.8, 100 * (st.q3 - st.q1) / span) + '%' }} />}
    {rates.map((r, i) => <i key={i} className={s.dot} style={{ left: x(r), top: 35 + ((i % 3) - 1) * 9 }} />)}
    {st.median !== null && <><b className={s.median} style={{ left: x(st.median) }} /><span className={s.medianLabel} style={{ left: 'clamp(40px, ' + x(st.median) + ', calc(100% - 40px))' }}>Typical {pct(st.median)}</span></>}
    <small className={s.axis + ' ' + s.axisMin}>{pct(lo)}</small><small className={s.axis + ' ' + s.axisMax}>{pct(st.max)}</small>
  </div>
  <p className="ix-note">Each dot is one post{st.q1 !== null ? '. The shaded band holds the middle half of your posts' : ''}.</p></>
}

/** Optional: how one post compares with the creator's own earlier posts. */
function PostCompare({ a, short }: { a: EngagementAnalysis; short: string }) {
  const options = a.current?.eligible ?? []
  const [selected, setSelected] = useState('')
  const chosen = options.find(o => o.id === selected) ?? options.at(-1) ?? null
  const result = useMemo(() => chosen ? personalPercentile(a.pool, chosen.id, a.scope) : null, [a.pool, a.scope, chosen])
  if (!options.length || !chosen) return null
  const name = postName(chosen.title) ?? 'This post'
  return <div className={s.compare}>
    <label htmlFor="eng-post">Compare one post with your earlier posts
      <select id="eng-post" className="ix-select" value={chosen.id} onChange={e => setSelected(e.target.value)}>{options.map(o => <option key={o.id} value={o.id}>{postName(o.title) ?? o.id}</option>)}</select></label>
    <p role="status">{result?.state === 'available'
      ? <>{name} ({pct(chosen.rate)} {short}) did better than <strong>{n0(result.percentile)}% of your {result.baseline} earlier posts</strong>.</>
      : result?.state === 'insufficient data' && result.baseline < engagementConfig.percentileMinBaseline && chosen.eligible
        ? 'Not enough earlier posts to compare this one yet. It needs at least ' + engagementConfig.percentileMinBaseline + ' earlier posts' + (result.baseline ? ' and has ' + result.baseline : '') + '.'
        : sentence('This post can\u2019t be compared because ' + plainReason(result?.reason ?? 'it is not available'))}</p>
  </div>
}

function insightItem(i: EngagementInsight, a: EngagementAnalysis): InsightItem | null {
  const c = a.current, pc = a.periodComparison, cmp = a.cohortComparison, ch = pc.changes, p = a.options.period
  const short = rateNames[a.options.definition].short
  const unequal = c && c.basis === 'lifetime' && !c.ages.compatible ? ['Your posts have different ages, and older posts have had longer to collect interactions.'] : []
  const noCause = 'This shows what happened. It doesn\u2019t prove what caused it.'
  switch (i.id) {
    case 'concentration': {
      const d = c!.dependency!, k = c!.concentration!
      return { id: i.id, kind: 'context', title: 'Most interactions came from one post', action: i.action,
        body: (postName(d.top.title) ?? 'Your top post') + ' brought in ' + pct(100 * k.top1!) + ' of the ' + n0(k.total) + ' interactions on this period\u2019s posts. A typical post got ' + n0(d.medianInteractions) + '.',
        facts: [{ label: 'Top post share', value: pct(100 * k.top1!) }, { label: 'Typical post', value: n0(d.medianInteractions) + ' interactions' },
          ...(d.weightedWithout !== null ? [{ label: 'Rate without top post', value: pct(d.weightedWithout) + ' (vs ' + pct(c!.aggregate.weighted) + ')' }] : [])],
        why: ['One popular post is normal and doesn\u2019t suggest anything is wrong.', 'The rate without the top post describes the past. It is not a forecast.', ...unequal] }
    }
    case 'typical-vs-mean': return { id: i.id, kind: 'context', title: 'A few posts ' + (c!.stats.mean! > c!.stats.median! ? 'lift' : 'pull down') + ' your average',
      body: 'Your typical post got ' + pct(c!.stats.median) + ' ' + short + ', while the average across posts was ' + pct(c!.stats.mean) + '. A few unusual posts move the average more than the typical post.',
      facts: [{ label: 'Typical post', value: pct(c!.stats.median) }, { label: 'Average post', value: pct(c!.stats.mean) }],
      action: 'Use your typical post, not the average, when setting expectations for your next post.', why: [noCause, ...unequal] }
    case 'rate-up-reach-down': return { id: i.id, kind: 'opportunity', title: 'More engagement from the people you reached', action: i.action,
      body: 'You reached fewer accounts than in the previous ' + p + ' days, but each one interacted more. Engagement per reach went from ' + pct(ch.intensity!.previous) + ' to ' + pct(ch.intensity!.current) + '.',
      facts: [{ label: 'Engagement per reach', value: pct(ch.intensity!.previous) + ' → ' + pct(ch.intensity!.current) }, { label: 'Change', value: pts(ch.intensity!.absolute) },
        { label: 'Accounts reached', value: compact(ch.reach!.previous) + ' → ' + compact(ch.reach!.current) }],
      why: ['A smaller, closer audience often interacts more, so part of the rise may reflect who was reached.', noCause] }
    case 'interactions-up-rate-down': return { id: i.id, kind: 'attention', title: 'More interactions, but a lower rate', action: i.action,
      body: 'Interactions rose from ' + n0(ch.totalInteractions!.previous) + ' to ' + n0(ch.totalInteractions!.current) + ', but reach grew faster, so engagement per reach went from ' + pct(ch.intensity!.previous) + ' to ' + pct(ch.intensity!.current) + '.',
      facts: [{ label: 'Interactions', value: compact(ch.totalInteractions!.previous) + ' → ' + compact(ch.totalInteractions!.current) }, { label: 'Engagement per reach', value: pct(ch.intensity!.previous) + ' → ' + pct(ch.intensity!.current) }],
      why: ['Wider reach often brings in people who know you less well, which lowers the rate.', noCause] }
    case 'period-rate': {
      const x = ch.intensity!, up = x.absolute > 0
      return { id: i.id, kind: up ? 'opportunity' : 'attention', title: 'Engagement per reach ' + (up ? 'rose' : 'fell') + ' compared with the previous ' + p + ' days', action: i.action,
        body: 'It went from ' + pct(x.previous) + ' to ' + pct(x.current) + ', ' + (up ? 'up ' : 'down ') + pts(Math.abs(x.absolute)).replace('+', '') + (x.relative !== null ? ' (a ' + n0(Math.abs(x.relative)) + '% ' + (up ? 'increase' : 'decrease') + ')' : '') + '.',
        why: ['This compares account totals for two back-to-back periods of the same length.', noCause] }
    }
    case 'action-intensity': {
      const threshold = 100 * engagementConfig.intensityRelativeChange
      const strong = (['saves', 'shares'] as const).map(k => [k, cmp?.[k]] as const).filter(([, x]) => x && x.relative !== null && Math.abs(x.relative) >= threshold) as [string, Change][]
      const word = ([k, x]: [string, Change]) => (k === 'saves' ? 'saves' : 'shares') + (x.absolute > 0 ? ' rose' : ' fell')
      const same = strong.length === 2 && Math.sign(strong[0][1].absolute) === Math.sign(strong[1][1].absolute)
      const title = same ? 'Saves and shares per post ' + (strong[0][1].absolute > 0 ? 'rose' : 'fell') : sentence(strong.map(word).join(' and ')).replace(/\.$/, '')
      return { id: i.id, kind: strong.some(([, x]) => x.absolute > 0) ? 'opportunity' : 'attention', title, action: i.action,
        body: 'Compared with your previous ' + p + ' days, your typical post got ' + strong.map(([k, x]) => (x.absolute > 0 ? 'more ' : 'fewer ') + k).join(' and ') + ' for every 1,000 accounts reached.',
        facts: strong.map(([k, x]) => ({ label: sentence(k).replace(/\.$/, '') + ' per 1,000 reached', value: n1(x.previous) + ' → ' + n1(x.current) })),
        why: ['Saves and shares count actions, not people, purchases or buying intent.', 'Posts that don\u2019t report a metric are left out, not counted as zero.', ...unequal] }
    }
    case 'consistency': {
      const narrower = cmp!.mad!.absolute < 0
      return { id: i.id, kind: narrower ? 'opportunity' : 'context', title: 'Your posts performed ' + (narrower ? 'more' : 'less') + ' consistently', action: i.action,
        body: 'The gap between your stronger and weaker posts ' + (narrower ? 'narrowed' : 'widened') + ' compared with the previous ' + p + ' days.',
        facts: [{ label: 'Middle half of posts spans', value: n1(cmp!.iqr!.previous) + ' → ' + n1(cmp!.iqr!.current) + ' points' }, { label: 'Posts above your previous typical post', value: pct(100 * (cmp!.aboveBaseline ?? 0), 0) }],
        why: ['Compared only with your own previous posts.', noCause] }
    }
    case 'typical-baseline': {
      const x = pc.state === 'available' ? pc.changes.intensity : null
      return { id: i.id, kind: 'context', title: 'Your typical post engagement', action: i.action,
        body: 'Half of your posts landed between ' + pct(c!.stats.q1) + ' and ' + pct(c!.stats.q3) + ' ' + short + ', and no single post dominated.' +
          (x ? x.absolute === 0 ? ' Account-wide engagement per reach was unchanged from the previous period.' : ' Account-wide engagement per reach moved ' + pts(x.absolute) + ' from the previous period.' : ''),
        facts: [{ label: 'Typical post', value: pct(c!.stats.median) }, { label: 'Middle half of posts', value: pct(c!.stats.q1) + ' – ' + pct(c!.stats.q3) }, { label: 'All posts combined', value: pct(c!.aggregate.weighted) }],
        why: ['A baseline describes past posts. Future posts can differ.', ...unequal] }
    }
    case 'intensity-above-100': {
      const w = (pc.current?.intensity.value ?? 0) > 100 ? pc.current : [...a.windows, ...a.undated].find(x => (x.intensity.value ?? 0) > 100)
      return { id: i.id, kind: 'context', title: 'Your audience interacts more than once per person',
        body: 'Engagement per reach is ' + pct(w?.intensity.value ?? null) + '. That is possible because one person can like, comment, share and save the same post.',
        action: 'Read this as how actively people interact. Accounts engaged shows how many people interacted.', why: ['The figure is shown exactly as calculated, without capping it at 100%.'] }
    }
    case 'data-limitations': return null
    default:
      if (i.id.startsWith('format-') && c) {
        const groups = c.formats.filter(f => f.count >= 4 && f.median !== null).sort((x, y) => y.median! - x.median! || (x.format < y.format ? -1 : 1))
        const hi = groups[0], lo = groups.at(-1)!
        return { id: i.id, kind: 'opportunity', title: formatLabels[hi.format] + ' had your highest typical engagement', action: i.action,
          body: 'Your typical ' + lower(formatLabels[hi.format]).replace(/s$/, '') + ' got ' + pct(hi.median) + ' ' + short + ', compared with ' + pct(lo.median) + ' for ' + lower(formatLabels[lo.format]) + '.',
          facts: groups.slice(0, 3).map(g => ({ label: formatLabels[g.format] + ' (' + g.count + ' posts)', value: pct(g.median) })),
          why: ['Formats often differ in topic, timing and distribution, so this doesn\u2019t prove the format caused the difference.',
            ...(groups.some(g => g.limited) ? ['At least one format has fewer than ' + engagementConfig.formatMinPosts + ' posts, so treat it as an early read.'] : []), ...unequal] }
      }
      return { id: i.id, kind: 'context', title: i.title, body: i.explanation, action: i.action }
  }
}

import {reportAsOf} from '@/lib/instagram/recommendations'
import {periodLabels} from '@/lib/instagram/period-display'
import {useInstagram} from './instagram-context'
export function EngagementIntelligence({ period, onPeriod }: { period: Period; onPeriod: (period: Period) => void }) {
  const live=useInstagram()
  const [source, setSource] = useState<EngagementScenario | ''>('')
  const [definition, setDefinition] = useState<RateDefinition>('reach')
  const [basis, setBasis] = useState<Basis>('lifetime')
  const [scope, setScope] = useState<PaidScope | ''>('')
  const profile = useMemo(() => live?.engagement ?? (source ? makeEngagementScenario(source) : ownProfile), [source,live])
  const asOf = source ? engagementDemoAsOf : reportAsOf(live,kolkataToday(),period)
  const a = useMemo(() => analyzeEngagement(profile, { asOf, period, definition, basis, scope: scope || undefined }), [profile, asOf, period, definition, basis, scope])
  const insights = useMemo(() => engagementInsights(a), [a])
  const anyPeriod = periods.some(p => a.periodAvailable[p])
  const controls = <>
    {!live&&<DataSelect id="eng-data" value={source} onChange={v => { setSource(v); setScope('') }} examples={examples} />}
    {live&&<span className="ig-compact">{periodLabels(asOf,period).current} IST</span>}
    <PeriodSelect id="eng-period" value={period} onChange={onPeriod} options={periods} note={anyPeriod ? p => a.periodAvailable[p] ? '' : ' · no summary' : undefined} />
    {a.scopes.length > 1 && <label className="ix-field" htmlFor="eng-scope"><span>Paid or organic</span>
      <select id="eng-scope" className="ix-select" value={scope || a.scope} onChange={e => setScope(e.target.value as PaidScope)}>{a.scopes.map(x => <option key={x} value={x}>{scopeName(x)}</option>)}</select></label>}
  </>
  const footnote = <Footnote>{source ? 'Example data for a fictional account, shown to preview this page. ' : ''}Detailed engagement analytics stay private to this workspace. Your public portfolio and media kit show only the summary figures you choose.</Footnote>
  if (!a.account) return <div className="ix-root" aria-label="Engagement intelligence">
    <Headline tone="empty" label="Engagement" controls={controls} example={!!source} title="We couldn't read this engagement data"
      why="The records could not be checked, so no engagement figures are shown rather than risking wrong numbers." next="Check that all engagement data comes from this account, then refresh." />{footnote}</div>

  const rn = rateNames[definition], pc = a.periodComparison, c = a.current, cOk = c?.state === 'available', cmp = a.cohortComparison
  const w = pc.current ?? a.undated.find(x => x.interactions.value !== null || x.values.reach) ?? null
  const mixWindow = pc.current ?? a.undated.find(x => x.composition.state === 'available') ?? null
  const dated = !!w && w.start !== null && pc.current === w
  const undatedOnly = !pc.current && a.undated.length > 0
  const reach = w?.values.reach?.availability === 'available' ? w.values.reach.value : null
  const rate = w ? accountRate(w, definition) : null
  const rc = rateChange(pc, definition)
  const ch = pc.state === 'available' ? pc.changes : {}
  const prevLabel = 'previous ' + period + ' days'
  const fixedCount = (b: Basis) => b === 'lifetime' ? null : a.fixedAge.find(f => f.hours === b)?.items ?? 0
  const noPosts = !c && basis === 'lifetime'
  const showBasis = a.pool.length > 0 || a.fixedAge.length > 0 || basis !== 'lifetime'

  // Headline: what is happening, why it matters, what to do next.
  let tone: Tone = 'neutral', title: string
  if (rc) {
    tone = rc.absolute > 0 ? 'positive' : rc.absolute < 0 ? 'attention' : 'neutral'
    title = rc.absolute === 0 ? rn.name + ' held steady at ' + pct(rc.current) + ' over the last ' + period + ' days'
      : rn.name + (rc.absolute > 0 ? ' rose' : ' fell') + ' from ' + pct(rc.previous) + ' to ' + pct(rc.current) + ' over the last ' + period + ' days'
  } else if (w && w.interactions.value !== null) {
    const t = ch.totalInteractions
    if (t) tone = t.absolute > 0 ? 'positive' : t.absolute < 0 ? 'attention' : 'neutral'
    title = (dated ? 'You had ' : 'Your latest summary shows ') + n0(w.interactions.value) + ' interactions' + (reach !== null && reach > 0 ? ' from ' + n0(reach) + ' accounts reached' : '') +
      (dated ? ' in the last ' + period + ' days' : '') + (t && t.relative !== null ? ', ' + (t.absolute >= 0 ? 'up ' : 'down ') + n0(Math.abs(t.relative)) + '% on the ' + prevLabel : '')
  } else if (cOk) title = 'Your typical post got ' + pct(c!.stats.median) + ' ' + rn.short + ' in the last ' + period + ' days'
  else { tone = 'empty'; title = pc.current ? 'There is not enough engagement data for the last ' + period + ' days yet' : 'Your engagement insights will appear once interactions are recorded' }
  const rateFact = rate?.value != null ? (definition === 'reach' ? 'For every 100 accounts reached you got about ' + n0(rate.value) + ' interactions.' : 'For every 100 views you got about ' + n1(rate.value) + ' interactions.')
    : cOk ? 'Your typical post got ' + pct(c!.stats.median) + ' ' + rn.short + '.' : ''
  const why = (rateFact + ' Engagement shows how strongly your content connects with the people who see it, which brands look at alongside reach.').trim()
  const items = insights.map(i => insightItem(i, a)).filter((x): x is InsightItem => !!x)
  if (a.rejected.length || a.issues.accountConflicts + a.issues.mediaConflicts) items.push({ id: 'left-out', kind: 'gap', title: 'Some records were left out',
    body: 'A few records belonged to another account or contradicted each other, so they were left out instead of guessed.', action: 'Make sure all engagement data comes from this account and one export.' })
  const engagedConflict = [...a.windows, ...a.undated].find(x => x.engagedShare.exceedsReach)
  if (engagedConflict) items.push({ id: 'engaged-conflict', kind: 'attention', title: 'Two engagement numbers don\u2019t match',
    body: 'For ' + range(engagedConflict) + ', more accounts engaged than were reached, which shouldn\u2019t happen. The two numbers probably come from different reports or dates.',
    action: 'Check both figures in Instagram Insights for the same dates.', why: ['The share is shown as calculated and not capped.'] })
  const next = items.find(i => i.kind !== 'gap' && i.action)?.action ?? (noPosts ? 'Connect post-by-post results with publish dates to see your typical post, best formats and how you compare with the previous period.'
    : 'Keep publishing and review this page again after your next period.')

  // Account summary metrics with period comparison.
  const vs = (x: Change | null | undefined, rateKind = false) => dated && x ? (rateKind ? pts(x.absolute) : countChange(x)) + ' vs ' + prevLabel : null
  const metrics: MetricItem[] = []
  if (w) {
    const base = dated ? range(w) : 'Latest summary, dates not recorded'
    metrics.push({ label: 'Interactions', value: w.interactions.value !== null ? compact(w.interactions.value) : '—', trend: dated ? trend(ch.totalInteractions) : null,
      note: w.interactions.value === null ? 'No complete total for this period' : vs(ch.totalInteractions) ?? base })
    metrics.push({ label: 'Accounts reached', value: reach !== null ? compact(reach) : '—', trend: dated ? trend(ch.reach) : null, note: reach === null ? 'Not reported' : vs(ch.reach) ?? (dated ? 'Unique accounts in this period' : 'Unique accounts') })
    metrics.push({ label: rn.name, value: pct(rate?.value), trend: dated ? trend(rc) : null,
      note: rate?.value != null ? vs(rc, true) ?? (dated ? 'For the whole account' : 'From the same summary') : definition === 'followers' ? 'Measured per post. See Your typical post below.' : sentence(rate?.reason ? plainReason(rate.reason) : 'Not available') })
    if (w.engagedShare.value !== null || w.values.accountsEngaged?.availability === 'available') metrics.push({ label: 'Reached accounts that engaged', value: pct(w.engagedShare.value), trend: dated && !w.engagedShare.exceedsReach ? trend(ch.engagedShare) : null,
      note: w.engagedShare.exceedsReach ? 'Higher than accounts reached. Check the source numbers.' : w.engagedShare.value !== null ? vs(ch.engagedShare, true) ?? 'Share of people, not actions' : sentence(plainReason(w.engagedShare.reason ?? 'not reported')) })
    if (w.values.followers === undefined && a.followers) metrics.push({ label: 'Followers', value: compact(a.followers.value), note: a.followers.dated ? 'Latest count. Not used for account rates.' : 'Latest count, date not recorded' })
  } else if (cOk) {
    metrics.push({ label: 'Typical post', value: pct(c!.stats.median), note: rn.name + ', ' + basisAt[String(c!.basis)] })
    metrics.push({ label: 'All posts combined', value: pct(c!.aggregate.weighted), note: rn.name })
    metrics.push({ label: 'Posts measured', value: String(c!.eligible.length), note: 'Published in the last ' + period + ' days' })
  }

  // Interaction breakdown.
  const mix = mixWindow?.composition
  const mixRows: BarRow[] = mix?.state === 'available' ? [...mix.items].filter(i => i.value !== null).sort((x, y) => y.value! - x.value!).map(i => ({ id: i.component, label: componentLabels[i.component], value: i.value!, display: n0(i.value),
    note: [i.share !== null ? pct(100 * i.share) : null, mixWindow!.perThousandReach[i.component] !== null ? n1(mixWindow!.perThousandReach[i.component]) + ' per 1,000 reached' : null].filter(Boolean).join(' · ') })) : []
  if (mix?.remainder) mixRows.push({ id: 'remainder', label: mix.remainder.kind === 'unclassified' ? 'Other interactions' : 'Difference from total', value: Math.max(0, mix.remainder.value), display: signedNum(mix.remainder.value), muted: true,
    note: mix.remainder.kind === 'unclassified' ? 'Not assigned to a type' : 'Total minus the types listed' })
  const notReported = mix?.state === 'available' ? mix.items.filter(i => i.value === null).map(i => componentLabels[i.component]) : []
  const mixSubtitle = !mix || mix.state !== 'available' ? undefined : (mixWindow!.start !== null ? range(mixWindow!) + ' · ' : 'Latest summary · ') +
    (mix.basis === 'classified subtotal' ? n0(mix.base) + ' interactions with a type. This can be fewer than your total.' : n0(mix.base) + ' interactions in total')
  const breakdown = <Section id="eng-mix-title" title="How people interacted" subtitle={mixSubtitle}>
    {mixRows.length ? <><Bars rows={mixRows} label="Interactions by type" />
      {notReported.length > 0 && <p className="ix-note">Not reported for this period: {notReported.join(', ')}.</p>}</>
      : <EmptyState compact title="No interaction breakdown for this period" body="Likes, comments, shares and saves will appear here once they are reported for this period." />}
    <Explainer><p>Each bar counts actions of one type. &ldquo;Per 1,000 reached&rdquo; shows how often that action happened for every 1,000 accounts reached. It counts actions, not people.</p>
      <p>Saves, shares and comments show interest. They don&apos;t show purchases or audience quality.</p></Explainer>
  </Section>

  // Comparison with the previous period (account totals and posts).
  type CRow = { label: string; prev: string; now: string; change: string; dir: number | null }
  const countRow = (label: string, x: Change | null | undefined): CRow | null => x ? { label, prev: n0(x.previous), now: n0(x.current), change: countChange(x), dir: Math.sign(x.absolute) } : null
  const rateRow = (label: string, x: Change | null | undefined, dir = true): CRow | null => x ? { label, prev: pct(x.previous), now: pct(x.current), change: pts(x.absolute), dir: dir ? Math.sign(round1(x.absolute)) : null } : null
  const accountRows = pc.state === 'available' ? [countRow('Interactions', ch.totalInteractions), countRow('Accounts reached', ch.reach), countRow('Views', ch.views),
    rateRow('Engagement per reach', ch.intensity), rateRow('Engagement per 100 views', ch.per100Views), countRow('Accounts engaged', ch.accountsEngaged), rateRow('Reached accounts that engaged', ch.engagedShare)].filter((x): x is CRow => !!x) : []
  const postRows = cmp?.state === 'available' ? [rateRow('Typical post', cmp.median), rateRow('Middle half of posts spans', cmp.iqr, false),
    cmp.aboveBaseline !== null ? { label: 'Posts above your previous typical post', prev: '—', now: pct(100 * cmp.aboveBaseline, 0), change: '', dir: null } : null,
    cmp.saves ? { label: 'Saves per 1,000 reached (typical post)', prev: n1(cmp.saves.previous), now: n1(cmp.saves.current), change: signedNum(round1(cmp.saves.absolute), 1) + rel(cmp.saves), dir: Math.sign(round1(cmp.saves.absolute)) } : null,
    cmp.shares ? { label: 'Shares per 1,000 reached (typical post)', prev: n1(cmp.shares.previous), now: n1(cmp.shares.current), change: signedNum(round1(cmp.shares.absolute), 1) + rel(cmp.shares), dir: Math.sign(round1(cmp.shares.absolute)) } : null].filter((x): x is CRow => !!x) : []
  const gaps = [...(pc.state !== 'available' ? [pcReason(pc, period, undatedOnly) + '.'] : []), ...(cOk && cmp && cmp.state !== 'available' ? [cmpReason(a) + '.'] : [])]
  const showComparison = pc.state === 'available' || cOk
  const tr = (r: CRow) => <tr key={r.label}><td>{r.label}</td><td className="num">{r.prev}</td><td className="num"><strong>{r.now}</strong></td>
    <td className={'num ' + s.change + (r.dir === null ? '' : r.dir > 0 ? ' ' + s.up : r.dir < 0 ? ' ' + s.down : '')}>{r.change}</td></tr>
  const comparison = <Section id="eng-compare-title" title="Compared with the previous period" subtitle={'Last ' + period + ' days against the ' + prevLabel + '.'}>
    {accountRows.length || postRows.length ? <><div className={accountRows.length && postRows.length ? 'ix-row even' : undefined}>
      {[['Whole account', accountRows], ['Your posts · ' + basisAt[String(basis)], postRows]].filter(([, rows]) => rows.length).map(([name, rows]) =>
        <div key={name as string} className="ix-table-wrap"><table className="ix-table"><caption className={s.caption}>{name as string}</caption>
          <thead><tr><th></th><th className="num">Previous</th><th className="num">Now</th><th className="num">Change</th></tr></thead>
          <tbody>{(rows as CRow[]).map(tr)}</tbody></table></div>)}</div>
      {gaps.map(g => <p key={g} className="ix-note">{g}</p>)}
      {pc.notes.length > 0 && <p className="ix-note">Some figures are measured differently in the two periods, so their change isn&apos;t shown.</p>}
      {postRows.length > 0 && basis === 'lifetime' && <p className="ix-note">Earlier posts have had longer to collect interactions.{a.fixedAge.length ? ' Choose First 7 days below for a same-age comparison.' : ''}</p>}</>
      : <EmptyState compact title="No comparison for this period yet" body="We need complete data for both periods to compare them:" list={gaps} />}
    <Explainer><p>We compare the last {period} days with the {period} days just before them. Changes in rates are shown in percentage points, and both periods must use the same paid or organic setting.</p></Explainer>
  </Section>

  // Earlier posts with only a supplied rate: listed as supplied, never analysed.
  const earlier = a.legacyMedia.length > 0 && <Section id="eng-earlier-title" title="Earlier posts (summary only)" subtitle="Imported without dates or interaction counts, so they are listed as supplied and not used in the analysis.">
    <ul className={'ix-list ' + s.earlier}>{a.legacyMedia.map(m => <li key={m.id}><span>{m.title}<small>{m.format} · {compact(m.views)} views · {compact(m.reach)} reached</small></span>
      <strong>{m.suppliedRate.toFixed(1)}%<small>per reach</small></strong></li>)}</ul>
  </Section>

  // Posts: typical engagement, concentration and formats.
  const basisSwitch = showBasis && <div className={'segmented ' + s.seg} role="group" aria-label="Measured at">{bases.map(b => {
    const n = fixedCount(b)
    return <button key={String(b)} type="button" aria-pressed={basis === b} className={(basis === b ? 'selected' : '') + (n === 0 ? ' ' + s.dim : '')} title={n === 0 ? 'No posts measured at this age yet' : n !== null ? n + ' posts measured at this age' : 'Results to date'} onClick={() => setBasis(b)}>{basisNames[String(b)]}</button>
  })}</div>
  const tierNote = cOk && (c!.tier === 'descriptive' ? 'Based on only ' + c!.eligible.length + ' post' + (c!.eligible.length === 1 ? '' : 's') + ', so treat this as an early read.'
    : c!.tier === 'provisional' ? 'Based on ' + c!.eligible.length + ' posts. The picture will firm up as you publish more.' : '')
  const excludedNote = cOk && c!.excluded.length ? c!.excluded.reduce((t, e) => t + e.count, 0) + ' of ' + c!.items.length + ' posts are left out: ' + c!.excluded.map(e => e.count + ' because ' + plainReason(e.reason)).join('; ') + '.' : ''
  const postNeeds = [
    'Results for each post, with its publish date',
    'Interaction counts for each post: likes, comments, shares and saves',
    ...(pc.state !== 'available' ? ['Account summaries for back-to-back periods, to compare with the previous period'] : []),
  ]
  const postsEmpty = !c ? noPosts
    ? <EmptyState title="Post insights will appear once your post results are connected" body="To show your typical post, top posts, best formats and how you compare with the previous period, we need:" list={postNeeds} />
    : <EmptyState title={'No posts were measured at ' + (basis === 24 ? '24 hours' : '7 days') + ' yet'} body="Same-age results let you compare new and older posts fairly." hint="Choose Lifetime to see results to date." />
    : c.state === 'not collected' ? <EmptyState title={'No posts were published in the last ' + period + ' days'} body="Choose a longer period to see how your recent posts performed." />
    : <EmptyState title={'None of this period\u2019s posts can be measured ' + rn.short} body={definition === 'followers' ? 'These posts have no follower count recorded at the time they were measured.' : 'These posts are missing the numbers this rate needs.'}
        list={c.excluded.map(e => e.count + ' post' + (e.count === 1 ? '' : 's') + ': ' + plainReason(e.reason))} hint="Try another way of measuring engagement above." />

  const typical = cOk && <Section id="eng-typical-title" title="Your typical post" actions={basisSwitch}
    subtitle={c!.eligible.length + ' posts from the last ' + period + ' days · ' + basisAt[String(c!.basis)] + (a.scopes.length > 1 ? ' · ' + lower(scopeName(c!.scope)) : '')}>
    <dl className={s.mini}>
      <div><dt>Typical post</dt><dd>{pct(c!.stats.median)}<small>{rn.short}</small></dd></div>
      <div><dt>All posts combined</dt><dd>{pct(c!.aggregate.weighted)}<small>total interactions vs total {definition === 'reach' ? 'reach' : definition}</small></dd></div>
      <div><dt>Average post</dt><dd>{pct(c!.aggregate.mean)}<small>simple average</small></dd></div>
      {c!.stats.q1 !== null && <div><dt>Middle half of posts</dt><dd>{pct(c!.stats.q1)} – {pct(c!.stats.q3)}<small>where most posts land</small></dd></div>}
    </dl>
    <Strip c={c!} short={rn.short} />
    {tierNote && <p className="ix-note">{tierNote}</p>}
    {excludedNote && <p className="ix-note">{excludedNote}</p>}
    {c!.basis === 'lifetime' && !c!.ages.compatible && c!.ages.min !== null && <p className="ix-note">Your posts are {n1(c!.ages.min / 24)} to {n1(c!.ages.max! / 24)} days old, and older posts have had longer to collect interactions. {a.fixedAge.length ? 'Choose First 24 hours or First 7 days to compare posts at the same age.' : 'Same-age results aren\u2019t available yet.'}</p>}
    <PostCompare key={a.account + period + definition + String(basis) + a.scope} a={a} short={rn.short} />
    <Explainer>
      <p>Your typical post is the one in the middle when your posts are ordered from lowest to highest, so one viral post doesn&apos;t distort it. &ldquo;All posts combined&rdquo; adds up every interaction and compares it with the combined {definition === 'reach' ? 'reach' : definition} of the same posts.</p>
      <p>Lifetime uses each post&apos;s results to date. First 24 hours and First 7 days compare every post at the same age.</p>
      <p>The single-post comparison uses only your own posts published and measured before it. The post itself is not included, and it is never compared with other creators.</p>
    </Explainer>
  </Section>

  const k = c?.concentration, dep = c?.dependency
  const ranked = cOk && k ? [...c!.eligible].sort((x, y) => y.interactions! - x.interactions! || (x.id < y.id ? -1 : 1)).slice(0, 5) : []
  const concentrated = cOk && k && c!.eligible.length >= engagementConfig.concentrationMinPosts ? (k.top1 ?? 0) >= engagementConfig.concentrationNotable : null
  const concentration = cOk && <Section id="eng-conc-title" title="Where your interactions came from"
    subtitle={k ? (c!.eligible.length > 3 ? 'Your top 3 posts brought in ' + pct(100 * (k.top3 ?? 0), 0) + ' of all interactions.' : 'Your top post brought in ' + pct(100 * (k.top1 ?? 0), 0) + ' of all interactions.') : undefined}>
    {k && dep ? <>
      {concentrated !== null && <div className={'ix-pills ' + s.pill}><span className={'ix-pill ' + (concentrated ? 'attention' : 'ok')}>{concentrated ? 'Mostly from one post' : 'No single post dominates'}</span></div>}
      <Bars label="Posts with the most interactions" rows={ranked.map((p, n) => ({ id: p.id, label: postName(p.title) ?? 'Post ' + (n + 1), value: p.interactions!, display: pct(100 * p.interactions! / k.total, 0),
        note: n0(p.interactions) + ' interactions · ' + formatLabels[p.format], highlight: n === 0 }))} />
      <p className="ix-note">A typical post got {n0(dep.medianInteractions)} interactions.{dep.weightedWithout !== null ? ' Without your top post, all posts combined would be ' + pct(dep.weightedWithout) + ' instead of ' + pct(c!.aggregate.weighted) + '.' : ''} This shows where interactions came from. It doesn&apos;t suggest anything is wrong.</p>
    </> : <EmptyState compact title="No interactions on this period's posts yet" body="Once your posts get likes, comments, shares or saves, you'll see which ones brought in the most." />}
  </Section>

  const fmtMax = cOk ? Math.max(...c!.formats.map(f => f.median ?? 0)) || 1 : 1
  const formats = cOk && <Section id="eng-format-title" title="Formats compared" subtitle={'Same period, rate and measurement for every format. ' + rn.name + '.'}>
    {c!.formats.length >= 2 ? <><div className="ix-table-wrap"><table className="ix-table"><caption className="sr-only">Engagement by content format</caption>
      <thead><tr><th>Format</th><th className="num">Posts</th><th>Typical post</th><th className="num">All posts combined</th><th className="num">Saves per 1,000 reached</th><th className="num">Shares per 1,000 reached</th></tr></thead>
      <tbody>{c!.formats.map(f => <tr key={f.format}><td><strong>{formatLabels[f.format]}</strong>{f.limited && <span className={s.few}>Few posts</span>}</td>
        <td className="num">{f.count}{f.count !== f.items ? <small> of {f.items}</small> : null}</td>
        <td><div className={s.fmtCell}><span className={s.fmtTrack} aria-hidden="true"><b style={{ width: (100 * (f.median ?? 0) / fmtMax) + '%' }} /></span><strong>{pct(f.median)}</strong></div></td>
        <td className="num">{pct(f.weighted)}</td>
        <td className="num">{f.savesUnsupported && f.saveMedian === null ? 'Not reported' : n1(f.saveMedian)}</td><td className="num">{n1(f.shareMedian)}</td></tr>)}</tbody></table></div>
      <Explainer><p>Formats with fewer than {engagementConfig.formatMinPosts} posts are marked &ldquo;Few posts&rdquo;, so read them as early observations. Metrics a format doesn&apos;t report are left out, not counted as zero.</p>
        <p>Formats often differ in topic and timing, so this shows what happened, not that one format causes more engagement. For deeper format analysis, see Content.</p></Explainer></>
      : <EmptyState compact title="Nothing to compare yet" body={'All of this period\u2019s posts are ' + (c!.formats.length ? lower(formatLabels[c!.formats[0].format]) : 'one format') + '. Publish another format to see how they compare.'} />}
  </Section>

  return <div className="ix-root" aria-label="Engagement intelligence">
    <Headline tone={tone} label="Engagement" controls={controls} example={!!source} title={title} why={why} next={next} />
    <div className={s.toolbar}>
      <span className={s.toolbarLabel} id="eng-rate-label">Measure engagement</span>
      <div className={'segmented ' + s.seg} role="group" aria-labelledby="eng-rate-label">{(Object.keys(rateNames) as RateDefinition[]).map(d =>
        <button key={d} type="button" aria-pressed={definition === d} className={definition === d ? 'selected' : ''} onClick={() => setDefinition(d)}>{rateNames[d].button}</button>)}</div>
      <p className={s.meaning} aria-live="polite">{rn.meaning}</p>
    </div>
    {metrics.length > 0 && <Metrics label="Engagement summary" items={metrics} />}
    {showComparison && comparison}
    {cOk ? <div className="ix-row even">{breakdown}{concentration}</div> : earlier ? <div className="ix-row even">{breakdown}{earlier}</div> : breakdown}
    {cOk ? typical : <Section id="eng-typical-title" title="Your posts" actions={basisSwitch}>{postsEmpty}</Section>}
    {formats}
    {cOk && earlier}
    {(items.length > 0 || cOk) && <Section id="eng-insights-title" title="What to review" subtitle="The most useful observations for this period, with a suggested next step.">
      <Insights items={items} empty={{ title: 'Nothing stands out this period', body: 'Your engagement looks steady. Check back after your next period for a comparison.' }} />
      <Explainer><p>Suggestions are experiments to try, not predictions. Every figure comes from your own results. Missing numbers are left out, never estimated or counted as zero.</p></Explainer>
    </Section>}
    {footnote}
  </div>
}
