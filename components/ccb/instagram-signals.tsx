'use client'
import {displayDate} from '@/lib/foundation/display-date'
import {useState,useMemo} from 'react'
import {compareFacts,detailAsOf,display,onlineGrid} from '@/lib/instagram/signals'
import {mediaIndex,type Fact} from '@/lib/instagram/measurements'
import type {Connected} from '@/lib/instagram/prepare'
import {useInstagram} from './instagram-context'
import {formats,distribution,buildDays,trendNames,type Trend} from '@/lib/instagram/overview'
import {DailyChart} from './performance-overview'
import {kolkataToday} from './insight-kit'
import {PeriodComparison} from './period-comparison'
import {Bars} from './live-overview'
import './instagram-signals.css'

const number=(n:number)=>n.toLocaleString('en-IN',{maximumFractionDigits:2})
const date=(s:string)=>displayDate(s,'UTC')
const options={
 actions:'Interaction mix',follows:'Follows and unfollows',visits:'Profile actions',people:'Audience response',
 viewers:'Daily viewers',discovery:'Followers and non-followers',formats:'Performance by format',
 demographics:'Audience breakdowns',hours:'Activity history',owned:'Post outcomes',shared:'Collaborations'
}
type View=keyof typeof options
const pages:Record<string,View[]>={
 Overview:['discovery','people','formats','follows','visits'],
 'Growth Analytics':['follows','visits','viewers','discovery'],
 'Engagement Analytics':['actions','people','formats','discovery','visits','viewers'],
 'Audience Intelligence':['demographics','discovery','hours','people'],
 'Audience Quality':['people','discovery','demographics'],
 'Posting Intelligence':['hours','owned'],
 'Content Analytics':['owned','shared','formats'],
 'Content Studio':['formats','owned'],
 'Potential Market Finder':['demographics','discovery','formats'],
 'Areas to Improve':['discovery','actions','visits','owned'],
 'Weekly plan':['formats','owned'],'Growth & experiments':['formats','owned']
}
const unit=(k:string)=>k==='reels_skip_rate'?'%':k.startsWith('ig_reels_')?' s':''
function Picker({values,selected,change,label}:{values:string[];selected:string;change:(s:string)=>void;label:string}){
 return <select aria-label={label} value={selected} onChange={e=>change(e.target.value)}>
 {values.map(k=><option key={k} value={k}>{display(k)}</option>)}</select>
}
function History({facts}:{facts:Fact[]}){
 const {days,dates,hours,peak}=useMemo(()=>onlineGrid(facts),[facts])
 const [selected,choose]=useState('')
 if(!peak)return <p>No dated activity was available.</p>
 const day=selected||days.at(-1)!
 const bins=dates.get(day)
 const max=Math.max(1,...facts.filter(f=>f.key==='online_followers').map(f=>f.value))
 return <>
 <p>Hour {peak.hour} had the highest average across {peak.days} measured days. Local time zone unverified.</p>
 <div className="ig-controls"><label>Day ending in UTC <select value={day} onChange={e=>choose(e.target.value)}>
 {days.map(d=><option key={d} value={d}>{date(d)}</option>)}</select></label></div>
 <div className="ig-heat" aria-label="Hourly follower activity">{hours.map(h=>{
  const value=bins?.get(h.hour)
  const detail='Hour '+h.hour+' · '+(value==null?'Missing':number(value))+' · Average '+(h.average==null?'unavailable':number(h.average))
  return <div key={h.hour} tabIndex={0} title={detail} aria-label={detail}
   style={{backgroundColor:value==null?'transparent':'color-mix(in srgb, var(--primary) '+(6+value/max*28)+'%, var(--card))'}}>
    <small>{String(h.hour).padStart(2,'0')}</small><strong>{value==null?'—':number(value)}</strong>
  </div>
 })}</div></>
}
function Outcomes({data,shared}:{data:Connected;shared:boolean}){
 const posts=useMemo(()=>Array.from(mediaIndex(data.facts??[],new Set(data.media.map(m=>m.external))).values())
  .filter(m=>m.shared===shared),[data,shared])
 const [key,choose]=useState(''),[format,filter]=useState('all')
 const visible=posts.filter(p=>format==='all'||format===p.format)
 const keys=Array.from(new Set(visible.flatMap(m=>Object.keys(m.values)))).filter(k=>!k.startsWith('is_')&&k!=='media_audio_type')
 const selected=keys.includes(key)?key:keys.includes('ig_reels_avg_watch_time')?'ig_reels_avg_watch_time':keys[0]
 const ranked=visible.filter(m=>m.values[selected]!=null).sort((a,b)=>(selected==='reels_skip_rate'?1:-1)*(a.values[selected]-b.values[selected]))
 if(!posts.length)return <p>{shared?'No eligible collaboration counters were returned within 60 days.':'No additional owned post measurements were returned.'}</p>
 const titles=new Map(data.media.map(m=>[m.external,m.caption]))
 return <>
 <p>{shared?'Collaborations owned by others are excluded from your results.':'Lifetime values for your own posts. Combined views already include Facebook views.'}</p>
 <div className="ig-controls">
 {keys.length>0&&<Picker label="Post measurement" values={keys} selected={selected} change={choose}/>} 
 <Picker label="Filter outcomes" values={['all',...new Set(posts.map(p=>p.format))]} selected={format} change={filter}/>
 </div>
 {!keys.length?<p>Meta returned post details without performance counts for this format. Try another format.</p>:<>
 <p>{ranked.length} of {visible.length} posts have this measurement. {selected==='reels_skip_rate'?'Lower is better.':''}</p>
 <Bars rows={ranked.slice(0,6).map(p=>({label:formats[p.format]+' · '+date(p.published),value:p.values[selected]/(unit(selected)===' s'?1000:1),extra:unit(selected)}))}/>
 <details><summary>Inspect individual posts</summary>
 {ranked.map(p=><p key={p.ref}>{date(p.published)} · {formats[p.format]} · {titles.get(p.ref)?.slice(0,60)??(shared?'Collaborator':'Owned')} · <strong>{number(p.values[selected]/(unit(selected)===' s'?1000:1))}{unit(selected)}</strong>
 {p.values.is_comment_enabled!=null&&(' · Comments '+(p.values.is_comment_enabled?'on':'off'))}
 {p.values.is_shared_to_feed===1&&' · Shared to feed'}{p.values.is_ai_generated===1&&' · AI label'}
 {p.values.media_audio_type!=null&&(p.values.media_audio_type?' · Music':' · Original audio')}</p>)}
 </details></>}</>
}
function Distribution({data}:{data:Connected}){
 const facts=data.facts??[]
 const prepared=useInstagram()
 const [key,choose]=useState('follower_demographics_percentage'),[selection,select]=useState('')
 const groups=['follower_demographics_percentage','reached_audience_demographics','engaged_audience_demographics']
 // A missing default breakdown must not obscure a different reported one.
 const {dimension,summary}=useMemo(()=>{
  for(const dimension of selection?[selection]:['age','country','city','gender']){
   const summary=prepared&&key==='follower_demographics_percentage'?distribution(prepared,'followers',dimension):null
   if(selection||summary?.shares.length||data.facts?.some(f=>f.group==='audience'&&f.key===key&&f.dimension===dimension))
    return {dimension,summary}
  }
  return {dimension:'age',summary:null}
 },[prepared,key,selection,data.facts])
 const counts=summary?.shares.map(r=>({label:r.label,value:Number((r.reportedShare*100).toFixed(2)),extra:'%'}))
 const rows=facts.filter(f=>f.group==='audience'&&f.key===key&&f.dimension===dimension).sort((a,b)=>b.value-a.value)
 return <>
 <div className="ig-controls">
 <select aria-label="Audience population" value={key} onChange={e=>choose(e.target.value)}>
 {groups.map((g,i)=><option key={g} value={g}>{['Followers','Reached · this week','Engaged · this week'][i]}</option>)}
 </select><Picker label="Audience grouping" values={['age','gender','country','city']} selected={dimension} change={select}/></div>
 {counts?.length?<><p>Share of reported follower counts · {summary?.timeframe==='this_month'?'This month':'Last 30 days'} · All returned groups.</p>
 <Bars rows={counts.slice(0,8)}/>
 {counts.length>8&&<details><summary>All {counts.length} reported groups</summary><Bars rows={counts}/></details>}
 {!!rows.length&&<details><summary>Separate percentages supplied by Instagram</summary><p>{dimension==='age'||dimension==='gender'?'Instagram includes only followers classified as male or female in these percentages.':'Instagram percentages may exclude unclassified accounts.'}</p>
 <Bars rows={rows.map(f=>({label:f.bucket!,value:f.value,extra:'%'}))}/></details>}</>:rows.length?<><p>{key===groups[0]?'Instagram percentages may exclude unclassified accounts.':'Accounts reported by Meta for this group.'}</p>
 <Bars rows={rows.slice(0,8).map(f=>({label:f.bucket!,value:f.value,extra:key===groups[0]?'%':''}))}/>
 {rows.length>8&&<details><summary>All {rows.length} reported groups</summary><Bars rows={rows.map(f=>({label:f.bucket!,value:f.value,extra:key===groups[0]?'%':''}))}/></details>}</>:<p>Meta returned no eligible breakdown for this group. Try another population or grouping.</p>}
 </>
}
function InsightTrend({balances,metric,days,today}:{balances:Connected['balances'];metric:Trend;days:number;today:string}){
 const [compare,toggle]=useState(false)
 const history=useMemo(()=>buildDays(balances,metric,days,today),[balances,metric,days,today])
 if(history.coverage<2)return null
 return <div className="co-history">
  <div className="co-legend"><strong>Daily account {trendNames[metric].toLowerCase()}</strong>
   <span>{history.coverage}/{days} days measured · IST</span>
   {history.previous>0&&<label className="co-previous"><input type="checkbox" checked={compare} onChange={e=>toggle(e.target.checked)}/>
    <span className="cp-prior">Previous {days} days · {history.previous} measured</span></label>}
  </div>
  <DailyChart key={metric+days+today} metric={metric} history={history} compare={compare&&history.previous>0}/>
 </div>
}
function Breakdown({facts,view,balances}:{facts:Fact[];view:View;balances?:Connected['balances']}){
 const [days,period]=useState(30),[metric,choose]=useState('views')
 const today=detailAsOf(facts,days,kolkataToday())
 const rows=useMemo(()=>compareFacts(facts,days,today),[facts,days,today])
 const split=view==='formats'||view==='discovery'
 const choices=view==='formats'?['views','reach','total_interactions','likes','comments','shares','saves']:['views','reach']
 const selected=choices.includes(metric)?metric:'views'
 const bars=rows.filter(f=>split?f.key===selected&&f.dimension===(view==='formats'?'media_product_type':'follow_type'):
  view==='follows'?f.key==='follows_and_unfollows':!f.dimension&&
  (view==='people'?['accounts_engaged','viewers']:view==='visits'?['website_clicks','profile_links_taps']:['likes','shares','comments','replies','reposts','saves']).includes(f.key))
 const title=(f:Fact)=>view==='follows'?f.bucket==='FOLLOWER'?'Follows':f.bucket==='NON_FOLLOWER'?'Unfollows / exits':display(f.bucket??f.key):display(f.bucket??f.key)
 const contacts=rows.filter(x=>x.dimension==='contact_button_type')
 return <>
 <div className="ig-controls">
 {balances?<div className="co-segment" role="group" aria-label="Comparison window">
  {[7,14,30].map(d=><button className="co-option" key={d} aria-pressed={days===d} aria-label={d+' days'} onClick={()=>period(d)}>{d}D</button>)}
 </div>:<select aria-label="Comparison window" value={days} onChange={e=>period(Number(e.target.value))}>
 {[7,14,30].map(d=><option key={d} value={d}>{d} days</option>)}</select>}
 {split&&<Picker label="Compare by" values={choices} selected={selected} change={choose}/>}</div>
 {balances&&split&&(selected==='views'||selected==='reach'||selected==='total_interactions')&&
  <InsightTrend balances={balances} metric={selected} days={days} today={today}/>}
 {bars.length?<>
 <PeriodComparison rows={bars.map(f=>({...f,label:title(f)}))} days={days} today={today}
  independent={view==='visits'||view==='people'}
  metric={split?display(selected):options[view]} note={view==='follows'?'Exits may include accounts leaving Instagram.':view==='people'?'Viewer estimates and engaged accounts can overlap.':'Categories may overlap or be incomplete.'}/></>:<p>No breakdown was available for this window.</p>}
 {view==='visits'&&contacts.length>0&&<Bars rows={contacts.map(f=>({label:display(f.bucket!),value:f.value}))}/>}
 {view==='visits'&&<p>{facts.filter(f=>f.group==='profile').map(f=>f.key==='biography'?number(f.value)+' bio characters':f.key==='follows_count'?'Following '+number(f.value):display(f.key)+(f.value?' present':' absent')).join(' · ')}</p>}
 </>
}
export function InstagramSignals({data,page}:{data:Connected;page:string}){
 const facts=data.facts??[]
 const choices=pages[page]?.filter(k=>facts.length||k==='demographics'&&data.audience.some(d=>d.population==='follower'&&d.availability==='available'))
 const [selected,select]=useState<View>(choices?.[0]??'people')
 if(!choices?.length)return null
 const view=choices.includes(selected)?selected:choices[0]
 return <section className="panel ig-live ig-signals" aria-label="Instagram details">
 <div className="ig-head"><h2 className="panel-title">Instagram insights</h2>
 <select aria-label="Explore Instagram data" value={view} onChange={e=>select(e.target.value as View)}>
 {choices.map(k=><option key={k} value={k}>{options[k]}</option>)}</select></div>
 {view==='hours'?<History facts={facts}/>:view==='demographics'?<Distribution data={data}/>:
 view==='owned'||view==='shared'?<Outcomes key={view} data={data} shared={view==='shared'}/>:
 view==='viewers'?<ViewerHistory facts={facts}/>:<Breakdown key={view} facts={facts} view={view} balances={page==='Overview'?data.balances:undefined}/>}
 </section>
}
function ViewerHistory({facts}:{facts:Fact[]}){
 const [window,choose]=useState(7)
 const rows=facts.filter(f=>f.group==='native'&&f.key==='viewers'&&f.end).sort((a,b)=>Date.parse(b.end!)-Date.parse(a.end!))
 return <><select aria-label="Viewer days" value={window} onChange={e=>choose(Number(e.target.value))}>
 {[7,14,30,60].map(n=><option key={n} value={n}>{n} days</option>)}</select>
 <p>Estimated daily viewers · UTC ending dates. The same account may appear on multiple days.</p>
 {rows.length?<Bars rows={rows.slice(0,window).map(f=>({label:date(f.end!),value:f.value}))}/>:<p>Meta returned no daily viewer estimates for this account.</p>}</>
}
