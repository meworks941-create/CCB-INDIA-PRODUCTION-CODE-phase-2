'use client'
import {displayDate} from '@/lib/foundation/display-date'
import {useEffect,useState} from 'react'
import {ArrowUpRight,BarChart3,ChartNoAxesCombined,Clapperboard,Image as Photo,LockKeyhole,UsersRound} from 'lucide-react'
import {sharingInsights} from '@/app/instagram/actions'
import {dimensions,populations,rankOptions,type Dimension,type Population,type PrivateSummary,type RankKey} from '@/lib/instagram/private-summary'
import {InsightDialog} from './insight-dialog'
import './visual-insights.css'

const fmt=(n?:number|null)=>n==null?'—':n.toLocaleString('en-IN',{maximumFractionDigits:2})
const date=(s:string)=>displayDate(s,'UTC')
const tones=['violet','blue','mint']
type Segment=NonNullable<PrivateSummary['audience']>[number]['groups'][number]

function Segments({group,all=false}:{group:Segment;all?:boolean}){
 const [pick,choose]=useState(-1)
 const rows=all||group.dimension==='age'?group.rows:group.rows.slice(0,4)
 return <div className="vi-segments">
  {rows.map(({count,label,share},i)=><button key={label} className="vi-control" type="button" aria-pressed={pick===i}
   aria-label={label+' · '+fmt(count)+' accounts · '+fmt(share)+'%'} title={label+' - '+fmt(count)+' accounts'}
   onClick={()=>choose(pick===i?-1:i)}>
    <span>{!all&&group.dimension==='city'?label.split(',')[0]:label}</span><i><b style={{width:Math.min(100,share)+'%'}}/></i><strong>{fmt(share)}%</strong>
   </button>)}
  {pick>=0&&rows[pick]&&<output>{rows[pick].label} · {fmt(rows[pick].count)} accounts</output>}
  {!rows.length&&<p>No breakdown available</p>}
 </div>
}
function Audience({items}:{items:NonNullable<PrivateSummary['audience']>}){
 const [population,set]=useState<Population>('followers'),[selected,open]=useState<Segment>()
 const [place,location]=useState<Dimension>('city')
 const groups=items.find(g=>g.population===population)!.groups
 return <section className="panel vi-audience">
  <header><h2><UsersRound/>Audience</h2>
   <select aria-label="Explore audience" value={population} onChange={e=>set(e.target.value as Population)}>
   {Object.entries(populations).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></header>
  <p>{population==='followers'?'Last 30 days':'This month'} · Share of reported accounts</p>
  <div className="vi-demographics">{['age','gender',place].map((d,index)=>{
   const group=groups.find(g=>g.dimension===d)!
   return <div key={population+d} data-tone={tones[index]}>
    <div className="vi-heading"><button type="button" className="vi-control" onClick={()=>open(group)}>{dimensions[d as Dimension]} <ArrowUpRight size={14}/></button>
     {index===2&&<button type="button" className="vi-control" onClick={()=>location(place==='city'?'country':'city')}>{place==='city'?'Countries':'Cities'}</button>}</div>
    <Segments group={group}/>
   </div>
  })}</div>
  {selected&&<InsightDialog title={populations[population]+' · '+dimensions[selected.dimension as Dimension]} close={()=>open(undefined)}>
   <p>Share of returned categories{selected.day?' · '+date(selected.day)+' UTC':''}</p><Segments group={selected} all/>
  </InsightDialog>}
 </section>
}
function Rankings({items}:{items:NonNullable<PrivateSummary['content']>}){
 const [metric,set]=useState<RankKey>('views')
 const [post,open]=useState<(typeof items)[number]['rows'][number]>()
 const rows=items.find(r=>r.metric===metric)!.rows
 return <section className="panel vi-ranking">
  <header><h2><Clapperboard/>Top posts</h2><select aria-label="Rank top posts by" value={metric} onChange={e=>set(e.target.value as RankKey)}>
   {Object.entries(rankOptions).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></header>
  <p>Lifetime results · Owned posts from 60 days</p>
  {rows.map((row,i)=>{
   const Icon=row.format==='Reel'?Clapperboard:Photo
   return <button type="button" className="vi-post" key={i} onClick={()=>open(row)}>
    <span>{i+1}</span><i><Icon size={19}/></i>
    <span><strong>{row.title||row.format+' · '+date(row.date)}</strong><small>{fmt(row.metrics[metric])} {rankOptions[metric].toLowerCase()} · {date(row.date)}</small>{row.engagement!=null&&<small>{fmt(row.engagement)}% of post reach</small>}</span>
    <ArrowUpRight size={15}/>
   </button>
  })}
  {!rows.length&&<p>No eligible posts with this measurement.</p>}
  {post&&<InsightDialog title={post.format+' · '+date(post.date)} close={()=>open(undefined)}>
   <p>{post.title}</p>
   {post.engagement!=null&&<p>Post engagement rate · {fmt(post.engagement)}% ({fmt(post.metrics.total_interactions)} lifetime interactions ÷ {fmt(post.metrics.reach)} accounts reached). Paid activity may be included.</p>}<dl className="vi-facts">{Object.entries(rankOptions).map(([k,label])=><div key={k}><dt>{label}</dt><dd>{fmt(post.metrics[k])}</dd></div>)}</dl>
  </InsightDialog>}
 </section>
}
function Performance({items}:{items:NonNullable<PrivateSummary['performance']>}){
 const [days,set]=useState(30),[metric,select]=useState(0),[index,inspect]=useState<number>()
 const {metrics,current,prior}=items.find(w=>w.period===days)!
 const row=metrics[metric],unit=row.key==='intensity'?'%':''
 const point=index==null?null:row.points[index]
 const max=Math.max(1,...row.points.map(p=>p.value??0))
 return <section className="panel vi-performance">
  <header><h2><ChartNoAxesCombined/>Performance</h2><select aria-label="Performance range" value={days} onChange={e=>{set(+e.target.value);inspect(undefined)}}>
   {items.map(w=><option key={w.period} value={w.period}>{w.period} days</option>)}</select></header>
  <p>{current} IST · Totals may include paid activity.</p>
  {row.key==='intensity'&&row.value!=null&&<p>Account engagement rate · {fmt(metrics.find(m=>m.key==='total_interactions')?.value??null)} interactions ÷ {fmt(metrics.find(m=>m.key==='reach')?.value??null)} accounts reached over {days} days, as a percentage. Each post has its own reach.</p>}
  <select className="vi-metric" aria-label="Performance metric" value={metric} onChange={e=>{select(+e.target.value);inspect(undefined)}}>
   {metrics.map((m,i)=><option key={m.key} value={i}>{m.label}</option>)}</select>
  <div className="vi-hero"><strong>{row.value==null?'—':fmt(row.value)+unit}</strong>
  {row.delta!=null&&<span data-positive={row.delta>=0} title={'Compared with '+prior}>{row.delta>0?'+':''}{fmt(row.delta)}{unit?' pp':'%'}</span>}</div>
  <div className="vi-spark" aria-label={row.label+' by day'} onMouseLeave={()=>inspect(undefined)}>
   {row.points.map((p,i)=><button type="button" className="vi-control" key={p.date} onFocus={()=>inspect(i)} onPointerEnter={()=>inspect(i)} onClick={()=>inspect(i)}
    tabIndex={i===(index??0)?0:-1} onKeyDown={e=>{
     const step=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0
     if(step){e.preventDefault();e.currentTarget.parentElement?.querySelectorAll('button')[i+step]?.focus()}
    }} aria-label={date(p.date)+' · '+(p.value==null?'Unavailable':fmt(p.value)+unit)} aria-pressed={index===i}>
    <i data-gap={p.value==null} style={{height:p.value==null?'2px':Math.max(1,p.value*100/max)+'%'}}/></button>)}
  </div>
  <output>{point?date(point.date)+' · '+(point.value==null?'Unavailable':fmt(point.value)+unit):row.delta!=null?'Compared with '+prior:'Previous period unavailable'}</output>
 </section>
}
export function PrivateVisuals({workspace}:{workspace:string}){
 const [snapshot,show]=useState<PrivateSummary|null>(),[failed,fail]=useState(false),[revision,reload]=useState(0)
 useEffect(()=>{
  let live=true,seq=0,pending=false
  const load=async()=>{
   if(!live||pending||document.visibilityState==='hidden')return
   pending=true
   const id=++seq
   const result=await sharingInsights(workspace).catch(()=>null)
   pending=false
   if(!live||id!==seq||document.hidden)return
   fail(!result?.ok)
   const next=result?.ok?result.value:null
   show(old=>old&&next&&JSON.stringify(old)===JSON.stringify(next)?old:next)
  }
  // Let the consent form request run before this heavier secondary read.
  queueMicrotask(()=>{if(live)void load()})
  const timer=setInterval(load,120000)
  document.addEventListener('visibilitychange',load)
  return ()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',load)}
 },[workspace,revision])
 if(!snapshot||(!snapshot.audience&&!snapshot.content&&!snapshot.performance))return <section className="panel vi-empty"><BarChart3/><h2>Private insights</h2>
  <p role="status">{failed?'Insights could not load.':snapshot?'No private insight categories available.':snapshot===undefined?'Loading insights…':'Connect an eligible Instagram account in Settings to see your private insights.'}</p>
  {failed&&<button className="small-button" onClick={()=>reload(n=>n+1)}>Try again</button>}
 </section>
 return <div className="vi-visuals">
  <div className="vi-owner"><span><LockKeyhole size={14}/>Private analytics · This panel is visible only to you</span>{snapshot.updated&&<time dateTime={snapshot.updated}>Updated {date(snapshot.updated)}</time>}</div>
  {snapshot.audience&&<Audience items={snapshot.audience}/>}
  <div className="vi-pair">{snapshot.content&&<Rankings items={snapshot.content}/>}{snapshot.performance&&<Performance items={snapshot.performance}/>}</div>
 </div>
}
