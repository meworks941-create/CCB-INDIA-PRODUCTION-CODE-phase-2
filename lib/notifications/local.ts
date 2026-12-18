import {subscribe as subscribeAccess} from '../trust-access/browser.ts'
import {currentEventOperator} from '../trust-access/admin-browser.ts'
import {subscribeMessages} from '../messaging/local.ts'
import {subscribeFinance} from '../financial-admin/local.ts'
import {subscribeCampaignPayments} from '../campaign-payments/local.ts'
import {changed as entitlementChanged} from '../entitlements/local.ts'
import {subscribeReviews} from '../reputation/local.ts'
import type {Actor} from '../connections/participants.ts'
import {adminSources,applicantSources,localSources,type SourceBatch} from './local-sources.ts'
import {ownerKey,type Preferences} from './contracts.ts'
import {enabled,type Category} from './policy.ts'
import {Inbox} from './inbox.ts'
import {Jobs,type Job} from './jobs.ts'

export const notificationPrefix='ccb:e11:inbox:'
const change='ccb:e11:change'
export const notifyWorkspaceCommit=()=>window.dispatchEvent(new Event(change))
type Scope={actor:Actor;applicant?:boolean}|{admin:true}
type Store={version:1;inbox:string|null;jobs:Job[]}
const authorized=(scope:Scope,now:number)=>'actor' in scope
 ?scope.applicant?applicantSources(scope.actor):localSources(scope.actor,now)
 :adminSources()
export const localEnabled=()=>enabled&&typeof window!=='undefined'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)
const keyOf=(batch:SourceBatch)=>notificationPrefix+JSON.stringify([ownerKey(batch.access.recipient),batch.access.user])
const worker='local-loopback'
function load(key:string){
 const raw=localStorage.getItem(key)
 if(raw===null)return {raw,inbox:new Inbox(),jobs:new Jobs()}
 const state=JSON.parse(raw) as Store
 if(state.version!==1||!Array.isArray(state.jobs)||state.jobs.length>5000)throw Error('Notification store unavailable.')
 return {raw,inbox:new Inbox(state.inbox),jobs:new Jobs(state.jobs)}
}
function commit(key:string,raw:string|null,inbox:Inbox,jobs:Jobs){
 const serialized=JSON.stringify({version:1,inbox:inbox.encode(),jobs:jobs.snapshot()} satisfies Store)
 if(serialized===raw)return
 if(serialized.length>1800000)throw Error('Local notification storage limit reached.')
 localStorage.setItem(key,serialized)
 window.dispatchEvent(new CustomEvent(change,{detail:key}))
}
function process(batch:SourceBatch,inbox:Inbox,queue:Jobs,now:number){
 const expiry=75*86400000
 const events=new Map(batch.events.filter(e=>e.at<=now&&e.at+expiry>now).map(e=>[e.id,e]))
 if(batch.verificationOnly){
  for(const e of events.values())inbox.accept(e,batch.access,now)
  inbox.expire(now)
  return inbox.rebuild(batch.access,now)
 }
 const reminders=new Map(batch.reminders.filter(r=>r.expires>now).map(r=>[r.event.id,r]))
 for(const job of queue.snapshot()){
  if(job.type==='evaluate-reminder'&&!reminders.has(job.reference))queue.cancel(job.id,now)
 }
 for(const e of [...events.values()].sort((a,b)=>a.at-b.at).slice(-1400))queue.schedule('process-event',e.id,e.at,now)
 for(const r of reminders.values())queue.schedule('evaluate-reminder',r.event.id,r.due,now)
 for(let count=0;count<160;count++){
  const job=queue.claim(worker,now)
  if(!job)break
  const generation=job.generation
  queue.start(job.id,worker,generation,now)
  try{
   if(job.type==='process-event'){
    const e=events.get(job.reference)
    if(e)inbox.accept(e,batch.access,now)
   }else if(job.type==='evaluate-reminder'){
    const r=reminders.get(job.reference)
    if(r)inbox.reminder(r,batch.access,now)
   }
   queue.finish(job.id,worker,generation,now,['process-event','evaluate-reminder'].includes(job.type)?null:'unsupported')
  }catch{
   queue.finish(job.id,worker,generation,now,'validation')
  }
 }
 inbox.expire(now)
 queue.prune(new Set([...events.keys(),...reminders.keys()]),now-expiry)
 return inbox.rebuild(batch.access,now)
}
async function transaction<T>(scope:Scope,work:(batch:SourceBatch,inbox:Inbox,jobs:Jobs,now:number)=>T,expected?:string){
 if(!localEnabled()||!navigator.locks)throw Error('Notification processing unavailable.')
 const initial=authorized(scope,Date.now())
 if(!initial||expected!==undefined&&initial.access.user!==expected)throw Error('Current notification access required.')
 const key=keyOf(initial)
 return navigator.locks.request(key,()=>{
  const now=Date.now(),batch=authorized(scope,now)
  if(!batch||keyOf(batch)!==key)throw Error('Notification access changed.')
  const {inbox,raw,jobs}=load(key)
  const result=work(batch,inbox,jobs,now)
  commit(key,raw,inbox,jobs)
  return result
 })
}
function makeView(inbox:Inbox,jobs:Jobs){
 return {count:inbox.count(),rows:(category:Category|'',unread:boolean,offset:number,limit?:number)=>inbox.page(category,unread,offset,limit),
  preferences:inbox.options(),pending:jobs.count('pending')+jobs.count('scheduled')+jobs.count('claimed'),
  retries:jobs.count('retry'),terminal:jobs.count('terminal')+jobs.count('failed'),failures:jobs.failed()}
}
export const notifications={
 async sync(scope:Scope){return transaction(scope,(batch,inbox,jobs,now)=>makeView(process(batch,inbox,jobs,now),jobs))},
 async read(scope:Scope,id:string|null){
  return transaction(scope,(batch,inbox,jobs,now)=>{
   process(batch,inbox,jobs,now)
   if(id===null)inbox.readAll(batch.access,now);else inbox.read([id],batch.access,now)
   return makeView(inbox.rebuild(batch.access,now),jobs)
  })
 },
 async preference(scope:Scope,category:keyof Preferences,on:boolean){
  return transaction(scope,(batch,inbox,jobs,now)=>{
   inbox.preference(category,on);return makeView(process(batch,inbox,jobs,now),jobs)
  })
 },
 async destination(scope:Scope,id:string){
  return transaction(scope,(batch,inbox,jobs,now)=>{
   process(batch,inbox,jobs,now)
   const row=inbox.open(id,batch.access,now)
   if(!row)throw Error('This notification is unavailable for the current account.')
   inbox.read([id],batch.access,now)
   return {page:row.source.destination,resource:row.source.resource}
  })
 }
}
type OperationFailure=Pick<Job,'type'|'failure'|'attempts'|'due'|'updatedAt'>&{reference:string;replayId:string|null}
type OperationView={pending:number;retries:number;terminal:number;completed:number;failures:OperationFailure[]}
const failureView=({type,failure,attempts,due,updatedAt}:Job,reference:string,replayId:string|null):OperationFailure=>
 ({type,failure,attempts,due,updatedAt,reference,replayId})
export async function eventOperations(user:string,action:'inspect'|'simulate'|'replay',selected?:string):Promise<OperationView>{
 if(!localEnabled()||currentEventOperator()!==user)throw Error('Current event operator permission required.')
 const key=notificationPrefix+'operations'
 return navigator.locks.request(key,()=>{
  if(currentEventOperator()!==user)throw Error('Event operator session changed.')
  const now=Date.now(),{raw,inbox,jobs}=load(key)
  if(action==='simulate'){
   const job=jobs.schedule('process-event','controlled-temporary-failure',now,now)
   if(job.attempts===0&&job.state==='pending'){
    const claim=jobs.claim(worker,now)!
    jobs.start(claim.id,worker,claim.generation,now)
    jobs.finish(claim.id,worker,claim.generation,now,'transient')
   }
  }
  if(action==='replay'&&selected){
   const job=jobs.replay(selected,now,true)
   if(job.reference!=='controlled-temporary-failure')throw Error('Replay unavailable for this job.')
   const claim=jobs.claim(worker,now)
   if(!claim||claim.id!==job.id)throw Error('Replay claim unavailable.')
   jobs.start(claim.id,worker,claim.generation,now)
   jobs.finish(claim.id,worker,claim.generation,now)
  }
  const processing={pending:0,retries:0,terminal:0,failures:jobs.failed().map((job,index)=>
   failureView(job,'Simulation '+(index+1),job.id))}
  let inspected=0
  for(let i=0;i<localStorage.length&&inspected<50;i++){
   const source=localStorage.key(i)
   if(!source?.startsWith(notificationPrefix)||source===key)continue
   try{
    const {jobs:queue}=load(source)
    processing.pending+=queue.count('pending')+queue.count('scheduled')+queue.count('claimed')
    processing.retries+=queue.count('retry')
    processing.terminal+=queue.count('failed')+queue.count('terminal')
    if(processing.failures.length<10)processing.failures.push(...queue.failed(10-processing.failures.length).map((job,index)=>
     failureView(job,'Local queue '+(inspected+1)+' / '+(index+1),null)))
    inspected++
   }catch{/* Corrupt source records remain unavailable. */}
  }
  commit(key,raw,inbox,jobs)
  return {...processing,retries:processing.retries+jobs.count('retry'),completed:jobs.count('succeeded')}
 })
}
export function subscribeNotifications(callback:()=>void){
 const stop=[subscribeAccess(callback),subscribeMessages(callback),subscribeFinance(callback),subscribeReviews(callback),subscribeCampaignPayments(callback)]
 const storage=(event:StorageEvent)=>{if(!event.key||event.key.startsWith('ccb:')||event.key.startsWith('ccb-india'))callback()}
 const visible=()=>{if(document.visibilityState==='visible')callback()}
 window.addEventListener(change,callback);window.addEventListener('storage',storage);window.addEventListener(entitlementChanged,callback)
 document.addEventListener('visibilitychange',visible)
 const timer=window.setInterval(callback,60000)
 return ()=>{stop.forEach(dispose=>dispose());window.clearInterval(timer);window.removeEventListener(change,callback);window.removeEventListener('storage',storage);window.removeEventListener(entitlementChanged,callback);document.removeEventListener('visibilitychange',visible)}
}
