'use client'

import { useMemo, useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { verifiedCreatorProfile } from '@/lib/ccb-data'
import { periods, type Period, type Context } from '@/lib/growth/contracts'
import { analyzeGrowth } from '@/lib/growth/engine'
import { growthInsights } from '@/lib/growth/insights'
import { demoEnd, makeScenario, scenarioNames, type Scenario } from '@/lib/growth/scenarios'
import { DataSelect, EmptyState, Explainer, Footnote, Headline, Insights, Metrics, PeriodSelect, Section, compact, kolkataToday, niceDate, signedNum, type InsightItem, type MetricItem, type Tone } from './insight-kit'

const measured: Context = { account: verifiedCreatorProfile.id, source: 'Wealthcrafter sample', zone: 'Asia/Kolkata', provenance: 'measured' }
const ownAccount = { context: measured, records: [] }
const exampleLabels: Record<Scenario, string> = {
  'Steady growth': 'Steady growth', 'Accelerating growth': 'Accelerating growth', 'Slowing growth': 'Slowing growth', Decline: 'Losing followers', Recovery: 'Recovering after a dip',
  'Stable count': 'Flat follower count', 'Concentrated growth': 'One big growth day', 'Irregular observations': 'Irregular tracking', 'Missing data': 'Gaps in history', 'Short history': 'New account',
}
const examples = scenarioNames.map(value => ({ value, label: exampleLabels[value] }))
const directionText: Record<string, string> = {
  'Approximately stable growth': 'Your growth pace is about the same as in the previous period.',
  'Recovery from decline to growth': 'You are growing again after losing followers in the previous period.',
  'Transition from growth to decline': 'You started losing followers after growing in the previous period.',
  'Improving decline': 'You are still losing followers, but more slowly than before.',
  'Worsening decline': 'You are losing followers faster than in the previous period.',
  'Improving growth': 'Growth is faster than in the previous period.',
  'Slowing growth': 'Growth has slowed compared with the previous period.',
}
const n1 = (v: number | null | undefined) => v === null || v === undefined ? '—' : v.toLocaleString('en-IN', { maximumFractionDigits: 1 })

import {useInstagram} from './instagram-context'
export function GrowthIntelligence({ period, onPeriod }: { period: Period; onPeriod: (period: Period) => void }) {
  const live=useInstagram()
  const [scenario, setScenario] = useState<Scenario | ''>('')
  const native=live?.forecast.context.source==='instagram.active_follower_count.v27'?live.forecast:null
  const dataset = useMemo(() => native??live?.growth ?? (scenario ? makeScenario(scenario) : ownAccount), [scenario,live,native])
  const cutoff = scenario ? demoEnd : native?.records.at(-1)?.end??kolkataToday()
  const result = useMemo(() => analyzeGrowth(dataset.records, dataset.context, cutoff, period), [dataset, cutoff, period])
  const insights = useMemo(() => growthInsights(result), [result])
  const controls = <>{!live&&<DataSelect id="growth-data" value={scenario} onChange={setScenario} examples={examples} />}<PeriodSelect id="growth-period" value={period} onChange={onPeriod} options={periods} /></>
  if (!result.data) return <div className="ix-root"><Headline tone="empty" label="Follower growth" controls={controls} example={!!scenario} title="We couldn't read this follower history"
    why="Some follower records conflict with each other, so no growth figures are shown rather than risking wrong numbers." next="Check that all follower counts come from the same account and source, then refresh." /></div>
  const { current: w, comparison: c } = result.data
  const hasSeries = w.daily.n > 0 || w.quality.snapshots >= 2
  const followers = scenario ? w.closing : w.closing ?? (live?live.followers:verifiedCreatorProfile.followers)
  const range = niceDate(w.start, false) + ' – ' + niceDate(w.series.at(-2)?.date ?? w.end)

  if (!hasSeries) return <div className="ix-root">
    <Headline tone="empty" label="Follower growth" controls={controls} example={!!scenario} title="Your growth trend will appear once daily follower counts are recorded"
      why="Daily counts show how quickly your audience is building, which days drive growth and whether momentum is improving."
      next="Follower counts are recorded once a day. Your trend appears after two consecutive days, and period comparisons after a full period." />
    <Metrics label="Follower summary" items={[{ label: 'Current followers', value: compact(followers, 1), note: 'Latest available count' }]} />
  </div>

  const tone: Tone = w.net === null ? 'neutral' : w.net > 0 ? 'positive' : w.net < 0 ? 'attention' : 'neutral'
  const title = w.net === null ? 'Your follower history has gaps at the start or end of this period'
    : w.net > 0 ? 'You gained ' + w.net.toLocaleString('en-IN') + ' followers in the last ' + period + ' days' + (w.percent !== null ? ' (+' + n1(w.percent) + '%)' : '')
    : w.net < 0 ? 'You lost ' + Math.abs(w.net).toLocaleString('en-IN') + ' followers in the last ' + period + ' days' : 'Your follower count was unchanged over the last ' + period + ' days'
  const why = (c.delta !== null ? directionText[c.direction] ?? '' : 'There is not yet a complete previous period to compare with.') +
    (w.daily.median !== null ? ' On a typical day your follower count changed by ' + signedNum(w.daily.median, 1) + '.' : '')
  const next = insights.find(i => i.id !== 'coverage')?.action ?? insights[0]?.action ?? 'Keep publishing consistently and review this trend again after the next period.'

  const metrics: MetricItem[] = [
    { label: 'Followers', value: compact(followers, 1), note: 'At the end of ' + niceDate(w.end) },
    { label: 'Net change', value: signedNum(w.net), note: w.percent !== null ? signedNum(w.percent, 1) + '% this period' : 'Needs a count at both ends', trend: w.net === null ? null : w.net > 0 ? 'up' : w.net < 0 ? 'down' : 'flat' },
    { label: 'Typical day', value: w.daily.median === null ? '—' : signedNum(w.daily.median, 1), note: 'Middle value of ' + w.daily.n + ' days' },
    ...(w.gross !== null && w.losses !== null ? [{ label: 'New follows / unfollows', value: compact(w.gross, 1) + ' / ' + compact(w.losses, 1), note: 'Total for the period' }] : []),
    ...(c.previous?.velocity != null && w.velocity !== null ? [{ label: 'Average per day', value: signedNum(w.velocity, 1), note: 'Previous period ' + signedNum(c.previous.velocity, 1) }] : []),
  ]
  const series = w.series.map(p => ({ date: p.date, label: niceDate(p.date, false), followers: p.followers, change: p.change }))
  const items: InsightItem[] = insights.map(i => {
    const why = [i.limitation]
    switch (i.id) {
      case 'coverage': return { id: i.id, kind: 'gap', title: 'Some days are missing from your follower history', body: w.quality.missing + ' of ' + w.quality.expected + ' daily counts are missing, so changes around those dates are left out rather than estimated.', action: i.action, why }
      case 'reconciliation': return { id: i.id, kind: 'attention', title: 'Follower totals and follow activity differ on some days', body: 'On ' + w.discrepancyDays + ' days, the change in your follower count did not match new follows minus unfollows. This usually comes from reporting timing.', action: i.action, why }
      case 'velocity': return { id: i.id, kind: (c.delta ?? 0) >= 0 ? 'opportunity' : 'attention', title: directionText[c.direction]?.replace(/\.$/, '') ?? i.title, body: 'You averaged ' + signedNum(w.velocity, 1) + ' followers a day, compared with ' + signedNum(c.previous?.velocity ?? null, 1) + ' in the previous ' + period + ' days.', action: i.action, why }
      case 'follower-losses': return { id: i.id, kind: 'attention', title: 'More people unfollowed than before', body: 'Unfollows averaged ' + n1(w.losses! / period) + ' a day, up from ' + n1(c.previous!.losses! / period) + ' in the previous period.', action: i.action, why }
      case 'concentration': return { id: i.id, kind: 'context', title: 'One day drove most of your growth', body: n1(w.daily.concentration) + '% of this period\'s gains came on a single day. Your best day added ' + signedNum(w.daily.best) + ' followers.', action: i.action, why }
      case 'typical': return { id: i.id, kind: 'context', title: 'A few big days lift your average', body: 'A typical day changed your count by ' + signedNum(w.daily.median, 1) + ', while the average was ' + signedNum(w.daily.mean, 1) + '.', action: 'Plan your goals around a typical day, not just the period total.', why }
      case 'consistency': return { id: i.id, kind: 'context', title: i.title, body: w.daily.positive + ' days grew, ' + w.daily.negative + ' declined and ' + w.daily.flat + ' were unchanged.', action: i.action, why }
      default: return { id: i.id, kind: 'context', title: 'Your baseline for the next review', body: 'A typical day changed your count by ' + signedNum(w.daily.median, 1) + ' across ' + w.daily.n + ' days.', action: i.action, why }
    }
  })

  return <div className="ix-root" aria-label="Follower growth intelligence">
    <Headline tone={tone} label="Follower growth" controls={controls} example={!!scenario} title={title} why={why.trim()} next={next} />
    <Metrics label="Follower growth summary" items={metrics} />
    <div className="ix-row">
      <Section id="growth-trend" title="Followers over time" subtitle={range + ' · completed days'}>
        <div className="ix-chart" role="img" aria-label={'Follower count from ' + compact(w.opening) + ' to ' + compact(w.closing) + ' over the period. Missing days are shown as gaps.'}>
          <ResponsiveContainer width="100%" height="100%"><AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs><linearGradient id="growth-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--purple)" stopOpacity={0.22} /><stop offset="100%" stopColor="var(--purple)" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={28} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
            <YAxis width={56} tickLine={false} axisLine={false} domain={['auto', 'auto']} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} tickFormatter={v => compact(Number(v), 1)} />
            <Tooltip formatter={v => [Number(v).toLocaleString('en-IN'), 'Followers']} labelStyle={{ fontWeight: 700 }} />
            <Area dataKey="followers" type="monotone" stroke="var(--purple)" strokeWidth={2.5} fill="url(#growth-fill)" connectNulls={false} isAnimationActive={false} />
          </AreaChart></ResponsiveContainer></div>
        {w.quality.missing > 0 && <p className="ix-note">{w.quality.missing} day{w.quality.missing === 1 ? '' : 's'} without a recorded count {w.quality.missing === 1 ? 'is' : 'are'} shown as a gap.</p>}
      </Section>
      <Section id="growth-daily" title="Daily change" subtitle={w.daily.positive + ' growing days · ' + w.daily.negative + ' declining · ' + w.daily.flat + ' unchanged'}>
        <div className="ix-chart" role="img" aria-label={'Daily follower change. Best day ' + signedNum(w.daily.best) + ', largest decline ' + signedNum(w.daily.worst) + '.'}>
          <ResponsiveContainer width="100%" height="100%"><BarChart data={series.filter(p => p.change !== null)} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
            <YAxis width={40} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
            <ReferenceLine y={0} stroke="var(--border)" />
            <Tooltip formatter={v => [signedNum(Number(v)), 'Change']} labelStyle={{ fontWeight: 700 }} />
            <Bar dataKey="change" radius={[4, 4, 4, 4]} isAnimationActive={false}>{series.filter(p => p.change !== null).map(p => <Cell key={p.date} fill={(p.change ?? 0) < 0 ? 'var(--warning)' : 'var(--purple)'} />)}</Bar>
          </BarChart></ResponsiveContainer></div>
      </Section>
    </div>
    <Section id="growth-insights" title="What to review" subtitle="The most useful observations for this period, with a suggested next step.">
      <Insights items={items} empty={{ title: 'Nothing stands out this period', body: 'Your daily changes were consistent. Check back after the next period for a comparison.' }} />
      <Explainer>
        <p>Net change compares your follower count at the start and end of the period. The typical day is the middle value of your daily changes, so one unusually large day does not distort it.</p>
        <p>Comparisons use the previous period of the same length. Days without a recorded count are left out, never estimated, and the analysis uses complete days only.</p>
      </Explainer>
    </Section>
    <Footnote>{scenario ? 'Example data for a fictional account, shown to preview this page.' : 'Your follower analytics are private to this workspace.'}</Footnote>
  </div>
}
