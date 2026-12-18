'use client'
import {useEffect,useState} from 'react'
import {billingAuthority,billingCommand,currentBilling,simulatorEnabled} from '@/lib/billing/browser'
import {decimalAmount,offers} from '@/lib/billing/offers'
import type {Action,Command} from '@/lib/billing/simulator'
import type {Scope} from '@/lib/entitlements/engine'
import {CustomerRefunds} from './customer-refunds'

const statuses={
  initiated:'Preparing checkout','creation-pending':'Waiting for checkout','available':'Checkout ready','authorization-pending':'Mandate authorization pending',
  'verification-pending':'Awaiting verified payment',completed:'Payment confirmed',failed:'Payment failed',abandoned:'Checkout abandoned',
  expired:'Session expired',reconcile:'Checking an uncertain provider response'
}
const scenarios:Partial<Record<Action,string>>={pending:'Pending payment',fail:'Failed payment',pay:'Successful initial payment',renew:'Successful renewal',
  duplicate:'Repeat last delivery',double:'Second collection for same cycle','late-failure':'Delayed failure',mismatch:'Amount mismatch',unmatched:'Unmatched reference',
  'authorization-charge':'Authorization amount only',withhold:'Successful charge with missing webhook',expire:'Advance clock to paid period end'}
export function BillingPanel({scope}:{scope:Scope}){
  const [enabled,setEnabled]=useState(false),[view,setView]=useState<ReturnType<typeof currentBilling>|null>(null)
  const [offset,setOffset]=useState(0),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  const [offer,setOffer]=useState(''),[scenario,setScenario]=useState<Action>('pay')
  const owner=scope.principal.owner
  useEffect(()=>{
    setEnabled(simulatorEnabled())
    if(!simulatorEnabled())return
    try {setView(currentBilling(owner,offset))}
    catch {setView(null)}
  },[scope,offset,owner])
  if(!enabled)return null
  if(!view||!scope.principal.authorized||!billingAuthority(owner).billingManager)return <p className="field-hint">Billing history and management require current billing authority.</p>
  const selected=offer||offers.find(o=>o.workspace===owner.workspace)!.id,a=view.current
  async function run(command:Command){
    setBusy(true);setMessage('')
    try {await billingCommand(owner,scope.principal.actor,command);setView(currentBilling(owner,offset))}
    catch(error){setMessage(error instanceof Error?error.message:'Billing action unavailable.')}
    finally{setBusy(false)}
  }
  function start(timeout:boolean){
    const id=crypto.randomUUID()
    void run({kind:timeout?'timeout':'checkout',offer:selected,id,operation:id})
  }
  const action=(kind:Action,label:string)=><button className="small-button" disabled={busy} onClick={()=>a&&void run({kind,id:a.id})}>{label}</button>
  const again=a&&['cancelled','ended'].includes(a.mandate)&&(!a.end||scope.now>=a.end)
  return <section className="panel panel-spaced" aria-label="Development billing" data-testid="e08-billing"><h2 className="panel-title">Subscription billing</h2>
    <CustomerRefunds owner={owner} actor={scope.principal.actor} source="subscription"/>
    <p className="panel-description">Local checkout simulator · Fictional offers and test transactions. No money is collected.</p>
    {(!a||again)&&<div><label className="form-field">Development offer<select className="form-control" value={selected} onChange={e=>setOffer(e.target.value)}>
      {offers.filter(o=>o.workspace===owner.workspace).map(o=><option key={o.id} value={o.id}>Test Pro · ₹{decimalAmount(o.paise)} / {o.interval}</option>)}</select></label>
      <div className="dialog-actions"><button className="small-button primary" disabled={busy} onClick={()=>start(false)}>Prepare test checkout</button>
      <button className="small-button" disabled={busy} onClick={()=>start(true)}>Simulate checkout timeout</button></div></div>}
    {a&&<><h3>{statuses[a.checkout]}</h3><p>Test {a.offer.plan} · ₹{decimalAmount(a.offer.paise)} per {a.offer.interval}</p>
      <p>{a.mandate==='cancel-requested'?'Cancellation pending':a.mandate==='cancelled'?'Future billing cancelled':a.mandate==='authorized'?'Mandate authorized':a.mandate==='ended'?'Mandate ended':'Mandate pending'}</p>
      {a.end!=null&&<p>{scope.now>=a.end?'Paid access expired':'Paid access through'} {new Date(a.end).toISOString()} · {a.cycles} funded {a.cycles===1?'period':'periods'}</p>}
      <div className="dialog-actions">
        {a.checkout==='available'&&action('open','Open simulated checkout')}
        {a.checkout==='authorization-pending'&&<>{action('authorize','Authorize test mandate')}{action('abandon','Leave checkout')}</>}
        {a.mandate==='pending'&&action('session-expiry','Expire test checkout session')}
        {action('return','Return and verify status')}
        {!['cancel-requested','cancelled','ended'].includes(a.mandate)&&action('cancel','Cancel future billing')}
        {a.mandate==='cancel-requested'&&action('confirm','Simulate cancellation confirmation')}
      </div>
      {a.mandate==='authorized'&&<div><label className="form-field">Simulator outcome<select className="form-control" value={scenario} onChange={e=>setScenario(e.target.value as Action)}>
        {Object.entries(scenarios).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        {action(scenario,'Apply simulated outcome')}</div>}
      {a.mandate==='cancelled'&&a.end!=null&&scope.now<a.end&&action('expire','Advance clock to paid period end')}
      {view.attention&&<p role="status">Billing verification has flagged a discrepancy for review.</p>}
    </>}
    <p role="status">{message}</p><h3>Billing history</h3>
    {!view.total&&<p>No test payments yet.</p>}
    {view.rows.map(p=><article className="notification-row" key={p.reference}><div><strong>{p.plan} · {p.currency} {decimalAmount(p.paise)}</strong>
      <p>{p.purpose} · {p.status} · {new Date(p.at).toISOString()}</p><small>Test reference {p.reference.slice(-12)} · Offer v{p.version}</small>
      {p.coverage&&<p>Coverage ends {new Date(p.coverage.end).toISOString()}</p>}</div></article>)}
    {offset>0&&<button className="small-button" onClick={()=>setOffset(Math.max(0,offset-10))}>Newer payments</button>}
    {offset+10<view.total&&<button className="small-button" onClick={()=>setOffset(offset+10)}>Older payments</button>}
  </section>
}
