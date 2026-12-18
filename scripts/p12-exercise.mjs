import {randomUUID,createHmac,randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import {run,owner,subject,one,inventory} from './p12-internal.mjs'
import {verifyDelivery,persistDelivery} from '../lib/finance/controlled.ts'
import {allocate,campaignFixturePolicy} from '../lib/campaign-payments/policy.ts'
import {refundAdjustment} from '../lib/financial-admin/allocation.ts'
import {boundary} from '../lib/billing/offers.ts'
import {writeFile,mkdir} from 'node:fs/promises'
const secret=randomBytes(32).toString('hex')
const dest='docs/ccb-engineering/P14-marketplace-finance'
const measurements={}
async function time(label,action,n=6){
 const ms=[];let bytes=0,value
 for(let j=0;j<n;j++){
  const start=performance.now()
  value=await action(j)
  ms.push(performance.now()-start)
  bytes=Buffer.byteLength(JSON.stringify(value??null))
 }
 ms.sort((a,b)=>a-b)
 measurements[label]={n,median:+ms[Math.ceil(n/2)-1].toFixed(3),p95:+ms[Math.ceil(.95*n)-1].toFixed(3),bytes}
 return value
}
export async function exercise(db,reviewers=[]){
 const sql=(q,...a)=>one(db,q,...a)
 const deny=async(fn)=>{
  await db.query('savepoint denied')
  try{await fn();throw new Error('Expected denial')}catch(e){if(!e.code||e.code==='ERR_ASSERTION')throw e}
  finally{await db.query('rollback to denied')}
 }
 const command=(p,cmd,id,rev,v={},op=randomUUID())=>sql('select ccb_private.p13_command($1,$2,$3,$4,$5,$6) result',p,cmd,id,rev,v,op)
 const read=p=>sql('select ccb_private.p14_read($1) result',p)
 const scope=p=>sql('select ccb_private.p12_scope($1) result',p)
 const send=async (input,match=true)=>{
  const row={event:randomUUID(),merchant:'ccb-controlled-v1',environment:'internal_test',status:'success',currency:'INR',...input}
  const raw=Buffer.from(JSON.stringify(row)),stamp=String(Date.now())
  const headers=new Headers({'x-webhook-version':'2025-01-01','x-webhook-timestamp':stamp,'x-webhook-signature':createHmac('sha256',secret).update(stamp).update(raw).digest('base64')})
  const delivery=await verifyDelivery(row.kind==='mandate'?'subscription':['settlement','split'].includes(row.kind)?'campaign':row.kind,raw,headers,secret,Date.now(),async()=>match?structuredClone(row):null)
  await db.query('set local role ccb_p14_controlled')
  const result=await persistDelivery(db,delivery)
  await db.query('reset role')
  return result
 }
 for(let i=0;i<10;i++){
  await subject(db,i)
  const data=await read(owner(i))
  assert.equal(data.scope.plan,inventory[i].kind+'-free')
  assert.equal(data.scope.internal,true)
  assert.equal(data.offers.length,2)
  await deny(()=>read(owner((i+1)%10)))
  await deny(()=>sql('select ccb_private.p14_admin() result'))
  await deny(()=>sql('select ccb_private.p14_export() result'))
 }
 console.log('Ten owners and peer/admin denials passed')
 const p=owner(0)
 await subject(db,0)
 await time('entitlement',()=>scope(p))
 const offer=(await read(p)).offers.find(o=>o.interval==='month')
 const op=randomUUID(),v={accepted:true,terms:offer.terms}
 await deny(()=>command(owner(1),'subscribe',offer.id,1,v))
 await deny(()=>command(p,'subscribe',offer.id,1,{}))
 const sub=await time('subscription reservation',()=>command(p,'subscribe',offer.id,1,v,op),1)
 assert.equal(await command(p,'subscribe',offer.id,1,v,op),sub)
 await deny(()=>command(p,'subscribe',offer.id,1,v))
 assert.equal((await scope(p)).status,'pending')
 const operation=await sql('select provider_operation_ref result from ccb_private.subscription_checkout_attempts where subscription_id=$1',sub)
 const generation=await sql('select ccb_private.p14_claim($1) result',operation)
 assert.equal(await sql('select ccb_private.p14_claim($1) result',operation),null)
 await deny(()=>sql("select ccb_private.p14_finish($1,0,'confirmed') result",operation))
 await sql("select ccb_private.p14_finish($1,$2,'uncertain') result",operation,generation)
 await deny(()=>command(p,'subscribe',offer.id,1,v))
 await db.query("update ccb_private.background_jobs set available_at=now() where work_ref=$1",[operation])
 const retry=await sql('select ccb_private.p14_claim($1) result',operation)
 assert.ok(+retry>+generation)
 await sql("select ccb_private.p14_finish($1,$2,'confirmed') result",operation,retry)
 const anchor=Date.now()-86400000,base={owner:p,offer:'demo-creator-month',version:1,provider:'provider-'+sub,reference:'ccb-'+sub,amount:12345}
 const mandate={...base,kind:'mandate',status:'authorized',anchor:new Date(anchor).toISOString(),amount:0}
 assert.equal(await send(mandate),'authorized')
 assert.equal((await scope(p)).status,'pending')
 const charge={...base,kind:'subscription',purpose:'charge',cycle:0,scheduled:mandate.anchor,payment:randomUUID()}
 assert.equal(await send({...charge,status:'failed'}),'failed')
 assert.equal(await send(charge,false),'review')
 assert.equal(await send({...charge,currency:'USD'}),'review')
 assert.equal(await send({...charge,owner:owner(1)}),'review')
 assert.equal(await send({...charge,reference:'unknown'}),'review')
 assert.equal(await send({...charge,payment:randomUUID(),purpose:'authorization'}),'unallocated')
 assert.equal(await send({...charge,payment:randomUUID(),amount:3}),'unallocated')
 assert.equal((await scope(p)).status,'pending')
 const delivery={...charge,event:randomUUID()}
 assert.equal(await send(delivery),'applied')
 assert.equal(await send(delivery),'duplicate')
 assert.equal(await send(charge),'duplicate')
 assert.equal(await send({...charge,payment:randomUUID()}),'unallocated')
 assert.equal(await send({...charge,payment:randomUUID(),cycle:2,scheduled:new Date(boundary(anchor,{interval:'month',count:1},2)).toISOString()}),'applied')
 assert.equal((await scope(p)).status,'active')
 assert.equal(await send({...delivery,status:'pending'}),'review')
 assert.equal(await send({...charge,status:'pending'}),'review')
 const history=await time('billing history',()=>read(p))
 await command(p,'cancel',sub,history.subscriptions[0].revision)
 assert.equal(await send({...mandate,status:'cancelled'}),'cancelled')
 assert.equal((await scope(p)).status,'scheduled-cancellation')
 assert.equal(await send({...charge,payment:randomUUID(),cycle:1,scheduled:new Date(boundary(anchor,{interval:'month',count:1},1)).toISOString()}),'unallocated')
 assert.equal((await scope(p)).status,'scheduled-cancellation')
 assert.equal(await sql("select count(*)::int result from ccb_private.subscription_funded_cycles where subscription_id=$1",sub),2)
 console.log('Subscription, retry, funding and cancellation passed')
 const obligations=(await db.query("select o.*,p.kind from ccb_private.campaign_payment_obligations o join ccb_core.participants p on p.id=o.payer_participant_id where o.lifecycle='unpaid' and agreed_minor=52500")).rows
 for(const side of ['brand','agent']){
  const o=obligations.find(x=>x.kind===side),payer=o.payer_participant_id,creator=o.creator_participant_id
  const who=id=>subject(db,inventory.findIndex(person=>person.id===id))
  await who(payer)
  await deny(()=>command(payer,'order',o.id,o.revision))
  const funds=allocate(Number(o.agreed_minor),campaignFixturePolicy)
  await db.query(`insert into ccb_private.campaign_financial_terms(obligation_id,policy_key,policy_version,commission_kind,basis_minor,rate_bps,method,commission_minor,creator_allocation_minor,payer_total_minor,currency,terms_digest,frozen_at)
   values($1,'internal-controlled','e09-fixture-1','percentage',$2,1000,'deducted',$3,$4,$5,'INR',ccb_private.command_digest($6),now())`,[o.id,o.agreed_minor,funds.commission,funds.creator,funds.payerTotal,funds])
  const id=await command(payer,'order',o.id,o.revision)
  await deny(()=>command(payer,'order',o.id,o.revision))
  const payment={kind:'campaign',owner:payer,beneficiary:creator,purpose:'campaign',reference:'ccb-'+id,payment:randomUUID(),amount:52500,obligation:o.id}
  if(side==='brand'){
   // Isolated overpayment. Exercise only the reservation guard, never a refund execution.
   await db.query('savepoint reservation')
   const ref=randomUUID()
   assert.equal(await send({...payment,payment:ref,amount:2000000}),'unallocated')
   const collection=await sql('select c.id result from ccb_private.verified_collections c join ccb_private.payment_attempts a on a.id=c.attempt_id where a.provider_payment_ref=$1',ref)
   await db.query('insert into ccb_private.payment_refund_heads(collection_id,eligible_minor) values($1,2000000)',[collection])
   const reserve=async amount=>{
    const request=await sql("insert into ccb_private.refund_requests(collection_id,requested_minor,currency,policy_version,reason_code,state,operation_receipt_id) values($1,$2,'INR','controlled','duplicate','requested',gen_random_uuid()) returning id result",collection,amount)
    await db.query("insert into ccb_private.refund_reservations(refund_id,collection_id,amount_minor,reserved_at,state) values($1,$2,$3,now(),'reserved')",[request,collection,amount])
   }
   await reserve(1200000)
   await db.query('savepoint overage')
   await assert.rejects(reserve(1000000),/refund reservation exceeds available amount/)
   await db.query('rollback to overage')
   assert.equal(await sql('select reserved_minor::int result from ccb_private.payment_refund_heads where collection_id=$1',collection),1200000)
   await db.query('set constraints all immediate')
   await db.query('rollback to reservation')
   console.log('2,000,000 paise ceiling verified')
  }
  assert.equal(await send({...payment,payment:randomUUID(),beneficiary:owner(3)}),'unallocated')
  assert.equal(await time(side+' journal + summaries',()=>send(payment),1),'applied')
  assert.equal(await send(payment),'duplicate')
  for(const kind of ['settlement','split'])assert.equal(await send({...payment,kind,payment:randomUUID()}),'review')
  assert.equal(await send({...payment,payment:randomUUID()}),'unallocated')
  const data=await time(side+' obligations',()=>read(payer))
  const item=data.obligations.find(x=>x.id===o.id)
  assert.equal(item.recognized,'47250')
  if(side==='agent'){
   // Submitted split and eligible vendor are isolated inputs. No creation or dispatch API.
   const split=randomUUID(),vendor=randomUUID(),reference=randomUUID()
   await db.query(`with binding as (
    insert into ccb_private.creator_vendor_bindings(creator_participant_id,merchant_scope_id,provider_vendor_ref,onboarding_state,verification_state,eligibility_state,effective_at,evidence_id)
    select $1,merchant_scope_id,$2,'internal','verified','eligible',now(),verified_evidence_id from ccb_private.verified_collections where id=$3 returning id
   ), operation as (
    insert into ccb_private.provider_operations(merchant_scope_id,kind,operation_receipt_id,merchant_operation_ref,request_fingerprint,api_version,state)
    values(ccb_private.p12_merchant(),'split',gen_random_uuid(),$4,repeat('1',64),'2026-01-01','confirmed') returning id
   ) insert into ccb_private.split_instructions(applied_collection_id,vendor_binding_id,obligation_id,amount_minor,currency,policy_version,provider_operation_id,provider_split_ref,state)
    select $3,binding.id,$5,47250,'INR','e09-fixture-1',operation.id,$6,'submitted' from binding,operation`,[creator,vendor,item.collection,reference,o.id,split])
   const part={...payment,reference,kind:'split',vendor,split,payment:split,amount:47250,collection:item.collection}
   const bank={...part,kind:'settlement',payment:randomUUID()}
   assert.equal(await send(bank),'review')
   assert.equal(await send({...part,vendor:randomUUID()}),'review')
   assert.equal(await send(part),'confirmed')
   assert.equal(await send(part),'duplicate')
   assert.equal((await read(payer)).obligations.find(x=>x.id===o.id).settled,'0')
   await db.query('savepoint held')
   const rid=await sql("insert into ccb_private.refund_requests(collection_id,requested_minor,currency,policy_version,reason_code,state,operation_receipt_id) values($1,1,'INR','controlled','duplicate','reserved',gen_random_uuid()) returning id result",item.collection)
   await db.query("insert into ccb_private.refund_reservations(refund_id,collection_id,amount_minor,reserved_at,state) values($1,$2,1,now(),'reserved')",[rid,item.collection])
   assert.equal(await send(bank),'review')
   await db.query('rollback to held')
   assert.equal(await send(bank),'settled')
   assert.equal(await send(bank),'duplicate')
   assert.equal(await send({...bank,payment:randomUUID()}),'review')
   assert.equal((await read(payer)).obligations.find(x=>x.id===o.id).settled,'47250')
   console.log('Split and settlement binding, reservation conflict and duplicate protection passed')
  }
  await who(creator)
  const projection=await time('creator earnings '+side,()=>read(creator))
  assert.equal(projection.obligations.find(x=>x.id===o.id).collection,null)
  await deny(()=>command(creator,'refund',item.collection,1,{paise:1,reason:'duplicate'}))
  await who(payer)
  const refund=paise=>command(payer,'refund',item.collection,1,{paise,reason:'duplicate'})
  const first=await refund(31500),second=await refund(26250)
  await command(payer,'dispute',o.id,o.revision,{reason:'settlement'})
  if(reviewers.length){
   const admin=async i=>subject(db,reviewers[i].sub)
   const decide=(cmd,target,rev)=>sql("select ccb_private.p14_decide($1,$2,$3,'validated',$4) result",cmd,target,rev,randomUUID())
   await admin(0)
   await time('admin queue',()=>sql('select ccb_private.p14_admin() result'))
   await decide('propose',first,1);await decide('propose',second,1)
   await deny(()=>decide('approve',first,2))
   await admin(1)
   await deny(()=>decide('approve',first,1))
   await time('refund reservation '+side,()=>decide('approve',first,2),1)
   await deny(()=>decide('approve',second,2))
   await deny(()=>decide('execute',first,3))
   await admin(2)
   const queue=await time('reconciliation',()=>sql('select ccb_private.p14_admin() result'))
   const dispute=queue.disputes.find(x=>x.state==='open')
   await decide('review-dispute',dispute.id,dispute.revision)
   const c=queue.cases.find(x=>x.reason==='settlement-discrepancy'&&x.state==='open')
   await decide('review',c.id,c.revision)
   await deny(()=>decide('resolve',c.id,c.revision+1))
   // Inject a pending fixture intent only inside the rollback. No execution grant is given.
   await db.query("update ccb_private.refund_requests set state='execution-pending' where id=$1",[first])
   await db.query(`insert into ccb_private.provider_refund_intents(refund_id,merchant_scope_id,merchant_refund_ref,operation_id,expected_amount_minor,currency,state)
    values($1::uuid,ccb_private.p12_merchant(),'refund-'||$1::uuid::text,ccb_private.p13_intent('refund',gen_random_uuid(),'refund-'||$1::uuid::text,repeat('1',64)),31500,'INR','pending')`,[first])
   const returned={...payment,kind:'refund',collection:item.collection,reference:'refund-'+first,payment:randomUUID(),amount:31500}
   assert.equal(await send(returned),'refunded')
   assert.equal(await send(returned),'duplicate')
   const adjusted=await sql('select to_jsonb(a) result from ccb_private.financial_adjustments a where collection_id=$1',item.collection)
   const delta=refundAdjustment({collected:true,amount:52500,creatorShare:47250,commission:5250,settled:0,unallocated:0,source:'campaign'},0,31500)
   assert.equal(adjusted.recovery_minor,side==='agent'?delta.creator:0)
   assert.equal(adjusted.creator_reversal_minor,delta.creator)
   assert.equal(adjusted.commission_reversal_minor,delta.commission)
  }
  console.log(side,'allocation and private history passed')
 }
 assert.equal(await sql('select count(*)::int result from (select transaction_id from ccb_private.finance_journal_entries group by transaction_id having sum(signed_minor)<>0 or count(*)<2) t'),0)
 await db.query('set constraints all immediate')
 console.log('Balanced journal and deferred integrity checks passed')
 if(reviewers.length){
  await mkdir(dest,{recursive:true})
  await writeFile(dest+'/timing.json',JSON.stringify(measurements,null,2)+'\n')
 }
}
if(process.argv[1]?.endsWith('p12-exercise.mjs'))await run(exercise)

