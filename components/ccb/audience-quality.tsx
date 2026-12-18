'use client'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ShieldCheck } from 'lucide-react'
import { followerDemographics, initialContent, reachedDemographics, verifiedContentPerformance, verifiedCreatorProfile, verifiedInteractions, verifiedMetrics } from '@/lib/ccb-data'
import { legacyProfile } from '@/lib/audience/adapters'
import { legacyEngagementProfile } from '@/lib/engagement/adapters'
import { legacyContentProfile } from '@/lib/content-intelligence/adapters'
import { legacyQualityProfile } from '@/lib/audience-quality/adapters'
import { authenticityStatus, periods, qualityConfig, type Dimension, type Period } from '@/lib/audience-quality/contracts'
import { analyzeQuality, type QualityAnalysis } from '@/lib/audience-quality/engine'
import type { DayEvaluation } from '@/lib/audience-quality/growth'
import type { Finding } from '@/lib/audience-quality/synthesis'
import { makeQualityScenario, qualityDemoAsOf, qualityScenarioNames, type QualityScenario } from '@/lib/audience-quality/scenarios'
import type { AccountMetric } from '@/lib/engagement/contracts'
import { DataSelect, EmptyState, Explainer, Footnote, Headline, Insights, PeriodSelect, Section, kolkataToday, niceDate, signedNum, type InsightItem, type Tone } from './insight-kit'
// The creator's own profile reuses the existing C02–C04 adapters over unchanged local records.
const supplied = (label: string) => { const m = verifiedMetrics.find(x => x.label === label); return m ? Number(m.value.replace(/,/g, '')) : undefined }
const account = verifiedCreatorProfile.id
const ownProfile = legacyQualityProfile({
  account, label: 'Your account',
  audience: legacyProfile({ account, label: 'Your account', provider: 'meta-instagram (local authorized sample)', sources: { followers: followerDemographics, reached: reachedDemographics } }),
  engagement: legacyEngagementProfile({ account, label: 'Your account', snapshot: { reach: supplied('Reach'), views: supplied('Views'), totalInteractions: supplied('Interactions'), profileVisits: supplied('Profile visits'), followers: verifiedCreatorProfile.followers },
    interactionTypes: Object.fromEntries(verifiedInteractions.map(i => [i.label.toLowerCase(), i.value])) as Partial<Record<AccountMetric, number>>, content: [] }),
  content: legacyContentProfile({ account, label: 'Your account', legacy: verifiedContentPerformance.map(p => ({ id: p.id, title: p.title, format: p.format, date: initialContent.find(c => c.id === p.id)?.date ?? null, caption: null, views: p.views, reach: p.reach, suppliedRate: p.interactionRate })), reported: [] }),
  notes: [],
})
const exampleLabels: Record<QualityScenario, string> = {
  'Stable organic growth': 'Steady organic growth', 'One isolated growth spike': 'One unusual growth day', 'Repeated unusual growth observations': 'Several unusual growth days',
  'Growth spike with a high-performing post': 'Growth spike after a popular post', 'Constant growth with zero MAD': 'Perfectly constant growth', 'Follower-flow reconciliation discrepancy': 'Follower totals that don\u2019t add up',
  'Different follower and reached compositions': 'Reaching a new audience', 'Concentrated engagement': 'One post drives engagement', 'Low engagement with stable observations': 'Low engagement, steady growth',
  'Incomplete data': 'Incomplete history', 'Incompatible demographic reporting windows': 'Mismatched demographic dates', 'Mixed-provenance rejection': 'Mixed data sources',
}
const examples = qualityScenarioNames.map(value => ({ value, label: exampleLabels[value] }))
const areas: Record<Dimension, { title: string; covers: string }> = {
  growth: { title: 'Growth consistency', covers: 'Daily follower changes compared with your own recent history, and whether follows and unfollows add up.' },
  composition: { title: 'Audience composition', covers: 'How your followers and the people you reach compare by country and age. Shown as context only.' },
  engagement: { title: 'Engagement distribution', covers: 'How interactions spread across your posts. Engagement levels never count against you.' },
  data: { title: 'Data completeness', covers: 'Whether the data these checks rely on is available and consistent.' },
}
const plain = (t: string) => t.replace(/ pp\b/g, ' percentage points').replace(/had a median rate of/g, 'had an engagement rate of about').replace(/\s*\((modified Z|flat baseline)[^)]*\)/gi, '')
const usual = (d: DayEvaluation) => d.result.state === 'insufficient' ? null : d.result.median
const linked = (d: DayEvaluation) => [
  ...d.context.posts.filter(p => (p.percentile ?? 0) >= qualityConfig.highPerformingPercentile).map(p => 'Popular post: ' + (p.title ?? 'untitled').replace(/^Demo post/, 'Example post')),
  ...d.context.posts.filter(p => p.paid).map(() => 'Paid promotion'),
  ...d.context.events.map(e => 'Your note: ' + e.kind.replace('-', ' ') + (e.note ? ' (' + e.note + ')' : '')),
]
function findingItem(f: Finding, a: QualityAnalysis): InsightItem {
  const why = [...(f.alternatives.length ? ['Common explanations: ' + f.alternatives.join('; ').toLowerCase() + '.'] : []), 'An unusual pattern is not evidence of fake or purchased followers.']
  const ind = (id: string) => a.indicators.find(i => i.id === id)
  if (f.id === 'finding-growth-screening') {
    const flagged = a.days.filter(d => d.flagged), top = [...flagged].sort((x, y) => Math.abs(y.change) - Math.abs(x.change))[0]
    const ctx = flagged.flatMap(linked)
    return { id: f.id, kind: 'attention', title: f.title, why,
      body: flagged.length === 1 ? 'On ' + niceDate(top.date) + ' your follower count changed by ' + signedNum(top.change) + ', far from your usual ' + signedNum(usual(top)) + ' a day.'
        : flagged.length + ' days this period were far outside your usual daily range. The largest was ' + signedNum(top.change) + ' on ' + niceDate(top.date) + '.',
      facts: [{ label: 'Unusual days', value: String(flagged.length) }, { label: 'Largest change', value: signedNum(top.change) }, { label: 'Linked activity', value: ctx.length ? ctx[0] : 'None recorded' }],
      action: ctx.length ? 'Compare these dates with the linked activity to confirm what drove the change.' : 'Check your posts, collaborations and promotions around these dates.' }
  }
  if (f.id === 'finding-follower-flow') {
    const v = ind('follower-flow')!.values
    return { id: f.id, kind: 'attention', title: 'Your follower totals don\u2019t fully add up', why,
      body: 'Your follower count changed by ' + signedNum(v.observed) + ', but new follows minus unfollows come to ' + signedNum(v.reported) + '. That leaves a difference of ' + signedNum(v.residual) + '.',
      facts: [{ label: 'Count changed by', value: signedNum(v.observed) }, { label: 'Follows − unfollows', value: signedNum(v.reported) }, { label: 'Difference', value: signedNum(v.residual) }],
      action: 'This is usually reporting timing or accounts removed by the platform. Compare with your Instagram export if it persists.' }
  }
  if (f.id === 'finding-engaged-subset') return { id: f.id, kind: 'attention', title: 'Two engagement numbers don\u2019t match', why,
    body: 'More accounts engaged than were reached in one reporting period, which should not happen. The two numbers probably come from different exports or time frames.', action: f.investigation }
  if (f.kind === 'limitation') return { id: f.id, kind: 'gap', title: f.title.startsWith('Some records') ? 'Some data was left out' : f.title, body: f.title.startsWith('Some records')
    ? 'Some records belonged to a different account or mixed example and real data, so they were excluded from every check.' : 'These checks need more history before they can run.', action: f.title.startsWith('Some records') ? 'Make sure all data comes from this account.' : undefined }
  return { id: f.id, kind: 'context', title: f.title, body: plain(f.interpretation), action: f.investigation, why: f.alternatives.length ? ['Common explanations: ' + f.alternatives.join('; ').toLowerCase() + '.', 'Shown as context. It never counts against your account.'] : undefined }
}
function needs(a: QualityAnalysis) {
  const st = (id: string) => a.indicators.find(i => i.id === id)?.state
  const missing = (s: string | undefined) => !s || ['unavailable', 'insufficient', 'incompatible', 'invalid'].includes(s)
  return [
    missing(st('growth-screening')) && 'Daily follower counts for at least ' + (qualityConfig.minBaseline + 1) + ' consecutive days',
    missing(st('follower-flow')) && 'Daily new follows and unfollows',
    a.indicators.some(i => i.id.startsWith('composition-followers-reached') && missing(i.state)) && 'Follower and reached-audience demographics with their reporting dates',
    missing(st('engaged-subset')) && 'Accounts engaged and accounts reached for the same period',
  ].filter((x): x is string => !!x)
}
function Areas({ a }: { a: QualityAnalysis }) {
  return <div className="qa-areas">{a.summaries.map(s => {
    const status = s.investigate ? 'Worth a look' : !s.available ? 'Not enough data yet' : s.dimension === 'data' ? (s.unavailable ? 'Some data missing' : 'Complete')
      : s.screened ? (s.notable ? 'Notable pattern (context)' : 'No unusual pattern') : s.notable ? 'Notable pattern (context)' : 'Shown as context'
    const tone = s.investigate ? 'attention' : s.screened || (s.dimension === 'data' && !s.unavailable && s.available) ? 'ok' : 'muted'
    return <article key={s.dimension} className={'qa-area ' + tone}><h3>{areas[s.dimension].title}</h3><span className={'ix-pill ' + tone}>{status}</span><p>{areas[s.dimension].covers}</p></article>
  })}</div>
}
import {useInstagram} from './instagram-context'
export function AudienceQuality({ period, onPeriod }: { period: Period; onPeriod: (period: Period) => void }) {
  const live=useInstagram()
  const [source, setSource] = useState<QualityScenario | ''>('')
  const profile = useMemo(() => live?.quality ?? (source ? makeQualityScenario(source) : ownProfile), [source,live])
  const asOf = useMemo(() => source ? qualityDemoAsOf : kolkataToday(), [source])
  const a = useMemo(() => analyzeQuality(profile, asOf, period), [profile, asOf, period])
  const controls = <>{!live&&<DataSelect id="qa-data" value={source} onChange={setSource} examples={examples} />}<PeriodSelect id="qa-period" value={period} onChange={onPeriod} options={periods} /></>
  if (!a) return <div className="ix-root"><Headline tone="empty" label="Audience quality" controls={controls} title="We couldn't read this account's data" why="The records could not be validated, so no checks were run." /></div>
  const tone: Tone = a.overall === 'investigate' ? 'attention' : a.overall === 'no-unusual' ? 'positive' : 'empty'
  const flagged = a.days.filter(d => d.flagged)
  const why = a.overall === 'insufficient' ? 'These checks compare your daily follower changes with your own recent history. They need a few weeks of daily follower counts to run.'
    : a.overall === 'no-unusual' ? 'Your recent follower changes are in line with your own history' + (a.indicators.find(i => i.id === 'follower-flow')?.state === 'no-unusual' ? ', and your follows and unfollows add up.' : '.')
    : 'Some changes stand out from your usual pattern. There is often an ordinary explanation, such as a popular post, a collaboration or a promotion.'
  const next = a.overall === 'insufficient' ? 'Keep daily follower tracking running. Checks start automatically once enough history is available.'
    : a.findings.find(f => f.kind === 'investigate')?.investigation ?? 'No action needed. Review again after your next campaign or collaboration.'
  const items = a.findings.filter(f => !(a.overall === 'insufficient' && f.kind === 'limitation' && f.id === 'finding-growth-screening')).map(f => findingItem(f, a))
  const gaps = needs(a)
  const chart = a.days.map(d => ({ date: d.date, label: niceDate(d.date, false), change: d.change, flagged: d.flagged, usual: usual(d), note: linked(d)[0] ?? null }))
  return <div className="ix-root" aria-label="Audience quality">
    <Headline tone={tone} label="Audience quality" controls={controls} example={!!source} title={a.overallLabel} why={why} next={next} />
    <p className="qa-authenticity"><ShieldCheck size={16} aria-hidden="true" /><span><strong>Authenticity:</strong> {authenticityStatus} Instagram&apos;s aggregate metrics can&apos;t show whether individual followers are real, automated or purchased, so this page reviews patterns instead of labelling followers.</span></p>
    <Section id="qa-areas-title" title="What we checked" subtitle={'Last ' + a.period + ' completed days, up to ' + niceDate(new Date(Date.parse(a.asOf) - 86400000).toISOString().slice(0, 10)) + '.'}>
      <Areas a={a} />
    </Section>
    {chart.length > 0 && <Section id="qa-days-title" title="Daily follower change" subtitle={flagged.length ? 'Highlighted days were far outside your usual range.' : 'No day was far outside your usual range.'}>
      <div className="ix-chart" role="img" aria-label={'Daily follower change for ' + chart.length + ' days. ' + flagged.length + ' highlighted as unusual.'}>
        <ResponsiveContainer width="100%" height="100%"><BarChart data={chart} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
          <YAxis width={44} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
          <ReferenceLine y={0} stroke="var(--border)" />
          <Tooltip formatter={(v, _n, p) => [signedNum(Number(v)) + (p.payload.usual !== null ? ' (usual ' + signedNum(p.payload.usual) + ')' : ''), p.payload.flagged ? 'Unusual day' : 'Change']} labelStyle={{ fontWeight: 700 }} />
          <Bar dataKey="change" radius={[4, 4, 4, 4]} isAnimationActive={false}>{chart.map(d => <Cell key={d.date} fill={d.flagged ? 'var(--warning)' : 'color-mix(in srgb, var(--purple) 55%, var(--white))'} />)}</Bar>
        </BarChart></ResponsiveContainer></div>
    </Section>}
    <Section id="qa-findings-title" title="What to look at" subtitle={items.length ? 'In priority order, with common explanations.' : undefined}>
      {items.length ? <Insights items={items} empty={{ title: '', body: '' }} />
        : a.overall === 'insufficient' ? <EmptyState title="Checks will start once more data is available" body={gaps.length ? 'To run a full review we need:' : 'We need more history to run these checks.'} list={gaps} />
        : <EmptyState compact title="Nothing stands out" body="Your follower changes and follow activity look consistent with your own history in the checks we ran." />}
      {items.length > 0 && gaps.length > 0 && <p className="ix-note">Not yet checked because data is missing: {gaps.join('; ').toLowerCase()}.</p>}
      <Explainer title="How these checks work">
        <ul>
          <li>Each day&apos;s follower change is compared with your previous four weeks. A day is highlighted only when it is far outside your usual range, and the day itself is never part of its own comparison.</li>
          <li>We check that your follower count adds up with new follows minus unfollows, allowing a small margin for reporting timing.</li>
          <li>Audience location, age and engagement are shown as context. They never count against your account.</li>
          <li>A reassuring result needs the daily follower check to have run. If data is missing, we say so rather than guess.</li>
        </ul>
      </Explainer>
    </Section>
    <Footnote>{source ? 'Example data for a fictional account, shown to preview this page. ' : ''}Audience-quality results are private to this workspace. They are not shown on your public portfolio or media kit and are never shared with brands automatically.</Footnote>
  </div>
}
