'use client'
import {useState,useEffect,useCallback} from 'react'
import {operateJob,operationStatus} from '@/app/notifications/actions'
import type {Operations} from '@/lib/notifications/canonical'
import styles from '../ccb/notifications.module.css'
const date=(v:string)=>new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})
export function OperationalJobs({initial}:{initial:Operations}){
 const [data,set]=useState<Operations|null>(initial),[status,note]=useState(''),[state,filter]=useState(''),[busy,lock]=useState(false)
 const reload=useCallback(async()=>{set(await operationStatus().catch(()=>null))},[])
 useEffect(()=>{
  const timer=setInterval(reload,30000)
  window.addEventListener('focus',reload)
  return ()=>{clearInterval(timer);window.removeEventListener('focus',reload)}
 },[reload])
 if(!data)return <p>Operational access unavailable.</p>
 return <section aria-label="Event processing" data-testid="e11-operations" style={{overflowWrap:'anywhere'}}>
  <h2 className="panel-title">Processing status</h2>
  {data.health.map(row=><p key={row.state}>{row.state} · {row.count} · Oldest due {date(row.oldest)} IST</p>)}
  {!data.health.length&&<p>No outstanding work.</p>}
  <p role="status">{status}</p>
  <div className={styles.actions}><button className="small-button" onClick={reload}>Refresh processing status</button>
   <label>Job status <select value={state} onChange={e=>filter(e.target.value)}>
    <option value="">Latest jobs</option>{['pending','scheduled','claimed','running','retry-scheduled','failed','terminal-failure','succeeded','cancelled'].map(k=><option key={k}>{k}</option>)}
   </select></label>
  </div>
  <details><summary>Retention preview</summary><p>Dry run only · Up to 100 candidates per source</p>
   {Object.entries(data.retention).filter(([key])=>!['limit','dryRun'].includes(key)).map(([key,v])=><p key={key}>{key} · {String(v)}</p>)}</details>
  <details><summary>Operator history</summary>{data.audit.map((a,i)=><p key={i}>{date(a.at)} · {a.action} · {a.reason}</p>)}</details>
  <ul className={styles.rows}>{data.jobs.filter(j=>!state||state===j.state).map(j=>{
   const replay=['failed','terminal-failure'].includes(j.state)
   const cancel=j.type==='evaluate-reminder'&&['scheduled','pending','retry-scheduled'].includes(j.state)
   return <li className={styles.row} key={j.id}>
    <strong>{j.type} · {j.state}</strong>
    <p>{j.attempts} attempts · Generation {j.generation} · Due {date(j.due)} IST</p>
    {j.lease&&<p>Lease through {date(j.lease)} IST</p>}{j.failure&&<p>{j.failure}</p>}
    {data.operate&&j.eligible&&(replay||cancel)&&<form onSubmit={async e=>{
     e.preventDefault()
     const reason=String(new FormData(e.currentTarget).get('reason'))
     lock(true)
     const ok=await operateJob(j.id,j.generation,j.state,replay?'replay':'cancel',reason,crypto.randomUUID()).catch(()=>false)
     note(ok?'Operation recorded.':'Operation denied. Check status and current authorization.')
     await reload();lock(false)
    }}><label>Justification <select name="reason" required><option value="">Choose reason</option>
     {(replay?['temporary-failure','source-corrected']:['superseded']).map(k=><option key={k}>{k}</option>)}</select></label>
     <button className="small-button" disabled={busy}>{replay?'Replay notification job':'Cancel obsolete reminder'}</button></form>}
   </li>
  })}</ul>
 </section>
}
