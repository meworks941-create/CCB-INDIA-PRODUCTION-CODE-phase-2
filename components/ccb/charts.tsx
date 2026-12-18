'use client'

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { parsePeriod } from '@/lib/growth/contracts'
import { chartSeries } from '@/lib/ccb-data'

export type ChartMetric = 'views' | 'reach' | 'interactions'

const metricColors: Record<ChartMetric, string> = {
  views: 'var(--purple)',
  reach: 'var(--blue)',
  interactions: 'var(--purple)',
}

const metricLabels: Record<ChartMetric, string> = {
  views: 'Views',
  reach: 'Reach',
  interactions: 'Interactions',
}

export function PerformanceChart({ metric, range, startDate, endDate }: { metric: ChartMetric; range: string; startDate?: string; endDate?: string }) {
  const count = parsePeriod(range)
  const data = range === 'Custom' && startDate && endDate
    ? chartSeries.filter((point) => point.isoDate >= startDate && point.isoDate <= endDate)
    : chartSeries.slice(-count)

  if (!data.length) return <div className="chart-wrap chart-empty">No modeled history is available for this date selection.</div>

  return (
    <div className="chart-wrap" role="img" aria-label={`Simulated daily ${metricLabels[metric].toLowerCase()} trend for the selected reporting period`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={`fill-${metric}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={metricColors[metric]} stopOpacity={0.19} />
              <stop offset="95%" stopColor={metricColors[metric]} stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
          <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 9 }} tickMargin={9} interval="preserveStartEnd" />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 9 }} width={34} />
          <Tooltip
            cursor={{ stroke: 'var(--border)', strokeDasharray: '4 4' }}
            contentStyle={{ border: '1px solid var(--border)', borderRadius: 9, boxShadow: '0 8px 22px rgba(17,26,52,.08)', fontSize: 11 }}
            formatter={(value) => [Number(value).toLocaleString('en-IN'), metricLabels[metric]]}
            labelStyle={{ color: 'var(--foreground)', fontWeight: 650, marginBottom: 3 }}
          />
          <Area type="monotone" dataKey={metric} stroke={metricColors[metric]} strokeWidth={2.4} fill={`url(#fill-${metric})`} activeDot={{ r: 4, strokeWidth: 2, fill: 'var(--white)' }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function DemographicDonut({ data, centerValue = '1,794', centerLabel = 'Followers' }: { data: { label: string; value: number }[]; centerValue?: string; centerLabel?: string }) {
  const fills = ['var(--blue)', 'var(--purple)', 'color-mix(in srgb, var(--navy) 28%, var(--white))']
  return (
    <div className="donut-wrap" role="img" aria-label={`${centerLabel} gender distribution, including unknown demographic records`}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="label" innerRadius="66%" outerRadius="88%" paddingAngle={2} stroke="var(--white)" strokeWidth={2}>
            {data.map((entry, index) => <Cell key={entry.label} fill={fills[index % fills.length]} />)}
          </Pie>
          <Tooltip formatter={(value, name) => [Number(value).toLocaleString('en-IN'), name]} contentStyle={{ border: '1px solid var(--border)', borderRadius: 8, fontSize: 10 }} />
        </PieChart>
      </ResponsiveContainer>
      <div className="donut-center"><strong>{centerValue}</strong><span>{centerLabel}</span></div>
    </div>
  )
}

export function InteractionBars({ data }: { data: { label: string; value: number }[] }) {
  return (
    <div className="chart-wrap" role="img" aria-label="Verified interactions by type">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 6, right: 4, left: -14, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 9 }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 9 }} />
          <Tooltip contentStyle={{ border: '1px solid var(--border)', borderRadius: 8, fontSize: 10 }} />
          <Bar dataKey="value" fill="var(--purple)" radius={[5, 5, 0, 0]} maxBarSize={34} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function GrowthTrendChart({ data }: { data: { day: string; follows: number; unfollows: number }[] }) {
  return <div className="chart-wrap" role="img" aria-label="Simulated daily follows and unfollows"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" /><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 9 }} interval="preserveStartEnd" /><YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 9 }} width={34} /><Tooltip contentStyle={{ border: '1px solid var(--border)', borderRadius: 9, fontSize: 10 }} formatter={(value, name) => [Number(value).toLocaleString('en-IN'), name === 'follows' ? 'Follows' : 'Unfollows']} /><Bar dataKey="follows" fill="var(--success)" radius={[3, 3, 0, 0]} maxBarSize={16} /><Bar dataKey="unfollows" fill="var(--danger)" radius={[3, 3, 0, 0]} maxBarSize={16} /></BarChart></ResponsiveContainer></div>
}

export function PostLifecycleChart({ data }: { data: { interval: string; views: number }[] }) {
  return <div className="chart-wrap" role="img" aria-label="Simulated cumulative content views at day 1, 3, 7, 14 and 30"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 10, right: 14, left: 4, bottom: 4 }}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" /><XAxis dataKey="interval" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 9 }} width={42} tickFormatter={(value) => new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value))} /><Tooltip contentStyle={{ border: '1px solid var(--border)', borderRadius: 9, fontSize: 10 }} formatter={(value) => [Number(value).toLocaleString('en-IN'), 'Cumulative views']} /><Line type="monotone" dataKey="views" stroke="var(--teal)" strokeWidth={2.5} dot={{ r: 4, fill: 'var(--white)', strokeWidth: 2 }} activeDot={{ r: 5 }} /></LineChart></ResponsiveContainer></div>
}
