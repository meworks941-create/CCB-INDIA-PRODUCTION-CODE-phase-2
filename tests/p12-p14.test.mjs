import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,createHmac} from 'node:crypto'
import {allowed,internalRuntime,toScope} from '../lib/finance/access.ts'
import {developmentConfiguration,plans} from '../lib/entitlements/catalog.ts'
import {resolveEffectivePlan} from '../lib/entitlements/engine.ts'
import {verifyDelivery} from '../lib/finance/controlled.ts'
import {offers,boundary,toPaise} from '../lib/billing/offers.ts'
import {campaignFixturePolicy} from './fixtures/legacy-commission.mjs'
import {allocate} from '../lib/campaign-payments/policy.ts'
import {refundAdjustment} from '../lib/financial-admin/allocation.ts'
const base={kind:'brand',owner:'org',manage:true,internal:true,status:'free',plan:'brand-free',revision:1,start:null,end:null,now:'2026-02-28T00:00:00Z',policy:'e07.1-internal'}
const active={...base,status:'active',plan:'brand-pro',start:base.now,end:'2026-03-31T00:00:00Z'}
const restricted=structuredClone(developmentConfiguration)
restricted.brand['FUN-025'].free=false
const campaigns=s=>allowed(s,'org','Campaigns',restricted)
test('P12 all plan identities and controlled offers with separate workspace ownership',()=>{
 for(const kind of ['creator','brand','agent']){
  for(const x of [base,active]){
   const plan=kind+'-'+(x===base?'free':'pro')
   assert.ok(plans[plan])
   assert.equal(resolveEffectivePlan(toScope({...x,kind,plan},'org')).tier,x===base?'free':'pro')
   assert.equal(allowed({...x,kind,plan},'another','Subscription'),false)
  }
  assert.deepEqual(offers.filter(o=>o.workspace===kind).map(o=>[o.interval,o.paise]),[['month',12345],['year',123450]])
 }
})
test('P12 fail closed on missing policy, expired grant, invalid owner, unknown and cross-role plan',()=>{
 for(const change of [{internal:false},{policy:null},{revision:null},{plan:null},{plan:'agent-pro'},{owner:'peer'},{status:'unknown'},{now:'bad'}])
  assert.equal(campaigns({...active,...change}),false)
 assert.equal(campaigns(active),true)
 assert.equal(allowed(base,'org','Campaigns'),true)
 assert.equal(allowed(active,'org','Publish'),false)
 assert.equal(internalRuntime({CCB_NEW_PROJECT_REF:'xwywyiinrwjelzcwwgyb',VERCEL_ENV:'production'}),false)
})
test('P12 paid access at [start,end), essential actions survive downgrade or missing state',()=>{
 assert.ok(campaigns({...active,status:'scheduled-cancellation'}))
 for(const change of [{now:active.end},{now:'2026-02-27'},{status:'suspended'},{status:'revoked'},{status:'pending'},{status:'expired'},{plan:null,revision:null,internal:false}]){
  const s={...active,...change}
  assert.ok(!campaigns(s))
  for(const page of ['Campaign Payments','Subscription','Reports & Finance','Collaborations'])assert.ok(allowed(s,'org',page,restricted),page)
 }
})
test('P13 anniversary boundaries return to unclamped date',()=>{
 for(const [anchor,interval,index,end] of [['2024-02-29','year',1,'2025-02-28'],['2024-02-29','year',4,'2028-02-29'],['2026-01-31','month',2,'2026-03-31']])
  assert.equal(boundary(Date.parse(anchor),{interval,count:1},index),Date.parse(end))
})
const row={merchant:'ccb-controlled-v1',environment:'internal_test',kind:'campaign',event:'e',owner:'p',payment:'p1',reference:'r1',amount:52500,status:'success',currency:'INR',beneficiary:'c'}
const key=randomBytes(32).toString('hex'),now=Date.now()
function signed(r){
 const raw=Buffer.from(JSON.stringify(r))
 const headers=new Headers({'x-webhook-timestamp':String(now),'x-webhook-version':'2025-01-01','x-webhook-signature':createHmac('sha256',key).update(String(now)).update(raw).digest('base64')})
 return {raw,headers}
}
test('P13/P14 raw bytes, version, channel and environment bind before lookup',async()=>{
 const {raw,headers}=signed(row)
 let calls=0
 const lookup=async()=>{calls++;return row}
 await assert.rejects(verifyDelivery('campaign',Buffer.concat([raw,Buffer.from(' ')]),headers,key,now,lookup))
 await assert.rejects(verifyDelivery('refund',raw,headers,key,now,lookup))
 headers.delete('x-webhook-version')
 await assert.rejects(verifyDelivery('campaign',raw,headers,key,now,lookup))
 for(const changes of [{merchant:'foreign'},{environment:'production'},{amount:1.2},{payment:''}]){
  const a=signed({...row,...changes})
  await assert.rejects(verifyDelivery('campaign',a.raw,a.headers,key,now,lookup))
 }
 assert.equal(calls,0)
})
test('P14 independently retrieved payment facts are required and untrusted fields dropped',async()=>{
 const {raw,headers}=signed({...row,verified:true,extra:'private'})
 for(const other of [null,{...row,payment:'other'},{...row,amount:52501},{...row,beneficiary:'other'},{...row,status:'failed'},row]){
  const {observation,digest}=await verifyDelivery('campaign',raw,headers,key,now,async()=>other)
  assert.equal(observation.verified,other===row)
  assert.ok(!('extra' in observation));assert.equal(digest.length,64)
 }
})
test('P14 vendor and split references are part of independent settlement checks',async()=>{
 const settlement={...row,kind:'settlement',vendor:'eligible',split:'one'}
 const {raw,headers}=signed(settlement)
 for(const other of [{...settlement,vendor:'different'},{...settlement,split:'two'},settlement]){
  const result=await verifyDelivery('campaign',raw,headers,key,now,async()=>other)
  assert.equal(result.observation.verified,other===settlement)
 }
})
test('P14 frozen deducted and additional 10% policies conserve exact amounts',()=>{
 for(const method of ['deducted','additional']){
  const policy=structuredClone({...campaignFixturePolicy,method})
  const a=allocate(toPaise('20000','INR'),policy)
  policy.commission.basisPoints=0
  assert.deepEqual([a.payerTotal,a.creator,a.commission],method==='deducted'?[2000000,1800000,200000]:[2200000,2000000,200000])
  assert.equal(a.policy.commission.basisPoints,1000)
  assert.equal(a.creator+a.commission,a.payerTotal)
 }
 assert.equal(allocate(5,campaignFixturePolicy).commission,1)
})
test('P14 cumulative partial then full reversal and recovery never rewrite gross',()=>{
 const tx=Object.freeze({source:'campaign',amount:2000000,collected:true,commission:200000,creatorShare:1800000,settled:0,unallocated:0})
 const d=refundAdjustment(tx,0,500000)
 assert.deepEqual([d.creator,d.commission,tx.amount-d.creator-d.commission],[450000,50000,1500000])
 const settled=refundAdjustment({...tx,settled:tx.creatorShare},0,500000)
 assert.equal(settled.recovery,450000)
 let prior=0,creator=0,fee=0
 for(const step of [1,8,2,499989,1500000]){
  const x=refundAdjustment(tx,prior,step)
  prior+=step;creator+=x.creator;fee+=x.commission
  assert.equal(creator+fee,prior)
 }
 assert.deepEqual([creator,fee],[1800000,200000])
 assert.throws(()=>refundAdjustment(tx,prior,1))
})
