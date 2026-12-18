import {authenticateCashfree} from './raw-signature.ts'
import {validId,type Attempt,type Payment} from '../ledger.ts'
import {toPaise} from '../offers.ts'
import type {Contact,ProviderSubscription,SubscriptionProvider} from '../provider.ts'
export const apiVersion='2025-01-01',webhookVersion='2025-01-01'
const base='https://sandbox.cashfree.com/pg/subscriptions'
type Obj=Record<string,unknown>
function object(v:unknown):Obj{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Malformed provider data.');return v as Obj}
function id(v:unknown){if(!validId(v))throw Error('Malformed provider reference.');return v}
function date(v:unknown){
  const match=typeof v==='string'&&/^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(v)
  if(!match)throw Error('Unconfirmed provider time.')
  const year=Number(match[1]),month=Number(match[2]),day=Number(match[3])
  if(month<1||month>12||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate())throw Error('Invalid provider calendar date.')
  return Date.parse(v as string)
}
function decoded(raw:string):unknown{
  // Node 24 exposes the original numeric lexeme. Never reconstruct accounting decimals from a float.
  return JSON.parse(raw,(k:string,v:unknown,c?:{source?:string})=>{
    if(k==='payment_amount'&&typeof v==='number'){
      if(!c?.source)throw Error('Exact decimal parsing unavailable.')
      return c.source
    }
    return v
  })
}
function subscription(data:Obj,expected:string):ProviderSubscription{
  if(data.subscription_id!==expected||typeof data.subscription_status!=='string')throw Error('Unmatched provider subscription.')
  const terms=data.plan_details?object(data.plan_details):{}
  return {id:expected,reference:id(data.cf_subscription_id),status:data.subscription_status,
    session:typeof data.subscription_session_id==='string'?data.subscription_session_id:null,
    plan:typeof terms.plan_id==='string'?terms.plan_id:null,currency:typeof terms.plan_currency==='string'?terms.plan_currency:null}
}
export type PaymentObservation=Payment & {merchantPayment:string}
function payment(d:Obj,merchant:string,merchantPayment:string):PaymentObservation{
  if(d.subscription_id!==merchant||d.payment_id!==merchantPayment)throw Error('Unmatched provider payment.')
  const status=String(d.payment_status)
  if(!['SUCCESS','FAILED','CANCELLED','PENDING','INITIALIZED'].includes(status))throw Error('Unconfirmed payment status.')
  const currency=typeof d.payment_currency==='string'?d.payment_currency:''
  return {merchant,merchantPayment,providerRef:id(d.cf_subscription_id),ref:id(d.cf_payment_id),environment:'sandbox',
    status:status==='SUCCESS'?'success':['FAILED','CANCELLED'].includes(status)?'failed':'pending',
    purpose:d.payment_type==='CHARGE'?'charge':d.payment_type==='AUTH'?'authorization':'unknown',
    // Parse paise for the supported INR integration; missing currency is independently reconciled.
    amount:toPaise(String(d.payment_amount),'INR'),currency,
    scheduled:d.payment_schedule_date?date(d.payment_schedule_date):null,at:date(d.payment_initiated_date)}
}
export class CashfreeSandbox implements SubscriptionProvider{
  private readonly app:string
  private readonly secret:string
  private readonly transport:typeof fetch
  private readonly returnUrl:string
  constructor(config:{environment:'sandbox';app:string;secret:string;returnUrl:string},transport=fetch){
    if(typeof window!=='undefined'||config.environment!=='sandbox'||!config.app||!config.secret||!config.returnUrl.startsWith('https://'))throw Error('Unsafe billing configuration.')
    this.app=config.app;this.secret=config.secret;this.returnUrl=config.returnUrl;this.transport=transport
  }
  private async request(path:string,body?:object,operation?:string){
    const headers:Record<string,string>={'x-api-version':apiVersion,'x-client-id':this.app,'x-client-secret':this.secret,'Content-Type':'application/json'}
    if(operation){
      if(!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(operation))throw Error('Expected stable UUID operation.')
      headers['x-idempotency-key']=operation
    }
    try {
      const response=await this.transport(base+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)})
      if(!response.ok)throw Error('Unavailable')
      const reader=response.body?.getReader()
      if(!reader)throw Error('Missing provider response')
      const chunks:Uint8Array[]=[]
      let size=0
      for(;;){
        const part=await reader.read()
        if(part.done)break
        size+=part.value.byteLength
        if(size>262144){await reader.cancel();throw Error('Response limit exceeded')}
        chunks.push(part.value)
      }
      const raw=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))
      return decoded(raw)
    }catch{throw Error('Cashfree response unavailable. Verify provider state before retrying.')}
  }
  async create(a:Attempt,contact:Contact){
    if(a.environment!=='sandbox'||!validId(a.terms.providerPlan)||a.terms.approval!=='approved'||!contact.name||!contact.email||!contact.phone)throw Error('Sandbox offer and customer configuration required.')
    const body={subscription_id:id(a.id),customer_details:{customer_name:contact.name,customer_email:contact.email,customer_phone:contact.phone},
      plan_details:{plan_id:a.terms.providerPlan},subscription_first_charge_time:new Date(a.anchor).toISOString(),subscription_meta:{return_url:this.returnUrl}}
    return subscription(object(await this.request('',body,a.operation)),a.id)
  }
  async lookup(merchant:string){return subscription(object(await this.request('/'+id(merchant))),merchant)}
  async payment(merchant:string,paymentId:string){return payment(object(await this.request('/'+id(merchant)+'/payments/'+id(paymentId))),merchant,paymentId)}
  async payments(merchant:string,offset:number,limit:number){
    if(!Number.isSafeInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>50)throw Error('Invalid provider batch.')
    const rows=await this.request('/'+id(merchant)+'/payments')
    if(!Array.isArray(rows))throw Error('Malformed provider payment list.')
    return rows.slice(offset,offset+limit).map(row=>payment(object(row),merchant,id(object(row).payment_id)))
  }
  async cancel(merchant:string,operation:string){return subscription(object(await this.request('/'+id(merchant)+'/manage',{subscription_id:merchant,action:'CANCEL'},operation)),merchant)}
}
export type Envelope={digest:string;kind:'payment'|'mandate'|'refund'|'unknown';type:string;merchant:string|null;reference:string|null;payment:PaymentObservation|null;at:number}
const financialEvents=new Set(['SUBSCRIPTION_PAYMENT_SUCCESS','SUBSCRIPTION_PAYMENT_FAILED','SUBSCRIPTION_PAYMENT_CANCELLED','SUBSCRIPTION_PAYMENT_NOTIFICATION_INITIATED'])
export function verifyWebhook(raw:Uint8Array,headers:Headers,secret:string,now:number):Envelope{
  const digest=authenticateCashfree(raw,headers,secret,now,webhookVersion)
  const root=object(decoded(new TextDecoder('utf-8',{fatal:true}).decode(raw))),d=object(root.data),type=id(root.type),at=date(root.event_time)
  if(financialEvents.has(type)){
    const merchant=id(d.subscription_id),p=payment(d,merchant,id(d.payment_id))
    if(type==='SUBSCRIPTION_PAYMENT_SUCCESS'&&p.status!=='success'||type!=='SUBSCRIPTION_PAYMENT_SUCCESS'&&p.status==='success')throw Error('Conflicting webhook outcome.')
    return {digest,type,at,kind:'payment',merchant,reference:p.providerRef,payment:p}
  }
  if(type==='SUBSCRIPTION_AUTH_STATUS'||type==='SUBSCRIPTION_STATUS_CHANGED'){
    const details=d.subscription_details?object(d.subscription_details):d
    return {digest,type,at,kind:'mandate',merchant:id(details.subscription_id),reference:id(details.cf_subscription_id),payment:null}
  }
  return {digest,type,at,kind:type==='SUBSCRIPTION_REFUND_STATUS'?'refund':'unknown',merchant:validId(d.subscription_id)?d.subscription_id:null,
    reference:validId(d.cf_payment_id)?d.cf_payment_id:null,payment:null}
}
