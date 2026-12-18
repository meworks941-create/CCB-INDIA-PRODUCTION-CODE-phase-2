'use client'
import {useEffect,useState} from 'react'
import type {Owner} from '@/lib/entitlements/engine'
import {customerRefunds,subscribeFinance} from '@/lib/financial-admin/local'
import {decimalAmount} from '@/lib/billing/offers'

const labels={requested:'Requested','under-review':'Under review',information:'Information required',approved:'Approved',
 rejected:'Rejected','execution-pending':'Preparing refund',submitted:'Submitted to provider',processing:'Processing',
 completed:'Verified refund',failed:'Refund failed',reconciliation:'Under reconciliation'}
export function CustomerRefunds({owner,actor,source}:{owner:Owner;actor:string;source:'campaign'|'subscription'}){
 const [offset,setOffset]=useState(0),[version,update]=useState(0)
 useEffect(()=>{const refresh=()=>update(value=>value+1);refresh();return subscribeFinance(refresh)},[])
 if(!version)return null
 let results
 try{results=customerRefunds(owner,actor,source,offset)}catch{return null}
 if(!results.total)return null
 return <section aria-label="Refund history" className="panel panel-spaced">
  <h3 className="panel-title">Refund history</h3>
  {results.rows.map(row=><article className="notification-row" key={row.id}><div><strong>{row.description}</strong>
   <p>{labels[row.state]} · ₹{decimalAmount(row.amount)}</p><small>Payment reference {row.payment}</small>
   {row.coverage&&<p>Original coverage ends {new Date(row.coverage.end).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}</p>}</div></article>)}
  <p>Use the payment reference when requesting financial support.</p>
  {results.total>6&&<div className="dialog-actions"><button className="small-button" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-6))}>Previous refunds</button>
   <button className="small-button" disabled={offset+6>=results.total} onClick={()=>setOffset(offset+6)}>Next refunds</button></div>}
 </section>
}
