import assert from 'node:assert/strict'
import test from 'node:test'
import {event,validateEvent,ownerKey} from '../lib/notifications/contracts.ts'
import {Inbox} from '../lib/notifications/inbox.ts'
import {Jobs,SimulatedDelivery,retryPolicy} from '../lib/notifications/jobs.ts'
import {makeReminder,businessNotifications,planningReminders} from '../lib/notifications/business.ts'
import {policies,validateNotificationRelease} from '../lib/notifications/policy.ts'
import {executionFixture,step,submitUnit,reviewUnit} from './fixtures/execution.mjs'
import {financeFixture,anchor} from './fixtures/finance.mjs'
import {agentName,agentOrg,agentUser} from '../lib/trust-access/fixtures.ts'
import {accounts,demoAdmin,sampleForm} from '../lib/trust-access/fixtures.ts'
import {localSources,applicantSources} from '../lib/notifications/local-sources.ts'
import {RequestService} from '../lib/trust-access/requests.ts'
import {fixtureDirectory} from '../lib/trust-access/fixtures.ts'
import {localRepository} from '../lib/trust-access/browser.ts'
const creator={side:'creator',id:'creator-owner'},brand={side:'brand',id:'brand-demo-finedge-india'},agent={side:'agent',id:agentOrg}
const viewer=(recipient=creator,allows=()=>true)=>({recipient,user:'viewer-'+recipient.id,actor:null,allows})
const notice=(kind='billing-activated',counter=1,p=creator,at=anchor)=>event(kind,'source-'+counter,'record',p,at)
const record=(inbox,kind,counter,recipient=creator)=>inbox.accept(notice(kind,counter,recipient),viewer(recipient),anchor)
test('Typed registry sanitizes producer fields and denies unregistered versions and destinations',()=>{
 const original={...notice(),rawPayload:{bank:'private'},title:'producer text'}
 const clean=validateEvent(original)
 assert.equal(Object.hasOwn(clean,'rawPayload'),false)
 assert.equal(Object.hasOwn(clean,'title'),false)
 for(const invalid of [{version:2},{kind:'commission-allocated'},{at:NaN},{destination:'https://example.test'},{recipient:{side:'unknown',id:'user'}}])
  assert.throws(()=>validateEvent({...original,...invalid}))
 assert.equal(Object.keys(policies).length,49)
 assert.throws(()=>validateNotificationRelease())
})
test('Event replay and schema conflict, including delayed processing and distinct financial effects',()=>{
 const inbox=new Inbox()
 assert.equal(record(inbox,'billing-activated',1),true)
 assert.equal(record(inbox,'billing-activated',1),false)
 assert.throws(()=>inbox.accept({...notice(),resource:'different'},viewer(),anchor))
 record(inbox,'refund-approved',2);record(inbox,'refund-completed',3)
 inbox.rebuild(viewer(),anchor)
 assert.equal(inbox.count(),3)
 assert.deepEqual(new Set(inbox.page('',false).rows.map(r=>r.source.kind)),new Set(['billing-activated','refund-approved','refund-completed']))
 const restored=new Inbox(inbox.encode()).rebuild(viewer(),anchor)
 assert.equal(restored.count(),3)
})
test('Participant isolation applies to unread, detail and stale mutations',()=>{
 const inbox=new Inbox()
 record(inbox,'payment-collected',1,brand)
 record(inbox,'payment-collected',2,agent)
 record(inbox,'creator-earnings-recognized',3)
 for(const recipient of [creator,brand,agent]){
  assert.equal(inbox.rebuild(viewer(recipient),anchor).count(),1)
  assert.equal(inbox.page('',true).rows[0].source.recipient.id,recipient.id)
 }
 const target=inbox.rebuild(viewer(brand),anchor).page('',false).rows[0]
 assert.equal(inbox.open(target.id,viewer(agent),anchor),null)
 assert.equal(inbox.read([target.id],viewer(agent),anchor),false)
 assert.equal(inbox.rebuild(viewer(brand,()=>false),anchor).count(),0)
})
test('Message grouping never stores preview text, preserves delayed order, and opens only when rights remain',()=>{
 const inbox=new Inbox(),old=event('message-received','m1','pair',creator,anchor-200),newer=event('message-received','m2','pair',creator,anchor-100)
 inbox.accept(newer,viewer(),anchor);inbox.accept({...old,excerpt:'private test text'},viewer(),anchor)
 const row=inbox.rebuild(viewer(),anchor).page('network',false).rows[0]
 assert.equal(row.count,2);assert.equal(row.source.id,newer.id)
 assert.equal(inbox.encode().includes('private test text'),false)
 assert.equal(inbox.open(row.id,viewer(creator,()=>false),anchor),null)
 assert.equal(inbox.rebuild(viewer(creator,()=>false),anchor).count(),0)
})
test('Preferences, pagination, individual reads, bulk reads and expiry use one indexed projection',()=>{
 const inbox=new Inbox()
 for(let i=0;i<14;i++)record(inbox,'connection-request',i)
 record(inbox,'billing-activated',2)
 inbox.preference('network',false)
 assert.equal(inbox.rebuild(viewer(),anchor).count(),1)
 assert.throws(()=>inbox.preference('billing',false))
 inbox.preference('network',true)
 inbox.rebuild(viewer(),anchor)
 assert.equal(inbox.page('network',true,10).rows.length,4)
 const first=inbox.page('network',true).rows[0]
 assert.equal(inbox.read([first.id],viewer(),anchor+1),true)
 inbox.rebuild(viewer(),anchor+1)
 assert.equal(inbox.count('network'),13)
 inbox.readAll(viewer(),anchor+2)
 assert.equal(inbox.rebuild(viewer(),anchor+2).count(),0)
 assert.equal(inbox.expire(anchor+76*86400000),true)
 assert.equal(inbox.rebuild(viewer(),anchor+76*86400000).page('',false).total,0)
})
test('Reminder windows use IST, ignore changed due keys and suppress affected source states or recipients',()=>{
 const due=Date.parse('2027-01-31T18:29:00.000Z')
 const action={ownerId:creator.id,source:'C09',entityId:'experiment',id:'action-1',deadline:'2027-01-31',timezone:'Asia/Kolkata'}
 const [planned]=planningReminders(creator,[action])
 assert.equal(planned.due,due-86400000)
 assert.equal(planningReminders(creator,[{...action,resolvedAt:'when'}]).length,0)
 assert.equal(planningReminders(agent,[action]).length,0)
 const rescheduled=planningReminders(creator,[{...action,deadline:'2027-02-01'}])[0]
 assert.notEqual(planned.key,rescheduled.key)
 const inbox=new Inbox()
 assert.equal(inbox.reminder(planned,viewer(),planned.due-1),false)
 assert.equal(inbox.reminder(planned,viewer(creator,()=>false),planned.due+1),false)
 assert.equal(inbox.reminder(planned,viewer(),planned.due+1),true)
 assert.equal(inbox.reminder(planned,viewer(),planned.due+5000),false)
 assert.equal(inbox.reminder(rescheduled,viewer(),rescheduled.expires),false)
})
test('B09 application, B10 accepted offer and B11 exact submission events share the same authorized collaboration',()=>{
 const fixture=executionFixture({id:'e11-business',single:true,commercialActor:{role:'brand',id:agentName}})
 const active=step(fixture,{kind:'start'},'start')
 const submitted=submitUnit(active,0)
 const approved=reviewUnit(submitted,0)
 const states=(value)=>({campaigns:[value.campaign],applications:[{...value.application,stageHistory:[
  {status:'Under review',at:'2026-11-09T00:00:00Z'},{status:'Accepted',at:'2026-11-10T00:00:00Z'}]}],records:[value.record]})
 const self={side:creator.side,participant:creator.id,user:'demo-creator'}
 const agency={side:agent.side,participant:agent.id,user:agentUser}
 const before=businessNotifications(states(submitted),agency,agentName)
 assert.ok(before.events.some(e=>e.kind==='application-received'))
 assert.ok(before.events.some(e=>e.kind==='deliverable-submitted'))
 const after=businessNotifications(states(approved),self,null)
 assert.ok(after.events.some(e=>e.kind==='content-approved'))
 assert.ok(after.events.some(e=>e.kind==='agreement-accepted'&&e.versionReference===fixture.record.workflow.negotiation.agreement.id))
 assert.equal(after.reminders.length,0)
 assert.equal(businessNotifications(states(approved),{side:'brand',participant:brand.id,user:'demo-finedge'},'FinEdge India').events.length,0)
})
test('Canonical E09 collection remains distinct from partial settlement evidence and replay',()=>{
 const fixture=financeFixture()
 const types=fixture.campaigns.outbox.map(row=>row.type)
 assert.equal(types.filter(t=>t==='payment-collected').length,2)
 assert.ok(types.includes('settlement-updated'))
 assert.equal(types.includes('settlement-completed'),false)
 assert.deepEqual(fixture.campaigns.constructor.restore(fixture.campaigns.encode()).outbox,fixture.campaigns.outbox)
})
test('Jobs enforce duplicate identities, ownership, lease expiry, retry ceiling and operator replay',()=>{
 const queue=new Jobs(),job=queue.schedule('process-event','one',anchor,anchor)
 assert.equal(queue.schedule(job.type,job.reference,anchor,anchor).id,job.id)
 let a=queue.claim('first',anchor)
 assert.equal(queue.claim('second',anchor),null)
 queue.start(a.id,'first',a.generation,anchor)
 let now=anchor+retryPolicy.leaseMs
 let b=queue.claim('second',now)
 assert.throws(()=>queue.finish(a.id,'first',a.generation,now))
 queue.start(b.id,'second',b.generation,now)
 b=queue.finish(b.id,'second',b.generation,now,'rate-limited',120000)
 assert.equal(b.state,'retry')
 assert.equal(b.due-now,120000)
 while(b.state==='retry'){
  now=b.due;b=queue.claim('second',now)
  queue.start(b.id,'second',b.generation,now)
  b=queue.finish(b.id,'second',b.generation,now,'transient')
 }
 assert.equal(b.state,'terminal');assert.equal(b.attempts,retryPolicy.attempts)
 assert.throws(()=>queue.replay(b.id,now,false))
 queue.replay(b.id,now,true)
 b=queue.claim('third',now);queue.start(b.id,'third',b.generation,now)
 assert.equal(queue.finish(b.id,'third',b.generation,now).state,'succeeded')
})
for(const failure of ['validation','unsupported','authorization','uncertain-financial']){
 test('No blind retry for '+failure,()=>{
  const queue=new Jobs()
  queue.schedule('process-event','source-'+failure,anchor,anchor)
  const job=queue.claim('worker',anchor)
  queue.start(job.id,'worker',job.generation,anchor)
  assert.equal(queue.finish(job.id,'worker',job.generation,anchor,failure).state,'failed')
  assert.throws(()=>queue.replay(job.id,anchor,true))
 })
}
test('Reminder job cancellation defeats pending claims and restores deterministic queue snapshots',()=>{
 const queue=new Jobs(),reminder=makeReminder('deliverable-due','unit',creator,anchor+86400000)
 const job=queue.schedule('evaluate-reminder',reminder.event.id,reminder.due,anchor-1)
 const loaded=new Jobs(queue.snapshot())
 loaded.cancel(job.id)
 assert.equal(loaded.claim('worker',anchor+10),null)
 assert.equal(loaded.count('cancelled'),1)
 const reinstated=loaded.schedule('evaluate-reminder',reminder.event.id,reminder.due,anchor-1)
 assert.equal(reinstated.id,job.id)
 assert.equal(loaded.claim('worker',anchor-1),null)
 assert.equal(loaded.claim('worker',anchor)?.id,job.id)
})
test('Provider-neutral external channel adapter remains explicitly simulated',async()=>{
 const simulator=new SimulatedDelivery()
 assert.deepEqual(await simulator.deliver({id:'dispatch',notification:'notice',user:'demo-creator',channel:'email',templateVersion:1},'attempt-1'),
  {attempt:'attempt-1',status:'simulated',providerReference:null})
})
let browserValues=new Map()
const repositoryStorage={getItem:key=>browserValues.get(key)??null,setItem:(key,value)=>browserValues.set(key,value),removeItem:key=>browserValues.delete(key)}
function fixtureBrowser(storage,user){
 browserValues=new Map(Object.entries(storage))
 const session=new Map([['ccb:trust-access:session',user]])
 const saved={localStorage:globalThis.localStorage,sessionStorage:globalThis.sessionStorage,window:globalThis.window}
 const open=(name,value)=>Object.defineProperty(globalThis,name,{value,writable:true,configurable:true})
 open('localStorage',repositoryStorage);open('window',{localStorage:repositoryStorage})
 open('sessionStorage',{getItem:key=>session.get(key)??null,setItem:(key,value)=>session.set(key,value)})
 return ()=>{for(const [key,value] of Object.entries(saved))open(key,value)}
}
test('Source projections retain only local financial references even when verified native event IDs contain provider detail',()=>{
 const fixture=financeFixture(),owner=accounts[0],close=fixtureBrowser(fixture.storage,owner.id)
 try{
  const actor={user:owner.id,side:'creator',participant:creator.id}
  const batch=localSources(actor,anchor+86400000)
  const billing=batch.events.find(e=>e.kind==='billing-activated'),settlement=batch.events.find(e=>e.kind==='settlement-updated')
  assert.ok(billing&&settlement)
  assert.equal(batch.access.allows(billing),true)
  assert.equal(batch.access.allows({...settlement,destination:'https://example.test'}),false)
  assert.match(settlement.causation,/^campaign:\d+$/)
  assert.match(billing.causation,/^billing:\d+$/)
  assert.doesNotMatch(JSON.stringify(batch.events),/e10-short-settlement|fictional-vendor|verified-split|e10-payment/)
  sessionStorage.setItem('ccb:trust-access:session',accounts[2].id)
  assert.equal(localSources(actor,anchor+86400000),null)
 }finally{close()}
})
test('E01 applicant projection returns private decisions only to the signed-in member without granting workspace access',async()=>{
 const user=accounts[3],close=fixtureBrowser({},user.id)
 try{
  const service=new RequestService(fixtureDirectory(demoAdmin),localRepository(),()=>new Date(anchor).toISOString())
  await service.submit(user.id,user.org,{...sampleForm(user.org,user.email),consent:true},'e11-apply')
  const request=localRepository().current(user.id,user.org)
  const actor={side:'brand',participant:user.org,user:user.id}
  await service.change(demoAdmin,request.id,{operation:'e11-review',expected:request.revision,next:'review',message:'',note:''})
  await service.change(demoAdmin,request.id,{operation:'e11-more',expected:request.revision+1,next:'information',message:'Please confirm details.',note:'Confidential evidence.'})
  assert.equal(localSources(actor,anchor+1),null)
  const projection=applicantSources(actor)
  assert.deepEqual(projection.events.map(e=>e.kind),['access-updated'])
  assert.doesNotMatch(JSON.stringify(projection.events),/Confidential evidence|Please confirm|@/)
  sessionStorage.setItem('ccb:trust-access:session',accounts[4].id)
  assert.equal(applicantSources(actor),null)
 }finally{close()}
})
