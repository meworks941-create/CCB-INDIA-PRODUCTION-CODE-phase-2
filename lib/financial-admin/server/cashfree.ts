import {authenticateCashfree} from '../../billing/server/raw-signature.ts'
import {decimalAmount,toPaise} from '../../billing/offers.ts'
import type {RefundObservation} from '../contracts.ts'

export const refundApiVersion='2026-01-01'
export const refundWebhookVersion='2025-01-01'
const sandbox='https://sandbox.cashfree.com/pg/orders/'
type Target={refund:string;reference:string;order:string;payment:string;amount:number;source:'campaign'|'subscription';split:boolean}
const ref=(value:unknown)=>{
 if(typeof value!=='string'||!/^[-\w]{1,128}$/.test(value))throw Error('Malformed refund reference.')
 return value
}
function object(value:unknown):Record<string,unknown>{
 if(typeof value!=='object'||value===null||Array.isArray(value))throw Error('Malformed refund evidence.')
 return value as Record<string,unknown>
}
function decode(text:string):unknown{
 return JSON.parse(text,(key:string,value:unknown,ctx?:{source?:string})=>{
  if(['refund_amount','cf_payment_id','cf_refund_id'].includes(key)&&typeof value==='number'){
   if(!ctx?.source)throw Error('Exact refund evidence unavailable.')
   return ctx.source
  }
  return value
 })
}
function route(target:Target){
 if(target.source!=='campaign')throw Error('Subscription refund transport requires separate provider certification.')
 return sandbox+ref(target.order)+'/refunds'
}
function normalize(input:unknown,target:Target,now:number):RefundObservation{
 const data=object(input),amount=toPaise(String(data.refund_amount),'INR')
 const history=String(data.refund_status)
 if(ref(data.refund_id)!==target.reference||ref(data.order_id)!==target.order||ref(data.cf_payment_id)!==target.payment||
    !ref(data.cf_refund_id)||amount!==target.amount||data.refund_currency!=='INR'||
    !['SUCCESS','PENDING','PENDING_APPROVAL','ONHOLD','CANCELLED','REJECTED','FAILED'].includes(history))throw Error('Unmatched refund evidence.')
 const rawTime=history==='SUCCESS'?data.processed_at:data.processed_at??data.created_at
 const at=Date.parse(String(rawTime))
 if(!Number.isSafeInteger(at)||at<0||at>now)throw Error('Unverified refund time.')
 return {refund:target.refund,reference:target.reference,originalPayment:target.payment,order:target.order,amount,currency:'INR',
  environment:'sandbox',status:history==='SUCCESS'?'completed':['CANCELLED','REJECTED','FAILED'].includes(history)?'failed':'processing',at}
}
/** Injected sandbox transport only. The application has no network refund route. */
export class CashfreeRefundAdapter {
 private readonly transport:typeof fetch
 private readonly headers:Readonly<Record<string,string>>
 constructor(auth:{app:string;secret:string},transport:typeof fetch){
  if(typeof window!=='undefined'||!auth.app||!auth.secret||!transport)throw Error('Sandbox refund adapter unavailable.')
  this.headers={'x-client-id':auth.app,'x-client-secret':auth.secret,'x-api-version':refundApiVersion,'content-type':'application/json'}
  this.transport=transport
 }
 private async request(path:string,init:RequestInit){
  const response=await this.transport(path,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)})
  if(!response.ok||!response.body)throw Error('Refund outcome unknown. Retrieve the existing reference.')
  const reader=response.body.getReader(),chunks:Uint8Array[]=[]
  let length=0
  for(;;){
   const part=await reader.read()
   if(part.done)break
   length+=part.value.length
   if(length>65536){await reader.cancel();throw Error('Refund evidence exceeds limit.')}
   chunks.push(part.value)
  }
  return decode(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)))
 }
 async lookup(target:Target,now:number){
  return normalize(await this.request(route(target)+'/'+ref(target.reference),{method:'GET',headers:this.headers}),target,now)
 }
 async submit(target:Target,uuid:string,now:number){
  if(target.split||!/^[-\w]{3,40}$/.test(target.reference)||target.amount<=0||
    !/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(uuid))throw Error('Refund submission requires approved provider terms.')
  const body='{"refund_amount":'+decimalAmount(target.amount)+',"refund_id":'+JSON.stringify(target.reference)+'}'
  const data=await this.request(route(target),{method:'POST',headers:{...this.headers,'x-idempotency-key':uuid},body})
  const row=Array.isArray(data)&&data.length===1?data[0]:data
  const observed=normalize(row,target,now)
  // A submission response is never credited as a completed refund.
  return {...observed,status:'submitted' as const}
 }
}
export function verifyRefundWebhook(raw:Uint8Array,headers:Headers,secret:string,now:number){
 const digest=authenticateCashfree(raw,headers,secret,now,refundWebhookVersion,true)
 const envelope=object(decode(new TextDecoder('utf-8',{fatal:true}).decode(raw)))
 if(envelope.type!=='REFUND_STATUS_WEBHOOK')throw Error('Unsupported refund event.')
 const record=object(object(envelope.data).refund)
 return {digest,order:ref(record.order_id),payment:ref(record.cf_payment_id),reference:ref(record.refund_id)}
}
