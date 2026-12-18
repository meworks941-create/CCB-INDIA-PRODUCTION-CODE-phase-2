import {owns,partyKey,type Obligation} from './agreement.ts'
import {allocate,isMoney,safePaise} from './policy.ts'
import {balanced} from './journal.ts'
import type {Adjustment,Environment,Order,OrderEvidence,Payment,Settlement,Split,VendorDirectory} from './contracts.ts'
import type {Actor,Party} from '../connections/participants.ts'

export type EventType='obligation-created'|'payment-requested'|'checkout-prepared'|'checkout-submitted'|'checkout-uncertain'|'order-observed'|
  'payment-observed'|'split-prepared'|'split-observed'|'settlement-observed'|'adjustment-observed'|'webhook-received'|'provider-discrepancy'
type Value=Obligation|Order|OrderEvidence|Payment|Split|Settlement|Adjustment|{code:Issue;reference:string}|null
export type Event={id:string;type:EventType;obligation:string;actor:string;at:number;value:Value}
type Entry={account:'provider-clearing'|'unallocated'|'creator-payable'|'platform-commission';paise:number}
export type Movement={id:string;obligation:string;reference:string;entries:readonly Entry[]}
type Issue='unknown-order'|'order-mismatch'|'missing-order'|'payment-mismatch'|'payment-conflict'|'excess-collection'|
  'split-mismatch'|'settlement-mismatch'|'adjustment-review'|'provider-incomplete'
export type Discrepancy={id:string;code:Issue;obligation:string;reference:string}
type FinancialState={
  obligation:Obligation;request:string|null;order:Order|null;observation:OrderEvidence|null;uncertain:boolean;submitted:boolean;
  payment:Payment|null;attempts:Map<string,Payment>;split:Split|null;settlements:Map<string,Settlement>;
  settled:number;adjustments:Adjustment[];discrepancies:Discrepancy[];latest:Payment|null
}
const totals=()=>({agreed:BigInt(0),outstanding:BigInt(0),recognized:BigInt(0),awaitingSettlement:BigInt(0),settled:BigInt(0),commission:BigInt(0)})
type Totals=ReturnType<typeof totals>
function amounts(s:FinancialState|undefined):Totals{
  if(!s)return totals()
  const terms=s.obligation.terms,recognized=s.payment?BigInt(terms.creator):BigInt(0),settled=BigInt(s.settled)
  return {agreed:BigInt(terms.compensation),outstanding:s.payment?BigInt(0):BigInt(terms.payerTotal),
    recognized,awaitingSettlement:recognized-settled,settled,commission:s.payment?BigInt(terms.commission):BigInt(0)}
}
export type FinancialAuthority={actor:Actor;canPay:boolean}
export type CampaignEvent={
  id:string; type:string; target:string; actor:string; organization:string; recipient:Party|null; occurredAt:string; revision:number
}
const validTime=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=8.64e15
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
const providerKey=(environment:Environment,id:string)=>JSON.stringify([environment,id])
const paymentKey=(p:Payment)=>providerKey(p.environment,p.reference)
const unavailable=()=>Error('Campaign payment unavailable.')
const reference=(value:string)=>typeof value==='string'&&value.length>0&&value.length<=512
const seenPayment=(old:Payment,next:Payment)=>old.order===next.order&&old.amount===next.amount&&old.currency===next.currency
export class CampaignLedger {
  private readonly states=new Map<string,FinancialState>()
  private readonly owners=new Map<string,string[]>()
  private readonly aggregates=new Map<string,Totals>()
  private readonly orders=new Map<string,string>()
  private readonly payments=new Map<string,Payment>()
  private readonly settledRefs=new Map<string,string>()
  private readonly receipts=new Map<string,Event>()
  private readonly issues=new Map<string,Discrepancy>()
  private readonly history:Event[]=[]
  private readonly movements:Movement[]=[]
  private readonly messages:CampaignEvent[]=[]
  get revision(){return this.history.length}
  get records():readonly Event[]{return this.history}
  get journal():readonly Movement[]{return this.movements}
  get outbox():readonly CampaignEvent[]{return this.messages}
  get discrepancies(){return [...this.issues.values()]}
  obligation(id:string){return this.states.get(id)?.obligation??null}
  payment(environment:Environment,reference:string){return this.payments.get(providerKey(environment,reference))??null}
  order(id:string){return this.states.get(id)?.order??null}
  orderById(id:string){return this.order(this.orders.get(id)??'')}
  orderEvidence(id:string){return this.states.get(id)?.observation??null}
  settlement(id:string,reference:string){return this.states.get(id)?.settlements.get(reference)??null}
  split(id:string){return this.states.get(id)?.split??null}
  private attend(state:FinancialState|undefined,code:Issue,ref:string){
    const obligation=state?.obligation.id??'',id=JSON.stringify([code,obligation,ref])
    if(this.issues.has(id))return
    const issue={id,code,obligation,reference:ref}
    this.issues.set(id,issue)
    state?.discrepancies.push(issue)
  }
  private post(state:FinancialState,ref:string,id:string,entries:Entry[]){
    this.movements.push({id,obligation:state.obligation.id,reference:ref,entries:balanced(entries)})
  }
  private apply(event:Event){
    const {type,value,obligation:id,actor,at}=event
    const state=this.states.get(id)
    if(!reference(actor)||!validTime(at))throw unavailable()
    if(type==='webhook-received')return
    if(type==='provider-discrepancy'){
      const {code,reference:ref}=value as {code:Issue;reference:string}
      if(!reference(ref)||!['unknown-order','order-mismatch','missing-order','provider-incomplete','settlement-mismatch'].includes(code))throw unavailable()
      this.attend(state,code,ref);return
    }
    if(type==='obligation-created'){
      const o=value as Obligation
      if(state||!o||o.id!==id||!reference(o.agreement)||!reference(o.creator)||!reference(o.payer.id)||
         !['brand','agent'].includes(o.payer.side)||!Number.isSafeInteger(o.offerVersion)||o.offerVersion<1||
         o.installment.paise!==o.terms.compensation||!equal(o.terms,allocate(o.terms.compensation,o.terms.policy)))throw unavailable()
      this.states.set(id,{obligation:o,request:null,order:null,observation:null,uncertain:false,submitted:false,payment:null,attempts:new Map(),
        split:null,settlements:new Map(),settled:0,adjustments:[],discrepancies:[],latest:null})
      for(const owner of [o.payer,{side:'creator' as const,id:o.creator}]){
        const key=partyKey(owner),ids=this.owners.get(key)??[]
        ids.push(id);this.owners.set(key,ids)
      }
      return
    }
    if(type==='payment-observed'){
      const p=value as Payment
      if(!p||!reference(p.reference)||!reference(p.order)||!validTime(p.at)||!isMoney(p.amount)||
        !['simulator','sandbox'].includes(p.environment)||!['pending','failed','success'].includes(p.status))throw unavailable()
      const key=paymentKey(p),prior=this.payments.get(key)
      if(prior&&!seenPayment(prior,p)){this.attend(state,'payment-conflict',p.reference);return}
      if(prior&&(prior.status==='success'||prior.status==='failed'&&p.status==='pending'))return
      this.payments.set(key,p)
      if(!state||state.order?.id!==p.order||state.order.environment!==p.environment){
        this.attend(state,'unknown-order',p.reference)
        if(p.status==='success'&&p.currency==='INR'&&p.amount)this.movements.push({id:event.id,obligation:'',reference:p.reference,
          entries:[{account:'provider-clearing',paise:p.amount},{account:'unallocated',paise:-p.amount}]})
        return
      }
      state.attempts.set(key,p)
      if(!state.latest||p.at>=state.latest.at)state.latest=p
      if(p.status!=='success')return
      const terms=state.obligation.terms
      const matched=state.observation&&state.observation.currency===p.currency&&p.amount===terms.payerTotal&&p.currency===terms.currency
      if(!matched||state.payment){
        this.attend(state,!matched?'payment-mismatch':'excess-collection',p.reference)
        if(p.currency==='INR'&&p.amount)this.post(state,p.reference,event.id,[
          {account:'provider-clearing',paise:p.amount},{account:'unallocated',paise:-p.amount}])
        return
      }
      state.payment=p;state.uncertain=false
      this.post(state,p.reference,event.id,[{account:'provider-clearing',paise:p.amount},
        {account:'creator-payable',paise:-terms.creator},{account:'platform-commission',paise:-terms.commission}])
      return
    }
    if(!state)throw unavailable()
    switch(type){
      case 'payment-requested':
        if(state.request)throw unavailable()
        state.request=event.id
        return
      case 'checkout-prepared':{
        const order=value as Order
        if(!order||!state.request||state.order||this.orders.has(order.id)||order.obligation!==id||
          order.amount!==state.obligation.terms.payerTotal||order.currency!=='INR'||order.purpose!=='campaign'||
          partyKey(order.payer)!==partyKey(state.obligation.payer)||order.actor!==actor)throw unavailable()
        this.orders.set(order.id,id);state.order=order
        return
      }
      case 'checkout-uncertain':
        if(!state.order)throw unavailable()
        state.uncertain=true
        return
      case 'checkout-submitted':
        if(!state.order||state.submitted)throw unavailable()
        state.submitted=true
        return
      case 'order-observed':{
        const o=value as OrderEvidence,order=state.order
        if(!o||!order||o.id!==order.id||o.amount!==order.amount||o.currency!==order.currency||
          o.environment!==order.environment||o.customer!==order.payer.id||!reference(o.reference)||!['active','paid','expired'].includes(o.status)||
          state.observation&&state.observation.reference!==o.reference){
          this.attend(state,'order-mismatch',o?.id??id);return
        }
        if(state.observation?.status==='paid'&&o.status!=='paid'||state.observation?.status==='expired'&&o.status==='active')return
        state.observation=o;state.uncertain=false
        return
      }
      case 'split-prepared':
      case 'split-observed':{
        const split=value as Split,prior=state.split
        if(!split||!state.payment||split.order!==state.order?.id||split.payment!==state.payment.reference||
           split.amount!==state.obligation.terms.creator||split.currency!=='INR'||split.creator!==state.obligation.creator||
           (prior&&(prior.id!==split.id||prior.vendor!==split.vendor||prior.reference!==null&&prior.reference!==split.reference))||
           (type==='split-prepared'&&(prior||split.status!=='prepared'))||
           (type==='split-observed'&&(!prior||split.status==='prepared'||split.status==='confirmed'&&!split.reference))){
          this.attend(state,'split-mismatch',split?.id??id);return
        }
        if(prior?.status!=='confirmed')state.split=split
        return
      }
      case 'settlement-observed':{
        const observation=value as Settlement,split=state.split
        if(!observation||!reference(observation.reference)||!validTime(observation.at))throw unavailable()
        const ref=providerKey(observation.environment,observation.reference),prior=state.settlements.get(observation.reference)
        if(split?.status!=='confirmed'||observation.split!==split.id||observation.vendor!==split.vendor||
          observation.currency!==split.currency||observation.environment!==state.order?.environment||
          !isMoney(observation.amount)||!observation.amount||observation.amount>split.amount||
          !['pending','processing','settled','failed','returned'].includes(observation.status)||
          this.settledRefs.has(ref)&&this.settledRefs.get(ref)!==id||prior&&prior.amount!==observation.amount){
          this.attend(state,'settlement-mismatch',observation.reference);return
        }
        if(prior?.status==='settled'){
          if(observation.status==='returned')this.attend(state,'adjustment-review',observation.reference)
          return
        }
        if(prior&&prior.at>observation.at)return
        if(observation.status==='settled'){
          if(BigInt(state.settled)+BigInt(observation.amount)>BigInt(split.amount)){
            this.attend(state,'settlement-mismatch',observation.reference);return
          }
          state.settled+=observation.amount
          this.post(state,observation.reference,event.id,[{account:'creator-payable',paise:observation.amount},{account:'provider-clearing',paise:-observation.amount}])
        }
        this.settledRefs.set(ref,id);state.settlements.set(observation.reference,observation)
        return
      }
      case 'adjustment-observed':{
        const a=value as Adjustment
        if(!a||!reference(a.reference)||!validTime(a.at)||!isMoney(a.amount)||a.currency!=='INR'||
          this.payment(a.environment,a.payment)?.order!==state.order?.id||!state.order)throw unavailable()
        state.adjustments.push(a);this.attend(state,'adjustment-review',a.reference)
        return
      }
      default:throw unavailable()
    }
  }
  private append(event:Event){
    const previous=this.receipts.get(event.id)
    if(previous){
      if(!equal(previous,event))throw Error('Campaign operation reference conflict.')
      return false
    }
    const saved=structuredClone(event)
    const prior=this.states.get(event.obligation)
    const before=amounts(prior),collected=!!prior?.payment,splitConfirmed=prior?.split?.status==='confirmed'
    const discrepancyCount=this.issues.size
    this.apply(saved)
    const state=this.states.get(event.obligation)
    if(state){
      const after=amounts(state)
      for(const party of [state.obligation.payer,{side:'creator' as const,id:state.obligation.creator}]){
        const key=partyKey(party),aggregate=this.aggregates.get(key)??totals()
        for(const field of Object.keys(after) as (keyof Totals)[])aggregate[field]+=after[field]-before[field]
        this.aggregates.set(key,aggregate)
      }
    }
    this.receipts.set(saved.id,saved)
    this.history.push(saved)
    const creator=state?{side:'creator' as const,id:state.obligation.creator}:null
    const emit=(type:string,recipient:Party|null)=>this.messages.push({id:saved.id+'/'+type,type,target:saved.obligation,
      actor:saved.actor,organization:state?.obligation.payer.id??'',recipient,occurredAt:new Date(saved.at).toISOString(),revision:this.revision})
    if(state){
      if(saved.type==='obligation-created'||saved.type==='payment-requested')emit(saved.type,saved.type==='payment-requested'?state.obligation.payer:creator)
      if(!collected&&state.payment){
        emit('payment-collected',state.obligation.payer)
        emit('commission-allocated',null)
        emit('creator-earnings-recognized',creator)
      }
      if(saved.type==='payment-observed'&&!state.payment&&(saved.value as Payment).status==='failed'&&
        state.attempts.get(paymentKey(saved.value as Payment))?.at===saved.at)emit('payment-failed',state.obligation.payer)
      if(!splitConfirmed&&state.split?.status==='confirmed')emit('split-confirmed',creator)
      if(saved.type==='settlement-observed'&&state.settlements.get((saved.value as Settlement).reference)?.at===saved.at)
        emit(BigInt(state.settled)>before.settled&&state.settled===state.obligation.terms.creator?'settlement-completed':'settlement-updated',creator)
    }
    if(this.issues.size>discrepancyCount)emit('reconciliation-required',null)
    return true
  }
  create(auth:FinancialAuthority,o:Obligation,now:number){
    if(!auth.canPay||auth.actor.side==='creator'||!owns(o,{side:auth.actor.side,id:auth.actor.participant}))throw unavailable()
    const prior=this.states.get(o.id)?.obligation
    if(prior){
      if(prior.agreement!==o.agreement||prior.offerVersion!==o.offerVersion||prior.creator!==o.creator||
        partyKey(prior.payer)!==partyKey(o.payer)||prior.terms.compensation!==o.terms.compensation||
        prior.collaboration!==o.collaboration||prior.campaign!==o.campaign)throw unavailable()
      return prior
    }
    this.append({id:'obligation/'+o.id,type:'obligation-created',obligation:o.id,actor:auth.actor.user,at:now,value:o})
    return this.states.get(o.id)!.obligation
  }
  private payer(auth:FinancialAuthority,id:string){
    const state=this.states.get(id)
    if(!state||!auth.canPay||auth.actor.side==='creator'||!owns(state.obligation,{side:auth.actor.side,id:auth.actor.participant}))throw unavailable()
    return state
  }
  request(auth:FinancialAuthority,id:string,now:number){
    const s=this.payer(auth,id)
    if(s.request)return
    this.append({id:'request/'+id,type:'payment-requested',obligation:id,actor:auth.actor.user,at:now,value:null})
  }
  checkout(auth:FinancialAuthority,id:string,identity:{id:string;operation:string},environment:Environment,now:number){
    const s=this.payer(auth,id)
    if(s.payment)throw unavailable()
    const receipt=this.receipts.get('checkout/'+identity.operation)
    if(receipt&&receipt.obligation!==id)throw Error('Campaign operation reference conflict.')
    if(s.order){
      if(s.order.environment!==environment)throw unavailable()
      return s.order
    }
    const o=s.obligation, order:Order={...identity,obligation:id,actor:auth.actor.user,payer:o.payer,environment,
      purpose:'campaign',amount:o.terms.payerTotal,currency:o.terms.currency}
    this.append({id:'checkout/'+identity.operation,type:'checkout-prepared',obligation:id,actor:auth.actor.user,at:now,value:order})
    return order
  }
  uncertain(order:Order,now:number){
    if(!equal(this.order(order.obligation),order))throw unavailable()
    const id='uncertain/'+order.id+'/'+now
    return this.append({id,type:'checkout-uncertain',obligation:order.obligation,actor:'provider',at:now,value:null})
  }
  claimCreation(order:Order,now:number){
    const s=this.states.get(order.obligation)
    if(!s?.order||!equal(s.order,order))throw unavailable()
    if(s.submitted||s.observation||s.uncertain)return false
    return this.append({id:'create-order/'+order.id,type:'checkout-submitted',obligation:order.obligation,actor:order.actor,at:now,value:null})
  }
  hasWebhook(digest:string){return this.receipts.has('webhook/'+digest)}
  recordWebhook(digest:string,id:string,now:number){
    if(!/^[a-f\d]{64}$/.test(digest))throw unavailable()
    if(this.hasWebhook(digest))return false
    return this.append({id:'webhook/'+digest,type:'webhook-received',obligation:id,actor:'provider',at:now,value:null})
  }
  reportDiscrepancy(id:string,code:'unknown-order'|'order-mismatch'|'missing-order'|'provider-incomplete'|'settlement-mismatch',reference:string,now:number){
    const key='discrepancy/'+JSON.stringify([id,code,reference])
    if(this.receipts.has(key))return false
    return this.append({id:key,type:'provider-discrepancy',obligation:id,actor:'provider',at:now,value:{code,reference}})
  }
  observeOrder(o:OrderEvidence,now:number){
    const id=this.orders.get(o.id)
    if(!id){this.attend(undefined,'unknown-order',o.id);return false}
    const prior=this.states.get(id)?.observation
    if(equal(prior,o))return false
    // Retain bounded financial evidence without persisting hosted session credentials.
    const {session:_,...evidence}=o
    const safe={...evidence,session:null}
    if(equal(prior,safe))return false
    return this.append({id:'order/'+JSON.stringify([o.id,safe]),type:'order-observed',obligation:id,actor:'provider',at:now,value:safe})
  }
  observePayment(payment:Payment){
    const id=this.orders.get(payment.order)??''
    return this.append({id:'payment/'+JSON.stringify(payment),type:'payment-observed',obligation:id,actor:'provider',at:payment.at,value:payment})
  }
  prepareSplit(id:string,vendors:VendorDirectory,now:number){
    const s=this.states.get(id)
    if(!s?.payment||!s.order)throw unavailable()
    const vendor=vendors.find(s.obligation.creator,s.order.environment)
    if(!vendor||vendor.creator!==s.obligation.creator||vendor.environment!==s.order.environment||
       vendor.verification!=='verified'||vendor.onboarding!=='active'||!vendor.settlementEligible||
       !reference(vendor.reference)||s.obligation.terms.creator===0)throw unavailable()
    if(s.split){
      if(s.split.vendor!==vendor.reference)throw unavailable()
      return s.split
    }
    const split:Split={id:'split/'+s.payment.reference,order:s.order.id,payment:s.payment.reference,vendor:vendor.reference,
      creator:vendor.creator,amount:s.obligation.terms.creator,currency:'INR',method:'after-payment',status:'prepared',reference:null}
    this.append({id:split.id,type:'split-prepared',obligation:id,actor:'allocation',at:now,value:split})
    return split
  }
  observeSplit(id:string,split:Split,now:number){
    const previous=this.states.get(id)?.split
    const eventId='split-observation/'+JSON.stringify(split)
    if(equal(previous,split)||this.receipts.has(eventId))return false
    return this.append({id:eventId,type:'split-observed',obligation:id,actor:'provider',at:now,value:split})
  }
  observeSettlement(id:string,settlement:Settlement){
    return this.append({id:'settlement/'+JSON.stringify(settlement),type:'settlement-observed',obligation:id,actor:'provider',at:settlement.at,value:settlement})
  }
  observeAdjustment(id:string,adjustment:Adjustment){
    return this.append({id:'adjustment/'+JSON.stringify(adjustment),type:'adjustment-observed',obligation:id,actor:'provider',at:adjustment.at,value:adjustment})
  }
  rows(party:Party,offset=0,limit=8){
    if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>50)throw unavailable()
    const ids=this.owners.get(partyKey(party))??[]
    const end=Math.max(0,ids.length-offset)
    return {total:ids.length,rows:ids.slice(Math.max(0,end-limit),end).reverse().map(id=>this.view(party,id)!)}
  }
  summary(party:Party){return {...(this.aggregates.get(partyKey(party))??totals())}}
  view(party:Party,id:string){
    const s=this.states.get(id)
    if(!s||!owns(s.obligation,party))return null
    const attempts=[...s.attempts.values()],latest=s.latest
    const phase=s.payment?'Collection verified':s.uncertain||s.discrepancies.length||s.observation?.status==='paid'?'Reconciliation required':
      s.observation?.status==='expired'?'Expired':latest?.status==='failed'?'Failed':
      latest?.status==='pending'?'Payment pending':s.order?'Checkout initiated':s.request?'Awaiting payment':'Created'
    const settlements=[...s.settlements.values()],settlement=settlements.at(-1)?.status
    const status=s.settled===s.obligation.terms.creator&&s.payment&&s.settled>0?'Settled':
      settlement??(s.split?.status==='confirmed'?'eligible':'not eligible')
    return {obligation:structuredClone(s.obligation),phase,paid:s.payment?.amount??0,settled:s.settled,
      outstanding:s.payment?0:s.obligation.terms.payerTotal,recognized:s.payment?s.obligation.terms.creator:0,
      awaitingSettlement:s.payment?safePaise(BigInt(s.obligation.terms.creator)-BigInt(s.settled)):0,settlement:status,
      split:s.split?.status??null,attempts:attempts.slice(-10).reverse().map(p=>({at:p.at,amount:p.amount,currency:p.currency,status:p.status})),
      issues:s.discrepancies.length,adjustments:s.adjustments.length}
  }
  encode(){return JSON.stringify({version:1,events:this.history})}
  static restore(raw:string|null){
    const result=new CampaignLedger()
    if(raw===null)return result
    const log=JSON.parse(raw)
    if(log?.version!==1||!Array.isArray(log.events))throw unavailable()
    for(const event of log.events as Event[])if(!result.append(event))throw unavailable()
    return result
  }
}
