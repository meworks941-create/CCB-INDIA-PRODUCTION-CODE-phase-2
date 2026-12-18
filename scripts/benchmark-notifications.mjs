import {performance} from 'node:perf_hooks'
import {writeFile} from 'node:fs/promises'
import {event,ownerKey,validateEvent} from '../lib/notifications/contracts.ts'
import {Inbox} from '../lib/notifications/inbox.ts'
import {Jobs} from '../lib/notifications/jobs.ts'
import {makeReminder} from '../lib/notifications/business.ts'

const now=Date.parse('2026-12-12T10:00:00Z'),sizes=[100,1000,10000,100000],rounds=9
const sides=['creator','brand','agent']
const kinds=['application-updated','agreement-accepted','refund-completed','restriction-updated']
const owners=Array.from({length:30},(_,i)=>({side:sides[i%3],id:'fixture-'+i}))
const measure=(metrics,name,task)=>{
 const start=performance.now(),result=task()
 ;(metrics[name]??=[]).push(performance.now()-start)
 return result
}
const percent=(data,ratio)=>+data.toSorted((a,b)=>a-b)[Math.ceil(data.length*ratio)-1].toFixed(4)
const output={environment:process.platform+' '+process.arch+' Node '+process.version,rounds,
 fixture:'30 typed owners, 10 per role, four rotating categories, a 50% immediate due rate. Isolated in-memory histories, never written to browser storage.',
 warmUnits:'per 1,000 reads (unread, pagination, category, pending count), per 100 updates/claims/inspections where available, otherwise one full pass',sizes:{}}
for(const size of sizes){
 const data=Array.from({length:size},(_,i)=>{
  const recipient=owners[i%30],kind=kinds[i%4]
  return event(kind,'event-'+i,'resource-'+i,recipient,now-i*1000)
 })
 const viewOwners=new Set(owners.map(ownerKey))
 const scopes=new Map(owners.map(recipient=>[ownerKey(recipient),{recipient,user:recipient.id,actor:null,allows:e=>viewOwners.has(ownerKey(e.recipient))}]))
 const metrics={}
 for(let run=0;run<rounds+1;run++){
  const times=run?metrics:{}
  const index=measure(times,'eventIndex',()=>new Map(data.map(e=>[e.id,e])))
  const events=measure(times,'schemaValidation',()=>data.map(validateEvent))
  measure(times,'duplicateLookup',()=>{for(const e of events)if(!index.has(e.id))throw Error('Missing event')})
  const assigned=measure(times,'recipientResolution',()=>events.map(e=>scopes.get(ownerKey(e.recipient))))
  const inboxes=new Map(owners.map(owner=>[owner.id,new Inbox()]))
  measure(times,'notificationCreate',()=>{events.forEach((e,i)=>inboxes.get(e.recipient.id).accept(e,assigned[i],now))})
  measure(times,'duplicateReplay',()=>{events.forEach((e,i)=>inboxes.get(e.recipient.id).accept(e,assigned[i],now))})
  measure(times,'inboxIndex',()=>{for(const scope of scopes.values())inboxes.get(scope.user).rebuild(scope,now)})
  const scope=scopes.get(ownerKey(owners[0])),box=inboxes.get(scope.user)
  const batch=fn=>{for(let i=0;i<1000;i++)fn(i)}
  measure(times,'warmUnread_x1000',()=>batch(()=>box.count()))
  measure(times,'pagination_x1000',()=>batch(i=>box.page('',false,(i%10)*10,10)))
  measure(times,'category_x1000',()=>batch(i=>box.page(i%2?'contract':'campaign',true,0,10)))
  const sample=box.page('',false,0,30).rows.map(row=>row.id)
  measure(times,'individualRead_x100',()=>{for(let i=0;i<100;i++)box.read([sample[i%sample.length]],scope,now,i%2===0)})
  measure(times,'bulkRead_250cap',()=>box.readAll(scope,now))
  const queue=new Jobs()
  measure(times,'jobPreparation',()=>events.forEach((e,i)=>{
   const next=makeReminder('deliverable-due',e.resource,e.recipient,now+(24+(i%2))*3600000)
   queue.schedule(i%2?'evaluate-reminder':'process-event',next.event.id,next.due,now)
  }))
  measure(times,'pendingCount_x1000',()=>batch(()=>queue.count('pending')))
  const claimed=measure(times,'claim_upTo100',()=>Array.from({length:Math.min(100,size/2)},()=>queue.claim('fixture-worker',now)))
  measure(times,'retry_upTo100',()=>claimed.forEach(job=>{
   queue.start(job.id,'fixture-worker',job.generation,now)
   queue.finish(job.id,'fixture-worker',job.generation,now,'transient')
  }))
  measure(times,'failedInspection_x100',()=>{for(let i=0;i<100;i++)queue.failed(10)})
  measure(times,'reminderDue_upTo100',()=>{for(let i=0;i<100;i++){
   const job=queue.claim('fixture-worker',now+3600000)
   if(!job)break
   queue.start(job.id,'fixture-worker',job.generation,now+3600000)
   queue.finish(job.id,'fixture-worker',job.generation,now+3600000)
  }})
  const boundedQueue=new Jobs(),scopedInboxes=new Map(owners.map(owner=>[owner.id,new Inbox()]))
  measure(times,'boundedEventBatch_upTo160',()=>{
   const sample=new Map(events.slice(-160).map(e=>[e.id,e]))
   for(const e of sample.values())boundedQueue.schedule('process-event',e.id,now,now)
   for(let i=0;i<sample.size;i++){
    const job=boundedQueue.claim('fixture-worker',now),e=sample.get(job.reference)
    boundedQueue.start(job.id,'fixture-worker',job.generation,now)
    scopedInboxes.get(e.recipient.id).accept(e,scopes.get(ownerKey(e.recipient)),now)
    boundedQueue.finish(job.id,'fixture-worker',job.generation,now)
   }
  })
 }
 output.sizes[size]=Object.fromEntries(Object.entries(metrics).map(([key,data])=>[key,{medianMs:percent(data,.5),p95Ms:percent(data,.95)}]))
}
const encoded=JSON.stringify(output,null,2)+'\n'
await writeFile(new URL('../docs/ccb-engineering/E11-notifications/BENCHMARK.json',import.meta.url),encoded)
console.log(encoded)
