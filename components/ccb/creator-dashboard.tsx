'use client'

import type {Connected} from '@/lib/instagram/prepare'
import {AccountTrends,AudienceSummary,ContentSummary,Activity,PostTable} from './live-overview'
import { StudioLead, CreatorDesk, MeasurementGuide } from './studio'
import { FeatureSection } from './subscription'
import {Explainer} from './insight-kit'
import {periodLabels} from '@/lib/instagram/period-display'
import {dashboardInsights} from '@/lib/instagram/recommendations'
import {kolkataToday} from './insight-kit'
import { useMemo,useState } from 'react'
import { ArrowDownToLine, ArrowRight, ArrowUpRight, BarChart3, CalendarDays, Heart, Percent, Play, Users, UserRound, WandSparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { followerDemographics, initialContent, verifiedMetrics } from '@/lib/ccb-data'
import { type ProfessionalDemoState } from '@/lib/professional-data'
import { DemographicDonut, PerformanceChart, type ChartMetric } from './charts'

type CreatorDashboardProps = {
  dateRange: string
  onDateRangeChange: (value: string) => void
  onCreatePost: () => void
  onExport: () => void
  onNavigate: (page: string) => void
  professional: ProfessionalDemoState
}

const iconMap = {
  users: Users,
  play: Play,
  reach: BarChart3,
  heart: Heart,
  profile: UserRound,
  percent: Percent,
}

const topContent = [
  { ...initialContent[0], views: '39,746', reach: '33,599', rate: '1.4%', image: '/images/wealth-reel.png' },
  { ...initialContent[1], views: '1,892', reach: '1,562', rate: '4.7%', image: '/images/investment-reel.png' },
  { ...initialContent[2], views: '1,463', reach: '1,098', rate: '6.0%', image: '/images/budget-reel.png' },
]

export function CreatorDashboard(props: CreatorDashboardProps | { authenticated: true; data?:Connected; sync?:React.ReactNode; onNavigate: (page:string)=>void }) {
  return 'authenticated' in props ? <CreatorOverview data={props.data} onNavigate={props.onNavigate} sync={props.sync}/> : <CreatorDashboardDemo {...props}/>
}
import {useInstagram} from './instagram-context'
function CreatorOverview({onNavigate,sync,data}:{data?:Connected;onNavigate:(page:string)=>void;sync?:React.ReactNode}){
  const live=useInstagram(),today=kolkataToday()
  const dashboard=useMemo(()=>live?dashboardInsights(live,today):null,[live,today])
  const ranges=dashboard?.asOf?periodLabels(dashboard.asOf,30):null
  return <>
    {live?<div className="ig-head ig-title"><div><h1>Performance Overview</h1></div><div className="ig-controls"><button className="small-button primary" onClick={()=>onNavigate('Content Studio')}>Content Studio</button><button className="small-button" onClick={()=>onNavigate('Content Calendar')}>Calendar</button></div></div>:<StudioLead side="creator" go={onNavigate}/>}
    {sync}
    {!live&&<CreatorDesk go={onNavigate}/>}
    {live&&<>
    <section className="metric-summary"><div className="metric-context">
      <h2>{ranges?'30 days \u00b7 '+ranges.current+' IST':'30-day totals unavailable'}</h2>
      <div className="metric-legend">{!!dashboard?.comparisons.length&&<span>Compared with {ranges?.prior}</span>}
       {verifiedMetrics.some(item=>dashboard?.metrics[item.label]?.value==null)&&<span>&mdash; Unavailable</span>}</div>
    </div>
    <div className="kpi-grid ig-kpis" aria-label="Creator performance metrics">{verifiedMetrics.map(item=>{
      const Icon=iconMap[item.icon as keyof typeof iconMap]
      const metric=dashboard?.metrics[item.label],value=metric?.value
      const change=dashboard?.comparisons.find(row=>row.label===item.label)
      const rate=change?.unit==='percentage points'
      const delta=rate?change?.absolute:change?.relative
      return <article className="kpi-card" key={item.label}><div className="kpi-top"><div className="kpi-icon"><Icon size={18}/></div><span className="kpi-label">{item.label}</span></div><div className="kpi-value">{value==null?'—':value.toLocaleString('en-IN',{maximumFractionDigits:2})+(item.label==='Engagement rate'?'%':'')}</div>{delta!=null&&<span className="period-change" data-direction={delta===0?'flat':delta>0?'up':'down'}>{delta.toLocaleString('en-IN',{signDisplay:'exceptZero',maximumFractionDigits:2})}{rate?' pp':'%'}</span>}{value!=null&&item.label==='Followers'&&<small className="metric-comparison-label">{metric?.note}</small>}</article>
    })}</div></section>
    {!!dashboard?.comparisons.length&&<details className="panel ig-comparison">
      <summary>Compare exact values</summary>
      <div className="table-wrap"><table className="data-table">
       <caption className="sr-only">Account changes across consecutive 30-day windows</caption>
       <thead><tr><th>Account metric</th><th data-numeric="">Previous</th><th data-numeric="">Latest</th><th data-numeric="">Change</th></tr></thead>
       <tbody>{dashboard.comparisons.map(row=>{
        const rate=row.unit==='percentage points'
        const number=(v:number)=>v.toLocaleString('en-IN',{maximumFractionDigits:2})
        const delta=rate?row.absolute:row.relative
        return <tr key={row.label}><th scope="row">{row.label}</th>
         <td data-numeric="">{number(row.previous)}{rate?'%':''}</td><td data-numeric="">{number(row.current)}{rate?'%':''}</td>
         <td data-numeric="">{delta==null?'No baseline':(delta>0?'+':'')+number(delta)+(rate?' pp':'%')}</td></tr>
       })}</tbody>
      </table></div>
      <p>Rate changes use percentage points (pp). Count changes are relative to the previous 30 days.</p>
      <button className="text-action" onClick={()=>onNavigate('Engagement Analytics')}>Review engagement breakdown</button>
    </details>}
    {data&&<><AccountTrends data={data} go={onNavigate}/>
    <div className="ig-grid"><ContentSummary data={data} go={onNavigate}/><AudienceSummary live={live} go={onNavigate}/></div>
    <Activity data={data}/><PostTable data={data}/></>}
    {dashboard&&dashboard.insights.length>0&&<section className="panel panel-spaced"><h2 className="panel-title">Key insights</h2>
     <div className="vi-advice">{dashboard.insights.map(i=><article key={i.id}><h3>{i.title}</h3><p>{i.explanation}</p><strong>{i.action}</strong>{!!i.limitations.length&&<Explainer title="Limitations"><p>{i.limitations.join(' ')}</p></Explainer>}</article>)}</div>
     <button className="small-button" onClick={()=>onNavigate('Content Analytics')}>Review recent posts</button></section>}
    <CreatorDesk go={onNavigate}/>
    </>}
    {!live&&<MeasurementGuide go={onNavigate}/>}
  </>
}
function CreatorDashboardDemo({ dateRange, onDateRangeChange, onCreatePost, onExport, onNavigate, professional }: CreatorDashboardProps) {
  const [metric, setMetric] = useState<ChartMetric>('views')
  const demographicTotal = followerDemographics.gender.reduce((sum, item) => sum + item.value, 0)
  const activeDeals = professional.deals.filter((deal) => !['Completed', 'Paid', 'Cancelled'].includes(deal.status))
  const received = professional.invoices.reduce((sum, invoice) => sum + invoice.paid, 0)
  const pending = professional.invoices.reduce((sum, invoice) => sum + Math.max(0, invoice.amount + invoice.tax - invoice.paid), 0)
  const nextDeadline = activeDeals.flatMap((deal) => [deal.draftDue, deal.publishDue].filter(Boolean)).filter((date): date is string => date >= new Date().toISOString().slice(0, 10)).sort()[0]

  return (
    <>
      <div className="page-title-row">
        <div>
          <div className="breadcrumb">Creator workspace / Overview</div>
          <h1 className="page-title">Performance Overview</h1>
          <p className="page-subtitle">Your content performance and audience insights at a glance.</p>
          <div className="data-source">Verified Wealthcrafter metrics · trend line is simulated</div>
        </div>
        <div className="title-actions">
          <Button variant="outline" size="sm" onClick={onExport}><ArrowDownToLine data-icon="inline-start" /> Export</Button>
          <Button size="sm" onClick={onCreatePost}><span className="plus-symbol">+</span> Create Post</Button>
        </div>
      </div>

      <section className="kpi-grid" aria-label="Creator performance metrics">
        {verifiedMetrics.map((item) => {
          const Icon = iconMap[item.icon as keyof typeof iconMap]
          return (
            <article className="kpi-card" key={item.label} title={`${item.label}: verified test dataset; comparison is simulated`}>
              <div className="kpi-top"><div className={`kpi-icon ${item.tone === 'blue' ? 'blue' : ''}`}><Icon size={18} /></div><span className="kpi-label">{item.label}</span></div>
              <div><div className="kpi-value">{item.value}</div><div className="kpi-change"><ArrowUpRight size={13} />{item.change}<small className="metric-comparison-label">Simulated comparison</small></div></div>
            </article>
          )
        })}
      </section>

      <section className="panel creator-business-pulse"><div className="panel-head"><div><h2 className="panel-title">Creator business pulse</h2><p className="panel-description">Private business records are simulated and separate from verified Instagram metrics.</p></div><span className="data-badge">Demo records</span></div><div className="creator-pulse-metrics"><button onClick={() => onNavigate('Collaborations')}><span>Active collaborations</span><strong>{activeDeals.length}</strong><small>Open and in progress</small></button><button onClick={() => onNavigate('Earnings')}><span>Payment balances</span><strong>₹{new Intl.NumberFormat('en-IN').format(pending)}</strong><small>Outstanding invoices</small></button><button onClick={() => onNavigate('Earnings')}><span>Received to date</span><strong>₹{new Intl.NumberFormat('en-IN').format(received)}</strong><small>Recorded demo receipts</small></button><button onClick={() => onNavigate('Collaborations')}><span>Next deliverable</span><strong>{nextDeadline ? new Date(`${nextDeadline}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'None set'}</strong><small>{nextDeadline ? 'From your deal pipeline' : 'No deadline available'}</small></button></div><div className="creator-pulse-actions"><button className="small-button" onClick={() => onNavigate('Brand Opportunities')}>Find opportunities</button><button className="small-button" onClick={() => onNavigate('Collaborations')}>Manage deals</button><button className="small-button" onClick={() => onNavigate('Reports')}>Growth plans & reports</button><button className="small-button" onClick={() => onNavigate('My Portfolio')}>Portfolio & enquiries</button></div></section>

      <div className="dashboard-grid">
        <FeatureSection id="FUN-004">{()=>
        <section className="panel">
          <div className="panel-head">
            <div><h2 className="panel-title">Content Performance</h2><p className="panel-description">Daily account activity · modeled trend from a verified snapshot</p></div>
            <div className="segmented" role="group" aria-label="Chart metric">
              {(['views', 'reach', 'interactions'] as ChartMetric[]).map((item) => <button key={item} className={metric === item ? 'selected' : ''} aria-pressed={metric === item} onClick={() => setMetric(item)}>{item[0].toUpperCase() + item.slice(1)}</button>)}
            </div>
          </div>
          <div className="chart-caption-row"><span className="chart-legend"><span className={`legend-dot ${metric === 'reach' ? 'blue' : ''}`} />{metric[0].toUpperCase() + metric.slice(1)}</span><label className="sr-only" htmlFor="chart-range">Chart period</label><select id="chart-range" className="chart-range" value={dateRange} onChange={(event) => onDateRangeChange(event.target.value)}><option>7 days</option><option>14 days</option><option>30 days</option><option>60 days</option></select></div>
          <PerformanceChart metric={metric} range={dateRange} />
        </section>}</FeatureSection>

        <FeatureSection id="FUN-003">{()=>
        <section className="panel">
          <div className="panel-head"><div><h2 className="panel-title">Audience Overview</h2><p className="panel-description">Follower demographics from the verified snapshot.</p></div><button className="text-action" onClick={() => onNavigate('Audience Intelligence')}>Details <ArrowRight size={13} /></button></div>
          <div className="audience-content">
            <DemographicDonut data={followerDemographics.gender} />
            <div className="legend-list">
              {followerDemographics.gender.map((item, index) => <div className="legend-row" key={item.label}><span className="legend-name"><span className={`legend-dot ${index === 1 ? '' : index === 2 ? 'muted' : 'blue'}`} />{item.label}</span><strong>{item.value.toLocaleString('en-IN')}</strong></div>)}
              <div className="audience-footnote">Demographic records: {demographicTotal.toLocaleString('en-IN')} of 1,794 followers. Most gender data is unavailable.</div>
            </div>
          </div>
        </section>}</FeatureSection>
      </div>

      <div className="lower-grid">
        <FeatureSection id="FUN-004">{()=>
        <section className="panel">
          <div className="panel-head"><div><h2 className="panel-title">Top Performing Content</h2><p className="panel-description">Lifetime media results, not 30-day account totals.</p></div><button className="text-action" onClick={() => onNavigate('Content Analytics')}>View all <ArrowRight size={13} /></button></div>
          <div className="post-list">
            {topContent.map((post) => <article className="post-row" key={post.id}>
              <img className="post-thumb" src={post.image} alt={`Generated thumbnail for ${post.title}`} />
              <div><div className="post-title">{post.title}</div><div className="post-date">{post.date} · {post.format}</div></div>
              <div className="post-metrics"><div className="post-metric">{post.views}<span>Views</span></div><div className="post-metric">{post.reach}<span>Reach</span></div><div className="post-metric">{post.rate}<span>Int. / reach</span></div></div>
            </article>)}
          </div>
        </section>}</FeatureSection>

        <FeatureSection id="FUN-005">{()=>
        <section className="panel">
          <div className="panel-head"><div><h2 className="panel-title">Best Posting Time</h2><p className="panel-description">Illustrative activity model · not a verified weekly heatmap.</p></div><CalendarDays size={17} className="panel-icon" /></div>
          <div className="heatmap" role="img" aria-label="Simulated weekly audience activity heatmap. Activity is strongest around 6 to 9 PM; these are not verified weekly measurements.">
            <span />{['12 AM', '3 AM', '6 AM', '9 AM', '12 PM', '3 PM', '6 PM', '9 PM'].map((hour) => <span key={hour} className="heatmap-hour">{hour}</span>)}
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, rowIndex) => <div className="heatmap-row" key={day}><span className="heatmap-day">{day}</span>{[0, 1, 2, 3, 4, 5, 6, 7].map((cell) => <span key={cell} className="heatmap-cell" style={{ '--heat': rowIndex === 0 ? [1, 1, 1, 2, 3, 4, 5, 3][cell] : (rowIndex * 2 + cell * 3) % 6 + 1 } as React.CSSProperties} title={`${day}, ${['12 AM', '3 AM', '6 AM', '9 AM', '12 PM', '3 PM', '6 PM', '9 PM'][cell]} · modeled activity`} />)}</div>)}
          </div>
          <div className="heatmap-recommendation"><WandSparkles size={14} /><span><strong>Suggested window: 6–9 PM</strong><br />Modeled from the supplied hourly activity snapshot.</span></div>
        </section>}</FeatureSection>

        <section className="panel">
          <div className="panel-head"><div><h2 className="panel-title">Key Insights</h2><p className="panel-description">What the current data may mean.</p></div><WandSparkles size={18} className="panel-icon" /></div>
          <div className="insight-list">
            <FeatureSection id="FUN-002">{()=><div className="insight-row"><div className="insight-icon"><ArrowUpRight size={16} /></div><span><strong className="insight-positive">+68.9%</strong>Views compared with previous period. Comparison is simulated.</span></div>}</FeatureSection>
            <FeatureSection id="FUN-004">{()=><div className="insight-row"><div className="insight-icon"><BarChart3 size={15} /></div><span><strong>39,746</strong>Lifetime views on the top observed Reel; clearly above the median.</span></div>}</FeatureSection>
            <FeatureSection id="FUN-003">{()=><div className="insight-row"><div className="insight-icon"><Users size={15} /></div><span><strong>Audience fit</strong>Reached audience is primarily in India; follower country data skews Bangladesh.</span></div>}</FeatureSection>
          </div>
          <button className="text-action insights-link" onClick={() => onNavigate('Audience Quality')}>Explore audience quality <ArrowRight size={13} /></button>
        </section>
      </div>
      <div className="sync-line">Prototype snapshot · planned refresh cadence about every 24 hours · Instagram connection simulated</div>
    </>
  )
}
