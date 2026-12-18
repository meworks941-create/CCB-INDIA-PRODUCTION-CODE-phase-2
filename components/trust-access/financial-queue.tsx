'use client'
import {useState,useEffect,useCallback} from 'react'
import {adminDecision,adminQueue,exportCollections} from '@/app/finance/actions'
import type {Queue,Line} from '@/lib/finance/model'
import {date,money} from '../ccb/authenticated-finance'
import {sections} from './financial-management'
import styles from './financial-management.module.css'

function actions(index:number,line:Line,can:(s:string)=>boolean){
 if(index===3){
  if(line.state==='requested'&&can('refund.propose'))return ['propose']
  if(line.state==='proposed'&&can('refund.approve'))return ['approve','reject']
  if(line.state==='reserved'&&can('refund.execute'))return ['execute']
 }
 if(index===5&&line.state!=='resolved'&&can('reconcile'))return ['review','request-evidence','resolve']
 if(index===6&&line.state==='open'&&can('reconcile'))return ['review-dispute']
 return []
}
export function FinancialQueue({initial}:{initial:Queue}){
 const [queue,set]=useState<Queue|null>(initial),[index,view]=useState(0),[filter,search]=useState('')
 const [message,notify]=useState(''),[busy,lock]=useState(false)
 const reload=useCallback(async()=>{
  try{const result=await adminQueue();set(result.ok?result.value:null)}catch{set(null)}
 },[])
 useEffect(()=>{
  const id=setInterval(reload,60000)
  window.addEventListener('focus',reload)
  return ()=>{clearInterval(id);window.removeEventListener('focus',reload)}
 },[reload])
 if(!queue)return <p>Financial access unavailable.</p>
 const can=(key:string)=>queue.rights.includes('finance.'+key)
 const tabs=[true,can('inspect'),can('inspect'),can('inspect')||queue.rights.some(r=>r.startsWith('finance.refund.')),can('settlements'),can('reconcile')||can('inspect'),can('reconcile')||can('inspect'),can('audit')]
 const rows=[[],queue.transactions.filter(t=>t.reason==='subscription'),queue.transactions.filter(t=>t.reason==='campaign'),queue.refunds,queue.settlements,queue.cases,queue.disputes,queue.audit][index]
 const visible=rows.filter(r=>[r.reason,r.state,r.id.slice(0,8)].join(' ').toLowerCase().includes(filter.trim().toLowerCase()))
 return <section className={styles.workspace} data-financial-admin>
  <p>Internal review · No external payments</p>
  <div className={styles.controls}>{sections.map((label,i)=>tabs[i]&&<button className="small-button" key={label} aria-pressed={index===i} onClick={()=>{view(i);search('')}}>{label}</button>)}</div>
  <p role="status">{message}</p>
  {index===0&&<>
   {can('export')&&can('inspect')&&<button className="small-button" disabled={busy} onClick={async()=>{
    lock(true)
    try{
     const result=await exportCollections()
     if(!result.ok){notify(result.message);await reload();return}
     const file=new Blob([JSON.stringify(result.value.map(({created,reason,state,amount})=>({created,kind:reason,state,paise:amount,currency:'INR'})),null,2)],{type:'application/json'})
     const link=document.createElement('a')
     link.href=URL.createObjectURL(file)
     link.download='ccb-internal-collections.json'
     link.click()
     setTimeout(()=>URL.revokeObjectURL(link.href),1000)
    }catch{notify('Export unavailable.')}finally{lock(false)}
   }}>Export latest 50 collections</button>}
   <h2 className="panel-title">Current permissions</h2>
   {queue.rights.map(k=><p key={k}>{k}</p>)}
   {queue.summary&&<p>Current UTC month · Collected {money(queue.summary.collected)} · Refunded {money(queue.summary.refunded)}</p>}
   <p>Latest records · {queue.refunds.length} refund requests · {queue.cases.length} reconciliation cases · {queue.disputes.length} disputes</p>
  </>}
  {index>0&&tabs[index]&&<>
   <div className={styles.controls}><label>Filter recent records<input className="form-control" value={filter} onChange={e=>search(e.target.value)}/></label>
    <button className="small-button" onClick={reload}>Refresh</button></div>
   {!visible.length&&<p>No matching records.</p>}
   {visible.map(r=>{
    const choices=actions(index,r,can)
    return <article className={styles.card} key={r.id}>
     <strong>{r.id.slice(0,8)} · {r.state} · {money(r.amount)}</strong>
     <p>{date(r.created)} IST · {r.reason} {r.expected&&' · Expected '+money(r.expected)}</p>
     {!!choices.length&&<form onSubmit={async e=>{
      e.preventDefault()
      if(busy)return
      const fields=new FormData(e.currentTarget)
      lock(true)
      try{
       const result=await adminDecision(String(fields.get('action')),r.id,r.revision,String(fields.get('reason')),crypto.randomUUID())
       notify(result.ok?'Decision recorded.':result.message)
      }catch{notify('Check current state before retrying.')}finally{await reload();lock(false)}
     }}>
      <div className={styles.controls}><label>Decision<select className="form-control" name="action">{choices.map(x=><option key={x}>{x}</option>)}</select></label>
       <label>Reason<select className="form-control" name="reason">{['validated','mismatch','additional-evidence','policy'].map(x=><option key={x}>{x}</option>)}</select></label></div>
      <label><input required type="checkbox"/> Reviewed the evidence for revision {r.revision}</label>
      <button disabled={busy} className="small-button">Record decision</button>
     </form>}
    </article>
   })}
  </>}
 </section>
}
