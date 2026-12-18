'use client'
import {useEffect,useRef,useState} from 'react'
import {monthRange} from '@/lib/foundation/professional'
import {financeCommand,statement,historyPage} from '@/app/finance/actions'
import type {Request,Statement,Obligation} from '@/lib/finance/model'
import {engine,toScope} from '@/lib/finance/access'
import {plans} from '@/lib/entitlements/catalog'
import {PlanFeatures} from './subscription'
import {formatCampaignMoney} from './campaign-payments'
import styles from './campaign-payments.module.css'
import layout from '../trust-access/financial-management.module.css'

export const money=(n?:string|null)=>n==null?'—':(BigInt(n)<0?'-'+formatCampaignMoney(-BigInt(n)):formatCampaignMoney(BigInt(n)))
export const date=(s:string)=>new Date(s).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})
function History({workspace,view}:{workspace:string;view:string}){
 const [query,search]=useState(''),[status,select]=useState(''),[oldest,sort]=useState(false),[page,move]=useState(0)
 const [[from,to],range]=useState(['',''])
 const [data,set]=useState<{rows:Statement['history'];statuses:string[]}>(),[error,fail]=useState(false),[attempt,retry]=useState(0),[loading,wait]=useState(true)
 useEffect(()=>{
  let live=true
  wait(true);fail(false);set(previous=>previous?{...previous,rows:[]}:undefined)
  const timer=setTimeout(async()=>{
   const result=await historyPage(workspace,view,query,status,from,to,oldest,page*10).catch(()=>null)
   if(live){wait(false);if(result?.ok)set(result.value);else fail(true)}
  },200)
  return ()=>{live=false;clearTimeout(timer)}
 },[workspace,view,query,status,from,to,oldest,page,attempt])
 const filtered=data?.rows??[],offset=page*10
 if(!data&&!error)return <p role="status">Loading history…</p>
 if(!error&&data&&!data.statuses.length&&!query&&!from&&!to&&!status)return <p>No recent entries.</p>
 return <>
 <p className="panel-description">Dates in IST. Totals include all periods.</p>
 {error&&<p role="alert">History unavailable. Check the dates. <button className="small-button" onClick={()=>retry(x=>x+1)}>Retry</button></p>}
 <div className="toolkit-form-grid" onChange={()=>move(0)}>
 <label>Search history<input type="search" maxLength={120} value={query} onChange={e=>search(e.target.value)}/></label>
 <label>Status<select value={status} onChange={e=>select(e.target.value)}><option value="">All statuses</option>{(data?.statuses??[]).map(x=><option key={x}>{x}</option>)}</select></label>
 <label>From<input type="date" max={to} value={from} onChange={e=>range([e.target.value,to])}/></label>
 <label>Through<input type="date" min={from} value={to} onChange={e=>range([from,e.target.value])}/></label>
 </div><div className="campaign-card-actions">
 {[false,true].map(prev=><button key={String(prev)} className="small-button" onClick={()=>{range(monthRange(prev));move(0)}}>{prev?'Previous month':'This month'}</button>)}
 <button className="small-button" onClick={()=>{sort(!oldest);move(0)}}>{oldest?'Newest first':'Oldest first'}</button>
 <button className="small-button" onClick={()=>{search('');range(['','']);select('');sort(false);move(0)}}>Reset history filters</button></div>
 {loading?<p role="status">Loading history…</p>:!error&&!filtered.length&&<p>No matching entries.</p>}
 {filtered.slice(0,10).map((r,i)=><div key={i} className={layout.row}>{date(r.created)} IST · {r.kind.replaceAll('_',' ')} · {r.status}<strong>{money(r.amount)}</strong></div>)}
 {offset>0&&<button className="small-button" onClick={()=>move(offset/10-1)}>Previous</button>}
 {10<filtered.length&&<button className="small-button" onClick={()=>move(offset/10+1)}>Next</button>}</>
}
type Selection=Pick<Request,'id'|'action'|'revision'|'terms'>&{title:string;detail:string;blocked?:boolean}
function Checkout({item,close,saved,workspace}:{item:Selection;close:()=>void;saved:()=>void} & {workspace:string}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const [op]=useState(()=>crypto.randomUUID())
 useEffect(()=>{dialog.current?.showModal()},[])
 const refund=item.action==='refund'
 return <dialog ref={dialog} className="panel panel-spaced" style={{width:'min(92vw,480px)',margin:'auto',padding:'1.5rem'}} onCancel={e=>{e.preventDefault();if(!busy)close()}} aria-label={item.title}>
  <form onSubmit={async e=>{
   e.preventDefault()
   if(busy||item.blocked)return
   const values=new FormData(e.currentTarget)
   setBusy(true)
   try{
    const result=await financeCommand(workspace,{id:item.id,revision:item.revision,terms:item.terms,operation:op,accepted:values.has('accept'),action:item.action,
     amount:String(values.get('amount')??''),reason:String(values.get('reason')??'')})
    if(result.ok)saved()
    else setMessage(result.message)
   }catch{setMessage('Confirmation unavailable. Refresh to check status before starting again.')}finally{setBusy(false)}
  }}>
   <h2 className="panel-title">{item.title}</h2><p>{item.detail}</p>
   {refund&&<label>Refund amount in INR<input className="form-control" name="amount" inputMode="decimal" required maxLength={18}/></label>}
   {(refund||item.action==='dispute')&&<label>Reason<select className="form-control" name="reason" required>
    {(refund?['duplicate','service','other']:['amount','missing-payment','settlement','other']).map(value=><option key={value}>{value}</option>)}</select></label>}
   <p className="panel-description">Internal testing only. No external payments or transfers.</p>
   {!item.blocked&&<label><input required type="checkbox" name="accept"/> I confirm this request and the terms shown.</label>}
   <p role="status">{message}</p><div className="dialog-actions"><button className="small-button" type="button" disabled={busy} onClick={close}>Close</button>
    {!item.blocked&&<button className="small-button" disabled={busy}>Confirm request</button>}</div>
  </form>
 </dialog>
}

function Obligations({rows,select,internal}:{rows:Obligation[];select:(s:Selection)=>void;internal:boolean}){
 const [filter,set]=useState('All')
 const visible=rows.filter(r=>filter==='All'||(filter==='Disputed'?r.dispute:filter==='Funded'?r.funded:!r.funded&&r.state==='unpaid'))
 return <div className="panel panel-spaced studio-ledger">
  <div className="panel-head"><h2 className="panel-title">Agreement obligations</h2>
   <select aria-label="Filter obligations" value={filter} onChange={e=>set(e.target.value)}>{['All','Unpaid','Funded','Disputed'].map(k=><option key={k}>{k}</option>)}</select></div>
  <p className="studio-hint">An agreement records an amount owed. Collection and bank settlement require separate confirmation.</p>
  {!visible.length&&<p role="status">{rows.length?'No matching obligations on this page.':'No obligations on this page.'}</p>}
  {visible.map(r=>{
   const key={id:r.id,revision:r.revision},detail='Agreement · '+money(r.agreed)+' · '+date(r.created)+' IST'
   const canOrder=!!r.due&&r.payer&&!r.funded&&internal&&r.state==='unpaid'&&(!r.request||['failed','abandoned'].includes(r.request))
   return <article key={r.id} className={layout.card}>
    <div className="panel-head"><strong>{detail}</strong><small className="data-badge">{r.funded?'Collection applied':r.state}</small></div>
    <p className="panel-description">Reference {r.agreement.slice(0,8)} · {r.request??'No payment request'}{r.dispute&&' · Dispute '+r.dispute}</p>
    <dl className={styles.totals}>{(r.payer?[['Payer total',r.due],['Refundable',r.refundable]]:[['Creator allocation',r.allocation],['Recognized',r.recognized],['Reversed',r.reversed],['Settled',r.settled],['Unresolved recovery',r.recovery]]).map(([k,n])=><div key={k}><dt>{k}</dt><dd>{money(n)}</dd></div>)}</dl>
    <div className={layout.controls}>
     <button className="small-button" onClick={()=>select({...key,action:'order',blocked:!canOrder,title:canOrder?'Reserve payment':'Payment details',
      detail:detail+(canOrder?' · Reserve '+money(r.due)+' under frozen test terms.':!r.allocation?' · Financial terms are pending. Checkout is unavailable.':' · '+(r.request??r.state)+'. Collection and bank settlement are separate.')})}>{canOrder?'Review payment':'View payment details'}</button>
     {r.collection&&BigInt(r.refundable??0)>0&&<button className="small-button" onClick={()=>select({...key,id:r.collection!,title:'Request refund',action:'refund',detail:detail+' · Available '+money(r.refundable)})}>Request refund</button>}
     {!r.dispute&&<button className="small-button" onClick={()=>select({...key,title:'Open financial dispute',detail,action:'dispute'})}>Raise dispute</button>}
    </div>
   </article>
  })}
 </div>
}
export function AuthenticatedFinance({workspace,page}:{workspace:string;page:string}){
 const [data,set]=useState<Statement>(),[message,notify]=useState(''),[item,select]=useState<Selection>(),[rev,refresh]=useState(0)
 const [cursor,move]=useState<string|null>(null)
 const [detailOffset,seek]=useState(0)
 const billing=page==='Subscription'
 useEffect(()=>{
  let live=true
  const load=async()=>{
   try{
    const result=await statement(workspace,page,cursor,detailOffset)
    if(!live)return
    if(result.ok)set(result.value)
    else{set(undefined);select(undefined);notify(result.message)}
   }catch{if(live){set(undefined);select(undefined);notify('Refresh to check access.')}}
  }
  void load()
  window.addEventListener('focus',load)
  return ()=>{live=false;window.removeEventListener('focus',load)}
 },[workspace,page,cursor,rev,detailOffset])
 const reload=()=>{set(undefined);refresh(i=>i+1)}
 if(!data)return <p role="status">{message||'Checking workspace access…'}{message&&<button className="small-button" onClick={()=>{notify('');reload()}}>Retry</button>}</p>
 const {scope,subscriptions,obligations}=data
 return <section aria-label="Financial workspace" data-finance={page} className={layout.workspace}>
  <div className="panel panel-spaced"><div className="panel-head"><h2 className="panel-title">{billing?scope.plan?plans[scope.plan]:'Plan unavailable':scope.kind==='creator'?'Creator earnings':'Campaign expenditure'}</h2>
   <button className="small-button" onClick={reload}>Refresh</button></div>
   <p className="panel-description">Test mode &middot; INR &middot; No external transactions</p>
   {message&&<p role="status">{message}</p>}
   {billing&&<><p>Coverage · {scope.status}{scope.end&&' · Period ends '+date(scope.end)+' IST'}</p>
    <p>Test access &middot; {scope.internal?'Active':'Unavailable'} &middot; Independent of payment</p>
    {!scope.manage&&<p>Only the workspace owner can manage billing.</p>}</>}
   {data.totals.map(row=><dl className={styles.totals} key={row.purpose}>{(row.purpose==='earnings'?[['Net recognized',row.recognized],['Settled',row.settled],['Unresolved recovery',row.recovery]]:[['Collected',row.collected],['Refunded',row.refunded],['Net collected',String(BigInt(row.collected)-BigInt(row.refunded))],['Commission',row.commission]]).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}</dl>)}
   {!data.totals.length&&<p>No verified financial activity available.</p>}
  </div>
  {billing&&scope.manage&&<div className="panel panel-spaced">
   <h2 className="panel-title">Billing and renewal</h2>
   <p className="panel-description">Controlled offers only. Public pricing is pending approval. A reservation does not activate Pro.</p>
   {data.offers.map(o=><div key={o.id} className={layout.row}><strong>{plans[o.plan]} · {money(o.amount)} / {o.interval}</strong>
    <button className="small-button" disabled={detailOffset>0||!scope.internal||!['free','expired'].includes(scope.status)||subscriptions.some(s=>!s.closed)}
     onClick={()=>select({action:'subscribe',id:o.id,revision:o.version,terms:o.terms,title:'Review checkout',detail:plans[o.plan]+' · '+money(o.amount)+' per '+o.interval+' · Recurring test terms '+o.terms+' · Offer v'+o.version})}>Review checkout</button></div>)}
   {subscriptions.slice(0,25).map(s=><article className={layout.card} key={s.id}><strong>{money(s.amount)} / {s.interval} · {date(s.created)} IST</strong>
    <p>Checkout {s.checkout} · Mandate {s.mandate} · Commitment {s.commitment}</p>
    <p>Payment {s.payment??'unconfirmed'} · {s.cycles} funded periods · {s.terms}</p>
    {!s.closed&&['reserved','authorized'].includes(s.commitment)&&<button className="small-button" onClick={()=>select({id:s.id,revision:s.revision,
     action:s.commitment==='reserved'?'abandon':'cancel',title:s.commitment==='reserved'?'Abandon checkout':'Request cancellation',detail:'Existing eligible purchased time is preserved. Cancellation requires confirmation.'})}>{s.commitment==='reserved'?'Abandon checkout':'Request cancellation'}</button>}
   </article>)}
   <p>Subscription refunds are disabled pending policy approval.</p>
  </div>}
  {!billing&&<>
   <Obligations rows={obligations.slice(0,20)} select={select} internal={scope.internal}/>
   {cursor&&<button className="small-button" onClick={()=>{move(null);reload()}}>Latest</button>}
   {obligations.length>20&&<button className="small-button" onClick={()=>{move(obligations[19].id);reload()}}>Older obligations</button>}
   {!!data.refunds.length&&<div className="panel panel-spaced"><h2 className="panel-title">Refund requests</h2>{data.refunds.slice(0,30).map(r=><div key={r.id} className={layout.row}>
    {date(r.created)} · {money(r.amount)} · {r.reason} · {r.state}
    {r.state==='requested'&&<button className="small-button" onClick={()=>select({title:'Withdraw request',action:'withdraw',detail:money(r.amount),id:r.id,revision:r.revision})}>Withdraw request</button>}</div>)}</div>}
  </>}
  {scope.manage&&<div className="campaign-card-actions">
   {detailOffset>0&&<button className="small-button" onClick={()=>{seek(detailOffset-(billing?25:30));reload()}}>Newer {billing?'subscriptions':'refund requests'}</button>}
   {(billing?subscriptions.length>25:data.refunds.length>30)&&<button className="small-button" onClick={()=>{seek(detailOffset+(billing?25:30));reload()}}>Older {billing?'subscriptions':'refund requests'}</button>}
  </div>}
  <div className="panel panel-spaced"><h2 className="panel-title">{billing?'Billing history':'Payment history'}</h2>
   {scope.manage&&<History workspace={workspace} view={page}/>}
  </div>
  {billing&&<PlanFeatures scope={toScope(scope,workspace)} policy={engine} internal={scope.internal}/>}
  {item&&<Checkout item={item} workspace={workspace} close={()=>select(undefined)} saved={()=>{select(undefined);notify('Request recorded.');reload()}}/>}
 </section>
}
