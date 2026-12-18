import {key,type Book} from '../billing/ledger.ts'
import type {CampaignLedger} from '../campaign-payments/ledger.ts'
import type {Payment,Settlement,Adjustment} from '../campaign-payments/contracts.ts'
import {isMoney} from '../campaign-payments/policy.ts'
import type {Party} from '../connections/participants.ts'
import type {Discrepancy,SettlementView,Transaction} from './contracts.ts'

export type OpenObligation={id:string;at:number;amount:number;owner:Party}
export type Sources={transactions:Transaction[];discrepancies:Discrepancy[];settlements:SettlementView[];obligations:OpenObligation[];
 settledMovements:{at:number;amount:number}[];unmatchedCollections:{at:number;amount:number}[]}
const paymentId=(source:string,environment:string,payment:string)=>JSON.stringify([source,environment,payment])
export function subscriptionSource(book:Book):Sources{
 const transactions:Transaction[]=[],discrepancies:Discrepancy[]=[]
 const owner={side:book.owner.workspace,id:book.owner.id}
 const periods=new Map(Object.values(book.periods).map(p=>[JSON.stringify([p.subscription,p.payment]),p]))
 for(const payment of Object.values(book.payments)){
  const attempt=book.attempts[key(payment.merchant)],period=periods.get(JSON.stringify([payment.merchant,payment.ref]))
  if(!attempt||payment.environment!==attempt.environment||payment.providerRef!==attempt.providerRef||
     payment.currency!=='INR'||payment.purpose!=='charge'||!isMoney(payment.amount))continue
  const collected=payment.status==='success'
  transactions.push({id:paymentId('subscription',payment.environment,payment.ref),source:'subscription',owner,creator:null,
   agreement:null,obligation:null,order:attempt.id,payment:payment.ref,environment:attempt.environment,at:payment.at,currency:'INR',
   amount:payment.amount,collected,status:collected?'verified':payment.status==='failed'?'failed':'pending',creatorShare:0,commission:0,
   unallocated:collected&&!period?payment.amount:0,settled:0,coverage:period?{start:period.start,end:period.end}:null,
   plan:attempt.terms.plan,offerVersion:attempt.terms.version,mandate:attempt.mandate,checkout:attempt.checkout,
   description:'Subscription '+attempt.terms.plan})
 }
 const auditByRef=new Map(Object.values(book.outbox).flatMap(event=>event.type==='reconciliation.required'&&'reference' in event?[[event.reference,Date.parse(event.occurredAt)] as const]:[]))
 const byPayment=new Map(transactions.map(row=>[row.payment,row]))
 for(const [id,kind] of Object.entries(book.issues)){
  let ref=id
  try{ref=String(JSON.parse(id)[1])}catch{ /* retain the source key */ }
  const transaction=byPayment.get(ref)
  discrepancies.push({id:'subscription/'+owner.id+'/'+id,source:'subscription',kind,reference:ref,
   transaction:transaction?.id??null,expected:transaction?.coverage?transaction.amount:null,observed:transaction?.amount??null,
   at:auditByRef.get(kind+':'+ref)??transaction?.at??0,owner})
 }
 return {transactions,discrepancies,settlements:[],obligations:[],settledMovements:[],unmatchedCollections:[]}
}

export function campaignSource(ledger:CampaignLedger):Sources{
 const transactions:Transaction[]=[],discrepancies:Discrepancy[]=[],settlements:SettlementView[]=[],obligations:OpenObligation[]=[]
 const events=new Map(ledger.records.map(event=>[event.id,event]))
 const posting=new Map(ledger.journal.flatMap(move=>{
  const event=events.get(move.id)
  return event?.type==='payment-observed'?[[paymentId('campaign',(event.value as Payment).environment,move.reference),move] as const]:[]
 }))
 const seen=new Map<string,{id:string;payment:Payment}>()
 const settlementEvidence=new Map<string,Settlement>()
 for(const event of ledger.records){
  if(event.type==='payment-observed'){
   const signal=event.value as Payment,p=ledger.payment(signal.environment,signal.reference)
   if(p&&p.order===signal.order&&p.at===signal.at&&p.status===signal.status)
    seen.set(paymentId('campaign',p.environment,p.reference),{id:event.obligation,payment:p})
  }
  if(event.type==='settlement-observed'){
   const signal=event.value as Settlement
   const authoritative=ledger.settlement(event.obligation,signal.reference)
   if(authoritative?.status===signal.status&&authoritative.at===signal.at)settlementEvidence.set(event.obligation,authoritative)
   if(signal.status==='returned'||signal.status==='failed'){
    const obligation=ledger.obligation(event.obligation)
    discrepancies.push({id:'campaign/settlement/'+event.id,source:'campaign',kind:'settlement-'+signal.status,
     reference:signal.reference,transaction:null,expected:obligation?.terms.creator??null,observed:signal.amount,at:signal.at,owner:obligation?.payer??null})
   }
  }
  if(event.type==='adjustment-observed'){
   const adjustment=event.value as Adjustment
   discrepancies.push({id:'campaign/adjustment/'+event.id,source:'campaign',kind:adjustment.kind,reference:adjustment.reference,
    transaction:paymentId('campaign',adjustment.environment,adjustment.payment),expected:null,observed:adjustment.amount,
    at:adjustment.at,owner:ledger.obligation(event.obligation)?.payer??null})
  }
 }
 const paidByObligation=new Map<string,Transaction>()
 const unmatchedCollections:{at:number;amount:number}[]=[]
 for(const [id,item] of seen){
  const p=item.payment,move=posting.get(id),o=ledger.obligation(item.id)
  if(p.currency!=='INR')continue
  if(!o){
   if(move?.entries.some(entry=>entry.account==='unallocated'))unmatchedCollections.push({at:p.at,amount:p.amount})
   continue
  }
  const amount=(account:string)=>-(move?.entries.find(e=>e.account===account)?.paise??0)
  const view=ledger.view(o.payer,o.id)
  const row:Transaction={id,source:'campaign',owner:o.payer,creator:o.creator,agreement:o.agreement,obligation:o.id,order:p.order,
   payment:p.reference,environment:p.environment,at:p.at,currency:'INR',amount:p.amount,collected:!!move,status:move?'verified':p.status==='success'?'pending':p.status,
   creatorShare:amount('creator-payable'),commission:amount('platform-commission'),unallocated:amount('unallocated'),
   settled:amount('unallocated')?0:view?.settled??0,coverage:null,plan:null,offerVersion:o.offerVersion,mandate:null,checkout:view?.phase??null,description:o.title}
  transactions.push(row)
  if(move&&!row.unallocated)paidByObligation.set(o.id,row)
 }
 const paymentByReference=new Map(transactions.map(row=>[row.payment,row]))
 for(const issue of ledger.discrepancies){
  const row=paymentByReference.get(issue.reference),o=ledger.obligation(issue.obligation)
  discrepancies.push({id:'campaign/'+issue.id,source:'campaign',kind:issue.code,reference:issue.reference,
   transaction:row?.id??paidByObligation.get(issue.obligation)?.id??null,expected:o?.terms.payerTotal??null,observed:row?.amount??null,
   at:row?.at??(o?Date.parse(o.acceptedAt):0),owner:o?.payer??null})
 }
 for(const event of ledger.records){
  if(event.type!=='obligation-created')continue
  const o=ledger.obligation(event.obligation)
  if(!o)continue
  const row=paidByObligation.get(o.id),view=ledger.view(o.payer,o.id),split=ledger.split(o.id),observed=settlementEvidence.get(o.id)
  if(!row)obligations.push({id:o.id,owner:o.payer,at:Date.parse(o.acceptedAt),amount:o.terms.payerTotal})
  if(!row||!o.terms.creator)continue
  const state=view?.settlement??'not eligible',at=observed?.at??row.at
  settlements.push({id:observed?.reference??o.id,obligation:o.id,creator:o.creator,
   vendor:split?.vendor??null,verification:split?'verified-for-split':'unavailable',
   split:split?.status??null,expected:o.terms.creator,observed:observed?.amount??0,settled:view?.settled??0,state,at})
  if(observed?.status==='settled'&&view&&view.settled<o.terms.creator)
   discrepancies.push({id:'campaign/settlement-amount/'+o.id,source:'campaign',kind:'settlement-amount-difference',reference:observed.reference,
    transaction:row.id,expected:o.terms.creator,observed:view.settled,at,owner:o.payer})
 }
 const settledMovements=ledger.journal.flatMap(move=>{
  const event=events.get(move.id)
  return event?.type==='settlement-observed'?[{at:event.at,amount:(event.value as Settlement).amount}]:[]
 })
 return {transactions,discrepancies,settlements,obligations,settledMovements,unmatchedCollections}
}
