'use client'
import {Fragment} from 'react'
import {useEffect,useState,type ReactNode} from 'react'
import {ArrowRight,ArrowUpRight,BookmarkPlus,CalendarPlus,ChartNoAxesColumn,ChevronLeft,ChevronRight,Clock3,Globe2,History,Info,Search,TrendingUp} from 'lucide-react'
import {trendExplorer} from '@/app/instagram/trends'
import {categories,markets,type Market,type Category} from '@/lib/trends/topics'
import type {Picked,Change} from '@/lib/trends/rank'
import type {Query,Result,View} from '@/lib/trends/query'
import {attribution} from '@/lib/trends/draft'
import type {Seed} from './studio-draft-editor'
import {InsightDialog} from './insight-dialog'
import {displayDate} from '@/lib/foundation/display-date'
import {kolkataToday} from './insight-kit'
import './trend-explorer.css'

type Props={workspace:string;page:string;updated?:string|null;navigate:(page:string)=>void;compose?:(seed:Seed)=>void}
const labels={image:'Single image',reel:'Reel',carousel:'Carousel',video:'Video'}
const when=(iso:string)=>displayDate(iso,'Asia/Kolkata',true)
const traffic=(v:string|null)=>v===null?'Unavailable':BigInt(v.slice(0,-1)).toLocaleString('en-IN')+'+'
const events={enter:'Listed',leave:'Absent',traffic:'Bucket changed'}
const basis=(t:Picked)=>t.basis==='phrase'?t.count+' matching '+(t.count===1?'post':'posts'):t.basis==='profile'?'Profile match':t.basis==='category'?t.count+' in category':'Regional'
// A short-lived, tab-local navigation handoff. The server still checks its market list.
let transfer:{workspace:string;geo:Market;until:number}|undefined
const first:Query={view:'top',text:'',category:null,presence:'current'}
function useResults(props:Props,query:Query,active=true){
 const {workspace,page,updated}=props
 const [state,set]=useState<{id:string;result:Result}|null>(null)
 const [refresh,retry]=useState(0)
 const id=JSON.stringify([query,page,workspace,updated,refresh])
 useEffect(()=>{
  if(!active)return
  let closed=false,request=0,pending=false,queued=false,failures=0,timer:ReturnType<typeof setTimeout>
  const load=async()=>{
   if(closed||document.hidden)return
   if(pending){queued=true;return}
   pending=true
   const seq=++request
   const result=await trendExplorer(workspace,page,query).catch(()=>({status:'error' as const}))
   pending=false
   if(closed||document.hidden)return
   if(queued){queued=false;void load();return}
   if(seq!==request)return
   set(old=>old?.id===id&&JSON.stringify(old.result)===JSON.stringify(result)?old:{id,result})
   failures=result.status==='error'?failures+1:0
   if(result.status==='ok'||result.status==='error')timer=setTimeout(load,failures===1?5000:failures?Math.min(300000,60000*2**(failures-2)):120000)
  }
  const reset=()=>{
   ++request;clearTimeout(timer);queued=false;set(null)
   if(!document.hidden)timer=setTimeout(load,30)
  }
  const online=()=>{if(!document.hidden&&!pending){clearTimeout(timer);timer=setTimeout(load,180)}}
  const invalidate=(event:Event)=>{if((event as CustomEvent).detail===workspace)reset()}
  timer=setTimeout(load,query.text?280:0)
  document.addEventListener('visibilitychange',reset)
  window.addEventListener('online',online)
  window.addEventListener('ccb:permissions-changed',invalidate)
  return ()=>{closed=true;clearTimeout(timer);document.removeEventListener('visibilitychange',reset);window.removeEventListener('online',online);window.removeEventListener('ccb:permissions-changed',invalidate)}
 },[id,active])
 return {result:active&&state?.id===id?state.result:null,retry:()=>retry(n=>n+1)}
}

function Notice({children}:{children:ReactNode}){return <div className="te-done" role="status">{children}</div>}
function Timeline({props,geo,id}:{props:Props;geo:Market;id:string}){
 const [pages,setPages]=useState<string[]>([])
 const {result,retry}=useResults(props,{...first,geo,view:'history',topicId:id,cursor:pages.at(-1)})
 const [pick,select]=useState<number|null>(null)
 if(!result)return <Notice>Loading retained changes…</Notice>
 if(result.status!=='ok')return <Notice>History unavailable <button className="text-action" onClick={retry}>Retry</button></Notice>
 const {changes,total,next,reset}=result.view
 if(!changes.length)return <p>No changes retained for this topic.</p>
 const change=(index:number)=>{select(index)}
 const detail=(v:Change)=>events[v.event]+(v.event==='leave'?' from feed':' · '+traffic(v.traffic))
 const point=changes[Math.min(pick??changes.length-1,changes.length-1)]
 const max=Math.max(1,...changes.map(c=>Number(c.traffic?.slice(0,-1)??0)))
 return <div className="te-history">
  <strong><History size={15}/>Retained changes · {total}</strong>
  {changes.length>1&&<div className="te-events" aria-label="Changes in observation order">
   {changes.map((v,i)=><button key={i} className="te-point" aria-label={when(v.at)+' '+detail(v)} aria-pressed={v===point}
    onClick={()=>change(i)} onFocus={()=>change(i)} onMouseEnter={()=>change(i)}>
    {v.traffic?<i style={{height:Math.max(1,Number(v.traffic.slice(0,-1))*100/max)+'%'}}/>:<b>{v.event==='leave'?'×':'?'}</b>}
   </button>)}
  </div>}
  <output>{when(point.at)} · {detail(point)}</output>
  <small>{changes.length>1?'Each mark is a recorded change. Spacing does not represent elapsed time.':'One retained event. A comparison needs more observations.'}</small>
  {changes.length>1&&<details><summary>View dated changes</summary>
   <table><caption className="sr-only">Google Search observations</caption><tbody>{changes.map((c,i)=><tr key={i}><th>{when(c.at)}</th><td>{detail(c)}</td></tr>)}</tbody></table>
  </details>}
  <Pager stack={pages} next={next} reset={reset} move={p=>{select(null);setPages(p)}}/>
 </div>
}
function Pager({stack,next,move,reset}:{stack:string[];next?:string;move:(c:string[])=>void;reset:boolean}){
 if(!stack.length&&!next)return null
 const cursors=reset?[]:stack
 return <div className="te-pager">
  <button className="small-button" disabled={!cursors.length} onClick={()=>move(cursors.slice(0,-1))}><ChevronLeft size={15}/>Back</button>
  <small>{reset?'Updated · ':''}Page {cursors.length+1}</small>
  <button className="small-button" disabled={!next} onClick={()=>next&&move([...cursors,next])}>Next<ChevronRight size={15}/></button>
 </div>
}
function Comparison({topic,objective}:{topic:Picked;objective:boolean}){
 const [open,show]=useState(false)
 const format=topic.format
 return <div className="te-compare">
  <button className="te-more" aria-expanded={open} onClick={()=>show(!open)}><ChartNoAxesColumn size={17}/>
   {format?.preferred?'Try a '+labels[format.preferred].toLowerCase():'Compare Instagram formats'}<ChevronRight size={15}/></button>
  {format&&<small>Instagram · Median {format.objective} · around day 7 · {format.basis==='account'?'account-wide':format.basis==='phrase'?'matching posts':'same category'}</small>}
  {open&&(format?<><table className="te-comparison">
   <caption className="sr-only">Median Instagram {format.objective} by format</caption>
   <thead><tr><th>Format</th><th>Posts</th><th>Median</th></tr></thead>
   <tbody>{format.groups.map(f=><tr key={f.format}><th>{labels[f.format]}</th><td>{f.count}</td><td>{f.median.toLocaleString('en-IN')}<span><i style={{width:100*f.median/(format.groups[0].median||1)+'%'}}/></span></td></tr>)}</tbody></table>
   {!format.preferred&&<p>No single format leads.</p>}
   <small>Measured 6–8 days after posting. Bars start at zero. Paid promotion status unknown.</small></>:<p>{objective?'Insufficient comparable posts. Two formats need five posts each at 6–8 days.':'Select an objective in your weekly content target when connected.'}</p>)}
 </div>
}

function Detail({props,topic,view,calendar,objective,close}:{props:Props;topic:Picked;view:View;calendar:boolean;objective:boolean;close:()=>void}){
 const [open,show]=useState(false),[selected,select]=useState('')
 const current=view.state==='fresh'&&!topic.left
 const links=topic.sources.filter(s=>{try{const u=new URL(s.url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&!u.port}catch{return false}})
 const use=(plan:boolean)=>{
  const link=links.find(l=>l.url===selected)?.url??attribution(view.geo)
  const title=topic.title.slice(0,140).replace(/[\uD800-\uDBFF]$/, '').trim()
  close()
  props.compose?.({title,format:topic.format?.preferred??'',day:plan?kolkataToday():'',link})
 }
 return <div className="te-detail">
  <div className="te-line"><span className="te-tag">{categories[topic.category]}</span><small>{topic.left?'Absent from feed':current?basis(topic):'Last known'}</small></div>
  <h3>{topic.title}</h3>
  <div className="te-stats"><div><small>Approx. searches</small><strong>{traffic(topic.traffic)}</strong></div><div><small>{topic.left?'Observed absence':'Published'}</small><strong>{topic.left?when(topic.left):topic.published?when(topic.published):'Unavailable'}</strong></div></div>
  <button className="te-more" aria-expanded={open} onClick={()=>show(!open)}><History size={16}/>Search history<ChevronRight size={15}/></button>
  {open&&<Timeline props={props} geo={view.geo} id={topic.id}/>}
  {current&&<Comparison topic={topic} objective={objective}/>}
  {links.length>0&&<div className="te-news"><strong>Related coverage</strong>
   {links.map(l=><a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer nofollow"><span>{l.publisher}<small>{new URL(l.url).hostname}</small></span><ArrowUpRight size={15}/></a>)}
   <label>Draft reference<select aria-label="Draft reference" value={selected} onChange={e=>select(e.target.value)}>
    <option value="">Google Trends · {markets[view.geo]}</option>{links.map(l=><option key={l.url} value={l.url}>{l.publisher} · {new URL(l.url).hostname}</option>)}
   </select></label></div>}
  <div className="te-actions">
   <button className="small-button primary te-save" onClick={()=>use(false)}><BookmarkPlus size={15}/>Use in Studio</button>
   {calendar&&<button className="small-button te-plan" onClick={()=>use(true)}><CalendarPlus size={15}/>Plan date</button>}
  </div>
 </div>
}

export function TrendExplorer(props:Props){
 return <Explorer key={props.workspace+props.page} {...props}/>
}
function Explorer(props:Props){
 const [q,query]=useState<Query>(()=>props.page==='Content Studio'&&transfer?.workspace===props.workspace&&transfer.until>Date.now()?{...first,geo:transfer.geo}:first),[stack,move]=useState<string[]>([]),[pick,choose]=useState(''),[dialog,open]=useState<'help'|'detail'|null>(null)
 const {result,retry}=useResults(props,{...q,cursor:stack.at(-1)})
 const view=result?.status==='ok'?result.view:null
 useEffect(()=>{if(props.page==='Content Studio')transfer=undefined},[props.page])
 const [options,remember]=useState<Market[]>([])
 const [initial,defaultMarket]=useState<Market>()
 useEffect(()=>{if(result?.status==='ok'){remember(result.regions);defaultMarket(result.view.geo)}},[result])
 const geo=q.geo??view?.geo??initial
 const compact=!props.compose
 const topics=view?.items??[]
 const matches=topics.filter(t=>t.basis!=='regional')
 // Regional searches stay available in Current and explicit searches.
 const rows=q.view==='top'&&!q.text&&!q.category&&matches.length?matches:topics
 const selected=rows.find(t=>t.id===pick)??rows[0]
 const top=q.view==='top',fresh=view?.state==='fresh',personal=rows.some(t=>t.basis!=='regional')
 const peak=Math.max(...rows.map(t=>Number(t.traffic?.slice(0,-1)??0)),0)
 const update=(patch:Partial<Query>)=>{query({...q,geo,...patch});move([]);choose('');open(null)}
 const name=top&&personal?'Top picks':geo?'Google Search in '+markets[geo]:'Google Search'
 if(result?.status==='disabled')return compact?null:<section className="panel te-paused"><TrendingUp size={18}/><strong>Trend Explorer</strong><span>Google Search trends are paused.</span></section>
 const headline=compact?(personal?'Matches from your profile or posts':name):'Trend Explorer'
 const source=geo&&<small className="te-source"><a href={attribution(geo)} rel="noopener noreferrer" target="_blank">Google Trends · Google Search <ArrowUpRight size={12}/></a>
  {' · '+markets[geo]}{view?.asOf&&' · Checked '+when(view.asOf)}</small>
 const selector=geo&&options.length>0&&<label className="te-country"><Globe2 size={16}/><select aria-label="Trend market" disabled={options.length===1} value={geo} onChange={e=>update({geo:e.target.value as Market})}>
  {options.map(id=><option key={id} value={id}>{markets[id]}</option>)}</select></label>
 const message=!result?<Notice>Checking search trends…</Notice>:result.status==='error'?<Notice>Unable to load trends <button className="text-action" onClick={retry}>Retry</button></Notice>:
 result.status==='unavailable'?<Notice>Market unavailable <button className="text-action" onClick={()=>update({geo:undefined})}>Use default</button></Notice>:
 result.status==='denied'?<Notice>Trend Explorer access unavailable.</Notice>:
 !view||view.state==='unavailable'?<Notice>No regional feed available.</Notice>:
 compact&&fresh&&!rows.length?<Notice>No current topics in this market.</Notice>:
 !fresh?<Notice>Last known searches · {view.asOf&&when(view.asOf)}. Picks are paused until the next update.</Notice>:null
 if(compact)return <section className="panel te-shell te-mini">
  <div className="te-line"><h2><TrendingUp size={20}/>{headline}</h2>{selector}
   <button className="text-action" onClick={()=>{if(geo)transfer={geo,workspace:props.workspace,until:Date.now()+30000};props.navigate('Content Studio')}}>Explore trends <ArrowRight size={15}/></button></div>
  {message??<div className="te-picks">{rows.map((t,i)=><div key={t.id}><b>{i+1}</b><span>{t.title}
   <small>{basis(t)} · Approx. searches {traffic(t.traffic)}</small></span></div>)}</div>}
  {source}
 </section>
 const detail=selected&&view&&result?.status==='ok'&&<Detail key={selected.id} topic={selected} props={props} view={view} calendar={result.calendar} objective={result.objective} close={()=>open(null)}/>
 return <section className="panel te-shell" aria-label="Trend Explorer">
  <div className="te-line"><div><h2><TrendingUp size={22}/>{headline}<button className="te-help" aria-label="About these trends" onClick={()=>open('help')}><Info size={16}/></button></h2>{source}</div>{selector}</div>
  <div className="te-tools">
   <div className="te-modes">{(['top','library','retained'] as const).map((mode,i)=><button key={mode} className="te-tab" aria-pressed={mode==='top'?top:!top&&q.presence===(i===2?'retained':'current')}
    onClick={()=>update({view:i?'library':'top',presence:i===2?'retained':'current'})}>{['Top 5','Current','Retained'][i]}</button>)}</div>
   <label className="te-search"><Search size={16}/><input type="search" placeholder="Search titles" aria-label="Search titles" value={q.text}
    onChange={e=>update({text:Array.from(e.target.value).slice(0,100).join('')})}/></label>
   <select className="te-filter" aria-label="Trend category" value={q.category??''} onChange={e=>update({category:e.target.value as Category||null})}>
    <option value="">All categories</option>
    {Object.entries(categories).map(([id,label])=><option key={id} value={id}>{label}</option>)}
   </select>
  </div>
  {message}
  {fresh&&top&&!personal&&rows.length>0&&!q.text&&!q.category&&<p className="te-label">No category or post matches today. Showing regional searches only.</p>}
  {view&&view.state!=='unavailable'&&(!selected?fresh||!top?<Notice>No matching topics {geo&&q.text.trim()&&<a className="text-action" href={"https://trends.google.com/trends/explore?geo="+geo+"&q="+encodeURIComponent(q.text.trim())} target="_blank" rel="noopener noreferrer">Open Google Trends Explore <ArrowUpRight size={14}/></a>} <button className="text-action" onClick={()=>update({text:'',category:null})}>Reset filters</button></Notice>:null:
   <div className="te-grid">
    <div>
     <div className="te-label"><span>{top?name:view.total+(view.total===1?' topic':' topics')}</span><span>Approx. searches</span></div>
     {rows.map((t,i)=><Fragment key={t.id}>
      {fresh&&(i===0||(t.basis==='regional')!==(rows[i-1].basis==='regional'))&&<h3 className="te-label">{t.basis==='regional'?'Regional Google Trends':'Matches from your profile or posts'}</h3>}
      <button key={t.id} className="te-row" data-category={t.category} aria-pressed={t===selected} onClick={e=>{
      choose(t.id)
      if(!e.currentTarget.closest('.te-grid')?.querySelector<HTMLElement>('.te-side')?.offsetWidth)open('detail')
     }}><b>{String(i+1+(view.reset?0:stack.length*20)).padStart(2,'0')}</b><span className="te-name">{t.title}<small>{categories[t.category]} · {t.left?'Absent':!fresh?'Last known':basis(t)}</small></span>
      <span className="te-volume">{t.traffic?traffic(t.traffic):'—'}{!!peak&&t.traffic!==null&&<span><i style={{width:(100*Number(t.traffic.slice(0,-1))/peak)+'%'}}/></span>}</span><ChevronRight size={15}/></button></Fragment>)}
     {!top&&<Pager stack={stack} reset={view.reset} next={view.next} move={s=>{choose('');move(s)}}/>}
    </div>
    <div className="te-side" aria-live="polite">{detail}</div>
   </div>)}
  {dialog==='detail'&&detail&&<InsightDialog title="Topic details" close={()=>open(null)}>{detail}</InsightDialog>}
  {dialog==='help'&&<InsightDialog title="Reading trends" close={()=>open(null)}>
   <div className="te-info"><strong><Clock3 size={16}/> Regional Google Search activity</strong>
    <p>A plus sign shows an approximate lower bound. Bars compare those bounds on this page. A dash means no figure was provided.</p>
    <p>CCB prioritizes matches in your posts, then your profile and content categories. If there are no matches, the shortlist shows regional searches only. Current includes all matching regional results. Categories are assigned by CCB.</p>
    <p>Retained topics include earlier appearances. An absence only means a topic left the feed. Instagram comparisons use your own eligible posts.</p></div>
  </InsightDialog>}
 </section>
}
