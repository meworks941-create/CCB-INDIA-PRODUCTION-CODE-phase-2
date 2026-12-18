import {sameOwner,type Owner,type Principal,type Subscription} from '../entitlements/engine.ts'
import {transition,type EntitlementEvent} from '../entitlements/lifecycle.ts'
import {boundary,purchaseTerms,type Environment,type Offer} from './offers.ts'
import type {Membership} from '../trust-access/policy.ts'

export type Checkout='initiated'|'creation-pending'|'available'|'authorization-pending'|'verification-pending'|'completed'|'failed'|'abandoned'|'expired'|'reconcile'
export type Mandate='pending'|'authorized'|'cancel-requested'|'cancelled'|'ended'
export type Attempt={id:string; operation:string; terms:Offer; anchor:number; expires:number; checkout:Checkout; mandate:Mandate;
  environment:Environment; providerRef:string|null; cancelOperation?:string; cancelledAt:number|null; nextCycle:number}
export type Payment={ref:string; merchant:string; providerRef:string; environment:Environment; purpose:'charge'|'authorization'|'unknown';
  amount:number;currency:string; status:'pending'|'failed'|'success'; scheduled:number|null; at:number}
export type Period={payment:string;cycle:number;start:number;end:number;subscription:string}
export type Issue='unmatched-payment'|'reference-conflict'|'amount-mismatch'|'currency-mismatch'|'unknown-purpose'|'unexpected-cycle'|'duplicate-collection'|'creation-uncertain'|'provider-disagreement'|'reversal'|'missing-webhook'|'unknown-outcome'
export type BillingEventType='checkout.initiated'|'checkout.expired'|'mandate.updated'|'payment.observed'|'payment.verified'|'payment.failed'|'renewal.completed'|'subscription.activated'|'cancellation.requested'|'cancellation.confirmed'|'billing.expired'|'reconciliation.required'
export type Audit={id:string;type:BillingEventType;target:string;actor:string;recipient:string;organization:string;occurredAt:string;revision:number;reference:string;previous:string;result:string}
export type Book={owner:Owner; current:string|null; attempts:Record<string,Attempt>;operations:Record<string,string>;
  payments:Record<string,Payment>;periods:Record<string,Period>;issues:Record<string,Issue>;outbox:Record<string,Audit|EntitlementEvent>;
  deliveries:Record<string,string>;history:string[];access:Subscription|null; revision:number}
export const key=(id:string)=>'$'+id
export const validId=(id:unknown):id is string=>typeof id==='string' && /^[a-zA-Z0-9_.:-]{1,160}$/.test(id)
export const emptyBook=(owner:Owner):Book=>({owner:{...owner},current:null,attempts:{},operations:{},payments:{},periods:{},issues:{},outbox:{},deliveries:{},history:[],access:null,revision:0})
export type Authority={principal:Principal;billingManager:boolean}
export function managementAuthority(principal:Principal,member?:Membership):Authority{
  return {principal,billingManager:principal.owner.workspace==='creator'||(member?.active===true&&member.role==='owner'&&
    member.userId===principal.actor&&member.orgId===principal.owner.id)}
}
export function authorize(owner:Owner,auth:Authority) {
  if(!auth.principal.authorized||!auth.principal.actor||!auth.billingManager||!sameOwner(owner,auth.principal.owner))throw Error('Billing management access required.')
}
export function findAttempt(b:Book,id:string) {
  const a=b.attempts[key(id)]
  if(!a)throw Error('Checkout unavailable for this account.')
  return a
}
function event(b:Book,type:BillingEventType,target:string,ref:string,at:number,actor:string,previous='',result=''){
  const id=JSON.stringify([b.owner.workspace,b.owner.id,type,target,ref])
  b.outbox[id]??={id,type,target,actor,recipient:b.owner.id,organization:b.owner.workspace!=='creator'?b.owner.id:'',
    occurredAt:new Date(at).toISOString(),revision:b.revision+1,reference:ref,previous,result}
}
export function issue(b:Book,kind:Issue,target:string,ref:string,at:number){
  b.issues[JSON.stringify([target,ref,kind])]=kind
  event(b,'reconciliation.required',target,kind+':'+ref,at,'verification','',kind)
}
export function eventExpired(b:Book,a:Attempt,at:number){
  event(b,'checkout.expired',a.id,a.operation,at,'clock',a.checkout,'expired')
}
export function reserve(b:Book,auth:Authority,offerId:string,operation:string,id:string,now:number,env:Environment,catalog?:readonly Offer[]):Attempt {
  authorize(b.owner,auth)
  if(!validId(operation)||!validId(id)||!Number.isSafeInteger(now))throw Error('Invalid checkout identity.')
  const terms=purchaseTerms(offerId,b.owner,catalog)
  const previous=b.operations[key(operation)]
  if(previous){
    const a=findAttempt(b,previous)
    if(a.terms.id!==offerId||a.environment!==env)throw Error('Conflicting checkout operation.')
    return a
  }
  if(b.current){
    const active=findAttempt(b,b.current)
    if(!['cancelled','ended'].includes(active.mandate)||b.access?.end && now<b.access.end){
      if(active.terms.id!==offerId||active.environment!==env||['cancelled','ended'].includes(active.mandate))throw Error('An existing subscription is still in effect.')
      b.operations[key(operation)]=active.id
      return active
    }
  }
  if(b.attempts[key(id)])throw Error('Subscription identity already reserved.')
  const a:Attempt={id,operation,terms,anchor:now,expires:now+15*60000,checkout:'initiated',mandate:'pending',environment:env,providerRef:null,cancelledAt:null,nextCycle:0}
  b.attempts[key(id)]=a;b.operations[key(operation)]=id;b.current=id
  event(b,'checkout.initiated',id,operation,now,auth.principal.actor)
  return a
}
export function bind(b:Book,a:Attempt,reference:string){
  if(!validId(reference)||a.providerRef && a.providerRef!==reference || Object.values(b.attempts).some(other=>other.id!==a.id&&other.environment===a.environment&&other.providerRef===reference))throw Error('Subscription reference mismatch.')
  a.providerRef=reference
  if(['initiated','creation-pending','reconcile'].includes(a.checkout))a.checkout='available'
}
export function mandate(b:Book,a:Attempt,status:'authorized'|'cancelled'|'ended',now:number){
  if(a.mandate===status||a.mandate==='ended'||a.mandate==='cancelled'||a.mandate==='cancel-requested'&&status==='authorized')return
  const before=a.mandate
  a.mandate=status
  if(status==='authorized'&&a.checkout!=='completed')a.checkout='verification-pending'
  if(status!=='authorized'){
    a.cancelledAt=now
    if(a.checkout!=='completed')a.checkout='expired'
  }
  event(b,status==='cancelled'?'cancellation.confirmed':'mandate.updated',a.id,status,now,'provider',before,status)
}
export function requestCancellation(b:Book,a:Attempt,auth:Authority,now:number){
  authorize(b.owner,auth)
  if(b.current!==a.id)throw Error('Subscription is historical.')
  if(['cancel-requested','cancelled','ended'].includes(a.mandate))return
  const previous=a.mandate
  a.mandate='cancel-requested'
  event(b,'cancellation.requested',a.id,a.id,now,auth.principal.actor,previous,a.mandate)
}
function cycleNumber(a:Attempt,scheduled:number|null){
  if(scheduled===null||!Number.isSafeInteger(scheduled))return -1
  const first=new Date(a.anchor),date=new Date(scheduled)
  const months=(date.getUTCFullYear()-first.getUTCFullYear())*12+date.getUTCMonth()-first.getUTCMonth()
  const n=months/(a.terms.count*(a.terms.interval==='month'?1:12))
  return Number.isInteger(n)&&n>=0&&n<=2400&&boundary(a.anchor,a.terms,n)===scheduled?n:-1
}
const cycleKey=(id:string,n:number)=>key(id+'/'+n)
export function settle(b:Book,p:Payment,delivery:string,now:number){
  if(!validId(p.ref)||!validId(p.merchant)||!validId(p.providerRef)||!validId(delivery)||!Number.isSafeInteger(p.at)||!Number.isSafeInteger(p.amount)||p.amount<0||
    !['pending','failed','success'].includes(p.status)||!['simulator','sandbox'].includes(p.environment))throw Error('Malformed payment evidence.')
  const fingerprint=JSON.stringify([p.ref,p.merchant,p.providerRef,p.environment,p.purpose,p.amount,p.currency,p.status,p.scheduled,p.at])
  const seen=b.deliveries[key(delivery)]
  if(seen){if(seen!==fingerprint)issue(b,'reference-conflict',p.merchant,delivery,now);return}
  b.deliveries[key(delivery)]=fingerprint
  const a=b.attempts[key(p.merchant)]
  if(!a || a.providerRef!==p.providerRef||a.environment!==p.environment){issue(b,'unmatched-payment',p.merchant,p.ref,now);return}
  if(p.at>now){issue(b,'provider-disagreement',a.id,p.ref,now);return}
  const pk=key(p.environment+':'+p.ref),prior=b.payments[pk]
  if(prior){
    if(prior.merchant!==p.merchant||prior.currency!==p.currency||prior.amount!==p.amount||prior.scheduled!==p.scheduled||prior.purpose!==p.purpose){issue(b,'reference-conflict',a.id,p.ref,now);return}
    if(prior.status==='success'||prior.status===p.status||p.status==='pending')return
  }
  b.payments[pk]={...p}
  event(b,'payment.observed',a.id,delivery,now,'provider',prior?.status??'unseen',p.status)
  if(!prior||prior.at!==p.at){
    if(prior)b.history.splice(b.history.indexOf(pk),1)
    let lo=0,hi=b.history.length
    while(lo<hi){
      const mid=Math.floor((lo+hi)/2),other=b.payments[b.history[mid]]
      if(other.at<p.at||other.at===p.at&&b.history[mid]<pk)lo=mid+1
      else hi=mid
    }
    b.history.splice(lo,0,pk)
  }
  if(p.status==='failed'){event(b,'payment.failed',a.id,p.ref,now,'provider',prior?.status,p.status);if(!a.nextCycle)a.checkout='failed';return}
  if(p.status!=='success')return
  event(b,'payment.verified',a.id,p.ref,now,'provider',prior?.status,p.status)
  allocateVerified(b,a,p.ref,now)
}
export function allocateVerified(b:Book,a:Attempt,ref:string,now:number){
  const p=b.payments[key(a.environment+':'+ref)]
  if(p?.status!=='success')throw Error('Recorded successful payment required.')
  if(p.merchant!==a.id||p.providerRef!==a.providerRef||p.environment!==a.environment)throw Error('Unmatched financial record.')
  if(p.purpose==='authorization')return
  if(p.purpose!=='charge'){issue(b,'unknown-purpose',a.id,p.ref,now);return}
  if(p.currency!==a.terms.currency){issue(b,'currency-mismatch',a.id,p.ref,now);return}
  if(p.amount!==a.terms.paise){issue(b,'amount-mismatch',a.id,p.ref,now);return}
  const cycle=cycleNumber(a,p.scheduled)
  if(cycle<0||cycle>a.nextCycle || (a.cancelledAt!==null && p.scheduled!==null && p.scheduled>=a.cancelledAt) || b.current!==a.id){issue(b,'unexpected-cycle',a.id,p.ref,now);return}
  const ck=cycleKey(a.id,cycle)
  if(b.periods[ck]){if(b.periods[ck].payment!==p.ref)issue(b,'duplicate-collection',a.id,p.ref,now);return}
  b.periods[ck]={payment:p.ref,cycle,start:p.scheduled!,end:boundary(a.anchor,a.terms,cycle+1),subscription:a.id}
  a.nextCycle=cycle+1;a.checkout='completed'
  event(b,cycle===0?'subscription.activated':'renewal.completed',a.id,p.ref,now,'provider')
}
export function projectAccess(b:Book,now:number){
  if(!b.current)return
  const a=findAttempt(b,b.current),end=a.nextCycle?boundary(a.anchor,a.terms,a.nextCycle):null
  const status=end===null?'pending':now>=end?'expired':a.mandate==='cancelled'||a.mandate==='ended'?'scheduled-cancellation':'active'
  const prior=b.access
  if(prior?.status===status&&prior.end===end&&prior.providerReference===a.id)return
  const next:Subscription={id:'billing/'+b.owner.workspace+'/'+b.owner.id,owner:b.owner,plan:end===null?`${b.owner.workspace}-free`:a.terms.plan,
    status,start:end===null?null:a.anchor,end,revision:(prior?.revision??0)+1,updatedAt:now,providerReference:a.id}
  const result=transition(prior?{state:prior,events:[]}:null,b.owner,next.revision-1,next,'billing',now)
  for(const e of result.events)b.outbox[e.id]=e
  b.access=next
  if(status==='expired')event(b,'billing.expired',a.id,String(end),now,'clock')
}
export function history(b:Book,auth:Authority,offset=0,limit=10){
  authorize(b.owner,auth)
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>50)throw Error('Invalid history page.')
  return b.history.slice(Math.max(0,b.history.length-offset-limit),Math.max(0,b.history.length-offset)).reverse().map(pk=>{
    const p=b.payments[pk],a=findAttempt(b,p.merchant),cycle=cycleNumber(a,p.scheduled),period=b.periods[cycleKey(a.id,cycle)]
    return {reference:p.ref,at:p.at,paise:p.amount,currency:p.currency,status:p.status,purpose:p.purpose,plan:a.terms.plan,version:a.terms.version,coverage:period?.payment===p.ref?period:null,environment:a.environment}
  })
}
