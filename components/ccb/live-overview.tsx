'use client'
import {displayDate} from '@/lib/foundation/display-date'
import {useMemo,useState} from 'react'
import {Area,AreaChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import {buildDays,distribution,formats,rankedMedia,trendNames,type Trend} from '@/lib/instagram/overview'
import type {Connected,Prepared} from '@/lib/instagram/prepare'
import {useInstagram} from './instagram-context'
import {reportAsOf} from '@/lib/instagram/recommendations'
import {kolkataToday} from './insight-kit'
import {DemographicDonut} from './charts'
import './live-overview.css'

type Go=(page:string)=>void
const number=(n:number|null|undefined)=>n==null?'—':n.toLocaleString('en-IN',{maximumFractionDigits:2})
const date=(s:string)=>displayDate(s,'Asia/Kolkata')
const ticks={fill:'var(--muted-foreground)',fontSize:13}
export const postMetrics:Record<string,string>={views:'Views',reach:'Reach',total_interactions:'Interactions',likes:'Likes',comments:'Comments',shares:'Shares',saved:'Saves'}
export function AccountTrends({data,go,initial='views'}:{data:Connected;go:Go;initial?:Trend}){
 const [metric,select]=useState<Trend>(initial),[days,range]=useState(30),[compare,toggle]=useState(false)
 const [index,inspect]=useState<number|null>(null)
 const live=useInstagram(),calendar=kolkataToday()
 const today=useMemo(()=>metric.startsWith('follower')||metric==='provider_reach'?calendar:reportAsOf(live,calendar,Math.min(30,days)),[live,calendar,metric,days])
 const {points,coverage,previous,providerDay}=useMemo(()=>buildDays(data.balances,metric,days,today),[data.balances,metric,days,today])
 const show=compare&&days<=30&&previous>0
 const point=points[index??days-1]
 const fmt=(v:number|null)=>number(v)+(metric==='intensity'&&v!=null?'%':'')
 const destination=metric.startsWith('follower')?'Growth Analytics':'Engagement Analytics'
 const sparse=coverage<2
 return <section className="panel ig-live" data-trend={metric}>
  <div className="ig-head"><h2 className="panel-title">Account performance</h2><div className="ig-controls">
   <select aria-label="Trend metric" value={metric} onChange={e=>{select(e.target.value as Trend);inspect(null)}}>
    {Object.entries(trendNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
   <select aria-label="Trend date range" value={days} onChange={e=>{range(Number(e.target.value));inspect(null)}}>
    {[7,14,30,60].map(n=><option key={n} value={n}>{n} days</option>)}</select>
  </div></div>
  <div className="ig-head ig-sub"><span><i/>{trendNames[metric]} · {date(points[0].date)} – {date(points.at(-1)!.date)} · {coverage}/{days} days measured</span>
   {previous>0&&days<=30?<label><input type="checkbox" checked={show} onChange={e=>toggle(e.target.checked)}/><i className="ig-prior"/> Previous {days} days ({previous} measured)</label>:<span>Previous period unavailable</span>}
  </div>
  {sparse?<p>{metric==='followers_count'?'A balance trend needs observations on two different days. Choose follower activity to see provider measurements.':'At least two days of measurements are needed for a trend.'}</p>:
  <div className="ig-trend" role="group" aria-label={trendNames[metric]+' daily measurements'}>
   <ResponsiveContainer width="100%" height="100%">
   <AreaChart data={points} margin={{left:0,right:14,top:10,bottom:0}} onClick={e=>{const n=Number(e.activeTooltipIndex);if(Number.isInteger(n)&&points[n])inspect(n)}}>
    <defs><linearGradient id="ig-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity=".22"/><stop offset="100%" stopColor="var(--primary)" stopOpacity=".01"/></linearGradient></defs>
    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5"/>
    <XAxis dataKey="date" tickFormatter={date} tick={ticks} minTickGap={28} tickLine={false} axisLine={false}/>
    <YAxis tick={ticks} width={55} tickLine={false} axisLine={false} tickFormatter={v=>Number(v).toLocaleString('en-IN',{notation:'compact'})}/>
    <Tooltip filterNull={false} content={({active,payload})=>{
     const p=payload?.[0]?.payload as typeof point|undefined
     return active&&p?<div className="ig-tip">{date(p.date)} · {fmt(p.value)}{show&&<div>{date(p.priorDate)} · {fmt(p.previous)}</div>}</div>:null
    }}/>
    {show&&<Area type="linear" dataKey="previous" stroke="var(--blue)" strokeDasharray="5 4" strokeWidth={2} fill="none" isAnimationActive={false}/>}
    <Area type="linear" dataKey="value" stroke="var(--primary)" strokeWidth={2.5} fill="url(#ig-fade)" isAnimationActive={false} dot={days<=14?{r:2}:false} activeDot={{r:5}}/>
   </AreaChart>
   </ResponsiveContainer>
  </div>}
  <div className="ig-scrub"><input type="range" aria-label="Inspect measurement" min={0} max={days-1} value={index??days-1} onChange={e=>inspect(Number(e.target.value))}/>
    <output>{date(point.date)} · <strong>{fmt(point.value)}</strong>{show&&' vs '+date(point.priorDate)+' · '+fmt(point.previous)}</output></div>
  <div className="ig-head ig-sub"><span>{metric==='provider_reach'?'Meta daily reach \u00b7 day ending in UTC':providerDay?'Meta’s daily follower activity · day ending in UTC · not net growth':metric==='followers_count'?'Last actual balance per observed day · IST':metric==='intensity'?'Daily interactions per 100 accounts reached · IST':'Individual day totals · IST'}{coverage<days?(metric==='intensity'?' \u00b7 Gaps include days with zero reach':' \u00b7 Gaps mean no measurement'):''}</span>
  {initial==='views'&&<button className="text-action" onClick={()=>go(destination)}>Open {destination} →</button>}</div>
 </section>
}
export function Bars({rows}:{rows:{label:string;value:number;extra?:string}[]}){
 const max=Math.max(1,...rows.map(r=>r.value))
 return <div className="ig-bars">{rows.map((r,i)=><div key={i} title={r.label+' · '+number(r.value)}>
 <span>{r.label}</span><div><b style={{width:r.value/max*100+'%'}}/></div><strong>{number(r.value)}{r.extra}</strong>
 </div>)}</div>
}
export function AudienceSummary({live,go}:{live:Prepared;go:Go}){
 const [population,choose]=useState('followers'),[selection,select]=useState('')
 const {dimension,summary}=useMemo(()=>{
  for(const dimension of selection?[selection]:['country','city','age','gender']){
   const summary=distribution(live,population,dimension)
   if(selection||summary?.shares.length)return {dimension,summary}
  }
  return {dimension:'country',summary:null}
 },[live,population,selection])
 const rows=summary?.shares.map(s=>({label:s.label,value:s.value,extra:' · '+number(s.reportedShare*100)+'%'}))??[]
 return <section className="panel ig-live" data-panel="audience">
  <div className="ig-head"><h2 className="panel-title">Audience overview</h2><button className="text-action" onClick={()=>go('Audience Intelligence')}>Explore →</button></div>
  <div className="ig-controls"><select value={population} aria-label="Audience population" onChange={e=>choose(e.target.value)}>
   <option value="followers">Followers</option><option value="reached">Reached</option><option value="engaged">Engaged</option></select>
   <select value={dimension} aria-label="Audience breakdown" onChange={e=>select(e.target.value)}>
    <option value="country">Countries</option><option value="city">Cities</option><option value="age">Age groups</option><option value="gender">Gender</option></select></div>
  {summary?<><p>{summary.timeframe.replaceAll('_',' ')} · Share of returned categories</p>
   {dimension==='gender'&&<DemographicDonut data={rows} centerValue={number(summary.reportedTotal)} centerLabel="Reported"/>}
   <Bars rows={rows.slice(0,dimension==='age'?8:5)}/></>:<p>Instagram hasn’t supplied an eligible breakdown for this audience. Small populations may be withheld.</p>}
 </section>
}
export function Activity({data}:{data:Connected}){
 const [hour,pick]=useState(0)
 const rows=data.activity,peak=Math.max(1,...rows.map(r=>r.value??0))
 if(!rows.length)return <p className="panel-description">Instagram hasn’t returned hourly activity.</p>
 return <section className="panel ig-live"><div className="ig-head"><h2 className="panel-title">Follower activity</h2>
 <output>{String(hour).padStart(2,'0')}:00 · {number(rows.find(r=>r.hour===hour)?.value)} online</output></div>
 <div className="ig-hours">{Array.from({length:24},(_,h)=>{
  const v=rows.find(r=>r.hour===h)?.value
  return <button key={h} aria-pressed={hour===h} onFocus={()=>pick(h)} onPointerEnter={()=>pick(h)} onClick={()=>pick(h)}
   aria-label={h+':00 · '+(v==null?'unavailable':v+' online')} title={h+':00 · '+number(v)}
   style={{background:v==null?'var(--muted)':'color-mix(in srgb, var(--primary) '+(12+88*v/peak)+'%, var(--card))',color:v!=null&&v/peak>.55?'var(--background)':'var(--foreground)'}}>{h}</button>
 })}</div><p>Hourly snapshot · {date(rows[0].collected)} · {rows[0].zone??'Provider timezone unspecified'} · Darker intensity indicates more activity.</p></section>
}
export function ContentSummary({data,go}:{data:Connected;go:Go}){
 const [metric,select]=useState('views'),[format,filter]=useState('all')
 const ranked=useMemo(()=>rankedMedia(data.media,format,metric),[data.media,format,metric])
 const measured=ranked.filter(m=>m.metrics?.[metric]!=null)
 const groups=new Map<string,number[]>()
 for(const m of measured){const rows=groups.get(m.format)??[];rows.push(m.metrics![metric]!);groups.set(m.format,rows)}
 const total=data.balances.find(b=>b.key==='media_count')?.value
 return <section className="panel ig-live" data-panel="content">
 <div className="ig-head"><h2 className="panel-title">Content performance</h2><button className="text-action" onClick={()=>go('Content Analytics')}>Explore →</button></div>
 <div className="ig-controls"><select value={metric} aria-label="Rank posts by" onChange={e=>select(e.target.value)}>{Object.entries(postMetrics).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
 <select aria-label="Post format" value={format} onChange={e=>filter(e.target.value)}><option value="all">All formats</option>{Array.from(new Set(data.media.map(m=>m.format))).map(f=><option key={f} value={f}>{formats[f]}</option>)}</select></div>
 <p>{data.media.length} imported {data.media.length===1?'post':'posts'} · Up to 60 days{total!=null?' · Instagram profile count '+number(total):''}</p>
 {total!=null&&total>data.media.length&&<p>Rankings use your own imported posts. Older posts and collaborations owned by others are excluded.</p>}
 {measured.length?<><h3>Top posts · lifetime {postMetrics[metric].toLowerCase()}</h3>
 <Bars rows={measured.slice(0,5).map(m=>({label:date(m.published)+' · '+formats[m.format],value:m.metrics![metric]!}))}/>
 <h3>Average per measured post</h3>
 <Bars rows={Array.from(groups,([key,vs])=>({label:formats[key]+' ('+vs.length+')',value:vs.reduce((s,v)=>s+v,0)/vs.length}))}/>
 <p>Posts have different ages. Compare at a fixed age when matching observations exist.</p></>:<p>No measured posts for this selection.</p>}
 </section>
}
export function PostTable({data,labels}:{data:Connected;labels?:(post:Connected['media'][number])=>React.ReactNode}){
 const [sort,select]=useState('published'),[ascending,flip]=useState(false)
 const rows=useMemo(()=>rankedMedia(data.media,'all',sort,ascending),[data.media,sort,ascending])
 return <section className="panel ig-live"><h2 className="panel-title">Instagram content</h2><p>Latest lifetime measurements · Dashes indicate missing data.</p>
 <div className="table-wrap"><table className="data-table"><thead><tr>{Object.entries({published:'Published',...postMetrics}).map(([key,label])=>
 <th key={key} aria-sort={sort===key?ascending?'ascending':'descending':'none'}><button onClick={()=>{flip(sort===key&&!ascending);select(key)}}>{label}{sort===key?ascending?' ↑':' ↓':''}</button></th>)}{labels&&<th>Creator labels</th>}</tr></thead>
 <tbody>{rows.map(m=><tr key={m.id}><td>{m.permalink&&/^https:\/\/www\.instagram\.com\/(p|reel|tv)\/[\w-]+\/$/.test(m.permalink)?<a href={m.permalink} rel="noopener noreferrer" target="_blank">{formats[m.format]} ↗</a>:formats[m.format]} · {date(m.published)}</td>
 {Object.keys(postMetrics).map(k=><td key={k}>{number(m.metrics?.[k])}</td>)}{labels&&<td>{labels(m)}</td>}</tr>)}</tbody></table></div>
 {!rows.length&&<p>No media in the imported window.</p>}</section>
}
