'use client'

import { GrowthIntelligence } from './growth-intelligence'
import { GrowthForecast } from './growth-forecast'
import { AudienceIntelligence } from './audience-intelligence'
import { EngagementIntelligence } from './engagement-intelligence'
import { ContentIntelligence } from './content-intelligence'
import { PublishingIntelligence } from './publishing-intelligence'
import { AudienceQuality } from './audience-quality'
import { parsePeriod } from '@/lib/growth/contracts'
import { useEffect, useState } from 'react'
import { ArrowDownRight, CalendarClock, CircleHelp, Info, ShieldCheck, TrendingUp, Users, WandSparkles } from 'lucide-react'
import { chartSeries, marketplaceCreators } from '@/lib/ccb-data'
import { PerformanceChart, type ChartMetric } from './charts'

type IntelligenceView = 'Account' | 'Growth' | 'Forecast' | 'Audience' | 'Quality' | 'Engagement' | 'Content' | 'Posting' | 'Conversions' | 'Benchmarks'

const views: IntelligenceView[] = ['Account', 'Growth', 'Forecast', 'Audience', 'Quality', 'Engagement', 'Content', 'Posting', 'Conversions', 'Benchmarks']
const defaultViewByPage: Record<string, IntelligenceView> = {
  'Growth Analytics': 'Growth',
  'Growth Forecast': 'Forecast',
  'Audience Intelligence': 'Audience',
  'Audience Quality': 'Quality',
  'Engagement Analytics': 'Engagement',
  'Content Analytics': 'Content',
  'Posting Intelligence': 'Posting',
}

// Customer-facing titles for the intelligence modules (C01–C06). Other views keep their existing presentation.
const moduleCopy: Partial<Record<IntelligenceView, { title: string; crumb: string; description: string }>> = {
  Growth: { title: 'Growth analytics', crumb: 'Growth', description: 'How your follower count is changing, what is driving it and where momentum is heading.' },
  Forecast: { title: 'Growth Forecast', crumb: 'Forecast', description: 'See where your audience is heading.' },
  Audience: { title: 'Audience intelligence', crumb: 'Audience', description: 'Who follows you, who you reach and which markets offer the most opportunity.' },
  Quality: { title: 'Audience quality', crumb: 'Quality', description: 'A review of your growth and engagement patterns against your own history.' },
  Engagement: { title: 'Engagement analytics', crumb: 'Engagement', description: 'How people interact with your account and which posts earn the strongest response.' },
  Content: { title: 'Content analytics', crumb: 'Content', description: 'Which posts and formats perform best, and what to create next.' },
  Posting: { title: 'Posting intelligence', crumb: 'Posting', description: 'When your audience is active, when your posts perform best and a weekly plan to match.' },
}

function InsightMetric({ label, value, note, tone = 'default', definition }: { label: string; value: string; note: string; tone?: 'positive' | 'warning' | 'default'; definition?: string }) {
  return <article className={`intel-metric ${tone}`}><div className="intel-metric-label">{label}{definition && <span className="metric-help" title={definition} aria-label={`${label}: ${definition}`}><Info size={12} /></span>}</div><strong>{value}</strong><span>{note}</span></article>
}

function PanelHeading({ title, detail, badge }: { title: string; detail: string; badge?: string }) {
  return <div className="panel-head"><div><h2 className="panel-title">{title}</h2><p className="panel-description">{detail}</p></div>{badge && <span className="data-badge">{badge}</span>}</div>
}



function percentage(value: number) {
  return `${value.toFixed(2)}%`
}

export function IntelligenceWorkspace({ page, dateRange, onDateRangeChange }: { page: string; dateRange: string; onDateRangeChange: (range: string) => void }) {
  const [view, setView] = useState<IntelligenceView>(defaultViewByPage[page] ?? 'Account')
  const [range, setRange] = useState(dateRange)
  const [metric, setMetric] = useState<ChartMetric>('views')
  const [customStart, setCustomStart] = useState(chartSeries[Math.max(0, chartSeries.length - 30)].isoDate)
  const [customEnd, setCustomEnd] = useState(chartSeries[chartSeries.length - 1].isoDate)

  useEffect(() => {
    setView(defaultViewByPage[page] ?? 'Account')
  }, [page])

  useEffect(() => {
    setRange(dateRange)
  }, [dateRange])

  const brandAverageEngagement = marketplaceCreators.reduce((total, creator) => total + creator.engagement, 0) / marketplaceCreators.length
  const verifiedEngagementByReach = 75 / 489 * 100
  const module = moduleCopy[view]
  const selectedTitle = module?.title ?? `${view} intelligence`
  const pageDescription = module?.description ?? (view === 'Account'
    ? 'A connected view of verified account snapshots, calculated rates and clearly labeled modeled trends.'
    : `Explore ${view.toLowerCase()} using a shared snapshot, calculated metrics and explicitly simulated demo intelligence.`)
  const customRangeLabel = customStart && customEnd ? `${customStart} — ${customEnd}` : 'Choose a start and end date'

  return <>
    <div className="page-title-row"><div><div className="breadcrumb">Creator workspace / Analytics / {module?.crumb ?? view}</div><h1 className="page-title">{selectedTitle}</h1><p className="page-subtitle">{pageDescription}</p>{!module && <div className="data-source">Verified snapshot metrics · modeled history and forecasts are labeled</div>}</div></div>

    <div className="intel-tabs" role="tablist" aria-label="Analytics sections">{views.map((item) => <button key={item} type="button" role="tab" aria-selected={view === item} className={view === item ? 'selected' : ''} onClick={() => setView(item)}>{item}</button>)}</div>

    {!module && <section className="kpi-grid analytics-kpis" aria-label="Verified account snapshot">
      <InsightMetric label="Followers" value="1,794" note="Verified snapshot" definition="Current follower count in the supplied Wealthcrafter test snapshot." />
      <InsightMetric label="Views" value="5,374" note="Snapshot period · verified" definition="Supplied account-level views. Not unique accounts." />
      <InsightMetric label="Accounts reached" value="489" note="Snapshot period · verified" definition="Unique accounts reached in the supplied snapshot." />
      <InsightMetric label="Interactions" value="75" note="Verified snapshot" definition="The interaction-type sample totals 73 (68 likes, 1 comment, 2 shares, 1 save, 1 repost and 0 replies). Its reporting-window equivalence to the 75-interaction snapshot is unspecified, so the figures are not reconciled." />
      <InsightMetric label="Interactions / reach" value="15.34%" note="Calculated · 75 ÷ 489" definition="Calculated from supplied interactions and reached accounts. Not an Instagram-reported rate." />
      <InsightMetric label="Profile visits" value="74" note="Verified snapshot" definition="Profile visits are not a verified conversion event." />
    </section>}

    {view === 'Account' && <>
      <section className="panel intelligence-panel"><div className="panel-head intelligence-panel-head"><div><h2 className="panel-title">Account performance</h2><p className="panel-description">The daily curve is modeled. Snapshot totals above remain fixed for the selected view.</p></div><div className="analytics-controls"><label className="sr-only" htmlFor="analytics-range">Analytics date range</label><select id="analytics-range" className="filter-select" value={range} onChange={(event) => setRange(event.target.value)}><option>7 days</option><option>14 days</option><option>30 days</option><option>60 days</option><option>Custom</option></select></div></div>
        {range === 'Custom' && <div className="custom-range-row"><label>Start date<input type="date" value={customStart} min={chartSeries[0].isoDate} max={customEnd} onChange={(event) => setCustomStart(event.target.value)} /></label><label>End date<input type="date" value={customEnd} min={customStart} max={chartSeries[chartSeries.length - 1].isoDate} onChange={(event) => setCustomEnd(event.target.value)} /></label><span>{customRangeLabel}</span></div>}
        <div className="segmented" role="group" aria-label="Select performance metric">{(['views', 'reach', 'interactions'] as ChartMetric[]).map((item) => <button key={item} type="button" className={metric === item ? 'selected' : ''} aria-pressed={metric === item} onClick={() => setMetric(item)}>{item[0].toUpperCase() + item.slice(1)}</button>)}</div>
        <PerformanceChart metric={metric} range={range} startDate={customStart} endDate={customEnd} />
        <p className="field-hint chart-disclaimer">Modeled daily shape from the prototype dataset. The supplied sample does not include verified day-by-day history or reporting-window comparisons.</p>
      </section>
      <div className="module-grid intelligence-secondary-grid"><section className="panel"><PanelHeading title="Conversion signals" detail="Independent metrics are shown separately; no individual journey is inferred." badge="Snapshot" /><div className="signal-list"><div><span>Profile visits</span><strong>74</strong><small>Verified</small></div><div><span>Profile link taps</span><strong>Unavailable</strong><small>Not supplied</small></div><div><span>Website clicks</span><strong>Unavailable</strong><small>Not supplied</small></div><div><span>Tracked referrals</span><strong>Not connected</strong><small>No attribution integration</small></div></div></section><section className="panel"><PanelHeading title="Reporting integrity" detail="One shared analytics snapshot powers creator, brand and public views." /><div className="insight-row"><div className="insight-icon"><CalendarClock size={15} /></div><span><strong>Daily refresh strategy</strong>Production account analytics are planned around a roughly 24-hour snapshot cadence. This prototype makes no Instagram API requests.</span></div><div className="insight-row"><div className="insight-icon"><ShieldCheck size={15} /></div><span><strong>Freshness timestamp unavailable</strong>The supplied verified sample does not include a precise last-sync time.</span></div></section></div>
    </>}

    {view === 'Growth' && <GrowthIntelligence period={parsePeriod(dateRange)} onPeriod={days => onDateRangeChange(days+' days')} />}
    {view === 'Forecast' && <GrowthForecast />}

    {view === 'Audience' && <AudienceIntelligence />}
    {view === 'Quality' && <AudienceQuality period={parsePeriod(dateRange)} onPeriod={days => onDateRangeChange(days+' days')} />}
    {view === 'Engagement' && <EngagementIntelligence period={parsePeriod(dateRange)} onPeriod={days => onDateRangeChange(days+' days')} />}

    {view === 'Content' && <ContentIntelligence period={parsePeriod(dateRange)} onPeriod={days => onDateRangeChange(days+' days')} />}

    {view === 'Posting' && <PublishingIntelligence period={parsePeriod(dateRange)} onPeriod={days => onDateRangeChange(days+' days')} />}

    {view === 'Conversions' && <>
      <section className="intel-metric-grid four"><InsightMetric label="Views" value="5,374" note="Verified snapshot" /><InsightMetric label="Accounts reached" value="489" note="Verified snapshot" /><InsightMetric label="Profile visits" value="74" note="Verified snapshot" /><InsightMetric label="Website clicks" value="Unavailable" note="Not present in supplied data" /></section>
      <section className="panel"><PanelHeading title="Conversion measurement coverage" detail="Only independently supplied metrics are shown. CCB does not imply a verified person-level journey." /><div className="conversion-coverage-grid"><div><span className="coverage-index">01</span><strong>Views → reach</strong><p>Both metrics exist as independent snapshot totals; no person-level relationship is available.</p><span className="coverage-status verified">Available separately</span></div><div><span className="coverage-index">02</span><strong>Profile visits → link taps</strong><p>Profile visits exist, but profile link taps and website clicks are not supplied.</p><span className="coverage-status missing">Unavailable</span></div><div><span className="coverage-index">03</span><strong>Tracked referral clicks</strong><p>No referral identifier or external analytics connector is attached to this demo.</p><span className="coverage-status missing">Not connected</span></div><div><span className="coverage-index">04</span><strong>Attributed conversions</strong><p>No event-level source data is available to compute a tracked conversion or cost.</p><span className="coverage-status missing">Unavailable</span></div></div><div className="insight-callout conversion-caveat"><CircleHelp size={15} /><span>Profile visits, website clicks, tracked referrals and conversions are separate metrics unless an authorized attribution source proves otherwise. No conversion rate is inferred.</span></div></section>
    </>}

    {view === 'Benchmarks' && <>
      <section className="intel-metric-grid four"><InsightMetric label="Creator performance score" value="81 / 100" note="Rule-based demo model" tone="positive" /><InsightMetric label="Simulated cohort mean" value={`${brandAverageEngagement.toFixed(1)}%`} note="Fictional marketplace profiles" /><InsightMetric label="Current interactions / reach" value={percentage(verifiedEngagementByReach)} note="Calculated from verified snapshot" /><InsightMetric label="Audience overlap" value="Not measured" note="No person-level overlap data" /></section>
      <div className="module-grid intelligence-secondary-grid"><section className="panel"><PanelHeading title="Creator cohort distribution" detail="Fictional marketplace creator profiles; not an industry benchmark." badge="Simulated" /><div className="cohort-bars">{['Nano · under 10K', 'Micro · 10–50K', 'Mid · 50–250K', 'Macro · 250K+'].map((tier, index) => { const members = marketplaceCreators.filter((creator) => index === 0 ? creator.followers < 10000 : index === 1 ? creator.followers >= 10000 && creator.followers < 50000 : index === 2 ? creator.followers >= 50000 && creator.followers < 250000 : creator.followers >= 250000); const avg = members.length ? members.reduce((sum, creator) => sum + creator.engagement, 0) / members.length : 0; return <div className="cohort-row" key={tier}><div><strong>{tier}</strong><span>{members.length} fictional profiles · {avg.toFixed(1)}% avg engagement</span></div><div className="cohort-track"><span style={{ width: `${Math.min(avg / 10 * 100, 100)}%` }} /></div></div> })}</div></section><section className="panel"><PanelHeading title="Decision context" detail="Useful signals, with their limitations attached." /><div className="insight-row"><div className="insight-icon"><ShieldCheck size={15} /></div><span><strong>Reliability indicators</strong>Collaboration response history and delivery reliability are not available in this dataset.</span></div><div className="insight-row"><div className="insight-icon"><Users size={15} /></div><span><strong>Affinity signals</strong>Category and language similarity are rule-based; no private audience data is used.</span></div><div className="insight-row"><div className="insight-icon"><WandSparkles size={15} /></div><span><strong>Model explanation</strong>Scores use declared category, language, availability and engagement inputs; they are not guarantees.</span></div></section></div>
    </>}

    {!module && <div className="sync-line">Snapshot model: shared source · planned refresh about every 24 hours · prototype data only</div>}
  </>
}
