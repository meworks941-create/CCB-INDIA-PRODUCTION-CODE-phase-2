'use client'

import { useMemo, useState } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import { verifiedCreatorProfile } from '@/lib/ccb-data'
import { isoDay } from '@/lib/growth/contracts'
import { accountHistory, exampleHistory, forecastExamples, type ForecastExample } from '@/lib/growth-forecasting/adapters'
import { horizons, policy, type ErrorRange, type Horizon } from '@/lib/growth-forecasting/contracts'
import { prepareForecast } from '@/lib/growth-forecasting/engine'
import { DataSelect, EmptyState, Explainer, Footnote, Headline, Insights, Legend, Metrics, Section, compact, kolkataToday, niceDate, signedNum } from './insight-kit'
import styles from './growth-forecast.module.css'

const count = (value: number) => Math.round(value).toLocaleString('en-IN')
const momentumCopy = {
  improving: 'Improving', stable: 'Stable', slowing: 'Slowing', declining: 'Declining', insufficient: 'More history needed',
}
type ChartPoint = { date: string; actual: number | null; projected: number | null; range: ErrorRange | null }

function ForecastTooltip({ active, payload }: TooltipContentProps) {
  const point = payload[0]?.payload as ChartPoint | undefined
  if (!active || !point) return null
  return <div className={styles.tooltip}>
    <strong>{niceDate(point.date)}</strong>
    {point.actual !== null ? <p>Recorded followers: {count(point.actual)}</p> : point.projected !== null && <p>Projected followers: {count(point.projected)}</p>}
    {point.range && <p>Historical-error range: {count(point.range[0])}–{count(point.range[1])}</p>}
  </div>
}

import {useInstagram} from './instagram-context'
export function GrowthForecast() {
  const live=useInstagram()
  const [example, setExample] = useState<ForecastExample | ''>('')
  const [horizon, setHorizon] = useState<Horizon>(7)
  const today = kolkataToday()
  const prepared = useMemo(() => {
    const data = live ? {...live.forecast,asOf:today} : example ? exampleHistory(example) : accountHistory(verifiedCreatorProfile.id, [], today)
    return prepareForecast(data.records, data.context, data.asOf)
  }, [example, today, live])
  const forecasts = useMemo(() => new Map(prepared.available.map(days => [days, prepared.forHorizon(days)])), [prepared])
  const result = forecasts.get(horizon)
  const latest = prepared.latest
  const followers = latest?.followers ?? (live?live.followers:example ? null : verifiedCreatorProfile.followers)
  const latestDate = latest && isoDay(latest.day)
  const end = result?.path.at(-1)
  const controls = <>
    {!live&&<DataSelect id="forecast-data" value={example} onChange={setExample} examples={forecastExamples} />}
    <label className="ix-field" htmlFor="forecast-horizon"><span>Horizon</span>
      <select className="ix-select" id="forecast-horizon" value={horizon} onChange={event => setHorizon(Number(event.target.value) as Horizon)}>
        {horizons.map(days => <option key={days} value={days}>{days} days</option>)}
      </select>
    </label>
  </>
  const currentCard = followers === null ? [] : [{
    label: live&&latest?'Last active followers':'Current followers', value: count(followers), note: latestDate ? 'Recorded ' + niceDate(latestDate) : 'Latest available count',
  }]
  const footnote = <Footnote>{example ? 'Example data for a fictional account, shown to preview this page.' : 'Your detailed forecasts stay in this workspace.'}</Footnote>

  if (!result || !latest || !end) return <div className={`ix-root ${styles.root}`}>
    <Headline tone="empty" label="Follower outlook" controls={controls} example={!!example} />
    {currentCard.length > 0 && <Metrics label="Follower summary" items={currentCard} />}
    <EmptyState title="Your growth forecast is not ready yet."
      body="We need more historical follower data to estimate your future growth reliably."
      hint={latest ? prepared.points.length + ' of ' + policy.eligibleSnapshots[horizon] + ' consecutive daily counts recorded for this horizon.' : undefined} />
    {footnote}
  </div>

  const series: ChartPoint[] = [
    ...prepared.points.map(point => ({ date: isoDay(point.day), actual: point.followers, projected: point.day === latest.day ? latest.followers : null, range: null })),
    ...result.path.map(point => ({ ...point, actual: null })),
  ]
  const { state, recent, previous } = prepared.momentum
  const tone = result.change > 0 ? 'positive' : result.change < 0 ? 'attention' : 'neutral'
  const legend = [
    { label: 'Recorded followers', kind: 'secondary' as const },
    { label: 'Projected followers', kind: 'primary' as const },
    ...(result.range ? [{ label: 'Historical-error range', kind: 'range' as const }] : []),
  ]

  return <div className={`ix-root ${styles.root}`} aria-label="Growth forecast">
    <Headline tone={tone} label="Follower outlook" controls={controls} example={!!example}
      title={tone === 'positive' ? 'Your audience is projected to grow' : tone === 'attention' ? 'Your audience is projected to decline' : 'Your follower count is projected to hold steady'} />
    <Metrics label="Forecast summary" items={[
      ...currentCard,
      { label: 'Projected followers', value: count(result.count), note: 'By ' + niceDate(end.date) },
      { label: 'Expected growth', value: signedNum(result.change), note: result.percentage === null ? 'Change over ' + horizon + ' days' : signedNum(result.percentage, 1) + '% over ' + horizon + ' days' },
    ]} />

    <Section id="forecast-chart" title="Follower outlook" subtitle={'From the last recorded count on ' + niceDate(latestDate) + ' · ' + horizon + '-day outlook'}>
      <div className={styles.legend}><Legend items={legend} /></div>
      <div className={`ix-chart ${styles.chart}`} role="group" aria-label={`Follower chart from ${count(latest.followers)} recorded to ${count(result.count)} projected by ${niceDate(end.date)}`}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <ComposedChart data={series} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tickFormatter={value => niceDate(String(value), false)} tickLine={false} axisLine={false}
              minTickGap={28} interval="preserveStartEnd" tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} />
            <YAxis width={49} tickLine={false} axisLine={false} allowDecimals={false}
              domain={([min, max]: readonly [number, number]) => {
                const padding = Math.max(5, (max - min) * 0.08)
                return [Math.max(0, Math.floor(min - padding)), Math.ceil(max + padding)]
              }}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} tickFormatter={value => compact(Number(value))} />
            <Tooltip content={ForecastTooltip} />
            {result.range && <Area dataKey="range" type="linear" fill="var(--purple)" fillOpacity={0.14} stroke="none" isAnimationActive={false} />}
            <Line dataKey="actual" type="linear" stroke="var(--blue)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
            <Line dataKey="projected" type="linear" stroke="var(--purple)" strokeWidth={2.5} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {prepared.age !== null && prepared.age > 0 && <p className="ix-note">The most recent count is {prepared.age} {prepared.age === 1 ? 'day' : 'days'} old. Projection dates start there.</p>}
      {result.preliminary && <p className="ix-note">Early estimate based on a short follower history.</p>}
      {!result.range && <p className="ix-note">There isn’t enough past data to show a range for this horizon.</p>}
    </Section>

    <div className={styles.compactRow}>
      <Section id="forecast-milestone" title="Next milestone">
        <p className={styles.detail}><strong>{count(result.milestone.target)} followers</strong></p>
        <p className={styles.detail}>{result.milestone.day === null ? 'Beyond the current forecast horizon.' : result.milestone.day === 0 ? 'Already reached.' : 'Projected around ' + niceDate(result.path[result.milestone.day - 1].date) + '.'}</p>
      </Section>
      <Section id="forecast-momentum" title="Growth momentum">
        <p className={styles.detail}><strong>{momentumCopy[state]}</strong></p>
        <p className={styles.detail}>{recent === null ? 'Trend comparisons need two complete weeks of daily changes.' : 'Typical day: ' + signedNum(recent, 1) + ' followers, compared with ' + signedNum(previous, 1) + ' the week before.'}</p>
      </Section>
    </div>

    <Section id="forecast-actions" title="What to do next">
      <Insights items={result.actions.map(action => ({ ...action, kind: 'context' as const }))}
        empty={{ title: 'Keep an eye on your trend', body: 'Check back after more daily follower counts are recorded.' }} />
      <Explainer title="About this forecast">
        <p>The estimate starts at your last recorded count and uses consecutive daily history. A shaded range appears when enough earlier forecasts can be compared with what actually happened. Future results can fall outside that range.</p>
      </Explainer>
    </Section>
    {footnote}
  </div>
}
