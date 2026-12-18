import {CampaignLedger} from '../campaign-payments/ledger.ts'
import {campaignPaymentKey} from '../campaign-payments/local.ts'
import {billingKey,billingPrefix,loadSimulation} from '../billing/storage.ts'
import {simulatorEnabled} from '../billing/browser.ts'
import {scopeFor,changed as subscriptionChanged} from '../entitlements/local.ts'
import {accounts,organizations} from '../trust-access/fixtures.ts'
import {currentFinancialReviewer} from '../trust-access/admin-browser.ts'
import {subscribe} from '../trust-access/browser.ts'
import type {Party} from '../connections/participants.ts'
import type {Owner} from '../entitlements/engine.ts'
import {campaignSource,subscriptionSource,type Sources} from './sources.ts'
import {FinanceProjection,financeCsv,inPeriod,page,type Period} from './projection.ts'
import {FinancialJournal,type CaseAction,type RefundAction} from './model.ts'
import {checkPermission,type Permission} from './policy.ts'

export const financeKey='ccb:e10:financial-admin:v1'
const updateEvent='ccb:finance-changed'
const owners=accounts.flatMap<Owner>(person=>person.creatorId?
 [{workspace:'creator' as const,id:person.creatorId}]:person.org?[{workspace:organizations.find(org=>org.id===person.org)?.kind??'brand',id:person.org}]:[])
const uniqueOwners=[...new Map(owners.map(owner=>[billingKey(owner),owner])).values()]
let cached:{signature:(string|null)[];journal:FinancialJournal;projection:FinanceProjection}|undefined
let refundCache:{raw:string|null;journal:FinancialJournal}|undefined
function admin(right:Permission,expected?:string){
 const actor=currentFinancialReviewer()
 const id=checkPermission(actor,right)
 if(expected!==undefined&&expected!==id)throw Error('Financial session changed. Sign in again.')
 return actor!
}
function journal(){return FinancialJournal.restore(localStorage.getItem(financeKey))}
function readJournal(raw:string|null){
 if(refundCache?.raw!==raw)refundCache={raw,journal:FinancialJournal.restore(raw)}
 return refundCache.journal
}
function current(){
 const payments=localStorage.getItem(campaignPaymentKey),history=localStorage.getItem(financeKey)
 const signature=[payments,history,...uniqueOwners.map(owner=>localStorage.getItem(billingKey(owner)))]
 if(cached&&signature.every((raw,index)=>raw===cached!.signature[index]))return cached
 const source=campaignSource(CampaignLedger.restore(payments))
 const subscriptions=uniqueOwners.map(owner=>subscriptionSource(loadSimulation(localStorage,owner).book))
 const combined:Sources={...source,transactions:[...source.transactions,...subscriptions.flatMap(s=>s.transactions)],
  discrepancies:[...source.discrepancies,...subscriptions.flatMap(s=>s.discrepancies)]}
 const ledger=readJournal(history)
 cached={signature,journal:ledger,projection:new FinanceProjection(combined,ledger)}
 return cached
}
function transact<T>(expected:string,right:Permission,operation:(journal:FinancialJournal,projection:FinanceProjection)=>T):Promise<T>{
 if(!navigator.locks)throw Error('Financial storage is unavailable.')
 return navigator.locks.request(financeKey,()=>{
  admin(right,expected)
  const snapshot=current(),fresh=journal()
  const result=operation(fresh,snapshot.projection)
  if(fresh.records.length!==snapshot.journal.records.length){
   const raw=fresh.encode()
   if(raw.length>750000)throw Error('Local financial history limit reached.')
   localStorage.setItem(financeKey,raw)
   window.dispatchEvent(new Event(updateEvent))
  }
  return result
 })
}
export function subscribeFinance(callback:()=>void){
 const stop=subscribe(callback)
 const storage=(e:StorageEvent)=>{if(!e.key||e.key===financeKey||e.key===campaignPaymentKey||e.key.startsWith(billingPrefix))callback()}
 for(const event of [updateEvent,subscriptionChanged,'ccb:campaign-payment-change'])window.addEventListener(event,callback)
 window.addEventListener('storage',storage)
 return ()=>{stop();window.removeEventListener('storage',storage)
  for(const event of [updateEvent,subscriptionChanged,'ccb:campaign-payment-change'])window.removeEventListener(event,callback)}
}
export const financialAdmin={
 summary(period:Period){admin('summary');return current().projection.summary(period)},
 transactions(period:Period,source:''|'subscription'|'campaign',query:string,status:string,offset:number){
  admin('inspect');return current().projection.queue(period,source,query,status,offset)
 },
 async inspect(expected:string,id:string){
  return transact(expected,'inspect',(ledger,projection)=>{
   const transaction=projection.find(id)
   if(!transaction)throw Error('Financial transaction unavailable.')
   ledger.perform(admin('inspect'),{kind:'inspect',reference:id},crypto.randomUUID(),Date.now())
   return {transaction,remaining:ledger.remaining(transaction),refunds:ledger.transactionRefunds(id),
    adjustments:ledger.movements.filter(move=>move.transaction===id)}
  })
 },
 refunds(period:Period,offset:number,status=''){
  admin('summary');return page(current().journal.refundRows.filter(row=>inPeriod(row.at,period)&&(!status||row.state===status)),offset)
 },
 propose(expected:string,id:string,amount:number,reason:string,operation:string){
  return transact(expected,'propose',(ledger,projection)=>{
   const transaction=projection.find(id)
   if(!transaction||projection.sources.discrepancies.some(d=>d.transaction===id&&['refund-success','refund-pending','chargeback','reversal'].includes(d.kind))||
      ledger.hasConflictingRefund(id))
    throw Error('Resolve existing provider adjustments before proposing a refund.')
   ledger.perform(admin('propose'),{kind:'propose',transaction,amount,reason},operation,Date.now())
  })
 },
 change(expected:string,id:string,revision:number,action:RefundAction,reason:string,operation:string){
  const right=action==='reserve-execution'||action==='uncertain'?'execute':action==='resubmit'?'propose':'approve'
  return transact(expected,right,ledger=>ledger.perform(admin(right),{kind:'refund',id,revision,action,reason},operation,Date.now()))
 },
 simulate(expected:string,id:string,revision:number,status:'submitted'|'processing'|'completed'|'failed'){
  return transact(expected,'execute',(ledger,projection)=>{
   const refund=ledger.refund(id)
   if(!refund?.providerId||refund.original.environment!=='simulator'||refund.revision!==revision||
      refund.executedBy!==expected)throw Error('Current refund execution required.')
   const at=Date.now()
   return ledger.observe({refund:id,reference:refund.providerId,originalPayment:refund.original.payment,
    order:refund.original.order,amount:refund.amount,currency:refund.currency,status,at,environment:'simulator'},at,
    projection.find(refund.transaction)?.settled??0)
  })
 },
 settlements(period:Period,offset:number){
  admin('settlements');return page(current().projection.sources.settlements.filter(row=>inPeriod(row.at,period)),offset)
 },
 auditSettlement(expected:string,reference:string){
  return transact(expected,'settlements',(ledger,projection)=>{
   if(!projection.sources.settlements.some(row=>row.id===reference))throw Error('Settlement unavailable.')
   return ledger.perform(admin('settlements'),{kind:'settlements',reference},crypto.randomUUID(),Date.now())
  })
 },
 cases(period:Period,offset:number,disputes=false){
  admin('reconcile')
  return page(current().journal.caseRows.filter(row=>inPeriod(row.evidence.at,period)&&(!disputes||/chargeback|reversal|dispute/.test(row.evidence.kind))),offset)
 },
 reconcile(expected:string,period:Period,offset:number){
  return transact(expected,'reconcile',(ledger,projection)=>{
   const rows=projection.sources.discrepancies.filter(row=>inPeriod(row.at,period))
   const batch=page(rows,offset,30)
   for(const evidence of batch.rows)if(!ledger.case(evidence.id))ledger.detect(admin('reconcile'),evidence,Date.now())
   return {processed:batch.rows.length,next:offset+batch.rows.length<rows.length?offset+batch.rows.length:null}
  })
 },
 dispute(expected:string,transaction:string,reason:string,operation:string){
  return transact(expected,'reconcile',(ledger,projection)=>{
   const row=projection.find(transaction)
   if(!row||reason.trim().length<3||reason.length>500||/[\u0000-\u001f]/.test(reason))throw Error('A transaction and dispute reason are required.')
   const at=Date.now(),id='dispute/'+operation
   ledger.detect(admin('reconcile'),{id,source:row.source,kind:'reported-dispute',reference:row.payment,transaction:row.id,
    expected:null,observed:null,at,owner:row.owner},at)
   ledger.perform(admin('reconcile'),{kind:'case',id,revision:1,action:'review-case',reason},operation,at)
  })
 },
 changeCase(expected:string,id:string,revision:number,action:CaseAction,reason:string,linkedRefund:string,operation:string){
  return transact(expected,'reconcile',(ledger,projection)=>{
   const original=ledger.case(id)?.evidence,tx=original?.transaction?projection.find(original.transaction):null
   const settlement=tx?.obligation?projection.sources.settlements.find(row=>row.obligation===tx.obligation):null
   const evidence=original&&settlement?{...original,at:settlement.at,expected:settlement.expected,observed:settlement.settled}:undefined
   ledger.perform(admin('reconcile'),{kind:'case',id,revision,action,reason,refund:linkedRefund||undefined,evidence},operation,Date.now())
  })
 },
 audit(period:Period,offset:number){admin('audit');return page([...current().journal.audit].reverse().filter(row=>inPeriod(row.at,period)),offset)},
 export(expected:string,period:Period){
  return transact(expected,'export',(ledger,projection)=>{
   if(period.from===0||period.until===8.64e15)throw Error('Select both export dates.')
   const batch=projection.queue(period,'','','',0,100)
   if(batch.total>100)throw Error('Choose a narrower export date range.')
   const csv=financeCsv(batch.rows)
   ledger.perform(admin('export'),{kind:'export',reference:JSON.stringify([period,batch.total])},crypto.randomUUID(),Date.now())
   return csv
  })
 }
}

export function customerRefunds(owner:Owner,expected:string,source:'campaign'|'subscription',offset=0){
 if(!simulatorEnabled())return {rows:[],total:0}
 const {principal}=scopeFor(owner.workspace,owner.id)
 if(!principal.authorized||principal.actor!==expected||principal.owner.id!==owner.id)return {rows:[],total:0}
 const party:Party={side:owner.workspace,id:owner.id}
 const result=readJournal(localStorage.getItem(financeKey)).customerRows(party,source,offset)
 return {total:result.total,rows:result.rows.map(row=>({id:row.id,state:row.state,payment:row.original.payment,
  description:row.original.description,amount:row.amount,currency:row.currency,coverage:source==='subscription'?row.original.coverage:null}))}
}
