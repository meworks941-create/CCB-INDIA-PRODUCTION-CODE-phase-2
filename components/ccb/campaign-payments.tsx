'use client'

import {useEffect,useMemo,useState} from 'react'
import type {Actor} from '@/lib/connections/participants'
import {decimalAmount} from '@/lib/billing/offers'
import type {Obligation} from '@/lib/campaign-payments/agreement'
import {campaignPaymentCommand,campaignPayments,subscribeCampaignPayments} from '@/lib/campaign-payments/local'
import type {SimulationAction} from '@/lib/campaign-payments/simulator'
import styles from './campaign-payments.module.css'
import {CustomerRefunds} from './customer-refunds'

export const formatCampaignMoney=(amount:bigint|number)=>{
  if(typeof amount==='number')return '₹'+decimalAmount(amount)
  return '₹'+(amount/BigInt(100)).toLocaleString('en-IN')+'.'+String(amount%BigInt(100)).padStart(2,'0')
}
const pageSize=8
type Command=Parameters<typeof campaignPaymentCommand>[1]
export function CampaignPayments({actor,candidates=[]}:{actor:Actor|undefined;candidates?:readonly Obligation[]}){
  const [offset,setOffset]=useState(0),[selected,select]=useState(''),[revision,refresh]=useState(0)
  const [status,setStatus]=useState(''),[working,setWorking]=useState(false),[vendor,setVendor]=useState(true)
  useEffect(()=>{
    const update=()=>refresh(i=>i+1)
    update()
    return subscribeCampaignPayments(update)
  },[])
  const data=useMemo(()=>{
    if(!actor||!revision)return null
    try{return campaignPayments(actor,offset)}catch{return null}
  },[actor,offset,revision])
  const candidate=candidates.find(item=>item.collaboration===selected)
  async function run(command:Command){
    if(!actor||working)return
    setWorking(true);setStatus('')
    try{await campaignPaymentCommand(actor,command);setStatus('Test records updated.')}
    catch(error){setStatus(error instanceof Error?error.message:'Campaign payment unavailable.')}
    finally{setWorking(false)}
  }
  const creator=actor?.side==='creator'
  return <section className="panel panel-spaced" aria-label="Campaign payment workspace" data-testid="e09-payments">
    <h2 className="panel-title">{creator?'Campaign earnings':'Campaign payments'}</h2>
    <p className="panel-description">Fictional campaign payments and settlement records. Subscription billing has a separate history.</p>
    {!data?<p role="status">Campaign payment records are unavailable.</p>:<>
      {creator?<dl className={styles.totals}><div><dt>Agreed compensation in payment records</dt><dd>{formatCampaignMoney(data.summary.agreed)}</dd></div>
        <div><dt>Recognized test earnings</dt><dd>{formatCampaignMoney(data.summary.recognized)}</dd></div>
        <div><dt>Awaiting provider settlement</dt><dd>{formatCampaignMoney(data.summary.awaitingSettlement)}</dd></div>
        <div><dt>Verified fictional settlement</dt><dd>{formatCampaignMoney(data.summary.settled)}</dd></div></dl>:
        <p>Outstanding payer total {formatCampaignMoney(data.summary.outstanding)}</p>}
      {data.canPay&&candidates.length>0&&<div className="panel-spaced">
        <label className="form-field">Accepted agreement<select className="form-control" value={selected} onChange={e=>select(e.target.value)}>
          <option value="">Choose a collaboration</option>
          {candidates.map(item=><option key={item.id} value={item.collaboration}>{item.title}</option>)}
        </select></label>
        {candidate&&<p>Agreed {formatCampaignMoney(candidate.terms.compensation)} · Test commission {formatCampaignMoney(candidate.terms.commission)} · Payable {formatCampaignMoney(candidate.terms.payerTotal)}</p>}
        <button className="small-button primary" disabled={!candidate||working} onClick={()=>candidate&&void run({kind:'create',collaboration:candidate.collaboration})}>Create payment request</button>
      </div>}
      <p role="status">{status}</p>
      {!data.rows.length&&<p>No campaign payment requests for this workspace.</p>}
      {data.rows.map(row=>{
        const {obligation:o,phase,split,settlement}=row
        const action=(kind:SimulationAction,label:string)=><button className="small-button" disabled={working} onClick={()=>void run({kind,id:o.id,verifiedVendor:vendor})}>{label}</button>
        return <article className="panel panel-spaced" key={o.id}>
          <h3>{o.title}</h3><p>{phase} · Settlement {settlement}</p>
          <p>Agreed {formatCampaignMoney(o.terms.compensation)} · Test commission {formatCampaignMoney(o.terms.commission)} · Creator allocation {formatCampaignMoney(o.terms.creator)}</p>
          <p>{creator?'Collected for Creator':'Collected from payer'} {formatCampaignMoney(creator?row.recognized:row.paid)} · Settled {formatCampaignMoney(row.settled)}</p>
          {row.outstanding>0&&<p>Awaiting payment {formatCampaignMoney(creator?o.terms.creator:row.outstanding)}</p>}
          {split&&<p>Provider split {split}</p>}
          {row.issues>0&&<p>Reconciliation required · {row.issues} unresolved {row.issues===1?'item':'items'}</p>}
          {data.canPay&&<div className="dialog-actions">
            {phase==='Awaiting payment'&&<>{action('prepare','Open simulated checkout')}{action('timeout','Simulate checkout timeout')}</>}
            {phase==='Reconciliation required'&&!row.paid&&action('return','Verify original checkout')}
            {(phase==='Checkout initiated'||phase==='Payment pending'||phase==='Failed')&&<>
              {action('return','Simulate return and verify')}{action('pending','Simulate pending payment')}{action('failed','Simulate failed payment')}{action('paid','Simulate verified payment')}
            </>}
            {row.paid>0&&<>
              {action('duplicate','Replay verified payment')}{action('excess','Simulate excess collection')}
              {!split&&<label><input type="checkbox" checked={vendor} onChange={e=>setVendor(e.target.checked)} /> Fictional vendor verified</label>}
              {!split&&action('split','Submit test split')}
              {(split==='submitted'||split==='uncertain')&&action('confirm-split','Confirm test split')}
              {split==='confirmed'&&settlement!=='Settled'&&<>
                {action('settlement-pending','Record pending settlement')}{action('settlement-processing','Record processing')}
                {action('settlement-failed','Record failed settlement')}{action('settled','Record verified settlement')}
              </>}
            </>}
          </div>}
          {row.attempts.length>0&&<details><summary>Payment history</summary><ul>{row.attempts.map((attempt,i)=><li key={i}>
            {attempt.status} · {attempt.currency==='INR'?formatCampaignMoney(attempt.amount):attempt.currency} · {new Date(attempt.at).toLocaleDateString('en-IN')}
          </li>)}</ul></details>}
        </article>
      })}
      {creator&&<p>Local vendor verification uses fictional identity evidence. Settlement status is specific to each payment.</p>}
      {data.total>pageSize&&<nav aria-label="Campaign payment pages" className="dialog-actions">
        <button className="small-button" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-pageSize))}>Previous</button>
        <button className="small-button" disabled={offset+pageSize>=data.total} onClick={()=>setOffset(offset+pageSize)}>Next</button>
      </nav>}
    </>}
    {actor&&<CustomerRefunds owner={{workspace:actor.side,id:actor.participant}} actor={actor.user} source="campaign"/>}
  </section>
}
