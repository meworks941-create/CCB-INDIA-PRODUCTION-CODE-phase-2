import {authenticateCashfree} from '../billing/server/raw-signature.ts'
import {webhookVersion} from '../billing/server/cashfree.ts'
import {campaignWebhookVersion} from '../campaign-payments/server/cashfree.ts'
import {refundWebhookVersion} from '../financial-admin/server/cashfree.ts'
import {validId} from '../billing/ledger.ts'
import type {PoolClient,Client} from 'pg'

// No network route accepts test signatures. Entrypoint for internal worker
// deliveries only. The adapter's second read is independent of the envelope.
export type Channel='subscription'|'campaign'|'refund'
export type Evidence={event:string;kind:'mandate'|'subscription'|'campaign'|'refund'|'settlement'|'split'
 merchant:string;environment:string;reference:string;provider?:string;owner:string;amount:number;currency:string;status:string
 offer?:string;version?:number;cycle?:number;scheduled?:string;anchor?:string;purpose?:string;payment?:string
 collection?:string;obligation?:string;beneficiary?:string;vendor?:string;split?:string}
const versions={subscription:webhookVersion,campaign:campaignWebhookVersion,refund:refundWebhookVersion}
const fields=['kind','merchant','environment','reference','provider','owner','amount','currency','status','offer','version','cycle','scheduled','anchor','purpose','payment','collection','obligation','beneficiary','vendor','split'] as const
export async function verifyDelivery(channel:Channel,raw:Uint8Array,headers:Headers,secret:string,now:number,
 lookup:(reference:string,payment?:string)=>Promise<Evidence|null>){
 const digest=authenticateCashfree(raw,headers,secret,now,versions[channel],true)
 const row:Evidence=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(raw))
 if(!row||row.environment!=='internal_test'||row.merchant!=='ccb-controlled-v1'||!validId(row.event)||!validId(row.owner)||!validId(row.reference)||
  !Number.isSafeInteger(row.amount)||row.amount<0||!validId(row.status)||!validId(row.currency)||
  !({campaign:['campaign','settlement','split'],subscription:['subscription','mandate'],refund:['refund']}[channel]).includes(row.kind)||
  (row.kind!=='mandate'&&!validId(row.payment))||row.cycle!=null&&(!Number.isInteger(row.cycle)||row.cycle<0||row.cycle>2399))throw Error('Invalid evidence')
 for(const name of ['vendor','split','provider','beneficiary','collection','obligation','offer','purpose'] as const){
  if(row[name]!==undefined&&!validId(row[name]))throw Error('Invalid provider reference')
 }
 const fact=await lookup(row.reference,row.payment)
 const verified=!!fact&&fields.every(k=>row[k]===fact[k])
 const safe=Object.fromEntries(fields.map(k=>[k,row[k]]))
 return {digest,observation:{...safe,event:row.event,verified}}
}
export async function persistDelivery(db:PoolClient|Client,delivery:Awaited<ReturnType<typeof verifyDelivery>>){
 return (await db.query('select ccb_private.p14_evidence($1,$2) result',[delivery.observation,delivery.digest])).rows[0].result as string
}

