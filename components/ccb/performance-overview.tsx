'use client'
import {useId,useMemo,useState,type ReactNode} from 'react'
import {ArrowDown,ArrowLeftRight,ArrowRight,ArrowUp,ArrowUpRight,CalendarDays,ChevronDown,ImageIcon,Sparkles} from 'lucide-react'
import {Area,AreaChart,CartesianGrid,ReferenceDot,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import {periods,type Period} from '@/lib/growth/contracts'
import type {Connected,Prepared} from '@/lib/instagram/prepare'
import {buildDays,distribution,formats,rankedMedia,trendNames,type Trend} from '@/lib/instagram/overview'
import {dashboardInsights,overviewPerformance,reportAsOf} from '@/lib/instagram/recommendations'
import {periodLabels} from '@/lib/instagram/period-display'
import {compareFacts} from '@/lib/instagram/signals'
import {validFact} from '@/lib/instagram/measurements'
import {displayDate} from '@/lib/foundation/display-date'
import {AudienceSummary,ContentSummary,PostTable} from './live-overview'
import {CreatorDesk} from './studio'
import {Explainer,kolkataToday} from './insight-kit'
import './performance-overview.css'

type Go=(name:string)=>void
type Stats=ReturnType<typeof overviewPerformance>
type Comparison=Stats['comparisons'][number]
type History=ReturnType<typeof buildDays>
const mainMetrics=['views','reach','total_interactions','intensity'] as const
const formatter=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2})
const compact=new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1})
const shortDate=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const date=(s:string)=>shortDate.format(new Date(s))
const format=(v:number|null|undefined,rate=false)=>v==null?'—':formatter.format(v)+(rate?'%':'')
const delta=(c?:Comparison)=>c?.unit==='percentage points'?c.absolute:c?.relative

function Change({value,points=false}:{value?:number|null;points?:boolean}){
 if(value==null)return null
 const Direction=value>0?ArrowUp:ArrowDown
 return <span className="cp-change" data-sign={Math.sign(value)}>
  {value!==0&&<Direction size={18} strokeWidth={2.6} aria-hidden/>}
  <span className="sr-only">{value<0?'Down ':value>0?'Up ':''}</span>
  {value!==0&&Math.abs(value)<0.005?'<0.01':format(Math.abs(value))}{points?' pp':'%'}
 </span>
}

function Story({stats,days,go}:{stats:Stats;days:Period;go:Go}){
 const changes=stats.comparisons
 const pair=['Reach','Engagement rate','Views','Interactions','Profile visits']
  .flatMap(label=>changes.filter(c=>c.label===label)).slice(0,2)
 const [a,b]=pair
 const movement=(c:Comparison)=>c.absolute>0?'rose':c.absolute<0?'fell':'held steady'
 const contrast=a&&b&&a.absolute*b.absolute<0
 const title=a?a.label+' '+movement(a)+(b?(contrast?', but ':' and ')+b.label.toLowerCase()+' '+movement(b):'')+'.':
  days===60?'Your daily trends':'Your performance'
 return <aside className="cp-story">
  <svg viewBox="0 0 250 210" aria-hidden="true" preserveAspectRatio="none">
   {Array.from({length:39},(_,i)=><path key={i} d={`M${i*2} -18 C${100+i*2} ${110-i*3},${170+i} ${35+i*3},265 ${78+i*3}`}/>)}
  </svg>
  <div className="cp-kicker"><Sparkles size={22}/>{a?'What changed':'Engagement'}</div>
  <h2>{title}</h2>
  {a?<dl>{pair.map(c=><div key={c.label}>
   <dt>{c.label}</dt><dd><span>{format(c.previous,c.unit==='percentage points')}</span>
   <ArrowRight size={19} aria-label="changed to"/><strong data-sign={Math.sign(c.absolute)}>{format(c.current,c.unit==='percentage points')}</strong></dd>
  </div>)}</dl>:<p>{days===60?'Instagram provides account totals for up to 30 days. Choose a shorter range to compare totals.':'A comparison needs measurements for both periods.'}</p>}
  <button className="cp-explore" onClick={()=>go('Engagement Analytics')}>Explore engagement <ArrowUpRight size={20}/></button>
 </aside>
}

function DailyChart({history,metric,compare}:{history:History;metric:Trend;compare:boolean}){
 const {points,coverage}=history
 const [index,setIndex]=useState<number>()
 const id=useId()
 const selected=points[index??points.length-1]
 const rate=metric==='intensity'
 const tick={fill:'var(--cp-muted)',fontSize:13,fontWeight:500}
 const step=Math.max(1,Math.round((points.length-1)/4))
 const ticks=points.filter((_,i)=>i===points.length-1||i%step===0&&i<points.length-1-step/2).map(p=>p.date)
 const label=format(selected?.value,rate)
 const width=label.length*8+18
 const peak=Math.max(...points.map(p=>Math.max(p.value??0,compare?p.previous??0:0)))
 const below=(selected?.value??0)>peak*.4
 return <div className="cp-chart" role="group" aria-label={trendNames[metric]+' daily measurements'}>
  {coverage<2?<p className="cp-missing">A trend needs at least two measured days. Try another metric or date range.</p>:
  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
   <AreaChart data={points} margin={{top:18,right:26,bottom:4,left:2}} onClick={e=>{
    const n=Number(e.activeTooltipIndex)
    if(e.activeTooltipIndex!=null&&points[n])setIndex(n)
   }}>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor="var(--cp-line)" stopOpacity=".24"/>
     <stop offset="100%" stopColor="var(--cp-line)" stopOpacity=".025"/>
    </linearGradient></defs>
    <CartesianGrid vertical={false} stroke="var(--cp-border)" strokeDasharray="3 4"/>
    <XAxis dataKey="date" tickFormatter={date} ticks={ticks} interval="preserveStartEnd" minTickGap={16} tick={tick} tickMargin={9} tickLine={false} axisLine={false}/>
    <YAxis width={55} tickLine={false} axisLine={false} tick={tick} tickFormatter={v=>compact.format(v)+(rate?'%':'')}/>
    <Tooltip filterNull={false} cursor={{stroke:'var(--cp-line)',strokeDasharray:'4 4'}} content={({active,payload})=>{
     const row=payload?.[0]?.payload as typeof selected|undefined
     return active&&row?<div className="cp-tooltip">{date(row.date)} · {format(row.value,rate)}
      {compare&&<div>{date(row.priorDate)} · {format(row.previous,rate)}</div>}</div>:null
    }}/>
    {compare&&<Area type="linear" dataKey="previous" name="Previous" stroke="var(--cp-muted)" fill="none" strokeDasharray="5 4" strokeWidth={2} isAnimationActive={false}/>}
    <Area type="linear" dataKey="value" name={trendNames[metric]} stroke="var(--cp-line)" strokeWidth={2.8} fill={'url(#'+id+')'} dot={points.length<=14?{r:2}:false} activeDot={{r:5}} isAnimationActive={false}/>
    {selected?.value!=null&&<ReferenceDot x={selected.date} y={selected.value} r={7} fill="var(--cp-line)"
     shape={({cx,cy})=><g transform={`translate(${cx} ${cy})`} pointerEvents="none">
      <circle r={7} fill="var(--cp-line)" stroke="var(--cp-card)" strokeWidth={2}/>
      {index==null&&<g transform={`translate(${18-width} ${below?11:-36})`}>
       <rect width={width} height={25} rx={5} fill="var(--cp-ink)"/>
       <text x={width/2} y={17} textAnchor="middle" fontSize={13} fontWeight={660} fill="var(--cp-card)">{label}</text>
      </g>}
     </g>}/>}
   </AreaChart>
  </ResponsiveContainer>}
  <div className="cp-inspect" data-show={index!=null||coverage<2}>
   <input type="range" aria-label="Inspect measurement" min={0} max={points.length-1} value={index??points.length-1} onChange={e=>setIndex(Number(e.target.value))}/>
   <output>{date(selected.date)} · {format(selected.value,rate)}{compare&&' vs '+date(selected.priorDate)+' · '+format(selected.previous,rate)}</output>
   {index!=null&&<button className="cp-done" onClick={()=>setIndex(undefined)}>Done</button>}
  </div>
 </div>
}

function SummaryTitle({title,page,go}:{title:string;page:string;go:Go}){
 return <button className="cp-heading" onClick={()=>go(page)} title={'Open '+page}>
  <span>{title}</span><ArrowUpRight size={24} aria-hidden/>
 </button>
}
function Audience({live,go}:{live:Prepared;go:Go}){
 const rows=useMemo(()=>distribution(live,'followers','country')?.shares.slice(0,3)??[],[live])
 return <section className="cp-box cp-audience">
  <SummaryTitle title="Audience" go={go} page="Audience Intelligence"/>
  <p><strong>{format(live.followers)}</strong> followers</p>
  {rows.length?<><div className="cp-countries">{rows.map(item=>{
   const code=/^country:([A-Z]{2})$/.exec(item.id)?.[1]
   return <div key={item.id} title={item.label+' · '+format(item.value)+' reported'}>
    <span>{code&&<i aria-hidden>{Array.from(code,c=>String.fromCodePoint(127397+c.charCodeAt(0))).join('')}</i>}{item.label}</span>
    <div><b style={{width:item.reportedShare*100+'%'}}/></div>
    <strong>{format(item.reportedShare*100,true)}</strong>
   </div>
  })}</div><small>Share of reported countries</small></>:<small>Country breakdown unavailable</small>}
 </section>
}

function Discovery({data,stats,asOf,days,go}:{data:Connected;stats:Stats;asOf:string;days:Period;go:Go}){
 const views=useMemo(()=>compareFacts((data.facts??[]).filter(validFact),days,asOf)
  .find(f=>f.key==='views'&&f.dimension==='follow_type'&&f.bucket==='NON_FOLLOWER'),[data.facts,days,asOf])
 const visits=stats.comparisons.find(c=>c.label==='Profile visits')
 return <section className="cp-box cp-discovery">
  <SummaryTitle title="Discovery" go={go} page="Engagement Analytics"/>
  <dl>{[{label:'Non-follower views',value:views?.value,change:views?.change},
    {label:'Profile visits',value:stats.metrics['Profile visits'].value,change:delta(visits)}].map(r=>
    <div key={r.label}><dt>{r.label}</dt><dd><strong>{format(r.value)}</strong><Change value={r.change}/></dd></div>)}</dl>
 </section>
}

function Hours({data,go}:{data:Connected;go:Go}){
 const [hour,pick]=useState<number|null>(null)
 const rows=data.activity,peak=Math.max(1,...rows.map(r=>r.value??0))
 const selected=rows.find(r=>r.hour===hour)
 const label=(n:number)=>String(n).padStart(2,'0')+':00'
 return <section className="cp-box cp-activity">
  <SummaryTitle title="Follower activity" go={go} page="Posting Intelligence"/>
  {rows.length?<div className="cp-hours" title={displayDate(rows[0].collected,'UTC')+' · '+(rows[0].zone??'Provider timezone unspecified')}>
   <output>{hour!=null?label(hour)+' · '+(selected?.value==null?'Unavailable':format(selected.value)+' online'):rows[0].zone??''}</output>
   <div onPointerLeave={e=>{if(e.pointerType==='mouse')pick(null)}}>{Array.from({length:24},(_,h)=>{
    const v=rows.find(r=>r.hour===h)?.value
    return <button className="cp-hour" key={h} aria-pressed={hour===h} onPointerEnter={()=>pick(h)} onFocus={()=>pick(h)} onClick={()=>pick(h)}
     aria-label={label(h)+' · '+(v==null?'Unavailable':format(v)+' online')}
     style={{background:v==null?'var(--cp-border)':'color-mix(in srgb, var(--cp-line) '+(12+88*v/peak)+'%, var(--cp-card))'}}/>
   })}</div>
   <div>{[0,6,12,18].map(h=><span key={h}>{label(h)}</span>)}</div>
  </div>:<small>Hourly activity is unavailable.</small>}
  <button className="cp-link" onClick={()=>go('Posting Intelligence')}>Posting intelligence <ArrowRight size={18}/></button>
 </section>
}

function FeaturedPost({data,go}:{data:Connected;go:Go}){
 const post=useMemo(()=>rankedMedia(data.media,'all','views').find(p=>p.metrics?.views!=null),[data.media])
 return <section className="cp-box cp-post" aria-label="Content performance">
  <h2><span><ImageIcon size={24}/></span>Content performance</h2>
  {post?<><span>{formats[post.format]} · {displayDate(post.published,'Asia/Kolkata')}</span>
   {Object.entries({views:'lifetime views',reach:'reach',total_interactions:'interactions'}).map(([key,label])=>
    post.metrics?.[key]!=null&&<span key={key}><strong>{format(post.metrics[key])}</strong> {label}</span>)}</>:<small>No measured posts yet</small>}
  <button className="cp-link" onClick={()=>go('Content Analytics')}>View content <ArrowUpRight size={19}/></button>
 </section>
}
function ExactComparison({stats,days}:{stats:Stats;days:Period}){
 if(!stats.asOf||!stats.comparisons.length)return null
 const windows=periodLabels(stats.asOf,days)
 return <section className="cp-box cp-exact">
  <h2>Compare exact values</h2>
  <div className="table-wrap"><table className="data-table"><thead><tr>
   <th>Account metric</th><th>{windows.prior}</th><th>{windows.current}</th><th>Change</th>
  </tr></thead><tbody>{stats.comparisons.map(c=>{
   const rate=c.unit==='percentage points'
   return <tr key={c.label}><th scope="row">{c.label}</th><td>{format(c.previous,rate)}</td><td>{format(c.current,rate)}</td>
    <td>{delta(c)==null?'No baseline':<Change value={delta(c)} points={rate}/>}</td></tr>
  })}</tbody></table></div>
  <small>Engagement rate changes are in percentage points (pp).</small>
 </section>
}

export function PerformanceOverview({live,data,go,sync}:{live:Prepared;data:Connected;go:Go;sync:ReactNode}){
 const today=kolkataToday()
 const [metric,select]=useState<Trend>('views')
 const [days,range]=useState<Period>(30)
 const [compare,toggle]=useState(false)
 const dashboard=useMemo(()=>dashboardInsights(live,today),[live,today])
 const stats=useMemo(()=>days===30?dashboard:overviewPerformance(live,today,days),[live,today,days,dashboard])
 const asOf=stats.asOf??reportAsOf(live,today,Math.min(30,days))
 const calendar=metric.startsWith('follower')||metric==='provider_reach'?today:asOf
 const history=useMemo(()=>buildDays(data.balances,metric,days,calendar),[data.balances,metric,days,calendar])
 const showPrior=compare&&days<=30&&history.previous>0
 const comparable=days<=30&&(history.previous>0||stats.comparisons.length>0)
 const first=history.points[0].date,last=history.points.at(-1)!.date
 const span=date(first)+(first.slice(0,4)!==last.slice(0,4)?' '+first.slice(0,4):'')+' – '+date(last)+' '+last.slice(0,4)
 const details=metric.startsWith('follower')?'Growth Analytics':'Engagement Analytics'
 const extra=!mainMetrics.some(key=>key===metric)
 return <div className="cp-overview">
  <div className="cp-heading-row">
   <div><h1>Performance overview</h1>{sync}</div>
   <div className="cp-toolbar">
    <label className="cp-select"><CalendarDays size={20}/>{span}<ChevronDown size={17}/>
     <select aria-label="Trend date range" value={days} onChange={e=>{range(Number(e.target.value) as Period);toggle(false)}}>
      {periods.map(n=><option key={n} value={n}>{n} days{n===60?' · Daily trend':''}</option>)}
     </select>
    </label>
    <button className="cp-compare" aria-pressed={compare&&comparable} disabled={!comparable} onClick={()=>toggle(!compare)}
     title={comparable?'Compare with previous '+days+' days':'Previous period unavailable'}><ArrowLeftRight size={20}/>Compare</button>
   </div>
  </div>
  <div className="cp-primary">
   <section className="cp-box cp-performance" data-trend={metric}>
    <div className="cp-metrics" aria-label="Creator performance metrics">
     {mainMetrics.map(key=>{
      const label=trendNames[key],change=stats.comparisons.find(c=>c.label===label)
      const value=stats.metrics[label]?.value
      return <button className="cp-metric" key={key} aria-pressed={metric===key} onClick={()=>select(key)}>
       <span>{label}</span>
       {value!=null?<><strong>{format(value,key==='intensity')}</strong><Change value={delta(change)} points={key==='intensity'}/></>:
        <small>{days===60?'Daily trend':'Total unavailable'}</small>}
      </button>
     })}
    </div>
    <DailyChart key={metric+days+asOf} history={history} metric={metric} compare={showPrior}/>
    <div className="cp-chart-foot">
     <label className="cp-more">{extra?trendNames[metric]:stats.comparisons.length?'vs previous '+days+' days':'Daily '+trendNames[metric].toLowerCase()} <ChevronDown size={15}/>
      <select aria-label="Trend metric" value={metric} onChange={e=>select(e.target.value as Trend)}>
       {Object.entries(trendNames).map(([key,value])=><option key={key} value={key}>{value}</option>)}
      </select>
     </label>
     {history.coverage<days&&<small>{history.coverage}/{days} days measured</small>}
     {showPrior&&<small className="cp-prior">Previous {days} days · {history.previous} measured</small>}
     <button className="cp-link" onClick={()=>go(details)}>View details <ArrowRight size={18}/></button>
    </div>
    {history.providerDay&&<small>Day ending in UTC{metric==='follower_count'?' · Follower activity excludes net growth':''}</small>}
   </section>
   <Story stats={stats} days={days} go={go}/>
  </div>
  {compare&&comparable&&<ExactComparison stats={stats} days={days}/>}
  <div className="cp-secondary">
   <Audience live={live} go={go}/>
   <Discovery data={data} stats={stats} asOf={asOf} days={days} go={go}/>
   <Hours data={data} go={go}/>
  </div>
  <FeaturedPost data={data} go={go}/>
  <div className="cp-shortcuts">
   <button className="cp-link" onClick={()=>go('Content Studio')}>Content Studio <ArrowUpRight size={17}/></button>
   <button className="cp-link" onClick={()=>go('Content Calendar')}><CalendarDays size={17}/> Calendar</button>
  </div>
  <details className="cp-expand">
   <summary>Audience breakdowns and content rankings</summary>
   <div className="ig-grid"><AudienceSummary live={live} go={go}/><ContentSummary data={data} go={go}/></div>
   <PostTable data={data}/>
  </details>
  {!!dashboard.insights.length&&<details className="cp-expand">
   <summary>Key insights</summary>
   <div className="vi-advice">{dashboard.insights.map(i=><article key={i.id}><h3>{i.title}</h3><p>{i.explanation}</p><strong>{i.action}</strong>
    {!!i.limitations.length&&<Explainer title="Limitations"><p>{i.limitations.join(' ')}</p></Explainer>}</article>)}</div>
   <button className="small-button" onClick={()=>go('Content Analytics')}>Review recent posts</button>
  </details>}
  <CreatorDesk go={go}/>
 </div>
}
