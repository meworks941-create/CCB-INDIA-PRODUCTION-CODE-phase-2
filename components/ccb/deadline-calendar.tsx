'use client'
import {useEffect,useState} from 'react'
import {contractHistory} from '@/app/professional/history'
import {workspaceHref} from '@/lib/foundation/workspace-navigation'
import {displayDate} from '@/lib/foundation/display-date'

type Page=NonNullable<Awaited<ReturnType<typeof contractHistory>>>
function useAgreements(workspace:string,page:'Overview'|'Content Calendar'){
 const [data,set]=useState<Page|null>(),[revision,bump]=useState(0),[offset,move]=useState(0)
 useEffect(()=>{
  let live=true
  set(undefined)
  const timer=setTimeout(()=>{live=false;set(null)},25000)
  contractHistory(workspace,page,'','','','',offset).then(value=>{if(live)set(value)}).catch(()=>{if(live)set(null)}).finally(()=>clearTimeout(timer))
  return ()=>{live=false;clearTimeout(timer)}
 },[workspace,page,revision,offset])
 const retry=()=>bump(n=>n+1)
 const status=data===undefined?<p role="status">Loading agreements…</p>:data===null?
  <p role="status">Agreement history unavailable. <button className="text-action" onClick={retry}>Retry</button></p>:null
 const pages=<div className="campaign-card-actions">
  {offset>0&&<button className="small-button" onClick={()=>move(offset-10)}>Previous agreements</button>}
  {data?.more&&<button className="small-button" onClick={()=>move(offset+10)}>More agreements</button>}
 </div>
 return {data,status,pages}
}

export function OverviewHistory({workspace,go}:{workspace:string;go:(page:string)=>void}){
 const {data,status,pages}=useAgreements(workspace,'Overview')
 if(!data)return status
 return <>{!data.rows.length?<p>No accepted agreements yet.</p>:<ol className="b01-activity-list">
 {data.rows.map(r=><li key={r.id}><span><strong>{r.campaign} · {r.partner}</strong>
  <small>{r.lifecycle} · {r.progress.completed} of {r.progress.total} fulfilled</small></span>
  <time dateTime={r.acceptedAt}>{displayDate(r.acceptedAt)}</time></li>)}</ol>}
 {pages}<button type="button" className="text-action" onClick={()=>go('Collaborations')}>Open collaborations</button></>
}

export function DeadlineCalendar({workspace}:{workspace:string}){
 const {data,status,pages}=useAgreements(workspace,'Content Calendar')
 const [month,select]=useState(()=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',timeZone:'Asia/Kolkata'}).format(new Date()))
 const entries=data?.rows.flatMap(r=>r.units.flatMap(u=>u.dueDate&&u.state!=='cancelled'?[{r,u,day:u.dueDate}]:[]))
  .sort((a,b)=>a.day.localeCompare(b.day))??[]
 const visible=entries.filter(item=>item.day.startsWith(month+'-'))
 function step(delta:number){
  const date=new Date(month+'-01T00:00:00Z')
  date.setUTCMonth(date.getUTCMonth()+delta)
  select(date.toISOString().slice(0,7))
 }
 return <section className="panel panel-spaced"><h2 className="panel-title">Deliverable deadlines</h2>
  <div className="campaign-card-actions">
   <button type="button" className="small-button" onClick={()=>step(-1)}>Previous month</button>
   <input aria-label="Calendar month" type="month" value={month} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value))select(e.target.value)}}/>
   <button type="button" className="small-button" onClick={()=>step(1)}>Next month</button>
  </div>
  {status}
  {data&&!visible.length&&<p>No dated deliverables this month in these agreements.</p>}
  {visible.map(({day,r,u})=><article key={r.id+u.id} className="vi-finding">
   <time dateTime={day}>{displayDate(day)}</time>
   <h3><a href={workspaceHref(workspace,'Campaign Analytics')+'&campaign='+encodeURIComponent(r.campaignId)}>{r.campaign} · {u.title}</a></h3>
   <p>{r.partner} · {u.state}</p>
  </article>)}
  {data&&<p>Deadlines use each agreement’s calendar date. {entries.length} dated items on this page.</p>}
  {pages}
 </section>
}
