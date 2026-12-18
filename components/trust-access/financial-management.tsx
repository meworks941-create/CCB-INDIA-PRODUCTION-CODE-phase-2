'use client'
import {useEffect,useState} from 'react'
import {decimalAmount,toPaise} from '@/lib/billing/offers'
import {financialAdmin,subscribeFinance} from '@/lib/financial-admin/local'
import {reportingPeriod} from '@/lib/financial-admin/projection'
import type {FinancialPrincipal} from '@/lib/financial-admin/policy'
import type {CaseAction,RefundAction} from '@/lib/financial-admin/model'
import type {FinanceCase,Refund,Source,Transaction} from '@/lib/financial-admin/contracts'
import styles from './financial-management.module.css'

export const sections=['Overview','Subscription transactions','Campaign transactions','Refunds','Creator settlements','Reconciliation','Financial disputes','Financial audit'] as const
const metrics={subscriptionGross:'Gross subscription collections',campaignGross:'Gross campaign collections',commission:'Gross allocated commission',
 recognized:'Gross recognized Creator earnings',outstanding:'Outstanding obligations opened in period',pendingSettlement:'Pending settlement by last observation',
 settled:'Verified settlements',refunds:'Verified refunds',unallocated:'Gross unallocated collections',commissionAdjustments:'Commission reversals',
 creatorAdjustments:'Creator allocation adjustments',recovery:'Unresolved Creator recovery',openCases:'Open reconciliation cases'}
function money(value:number|bigint){
 return typeof value==='number'?'INR '+decimalAmount(value):'INR '+(value/BigInt(100)).toLocaleString('en-IN')+'.'+String(value%BigInt(100)).padStart(2,'0')
}
type Section=typeof sections[number]
type Detail=Awaited<ReturnType<typeof financialAdmin.inspect>>
const decisions:Record<string,readonly [RefundAction,string][]>={
 requested:[['review','Start refund review']], 'under-review':[['request-information','Request information'],['approve','Approve refund'],['reject','Reject refund']],
 information:[['resubmit','Resubmit refund'],['reject','Reject refund']], approved:[['reserve-execution','Prepare refund execution']],
 'execution-pending':[['uncertain','Record uncertain response']],submitted:[['uncertain','Record uncertain response']],processing:[['uncertain','Record uncertain response']]
}
const caseActions:Record<string,readonly [CaseAction,string][]>={
 'awaiting-review':[['review-case','Start reconciliation review']],reopened:[['review-case','Restart review']],
 'under-review':[['request-evidence','Request evidence'],['propose-action','Propose corrective action']],
 'evidence-required':[['propose-action','Propose corrective action']], 'action-proposed':[['await-resolution','Await resolution']],
 'resolution-pending':[['request-evidence','Request evidence'],['resolve','Resolve with evidence']],resolved:[['reopen','Reopen case']]
}
const day=(at:number)=>new Date(at).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})
const refundLabel=(state:string)=>state==='completed'?'Verified completed':state.replaceAll('-',' ')
const errorMessage=(error:unknown)=>error instanceof Error?error.message:'Financial operation unavailable.'
export function FinancialManagement({principal}:{principal:FinancialPrincipal}){
 const [section,setSection]=useState<Section>('Overview'),[offset,setOffset]=useState(0)
 const [from,setFrom]=useState(''),[until,setUntil]=useState(''),[query,setQuery]=useState(''),[status,setStatus]=useState('')
 const [reason,setReason]=useState(''),[amount,setAmount]=useState(''),[linked,setLinked]=useState('')
 const [detail,setDetail]=useState<Detail|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const [activeRefund,pickRefund]=useState(''),[activeCase,pickCase]=useState(''),[cursor,setCursor]=useState<number|null>(0)
 const [,refresh]=useState(0)
 useEffect(()=>subscribeFinance(()=>refresh(revision=>revision+1)),[])
 function switchSection(value:Section){setSection(value);setOffset(0);setDetail(null);pickRefund('');pickCase('');setReason('');setStatus('');setMessage('')}
 async function run(work:()=>Promise<unknown>,success='Fictional financial record updated.'){
  if(busy)return
  setBusy(true);setMessage('')
  try{await work();setMessage(success)}
  catch(error){setMessage(errorMessage(error))}
  finally{setBusy(false)}
 }
 const right=(permission:FinancialPrincipal['rights'][number])=>principal.rights.includes(permission)
 const transactionSection=section==='Subscription transactions'||section==='Campaign transactions'
 const source:Source=section==='Subscription transactions'?'subscription':'campaign'
 let content:React.ReactNode,period
 try{
  period=reportingPeriod(from,until)
  const selectedPeriod=period
  function withPage<T>(result:{rows:T[];total:number},render:(row:T)=>React.ReactNode){
   return <>{result.rows.length?result.rows.map(render):<p>No records match this view.</p>}
    {result.total>10&&<div className={styles.controls}>
     <button className="small-button" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-10))}>Previous</button>
     <button className="small-button" disabled={offset+10>=result.total} onClick={()=>setOffset(offset+10)}>Next</button>
    </div>}</>
  }
  function confirmRefund(row:Refund,action:RefundAction,label:string){
   if(!window.confirm(label+' for '+money(row.amount)+' on original payment '+row.original.payment+'?'))return
   void run(()=>financialAdmin.change(principal.id,row.id,row.revision,action,reason,crypto.randomUUID()))
  }
  function transactionRow(row:Transaction){
   return <article key={row.id} className={styles.row}>
    <div><strong>{row.description}</strong><p>{row.owner.side} · {row.owner.id} · {day(row.at)}</p></div>
    <div><strong>{money(row.amount)}</strong><p>{row.status}</p></div>
    <button className="small-button" disabled={busy} onClick={()=>void run(async()=>setDetail(await financialAdmin.inspect(principal.id,row.id)),'Transaction inspection recorded.')}>Inspect transaction</button>
   </article>
  }
  function refundRow(row:Refund){
   const canAct=(action:RefundAction)=>right(action==='reserve-execution'||action==='uncertain'?'execute':action==='resubmit'?'propose':'approve')
   return <article key={row.id} className={styles.card}><h3>{money(row.amount)} refund</h3>
    <p>{row.original.description} · Payment {row.original.payment} · {refundLabel(row.state)}</p>
    <button className="small-button" onClick={()=>{pickRefund(activeRefund===row.id?'':row.id);setReason('')}} aria-expanded={activeRefund===row.id}>Refund details</button>
    {activeRefund===row.id&&<><p>Reference {row.id} · Revision {row.revision}</p><p>{row.reason}</p>
     <label>Decision reason<input value={reason} maxLength={500} onChange={e=>setReason(e.target.value)}/></label>
     <div className={styles.controls}>
      {(decisions[row.state]??[]).filter(([action])=>canAct(action)).map(([action,label])=><button key={action} disabled={busy||reason.trim().length<3}
       onClick={()=>confirmRefund(row,action,label)}>{label}</button>)}
      {right('execute')&&row.executedBy===principal.id&&['execution-pending','submitted','processing','reconciliation'].includes(row.state)&&
       (['submitted','processing','completed','failed'] as const).map(state=><button key={state} disabled={busy} onClick={()=>{
        if(window.confirm('Record fictional provider '+state+' for '+money(row.amount)+' on '+row.original.payment+'?'))
         void run(()=>financialAdmin.simulate(principal.id,row.id,row.revision,state))
       }}>Simulate {state}</button>)}
     </div></>}
   </article>
  }
  function caseRow(row:FinanceCase){
   return <article key={row.id} className={styles.card}><h3>{row.evidence.kind.replaceAll('-',' ')}</h3>
    <p>{row.evidence.reference} · {row.state.replaceAll('-',' ')}</p>
    <p>Expected {row.evidence.expected===null?'unavailable':money(row.evidence.expected)} · Observed {row.evidence.observed===null?'unavailable':money(row.evidence.observed)}</p>
    <button className="small-button" onClick={()=>{pickCase(activeCase===row.id?'':row.id);setReason('');setLinked(row.linkedRefund??'')}} aria-expanded={activeCase===row.id}>Review case</button>
    {activeCase===row.id&&<><label>Reconciliation reason<input value={reason} maxLength={500} onChange={e=>setReason(e.target.value)}/></label>
     <label>Linked refund reference (optional)<input value={linked} onChange={e=>setLinked(e.target.value)}/></label>
     <div className={styles.controls}>{(caseActions[row.state]??[]).map(([action,label])=><button key={action} disabled={busy||reason.trim().length<3}
      onClick={()=>void run(()=>financialAdmin.changeCase(principal.id,row.id,row.revision,action,reason,linked,crypto.randomUUID()))}>{label}</button>)}</div></>}
   </article>
  }
  switch(section){
   case 'Overview':{
    const summary=financialAdmin.summary(period)
    content=<dl className={styles.summary}>{Object.entries(metrics).map(([id,label])=><div key={id}><dt>{label}</dt><dd>{id==='openCases'?String(summary[id]):money(summary[id])}</dd></div>)}</dl>
    break
   }
   case 'Subscription transactions':
   case 'Campaign transactions':
    content=<><div className={styles.controls}><label>Search transactions<input value={query} onChange={e=>{setQuery(e.target.value);setOffset(0)}}/></label>
      <label>Transaction status<select value={status} onChange={e=>{setStatus(e.target.value);setOffset(0)}}><option value="">All statuses</option>
       <option value="pending">Pending</option><option value="failed">Failed</option><option value="verified">Verified</option></select></label></div>
      {detail&&<article className={styles.card} aria-label="Financial transaction detail">
       <h3>{detail.transaction.description}</h3><p>Original payment {detail.transaction.payment} · {money(detail.transaction.amount)} · {detail.transaction.status}</p>
       <p>Payer {detail.transaction.owner.id} · Order {detail.transaction.order}</p>
       {detail.transaction.agreement&&<p>Accepted agreement {detail.transaction.agreement} · Offer revision {detail.transaction.offerVersion} · Creator {detail.transaction.creator}</p>}
       {detail.transaction.plan&&<p>{detail.transaction.plan} · Offer version {detail.transaction.offerVersion} · Mandate {detail.transaction.mandate} · {detail.transaction.checkout}</p>}
       {detail.transaction.coverage&&<p>Coverage {day(detail.transaction.coverage.start)} through {day(detail.transaction.coverage.end)}</p>}
       {source==='campaign'&&<p>Creator allocation {money(detail.transaction.creatorShare)} · Commission {money(detail.transaction.commission)} · Settled {money(detail.transaction.settled)}</p>}
       <p>Remaining refundable {money(detail.remaining)}</p>
       {detail.adjustments.map(item=><details key={item.id}><summary>Journal adjustment {money(item.amount)}</summary>
        <ul>{item.entries.map(entry=><li key={entry.account}>{entry.account} · {entry.paise<0?'Credit ':'Debit '}{money(Math.abs(entry.paise))}</li>)}</ul></details>)}
       {right('propose')&&detail.remaining>0&&<form onSubmit={event=>{
        event.preventDefault()
        void run(async()=>{
         const requested=toPaise(amount,'INR')
         if(!window.confirm('Propose a fictional refund of '+money(requested)+' for '+detail.transaction.payment+'?'))return
         await financialAdmin.propose(principal.id,detail.transaction.id,requested,reason,crypto.randomUUID())
         setDetail(await financialAdmin.inspect(principal.id,detail.transaction.id));setAmount('');setReason('')
        })
       }}><label>Refund amount (INR)<input required inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
        <label>Refund reason<input required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <button disabled={busy}>Propose refund</button></form>}
       {right('reconcile')&&<div className={styles.controls}><label>Financial dispute description<input maxLength={500} value={linked}
        onChange={e=>setLinked(e.target.value)}/></label><button disabled={busy||linked.trim().length<3} onClick={()=>void run(async()=>{
         await financialAdmin.dispute(principal.id,detail.transaction.id,linked,crypto.randomUUID());setLinked('')
        },'Reported dispute recorded for review.')}>Record financial dispute</button></div>}
       <button className="small-button" onClick={()=>{setDetail(null);setReason('');setLinked('')}}>Close detail</button></article>}
      {withPage(financialAdmin.transactions(period,source,query,status,offset),transactionRow)}</>
    break
   case 'Refunds':
    content=<><label>Refund status<select value={status} onChange={e=>{setStatus(e.target.value);setOffset(0)}}><option value="">All statuses</option>
      {['requested','under-review','information','approved','rejected','execution-pending','submitted','processing','completed','failed','reconciliation'].map(s=><option value={s} key={s}>{refundLabel(s)}</option>)}</select></label>
      {withPage(financialAdmin.refunds(period,offset,status),refundRow)}</>
    break
   case 'Creator settlements':
    content=withPage(financialAdmin.settlements(period,offset),row=><article className={styles.card} key={row.obligation}>
     <h3>{row.creator}</h3><p>{row.state} · Split {row.split??'unavailable'}</p>
     <p>Vendor {row.vendor??'unavailable'} · {row.verification} · Settlement {row.id}</p>
     <p>Expected {money(row.expected)} · Observed {money(row.observed)} · Verified settled {money(row.settled)}</p>
     <button onClick={()=>void run(()=>financialAdmin.auditSettlement(principal.id,row.id),'Settlement inspection recorded.')}>Record inspection</button></article>)
    break
   case 'Reconciliation':
   case 'Financial disputes':
    content=<><button disabled={busy} onClick={()=>void run(async()=>{
      const result=await financialAdmin.reconcile(principal.id,selectedPeriod,cursor??0)
      setCursor(result.next)
     },'Reconciliation batch checked.')}>{cursor===null?'Check sources again':cursor>0?'Continue reconciliation':'Check financial sources'}</button>
     {withPage(financialAdmin.cases(period,offset,section==='Financial disputes'),caseRow)}</>
    break
   case 'Financial audit':
    content=withPage(financialAdmin.audit(period,offset),row=><article className={styles.row} key={row.id}>
      <div><strong>{row.action}</strong><p>{row.actor} · {day(row.at)} · {row.result}</p><p>{row.target}</p></div>
      {row.reason&&<p>{row.reason}</p>}</article>)
    break
  }
 }catch(error){content=<p role="alert">{errorMessage(error)}</p>}
 return <section aria-label="Financial Management" data-testid="e10-finance" className={styles.workspace}>
  <h2>Financial Management</h2><p>Fictional financial administration · {principal.id}</p>
  <nav aria-label="Financial Management sections" className={styles.controls}>
   {sections.filter(label=>label!=='Financial audit'||right('audit')).map(label=><button type="button" aria-pressed={section===label}
    key={label} onClick={()=>switchSection(label)}>{label}</button>)}
  </nav>
  <div className={styles.controls}>
   <label>Start date<input type="date" value={from} onChange={e=>{setFrom(e.target.value);setOffset(0);setCursor(0)}}/></label>
   <label>End date<input type="date" value={until} onChange={e=>{setUntil(e.target.value);setOffset(0);setCursor(0)}}/></label>
   {right('export')&&period&&<button disabled={busy} onClick={()=>void run(async()=>{
    const csv=await financialAdmin.export(principal.id,period!),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
    const anchor=document.createElement('a');anchor.href=url;anchor.download='ccb-fictional-finance.csv';anchor.click()
    window.setTimeout(()=>URL.revokeObjectURL(url),1000)
   },'Financial export recorded.')}>Export period CSV</button>}
  </div>
  <p role="status">{message}</p><h3>{section}</h3>{content}
 </section>
}
