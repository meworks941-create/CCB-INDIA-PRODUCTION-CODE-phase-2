import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import test from 'node:test'
import {campaignFixturePolicy} from './fixtures/legacy-commission.mjs'
import {allocate,releaseRequirements,validateCampaignRelease} from '../lib/campaign-payments/policy.ts'
import {obligationFor} from '../lib/campaign-payments/agreement.ts'
import {CampaignLedger} from '../lib/campaign-payments/ledger.ts'
import {fictionalVendor,simulate} from '../lib/campaign-payments/simulator.ts'
import {CashfreeCampaignGateway,processCampaignWebhook,verifyCampaignWebhook} from '../lib/campaign-payments/server/cashfree.ts'
import {synchronizeOrder} from '../lib/campaign-payments/service.ts'
import {toPaise} from '../lib/billing/offers.ts'
import {EntitlementEngine} from '../lib/entitlements/engine.ts'
import {developmentConfiguration,pageIndex} from '../lib/entitlements/catalog.ts'
import {executionFixture} from './fixtures/execution.mjs'
import {agentName,agentOrg,agentUser} from '../lib/trust-access/fixtures.ts'

const now=Date.parse('2026-12-10T10:00:00.000Z')
const brand={actor:{user:'demo-finedge',side:'brand',participant:'brand-demo-finedge-india'},canPay:true}
const agent={actor:{user:agentUser,side:'agent',participant:agentOrg},canPay:true}
const creator={side:'creator',id:'creator-owner'}
const brandParty={side:'brand',id:brand.actor.participant}
const operation='5e7387ad-a69a-4e31-b22d-383915a3d0d6'
function accepted(name='FinEdge India',id='e09-brand'){
  const actor={role:'brand',id:name}
  return {...executionFixture({id,commercialActor:actor,single:true}),actor}
}
function setup(auth=brand,environment='simulator'){
  const agreement=accepted(auth===agent?agentName:'FinEdge India',auth===agent?'e09-agent':'e09-brand')
  const obligation=obligationFor(agreement,campaignFixturePolicy),id=obligation.id,ledger=new CampaignLedger()
  ledger.create(auth,obligation,now);ledger.request(auth,id,now)
  const order=ledger.checkout(auth,id,{id:'cp-'+operation,operation},environment,now)
  const evidence={id:order.id,reference:'9901',customer:order.payer.id,amount:order.amount,currency:'INR',environment,status:'active',session:'test-session'}
  const payment={reference:'901',order:order.id,environment,amount:order.amount,currency:'INR',status:'success',at:now+100}
  return {ledger,obligation,id,order,evidence,payment,agreement}
}
for(const [method,commission,total,net] of [['deducted',{kind:'percentage',basisPoints:1000},2000000,1800000],
 ['additional',{kind:'percentage',basisPoints:1000},2200000,2000000],['deducted',{kind:'fixed',paise:39},2000000,1999961],
 ['additional',{kind:'zero'},2000000,2000000]]){
 test('Exact allocation '+method+' '+commission.kind,()=>{
  const result=allocate(2000000,{...campaignFixturePolicy,method,commission})
  assert.equal(result.payerTotal,total);assert.equal(result.creator,net)
  assert.equal(result.creator+result.commission,total);assert.equal(result.adjustments.length,0)
 })
}
test('Exact rounding, invalid inputs, tiny values, overflow, and unconditional commercial lock',()=>{
 const p={...campaignFixturePolicy,commission:{kind:'percentage',basisPoints:5000}}
 assert.equal(allocate(1,p).commission,1);assert.equal(allocate(3,p).commission,2)
 assert.equal(allocate(Number.MAX_SAFE_INTEGER,p).payerTotal,Number.MAX_SAFE_INTEGER)
 for(const amount of [-1,0,1.01,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>allocate(amount,p))
 assert.throws(()=>allocate(Number.MAX_SAFE_INTEGER,{...p,method:'additional'}))
 assert.throws(()=>allocate(1,{...p,commission:{kind:'fixed',paise:2}}))
 assert.throws(()=>toPaise('1.001','INR'))
 assert.throws(()=>validateCampaignRelease(new Set(releaseRequirements)),/Fixture policy/)
})
test('B10 agreement terms create one immutable obligation, while draft and unaccepted records are ineligible',()=>{
 const f=setup()
 assert.equal(f.obligation.terms.compensation,2000000)
 assert.equal(f.obligation.offerVersion,1)
 assert.equal(obligationFor({...f.agreement,campaign:{...f.agreement.campaign,status:'Draft'}}),null)
 assert.equal(obligationFor({...f.agreement,record:f.agreement.pending}),null)
 assert.equal(obligationFor({...f.agreement,actor:{role:'brand',id:agentName}}),null)
 const newPolicy={...campaignFixturePolicy,version:'next',commission:{kind:'zero'}}
 const saved=f.ledger.create(brand,obligationFor(f.agreement,newPolicy),now+1)
 assert.equal(saved.terms.policy.version,campaignFixturePolicy.version)
 assert.equal(f.ledger.rows(creator).total,1)
 assert.equal(f.agreement.record.workflow.negotiation.agreement.terms.amount.minorUnits,2000000)
})
test('Agent, Brand, current membership and Creator ownership are independent of social connection and Free or expired plans',()=>{
 const b=setup(),a=setup(agent)
 assert.equal(a.obligation.payer.id,agentOrg)
 assert.equal(b.ledger.view({side:'agent',id:agentOrg},b.id),null)
 assert.equal(a.ledger.view(brandParty,a.id),null)
 assert.equal(a.ledger.view({side:'creator',id:'different'},a.id),null)
 for(const auth of [agent,{...brand,canPay:false},{canPay:true,actor:{user:'demo-creator',side:'creator',participant:creator.id}}]){
  assert.throws(()=>b.ledger.create(auth,b.obligation,now))
  assert.throws(()=>b.ledger.checkout(auth,b.id,{id:'foreign',operation:'foreign'},'simulator',now))
 }
 const grants=new EntitlementEngine(developmentConfiguration)
 for(const [workspace,id,feature] of [['creator',creator.id,'FUN-013'],['brand',brandParty.id,'FUN-049'],['agent',agentOrg,'FUN-049']]){
  assert.equal(grants.decide({principal:{authorized:true,actor:'user',owner:{workspace,id}},state:null,now},feature).allowed,true)
  if(workspace!=='creator')assert.equal(pageIndex[workspace].get('Campaign Payments'),feature)
 }
})
test('Failure, pending, forged return, uncertain recovery and late failure cannot fabricate or overwrite collection',()=>{
 const f=setup(),{ledger,id}=f
 const before=structuredClone(f.agreement.record)
 const run=(action,offset)=>simulate(ledger,brand,id,action,'op'+offset,now+offset)
 run('timeout',1);assert.equal(ledger.view(creator,id).phase,'Reconciliation required')
 run('return',2);assert.equal(ledger.view(creator,id).recognized,0)
 run('pending',3);assert.equal(ledger.view(creator,id).phase,'Payment pending')
 run('failed',4);assert.equal(ledger.view(creator,id).phase,'Failed')
 run('paid',5);run('duplicate',6);run('failed',7)
 assert.equal(ledger.view(creator,id).phase,'Collection verified')
 assert.equal(ledger.summary(creator).recognized,1800000n)
 assert.equal(ledger.summary(creator).settled,0n)
 assert.equal(ledger.outbox.filter(e=>e.type==='payment-collected').length,1)
 assert.deepEqual(f.agreement.record,before)
})
test('Distinct excess and mismatched collections are preserved, isolated from earnings and balanced on replay',()=>{
 const {ledger,id,evidence,payment}=setup()
 ledger.observeOrder(evidence,now)
 ledger.observePayment({...payment,reference:'wrong',amount:1})
 ledger.observePayment({...payment,reference:'wrong-currency',currency:'USD'})
 ledger.observePayment(payment)
 ledger.observePayment({...payment,status:'failed',at:now+200})
 ledger.observePayment({...payment,reference:'second',at:now+250})
 assert.equal(ledger.payment('simulator','901').status,'success')
 assert.equal(ledger.view(creator,id).issues,3)
 assert.equal(ledger.summary(creator).commission,200000n)
 assert.equal(ledger.summary(creator).recognized,1800000n)
 assert.equal(ledger.journal.length,3)
 for(const movement of ledger.journal)assert.equal(movement.entries.reduce((n,e)=>n+BigInt(e.paise),0n),0n)
 const resumed=CampaignLedger.restore(ledger.encode())
 assert.deepEqual(resumed.journal,ledger.journal)
 assert.deepEqual(resumed.outbox,ledger.outbox)
 assert.deepEqual(resumed.summary(creator),ledger.summary(creator))
 assert.deepEqual(resumed.rows(brandParty),ledger.rows(brandParty))
})
test('Verified vendor, split, settlement and refund evidence use distinct financial state and references',()=>{
 const {ledger,id,evidence,payment}=setup()
 ledger.observeOrder(evidence,now);ledger.observePayment(payment)
 assert.throws(()=>ledger.prepareSplit(id,{find:()=>fictionalVendor(creator.id,false)},now))
 assert.throws(()=>ledger.prepareSplit(id,{find:()=>fictionalVendor('unrelated')},now))
 const split=ledger.prepareSplit(id,{find:()=>fictionalVendor(creator.id)},now)
 assert.equal(split.amount,1800000)
 assert.equal(ledger.prepareSplit(id,{find:()=>fictionalVendor(creator.id)},now+1).id,split.id)
 ledger.observeSplit(id,{...split,status:'submitted'},now+2)
 assert.equal(ledger.view(creator,id).settled,0)
 ledger.observeSplit(id,{...split,status:'confirmed',reference:'split-verified'},now+3)
 const record={reference:'settlement-1',split:split.id,vendor:split.vendor,currency:'INR',amount:split.amount,environment:'simulator',at:now+4,status:'pending'}
 ledger.observeSettlement(id,record)
 ledger.observeSettlement(id,{...record,reference:'unmatched',vendor:'elsewhere',status:'settled'})
 ledger.observeSettlement(id,{...record,status:'failed',at:now+5})
 const successful={...record,status:'settled',at:now+6}
 ledger.observeSettlement(id,successful);ledger.observeSettlement(id,successful)
 ledger.observeSettlement(id,{...record,status:'returned',at:now+7})
 ledger.observeAdjustment(id,{kind:'refund-success',reference:'r1',payment:payment.reference,environment:'simulator',amount:100,currency:'INR',at:now+8})
 assert.equal(ledger.summary(creator).settled,1800000n)
 assert.equal(ledger.summary(creator).awaitingSettlement,0n)
 assert.equal(ledger.view(creator,id).issues,3)
 assert.equal(ledger.outbox.filter(e=>e.type==='settlement-completed').length,1)
 assert.equal(ledger.journal.length,2)
})
function repository(ledger){
 let data=ledger.encode()
 return {get:()=>CampaignLedger.restore(data),transact:async fn=>{
  const next=CampaignLedger.restore(data)
  const result=fn(next)
  data=next.encode()
  return result
 }}
}
test('Provider timeout and fault injection hold the reserved order and recover by lookup without another create',async()=>{
 const f=setup(brand,'sandbox'),repo=repository(f.ledger)
 let creates=0,fail=true
 const provider={environment:'sandbox',create:async()=>{creates++;throw Error('unknown')},lookup:async()=>f.evidence,payments:async()=>[f.payment]}
 await assert.rejects(()=>synchronizeOrder(repo,provider,f.order,now,{create:true}))
 assert.equal(repo.get().view(creator,f.id).phase,'Reconciliation required')
 const adapter={transact:fn=>repo.transact(ledger=>{
  const result=fn(ledger)
  if(ledger.payment('sandbox','901')&&fail){fail=false;throw Error('injected commit failure')}
  return result
 })}
 await assert.rejects(()=>synchronizeOrder(adapter,provider,f.order,now+1,{create:true}))
 assert.equal(repo.get().summary(creator).recognized,0n)
 await synchronizeOrder(adapter,provider,f.order,now+2,{create:true})
 assert.equal(creates,1)
 assert.equal(repo.get().summary(creator).recognized,1800000n)
})
test('Easy Split order evidence matches exact amount and beneficiary, and cannot verify bank receipt',async()=>{
 const {order}=setup(brand,'sandbox')
 const split={id:'split-1',order:order.id,payment:'901',vendor:'vendor-1',creator:creator.id,amount:1800000,currency:'INR',method:'after-payment',status:'submitted',reference:null}
 const gateway=new CashfreeCampaignGateway({environment:'sandbox',app:'fixture-app',secret:'fixture-secret',
  notifyUrl:'https://example.test/notify',returnUrl:'https://example.test/return',phoneFor:()=>''},async(url,options)=>{
  assert.match(url,/\/pg\/easy-split\/orders\//)
  assert.equal(options.headers['x-api-version'],'2026-01-01')
  return new Response(JSON.stringify({settlement:{order_id:order.id,cf_payment_id:'901',order_currency:'INR',order_amount:20000},
   vendors:[{vendor_id:'vendor-1',settlement_id:123,settlement_amount:18000}]}))
 })
 const result=await gateway.splitEvidence(order,split)
 assert.equal(result.split.status,'confirmed')
 assert.equal(result.split.reference,'123')
 assert.deepEqual(result.settlements,[])
 await assert.rejects(()=>gateway.splitEvidence(order,{...split,vendor:'unrelated'}))
 await assert.rejects(()=>gateway.splitEvidence(order,{...split,amount:1799999}))
})
test('Cashfree campaign gateway uses an isolated transport, exact JSON paise, separate paths and documented headers',async()=>{
 const f=setup(brand,'sandbox'),calls=[]
 const gw=new CashfreeCampaignGateway({environment:'sandbox',app:'fixture-app',secret:'fixture-secret',
  notifyUrl:'https://example.test/e09-webhook',returnUrl:'https://example.test/payments',phoneFor:()=> '9999900000'},
 async(url,options)=>{
  calls.push({url,options})
  if(url.includes('/payments/'))return new Response('{"cf_payment_id":901,"order_id":"'+f.order.id+'","payment_amount":20000.00,"payment_currency":"INR","payment_status":"SUCCESS","payment_time":"2026-12-10T10:00:00.000Z"}')
  return new Response('{"order_id":"'+f.order.id+'","cf_order_id":9901,"order_amount":20000.00,"order_currency":"INR","order_status":"ACTIVE","payment_session_id":"sandbox-fixture","customer_details":{"customer_id":"'+f.order.payer.id+'"}}')
 })
 assert.equal((await gw.create(f.order)).amount,2000000)
 await gw.lookup(f.order.id);assert.equal((await gw.payment(f.order.id,'901')).amount,2000000)
 assert.match(calls[0].options.body,/"order_amount":20000\.00/)
 assert.equal(calls[0].options.headers['x-idempotency-key'],operation)
 assert.equal(calls[0].options.headers['x-api-version'],'2025-01-01')
 assert.match(calls[2].url,/\/orders\/cp-.*\/payments\/901$/)
})
test('Signed raw PG webhook binds to provider lookup. Delivery replay, tampering and wrong references stay isolated',async()=>{
 const f=setup(brand,'sandbox'),repo=repository(f.ledger),secret='controlled-secret'
 const payload=(order=f.order.id,amount=20000)=>Buffer.from(JSON.stringify({type:'PAYMENT_SUCCESS_WEBHOOK',event_time:new Date(now).toISOString(),data:{
  order:{order_id:order,order_amount:amount,order_currency:'INR'},payment:{cf_payment_id:'901',payment_amount:amount,payment_currency:'INR',payment_status:'SUCCESS'}}}))
 const headers=body=>new Headers({'x-webhook-version':'2025-01-01','x-webhook-timestamp':String(now),
  'x-webhook-signature':createHmac('sha256',secret).update(String(now)).update(body).digest('base64')})
 const body=payload(),provider={environment:'sandbox',lookup:async()=>f.evidence,payment:async()=>f.payment}
 assert.equal(verifyCampaignWebhook(body,headers(body),secret,now).payment.amount,2000000)
 assert.throws(()=>verifyCampaignWebhook(Buffer.concat([body,Buffer.from(' ')]),headers(body),secret,now))
 assert.throws(()=>verifyCampaignWebhook(body,headers(body),'wrong',now))
 let invalid=payload('unknown-order')
 assert.equal(await processCampaignWebhook(repo,provider,invalid,headers(invalid),secret,now),'unmatched')
 invalid=payload(f.order.id,1234)
 assert.equal(await processCampaignWebhook(repo,provider,invalid,headers(invalid),secret,now),'mismatch')
 assert.equal(repo.get().summary(creator).recognized,0n)
 await assert.rejects(()=>processCampaignWebhook(repo,{...provider,payment:async()=>({...f.payment,reference:'different'})},
  body,headers(body),secret,now))
 assert.equal(repo.get().summary(creator).recognized,0n)
 assert.equal(await processCampaignWebhook(repo,provider,body,headers(body),secret,now),'observed')
 assert.equal(await processCampaignWebhook(repo,provider,body,headers(body),secret,now+1),'duplicate')
 assert.equal(repo.get().summary(creator).recognized,1800000n)
})
