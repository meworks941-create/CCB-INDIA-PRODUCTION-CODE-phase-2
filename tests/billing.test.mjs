import assert from 'node:assert/strict'
import test from 'node:test'
import {createHmac} from 'node:crypto'
import {boundary,toPaise,decimalAmount,offers,purchaseTerms,validateBillingRelease} from '../lib/billing/offers.ts'
import {allocateVerified,authorize,bind,emptyBook,findAttempt,history,key,managementAuthority,projectAccess,reserve,settle} from '../lib/billing/ledger.ts'
import {fixtureDirectory} from '../lib/trust-access/fixtures.ts'
import {canAccessBrandWorkspace} from '../lib/trust-access/policy.ts'
import {initialSimulation,execute,overview} from '../lib/billing/simulator.ts'
import {billingKey,commitSimulation,loadSimulation,readHead} from '../lib/billing/storage.ts'
import {CashfreeSandbox,verifyWebhook} from '../lib/billing/server/cashfree.ts'
import {sandboxProvider,webhookHandler} from '../lib/billing/server/runtime.ts'
import {openHostedCheckout} from '../lib/billing/provider.ts'
import {SandboxBillingService} from '../lib/billing/server/processing.ts'
import {MemoryFinancialRepository} from '../lib/billing/server/memory-repository.ts'
import {resolveEffectivePlan} from '../lib/entitlements/engine.ts'
const owner={workspace:'creator',id:'creator-owner'},brand={workspace:'brand',id:'brand-demo-finedge-india'}
const auth=(o=owner)=>({principal:{actor:o.workspace==='brand'?'demo-finedge':'demo-creator',authorized:true,owner:o},billingManager:true})
const anchor=Date.parse('2024-01-31T18:30:00Z'),uuid='5e7387ad-a69a-4e31-b22d-383915a3d0d6'
function fixture(o=owner,offer='demo-'+o.workspace+'-month',kind='checkout'){
  const s=initialSimulation(o),who=auth(o)
  const run=(kind,extra={})=>execute(s,who,{kind,id:'s1',...extra},anchor)
  run(kind,{offer,operation:uuid})
  const attempt=()=>findAttempt(s.book,'s1')
  const tier=()=>resolveEffectivePlan({principal:who.principal,state:s.book.access,now:anchor+s.offset}).tier
  return {s,who,run,attempt,tier}
}
for(const [decimal,expected] of [['0',0],['0.01',1],['123.4',12340],['90071992547409.91',Number.MAX_SAFE_INTEGER]])test('Exact INR '+decimal,()=>{
  assert.equal(toPaise(decimal,'INR'),expected);assert.equal(toPaise(decimalAmount(expected),'INR'),expected)
})
for(const raw of ['-1','.5','00','1.001','1e2','90071992547409.92','NaN',''])test('Invalid decimal '+JSON.stringify(raw),()=>assert.throws(()=>toPaise(raw,'INR')))
test('Commercial approval, interval, amount, workspace and currency constraints',()=>{
  assert.throws(()=>toPaise('2','USD'));assert.throws(()=>validateBillingRelease(new Set()),/Commercial billing blocked/)
  assert.throws(()=>purchaseTerms(offers[0].id,brand))
  for(const change of [{count:0},{interval:'week'},{paise:1.25},{currency:'USD'},{plan:'brand-pro'},{available:false}])
    assert.throws(()=>purchaseTerms(offers[0].id,owner,[{...offers[0],...change}]))
})
test('Offer snapshot survives catalog edits and browser amount fields',()=>{
  const s=emptyBook(owner),term={...offers[0]}
  const a=reserve(s,auth(),term.id,uuid,'s1',anchor,'simulator',[term])
  term.paise=444;term.version=2;assert.equal(a.terms.paise,12345);assert.equal(a.terms.version,1)
  const f=fixture();f.run('checkout',{offer:term.id,operation:'another',amount:1});assert.equal(f.attempt().terms.paise,12345)
})
test('Calendar schedule retains original UTC anchor and leap-year clamping',()=>{
  const term=offers[0]
  assert.equal(new Date(boundary(anchor,term,1)).toISOString(),'2024-02-29T18:30:00.000Z')
  assert.equal(new Date(boundary(anchor,term,2)).toISOString(),'2024-03-31T18:30:00.000Z')
  const leap=Date.parse('2024-02-29T23:45:00+05:30')
  assert.equal(new Date(boundary(leap,offers[1],1)).toISOString(),'2025-02-28T18:15:00.000Z')
  assert.equal(boundary(leap,offers[1],4),Date.parse('2028-02-29T18:15:00Z'))
})
for(const o of [owner,brand])test(o.workspace+' successful purchase, retry, renewal, duplicate, cancellation and resubscription',()=>{
  const f=fixture(o)
  f.run('return',{success:true});assert.equal(f.tier(),'free')
  f.run('open');f.run('authorize');f.run('authorization-charge');assert.equal(f.tier(),'free')
  f.run('pending');f.run('fail');assert.equal(f.tier(),'free')
  f.run('pay');const first=f.s.book.access.end;assert.equal(f.tier(),'pro')
  f.run('duplicate');f.run('late-failure');assert.equal(f.s.book.access.end,first)
  f.run('renew');f.run('duplicate');assert.equal(f.attempt().nextCycle,2)
  f.run('double');assert.equal(f.attempt().nextCycle,2);assert.ok(Object.values(f.s.book.issues).includes('duplicate-collection'))
  f.run('cancel');assert.equal(f.attempt().mandate,'cancel-requested');f.run('confirm');assert.equal(f.tier(),'pro')
  assert.equal(f.s.book.access.status,'scheduled-cancellation')
  const until=f.s.book.access.end
  assert.equal(resolveEffectivePlan({principal:f.who.principal,state:f.s.book.access,now:until-1}).tier,'pro')
  f.run('expire');assert.equal(f.tier(),'free');const out=Object.keys(f.s.book.outbox).length
  f.run('expire');assert.equal(Object.keys(f.s.book.outbox).length,out)
  f.run('checkout',{id:'s2',offer:'demo-'+o.workspace+'-year',operation:'resub'})
  assert.equal(f.s.book.current,'s2');assert.equal(f.attempt().nextCycle,2)
  assert.equal(history(f.s.book,f.who).length,6)
})
test('Ownership, reference isolation and membership enforcement',()=>{
  const f=fixture(brand)
  for(const authority of [auth(owner),auth({...brand,id:'elsewhere'}),{...f.who,billingManager:false},{...f.who,principal:{...f.who.principal,authorized:false}}]){
    assert.throws(()=>authorize(brand,authority));assert.throws(()=>overview(f.s,authority))
    assert.throws(()=>execute(f.s,authority,{kind:'cancel',id:'s1'},anchor))
  }
  assert.throws(()=>f.run('return',{id:'foreign'}));assert.throws(()=>f.run('checkout',{offer:'demo-brand-year',operation:uuid}))
  f.run('checkout',{offer:'demo-brand-month',operation:'double-click',id:'another'});assert.equal(Object.keys(f.s.book.attempts).length,1)
})
test('Uncertain create, abandoned session, session expiry and resubscription',()=>{
  const f=fixture(owner,offers[0].id,'timeout')
  assert.equal(f.attempt().checkout,'reconcile');f.run('refresh');assert.equal(f.attempt().checkout,'available')
  f.run('open');f.run('abandon');assert.equal(f.attempt().checkout,'abandoned')
  f.run('session-expiry');assert.throws(()=>f.run('open'));assert.throws(()=>f.run('authorize'));assert.equal(f.tier(),'free')
})
test('Missing delivery is recovered once, mismatch and unrelated reference give no coverage',()=>{
  const f=fixture();f.run('authorize');f.run('unmatched');f.run('mismatch');assert.equal(f.tier(),'free')
  f.run('withhold');assert.equal(f.tier(),'free');f.run('return');assert.equal(f.tier(),'pro')
  const count=Object.keys(f.s.book.outbox).length;f.run('refresh');assert.equal(Object.keys(f.s.book.outbox).length,count)
  assert.deepEqual(new Set(Object.values(f.s.book.issues)),new Set(['unmatched-payment','amount-mismatch','missing-webhook']))
})
function evidence(patch={}){return {ref:'p1',merchant:'s1',providerRef:'sim-s1',environment:'simulator',purpose:'charge',status:'success',currency:'INR',amount:12345,at:anchor,scheduled:anchor,...patch}}
for(const [name,patch] of Object.entries({currency:{currency:'USD'},unknown:{purpose:'unknown'},environment:{environment:'sandbox'},provider:{providerRef:'another'},cycle:{scheduled:anchor+1000},amount:{amount:1}}))test('Quarantine inconsistent '+name,()=>{
  const f=fixture();settle(f.s.book,evidence(patch),'event1',anchor);projectAccess(f.s.book,anchor)
  assert.equal(f.tier(),'free');assert.equal(Object.keys(f.s.book.issues).length,1)
})
test('Pending, failure, later success and stale failure preserve financial evidence',()=>{
  const f=fixture(),b=f.s.book
  for(const [i,status] of ['pending','failed','success','failed'].entries())settle(b,evidence({status}),'e'+i,anchor)
  projectAccess(b,anchor);assert.equal(f.tier(),'pro');assert.equal(history(b,f.who).length,1)
  assert.equal(history(b,f.who)[0].status,'success')
  settle(b,evidence({amount:1}),'e2',anchor);assert.ok(Object.values(b.issues).includes('reference-conflict'))
})
test('Future cycle delivered first can be safely reallocated from immutable payment',()=>{
  const f=fixture(),b=f.s.book,a=f.attempt()
  settle(b,evidence({ref:'p2',scheduled:boundary(anchor,a.terms,1)}),'later',anchor)
  assert.equal(a.nextCycle,0);settle(b,evidence(),'first',anchor);allocateVerified(b,a,'p2',anchor)
  allocateVerified(b,a,'p2',anchor);assert.equal(a.nextCycle,2)
})
test('History pagination uses payment time, stable ties and safe projections',()=>{
  const f=fixture()
  for(const [i,at] of [3,1,2,2].entries())settle(f.s.book,evidence({ref:'p'+i,at,status:'pending'}),'e'+i,anchor)
  assert.deepEqual(history(f.s.book,f.who,0,2).map(r=>r.reference),['p0','p3'])
  assert.deepEqual(history(f.s.book,f.who,2,2).map(r=>r.reference),['p2','p1'])
  assert.throws(()=>history(f.s.book,f.who,-1));assert.throws(()=>history(f.s.book,f.who,0,51))
  assert.ok(!('providerRef' in history(f.s.book,f.who)[0]))
})
test('Two-slot persistence rolls back on failure and rejects stale commits',()=>{
  const map=new Map(),store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}
  const f=fixture();commitSimulation(store,f.s,0);const old=readHead(store,owner)
  f.run('authorize');assert.throws(()=>commitSimulation({...store,setItem(k,v){if(k===billingKey(owner))throw Error('quota');store.setItem(k,v)}},f.s,1))
  assert.deepEqual(readHead(store,owner),old);assert.equal(loadSimulation(store,owner).book.revision,1)
  commitSimulation(store,f.s,1);assert.throws(()=>commitSimulation(store,f.s,1));assert.equal(readHead(store,brand),null)
})
const stamp=String(anchor),secret='test-only-hmac-key'
function body(type='SUBSCRIPTION_PAYMENT_SUCCESS',diff={}){return JSON.stringify({type,event_time:new Date(anchor).toISOString(),data:{subscription_id:'s1',cf_subscription_id:'cf1',
  payment_id:'merchant-payment',cf_payment_id:'cf-payment',payment_status:'SUCCESS',payment_type:'CHARGE',payment_amount:123.45,payment_currency:'INR',
  payment_schedule_date:new Date(anchor).toISOString(),payment_initiated_date:new Date(anchor).toISOString(),...diff}})}
function headers(raw,t=stamp){return new Headers({'x-webhook-signature':createHmac('sha256',secret).update(t).update(raw).digest('base64'),'x-webhook-timestamp':t,'x-webhook-version':'2025-01-01'})}
function verified(raw){return verifyWebhook(Buffer.from(raw),headers(raw),secret,anchor)}
test('Authenticates exact raw bytes prior to parsing, including delayed delivery',()=>{
  const raw=body().replace('123.45','123.40'),h=headers(raw)
  const e=verifyWebhook(Buffer.from(raw),h,secret,anchor+40*86400000);assert.equal(e.payment.amount,12340)
  assert.throws(()=>verifyWebhook(Buffer.from(raw.replace('123.40','123.4')),h,secret,anchor))
  assert.throws(()=>verified(body().replace('123.45','123.450000000000000001')))
  assert.throws(()=>verified('{"data":1}'));assert.throws(()=>verified(body('SUBSCRIPTION_PAYMENT_FAILED')))
})
for(const what of ['missing','incorrect','future','malformed timestamp','wrong version','wrong secret'])test('Reject webhook '+what,()=>{
  const raw=body(),h=headers(raw,what==='future'?String(anchor+3600000):what==='malformed timestamp'?'today':stamp)
  if(what==='missing')h.delete('x-webhook-signature')
  if(what==='incorrect')h.set('x-webhook-signature','incorrect')
  if(what==='wrong version')h.set('x-webhook-version','2023-08-01')
  assert.throws(()=>verifyWebhook(Buffer.from(raw),h,what==='wrong secret'?'other':secret,anchor))
})
test('Unknown, refund and mandate events are distinct from paid evidence',()=>{
  assert.equal(verified(body('OTHER')).kind,'unknown');assert.equal(verified(body('SUBSCRIPTION_REFUND_STATUS')).kind,'refund')
  assert.equal(verified(body('SUBSCRIPTION_AUTH_STATUS')).kind,'mandate');assert.equal(verified(body(undefined,{payment_type:'AUTH'})).payment.purpose,'authorization')
})
const approved={...offers[0],approval:'approved',providerPlan:'test-plan'}
function serverFixture(){
  const repo=new MemoryFinancialRepository(),calls=[]
  const subscription={subscription_id:'s1',cf_subscription_id:'cf1',subscription_session_id:'fixture-session',subscription_status:'ACTIVE',plan_details:{plan_id:'test-plan',plan_currency:'INR'}}
  const d=JSON.parse(body()).data
  const transport=async(url,opts)=>{
    calls.push({url,opts})
    const result=url.endsWith('/payments')?[d]:url.includes('/payments/')?d:subscription
    return new Response(JSON.stringify(result))
  }
  const api=new CashfreeSandbox({environment:'sandbox',app:'fixture-id',secret:'fixture-credential',returnUrl:'https://fixture.invalid/return'},transport)
  const service=new SandboxBillingService(repo,api,()=>auth(),[approved],()=>anchor)
  const start=()=>service.checkout(owner,approved.id,uuid,'s1',{name:'Demo',phone:'0000000000',email:'fixture@example.invalid'})
  const state=()=>repo.transaction(owner,b=>structuredClone(b))
  return {api,repo,calls,d,subscription,service,start,state}
}
test('Pinned sandbox request, authoritative price, stable create identity, hosted SDK and lookup',async()=>{
  const f=serverFixture(),session=await f.start();await f.start()
  assert.equal(f.calls.filter(x=>x.opts.method==='POST').length,1)
  const {url,opts}=f.calls[0];assert.equal(url,'https://sandbox.cashfree.com/pg/subscriptions');assert.equal(opts.headers['x-api-version'],'2025-01-01')
  assert.equal(opts.headers['x-idempotency-key'],uuid);assert.equal(JSON.parse(opts.body).plan_details.plan_id,'test-plan')
  let returned=0;await openHostedCheckout({async subscriptionsCheckout(o){assert.deepEqual(o,{subsSessionId:'fixture-session',redirectTarget:'_self'})}},session,async()=>{returned++})
  assert.equal(returned,1);assert.equal((await f.state()).access,null)
  await f.service.refresh(owner,'s1');assert.equal((await f.state()).access.status,'active')
  await assert.rejects(f.service.refresh(brand,'s1'))
})
test('Signed endpoint, API corroboration, duplicate delivery and cancellation',async()=>{
  const f=serverFixture();await f.start();const endpoint=webhookHandler(f.service,secret,()=>anchor)
  const raw=body(),post=()=>new Request('https://fixture.invalid/hook',{method:'POST',body:raw,headers:headers(raw)})
  assert.equal((await endpoint(post())).status,204);const b=await f.state();assert.equal(b.access.status,'active')
  assert.equal((await endpoint(post())).status,204);assert.deepEqual((await f.state()).outbox,b.outbox)
  f.subscription.subscription_status='CANCELLED';await f.service.cancel(owner,'s1',uuid)
  assert.equal((await f.state()).access.status,'scheduled-cancellation')
  assert.ok(f.calls.some(x=>x.url.endsWith('/s1/manage')&&JSON.parse(x.opts.body).action==='CANCEL'))
  assert.equal((await endpoint(new Request('https://fixture.invalid/hook',{method:'POST',body:raw}))).status,400)
})
test('Disagreement, unknown owner, refund and malformed provider responses are fail-closed',async()=>{
  const f=serverFixture();await f.start();f.d.payment_amount=99
  assert.equal(await f.service.receive(verified(body())),'review');assert.equal((await f.state()).access,null)
  assert.equal(await f.service.receive(verified(body(undefined,{subscription_id:'elsewhere'}))),'unmatched')
  assert.equal(f.repo.exceptions.size,1);assert.equal(await f.service.receive(verified(body('SUBSCRIPTION_REFUND_STATUS'))),'review')
  f.d.cf_payment_id=null;await assert.rejects(f.api.payment('s1','merchant-payment'))
})
test('Unsafe environments, provider errors and failed transactions',async()=>{
  assert.equal(sandboxProvider({}),null);assert.throws(()=>sandboxProvider({CCB_BILLING_MODE:'production'}))
  assert.throws(()=>sandboxProvider({CCB_BILLING_MODE:'sandbox',NODE_ENV:'production',CCB_ALLOW_SANDBOX:'true'}))
  const f=serverFixture();await f.start()
  await assert.rejects(f.repo.transaction(owner,b=>{b.access={};throw Error('injected')}))
  assert.equal((await f.state()).access,null)
  await assert.rejects(f.repo.transaction(brand,b=>reserve(b,auth(brand),'demo-brand-month','op','s1',anchor,'sandbox')))
  const api=new CashfreeSandbox({environment:'sandbox',app:'fixture',secret:'private-fixture',returnUrl:'https://fixture.invalid/'},async()=>{throw Error('private-fixture')})
  await assert.rejects(api.lookup('s1'),e=>!e.message.includes('private-fixture'))
})
test('E01 organization membership composes with a separate billing role',()=>{
  const dir=fixtureDirectory(),principal=auth(brand).principal
  const membership=dir.membership(principal.actor,brand.id)
  assert.ok(canAccessBrandWorkspace(dir,principal.actor,brand.id).allowed)
  authorize(brand,managementAuthority(principal,membership))
  for(const changes of [{role:'member'},{active:false},{orgId:'different'},{userId:'another'}])
    assert.throws(()=>authorize(brand,managementAuthority(principal,{...membership,...changes})))
  assert.throws(()=>authorize(brand,managementAuthority({...principal,authorized:false},membership)))
})
test('Webhook authentication agrees with an independent Python hmac.digest fixture',()=>{
  const raw=Buffer.from('{"type":"OTHER","event_time":"2024-01-31T18:30:00Z","data":{}}')
  const h=new Headers({'x-webhook-timestamp':'1706725800000','x-webhook-signature':'rGSYqZBqwHc+Mb7g444SyZFUVG/M3F4N1AnPF/QraRQ='})
  assert.equal(verifyWebhook(raw,h,'fixture-vector',1706725800000).kind,'unknown')
})
test('Lost provider creation response is looked up on retry with one recurring commitment',async()=>{
  const f=serverFixture(),create=f.api.create.bind(f.api)
  let calls=0
  f.api.create=async(...args)=>{calls++;await create(...args);throw Error('uncertain')}
  await assert.rejects(f.start());assert.equal(findAttempt(await f.state(),'s1').checkout,'reconcile')
  await f.start();assert.equal(calls,1);assert.equal(findAttempt(await f.state(),'s1').checkout,'available')
})
test('Provider cancellation uncertainty retains stable retry identity',async()=>{
  const f=serverFixture();await f.start();await f.service.refresh(owner,'s1')
  const operations=[]
  f.api.cancel=async(_,op)=>{operations.push(op);if(operations.length===1)throw Error('offline');f.subscription.subscription_status='CANCELLED'}
  await assert.rejects(f.service.cancel(owner,'s1',uuid));assert.equal(findAttempt(await f.state(),'s1').mandate,'cancel-requested')
  await f.service.cancel(owner,'s1','5e7387ad-a69a-4e31-b22d-383915a3d0d7')
  assert.deepEqual(operations,[uuid,uuid]);assert.equal((await f.state()).access.status,'scheduled-cancellation')
})
test('Unavailable provider leaves the webhook retryable and eventual coverage atomic',async()=>{
  const f=serverFixture();await f.start()
  const lookup=f.api.payment.bind(f.api);f.api.payment=async()=>{throw Error('unavailable')}
  const endpoint=webhookHandler(f.service,secret,()=>anchor),raw=body(),req=()=>new Request('https://fixture.invalid/',{method:'POST',body:raw,headers:headers(raw)})
  assert.equal((await endpoint(req())).status,503);const before=await f.state()
  assert.equal(before.access,null);assert.ok(!Object.keys(before.deliveries).length);assert.ok(Object.values(before.issues).includes('unknown-outcome'))
  f.api.payment=lookup;assert.equal((await endpoint(req())).status,204);assert.equal((await f.state()).access.status,'active')
})
test('Unexpected response size, invalid JSON and unconfirmed local times fail safely',async()=>{
  for(const raw of ['{', ' '.repeat(262145)]){
    const api=new CashfreeSandbox({environment:'sandbox',app:'test',secret:'test',returnUrl:'https://fixture.invalid/'},async()=>new Response(raw))
    await assert.rejects(api.lookup('s1'))
  }
  assert.throws(()=>verified(body(undefined,{payment_schedule_date:'2024-01-31'})))
  assert.throws(()=>verified(body(undefined,{payment_schedule_date:'2024-02-31T00:00:00Z'})))
})
test('API-only missing currency remains unresolved until matching signed currency arrives',async()=>{
  const f=serverFixture();delete f.d.payment_currency
  await f.start();await f.service.refresh(owner,'s1');assert.equal((await f.state()).access.status,'pending')
  await f.service.receive(verified(body()));assert.equal((await f.state()).access.status,'active')
})
test('Replayed initial payment cannot reopen completed checkout or create another event',async()=>{
  const f=serverFixture();await f.start();await f.service.receive(verified(body()))
  await assert.rejects(f.start());const first=await f.state()
  assert.equal(await f.service.receive(verified(body())),'duplicate');assert.deepEqual((await f.state()).outbox,first.outbox)
})
