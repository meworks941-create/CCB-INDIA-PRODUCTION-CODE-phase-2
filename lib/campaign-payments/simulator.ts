import type {CampaignLedger,FinancialAuthority} from './ledger.ts'
import type {Order,OrderEvidence,Payment,Vendor} from './contracts.ts'

export type SimulationAction='prepare'|'timeout'|'return'|'failed'|'pending'|'paid'|'duplicate'|'excess'|
  'split'|'split-uncertain'|'confirm-split'|'settlement-pending'|'settlement-processing'|'settled'|'settlement-failed'
export function fictionalVendor(creator:string,verified=true):Vendor{
  return {creator,reference:'fixture-vendor-'+creator,environment:'simulator',onboarding:verified?'active':'pending',
    verification:verified?'verified':'pending',settlementEligible:verified}
}
const orderEvidence=(o:Order):OrderEvidence=>({id:o.id,reference:'test-'+o.id,customer:o.payer.id,amount:o.amount,
  currency:o.currency,environment:'simulator',status:'active',session:null})
/** Deterministic test evidence. No network operations or credentials. */
export function simulate(ledger:CampaignLedger,authority:FinancialAuthority,id:string,action:SimulationAction,
  operation:string,now:number,verifiedVendor=true){
  const obligation=ledger.obligation(id)
  const actor=authority.actor
  if(!authority.canPay||!obligation||actor.side!==obligation.payer.side||actor.participant!==obligation.payer.id)throw Error('Campaign payment unavailable.')
  if(action==='prepare'||action==='timeout'){
    ledger.request(authority,id,now)
    const order=ledger.checkout(authority,id,{id:'cp-'+operation,operation},'simulator',now)
    if(action==='timeout')ledger.uncertain(order,now)
    else ledger.observeOrder(orderEvidence(order),now)
    return
  }
  const order=ledger.order(id)
  if(!order||order.environment!=='simulator')throw Error('Prepare a test checkout first.')
  if(action==='return'){
    ledger.observeOrder(orderEvidence(order),now)
    return
  }
  const known=ledger.view(order.payer,id)!
  if(['failed','pending','paid','duplicate','excess'].includes(action)){
    const expected='first-'+order.id
    if(action==='duplicate'){
      const prior=ledger.payment('simulator',expected)
      if(!prior)throw Error('No test payment to replay.')
      ledger.observePayment(prior)
      return
    }
    if(action==='excess'&&!known.paid)throw Error('Record the original collection first.')
    const payment:Payment={reference:action==='paid'?expected:'test-'+operation,environment:'simulator',order:order.id,
      amount:order.amount,currency:order.currency,status:action==='failed'?'failed':action==='pending'?'pending':'success',at:now}
    ledger.observePayment(payment)
    return
  }
  const vendor=fictionalVendor(obligation.creator,verifiedVendor)
  const split=ledger.prepareSplit(id,{find:()=>vendor},now)
  if(action==='split'||action==='split-uncertain'||action==='confirm-split'){
    ledger.observeSplit(id,{...split,status:action==='split'?'submitted':action==='split-uncertain'?'uncertain':'confirmed',
      reference:action==='confirm-split'?'test-'+split.id:null},now)
    return
  }
  const status=action==='settlement-pending'?'pending':action==='settlement-processing'?'processing':action==='settlement-failed'?'failed':'settled'
  ledger.observeSettlement(id,{reference:'test-settlement-'+split.payment,split:split.id,vendor:vendor.reference,environment:'simulator',
    amount:split.amount,currency:'INR',status,at:now})
}
