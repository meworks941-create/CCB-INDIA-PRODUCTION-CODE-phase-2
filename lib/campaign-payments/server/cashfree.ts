import {authenticateCashfree} from '../../billing/server/raw-signature.ts'
import {decimalAmount,toPaise} from '../../billing/offers.ts'
import type {CampaignProvider,Order,OrderEvidence,Payment,Split} from '../contracts.ts'
import {synchronizeOrder,type CampaignRepository} from '../service.ts'

export const campaignApiVersion='2025-01-01'
export const campaignWebhookVersion='2025-01-01'
export const easySplitReadVersion='2026-01-01'
const url='https://sandbox.cashfree.com/pg'
const exactFields=new Set(['order_amount','payment_amount','refund_amount','split_amount'])
const amounts=new Set([...exactFields,'cf_order_id','cf_payment_id','settlement_amount','settlement_id','cf_settlement_id'])
function decode(raw:string):unknown{
  return JSON.parse(raw,(key:string,value:unknown,ctx?:{source?:string})=>{
    if(amounts.has(key)&&typeof value==='number'){
      if(!ctx?.source)throw Error('Exact provider value unavailable.')
      return ctx.source
    }
    return value
  })
}
function object(value:unknown):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid provider record.')
  return value as Record<string,unknown>
}
function id(value:unknown):string{
  if(typeof value!=='string'||!/^[-\w]{1,128}$/.test(value))throw Error('Invalid provider reference.')
  return value
}
function orderEvidence(response:unknown,requested:string):OrderEvidence{
  const row=object(response),customer=object(row.customer_details)
  if(row.order_id!==requested||!['ACTIVE','PAID','EXPIRED','TERMINATED','TERMINATION_REQUESTED'].includes(String(row.order_status)))throw Error('Order response mismatch.')
  const status=row.order_status==='PAID'?'paid':row.order_status==='ACTIVE'?'active':'expired'
  const session=typeof row.payment_session_id==='string'&&row.payment_session_id.length<=4096?row.payment_session_id:null
  return {id:requested,reference:id(row.cf_order_id),customer:id(customer.customer_id),amount:toPaise(String(row.order_amount),'INR'),
    currency:String(row.order_currency),environment:'sandbox',status,session:status==='active'?session:null}
}
function paymentEvidence(response:unknown,order:string,reference?:string,fallbackAt?:number):Payment{
  const row=object(response),payment=id(row.cf_payment_id),status=String(row.payment_status)
  const at=typeof row.payment_time==='string'?Date.parse(row.payment_time):fallbackAt
  if((row.order_id!==undefined&&row.order_id!==order)||reference!==undefined&&reference!==payment||
     at===undefined||!Number.isSafeInteger(at)||at<0||
     !['SUCCESS','FAILED','USER_DROPPED','CANCELLED','VOID','PENDING','NOT_ATTEMPTED','FLAGGED'].includes(status))throw Error('Payment response mismatch.')
  return {reference:payment,order,amount:toPaise(String(row.payment_amount),'INR'),currency:String(row.payment_currency),
    environment:'sandbox',status:status==='SUCCESS'?'success':['FAILED','USER_DROPPED','CANCELLED','VOID'].includes(status)?'failed':'pending',at}
}
type GatewayConfig={environment:'sandbox';app:string;secret:string;returnUrl:string;notifyUrl:string;phoneFor:(payer:string)=>string}
export class CashfreeCampaignGateway implements CampaignProvider{
  readonly environment='sandbox' as const
  private readonly config:GatewayConfig
  private readonly transport:typeof fetch
  constructor(config:GatewayConfig,transport:typeof fetch=fetch){
    if(typeof window!=='undefined'||config.environment!=='sandbox'||!config.app||!config.secret||
      ![config.returnUrl,config.notifyUrl].every(value=>new URL(value).protocol==='https:'))throw Error('Campaign gateway configuration unavailable.')
    this.config=config
    this.transport=transport
  }
  private async request(path:string,body?:string,operation?:string,version=campaignApiVersion){
    const headers:Record<string,string>={'x-api-version':version,'x-client-id':this.config.app,
      'x-client-secret':this.config.secret,'Content-Type':'application/json'}
    if(operation){
      if(!/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(operation))throw Error('Invalid order operation.')
      headers['x-idempotency-key']=operation
    }
    try{
      const response=await this.transport(url+path,{method:body?'POST':'GET',headers,body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)})
      if(!response.ok||!response.body)throw Error('Provider unavailable.')
      const reader=response.body.getReader(),chunks:Uint8Array[]=[]
      let length=0
      for(;;){
        const next=await reader.read()
        if(next.done)break
        length+=next.value.length
        if(length>262144){await reader.cancel();throw Error('Provider response too large.')}
        chunks.push(next.value)
      }
      return decode(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)))
    }catch{throw Error('Provider outcome unavailable. Verify the original order.')}
  }
  async create(order:Order){
    if(order.environment!=='sandbox'||order.purpose!=='campaign'||order.currency!=='INR'||order.amount<100||
       !/^[-\w]{3,45}$/.test(order.id))throw Error('Unsupported checkout order.')
    const phone=this.config.phoneFor(id(order.payer.id))
    if(!/^\d{10}$/.test(phone))throw Error('Payer contact unavailable.')
    const rest=JSON.stringify({order_id:id(order.id),order_currency:order.currency,
      customer_details:{customer_id:order.payer.id,customer_phone:phone},order_meta:{return_url:this.config.returnUrl,notify_url:this.config.notifyUrl}})
    // Write the validated INR lexeme directly as the API's JSON number.
    const body='{"order_amount":'+decimalAmount(order.amount)+','+rest.slice(1)
    return orderEvidence(await this.request('/orders',body,order.operation),order.id)
  }
  async lookup(order:string){return orderEvidence(await this.request('/orders/'+id(order)),order)}
  async payment(order:string,ref:string){return paymentEvidence(await this.request('/orders/'+id(order)+'/payments/'+id(ref)),order,ref)}
  async payments(order:string){
    const rows=await this.request('/orders/'+id(order)+'/payments')
    if(!Array.isArray(rows)||rows.length>50)throw Error('Provider payment set needs manual reconciliation.')
    return rows.map(row=>paymentEvidence(row,order))
  }
  /** Order-level split evidence can confirm the allocation. The vendor's
   * settlement ID alone cannot verify bank receipt. */
  async splitEvidence(order:Order,split:Split){
    if(order.environment!=='sandbox'||order.id!==split.order||split.currency!==order.currency||
       split.amount<=0||split.amount>order.amount)throw Error('Invalid split scope.')
    const data=object(await this.request('/easy-split/orders/'+id(order.id),undefined,undefined,easySplitReadVersion))
    const settlement=object(data.settlement)
    if(settlement.order_id!==order.id||settlement.cf_payment_id!==split.payment||settlement.order_currency!==order.currency||
       toPaise(String(settlement.order_amount),'INR')!==order.amount||!Array.isArray(data.vendors)||data.vendors.length>50)
       throw Error('Unmatched Easy Split order.')
    const vendors=data.vendors.map(object).filter(vendor=>vendor.vendor_id===split.vendor)
    if(vendors.length!==1||toPaise(String(vendors[0].settlement_amount),'INR')!==split.amount)throw Error('Unmatched Easy Split allocation.')
    return {split:{...split,status:'confirmed' as const,reference:id(vendors[0].settlement_id)},settlements:[]}
  }
}
const events={PAYMENT_SUCCESS_WEBHOOK:'success',PAYMENT_FAILED_WEBHOOK:'failed',PAYMENT_USER_DROPPED_WEBHOOK:'failed'} as const
export function verifyCampaignWebhook(raw:Uint8Array,headers:Headers,secret:string,now:number){
  const digest=authenticateCashfree(raw,headers,secret,now,campaignWebhookVersion,true)
  const body=object(decode(new TextDecoder('utf-8',{fatal:true}).decode(raw))),event=String(body.type)
  if(!Object.hasOwn(events,event))throw Error('Unsupported campaign event.')
  const data=object(body.data),order=object(data.order),orderId=id(order.order_id),at=Date.parse(String(body.event_time))
  if(!Number.isSafeInteger(at)||at<0||at>now+300000)throw Error('Invalid campaign event time.')
  const payment=paymentEvidence(data.payment,orderId,undefined,at)
  if(payment.status!==events[event as keyof typeof events])throw Error('Conflicting campaign event outcome.')
  return {digest,event,order:orderId,orderAmount:toPaise(String(order.order_amount),'INR'),currency:String(order.order_currency),payment}
}

/** Server-side contract only. A webhook is a lookup trigger. Provider retrieval
 * independently authenticates environment, current order and payment identity. */
export async function processCampaignWebhook(repository:CampaignRepository,provider:CampaignProvider,raw:Uint8Array,
  headers:Headers,secret:string,now:number){
  if(provider.environment!=='sandbox')throw Error('Wrong webhook environment.')
  const message=verifyCampaignWebhook(raw,headers,secret,now)
  const context=await repository.transact(ledger=>({seen:ledger.hasWebhook(message.digest),order:ledger.orderById(message.order)}))
  if(context.seen)return 'duplicate'
  if(!context.order||context.order.environment!==provider.environment){
    await repository.transact(ledger=>ledger.reportDiscrepancy('','unknown-order',message.order,now))
    return 'unmatched'
  }
  if(context.order.amount!==message.orderAmount||message.currency!==context.order.currency){
    await repository.transact(ledger=>ledger.reportDiscrepancy(context.order!.obligation,'order-mismatch',message.order,now))
    return 'mismatch'
  }
  await synchronizeOrder(repository,provider,context.order,now,{payment:message.payment.reference,webhook:message.digest})
  return await repository.transact(ledger=>ledger.hasWebhook(message.digest))?'observed':'mismatch'
}
