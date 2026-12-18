export const jobTypes=['process-event','resolve-recipient','evaluate-reminder','simulate-delivery','cleanup',
 'instagram-sync','analytics-recompute','financial-reconciliation'] as const
export type JobType=typeof jobTypes[number]
export type Failure='transient'|'validation'|'authorization'|'unsupported'|'rate-limited'|'uncertain-financial'
export type State='pending'|'scheduled'|'claimed'|'running'|'succeeded'|'retry'|'failed'|'terminal'|'cancelled'
export type Job=Readonly<{id:string;type:JobType;reference:string;due:number;state:State;attempts:number;
 worker:string|null;leaseUntil:number|null;generation:number;failure:Failure|null;updatedAt?:number}>
export const retryPolicy={attempts:4,baseMs:30000,maximumMs:1800000,leaseMs:45000}
export type DeliveryRequest={id:string;notification:string;user:string;channel:'email'|'push';templateVersion:1}
export type DeliveryResult={attempt:string;status:'simulated'|'suppressed';providerReference:null}
export interface DeliveryProvider{deliver(request:DeliveryRequest,attempt:string):Promise<DeliveryResult>}
export class SimulatedDelivery implements DeliveryProvider{
 async deliver(_request:DeliveryRequest,attempt:string):Promise<DeliveryResult>{return {attempt,status:'simulated',providerReference:null}}
}
type Entry={id:string;due:number;generation:number}
class DueHeap{
 private rows:Entry[]=[]
 head(){return this.rows[0]}
 add(entry:Entry){
  let index=this.rows.push(entry)-1
  while(index){
   const parent=(index-1)>>1
   if(this.rows[parent].due<=entry.due)break
   this.rows[index]=this.rows[parent];index=parent
  }
  this.rows[index]=entry
 }
 take(){
  const top=this.rows[0],last=this.rows.pop()
  if(!last||!this.rows.length)return top
  let index=0
  while(index*2+1<this.rows.length){
   const left=index*2+1,right=left+1
   const next=right<this.rows.length&&this.rows[right].due<this.rows[left].due?right:left
   if(this.rows[next].due>=last.due)break
   this.rows[index]=this.rows[next];index=next
  }
  this.rows[index]=last
  return top
 }
}
const waiting=(job:Job)=>['pending','scheduled','retry'].includes(job.state)
const leased=(job:Job)=>job.state==='running'||job.state==='claimed'
export class Jobs{
 private readonly rows=new Map<string,Job>()
 private readonly due=new DueHeap()
 private readonly failures=new Map<string,Job>()
 private readonly counts=new Map<State,number>()
 constructor(initial:readonly Job[]=[]){for(const job of initial)this.store(job)}
 private store(job:Job){
  const prior=this.rows.get(job.id)
  if(prior)this.counts.set(prior.state,(this.counts.get(prior.state)??1)-1)
  this.rows.set(job.id,job);this.counts.set(job.state,(this.counts.get(job.state)??0)+1)
  if(waiting(job)||leased(job))this.due.add({id:job.id,due:leased(job)?job.leaseUntil!:job.due,generation:job.generation})
  if(job.failure)this.failures.set(job.id,job)
  else this.failures.delete(job.id)
  return job
 }
 snapshot(){return [...this.rows.values()]}
 lookup(id:string){return this.rows.get(id)??null}
 count(state:State){return this.counts.get(state)??0}
 failed(limit=10,offset=0){
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>50)throw Error('Invalid job page.')
  const rows:Job[]=[]
  let current=0
  for(const job of this.failures.values()){
   if(current++<offset)continue
   rows.push(job)
   if(rows.length===limit)break
  }
  return rows
 }
 schedule(type:JobType,reference:string,due:number,now:number){
  if(!jobTypes.includes(type)||!reference||reference.length>6000||!Number.isSafeInteger(due)||!Number.isSafeInteger(now))throw Error('Invalid job.')
  const id=JSON.stringify([type,reference]),prior=this.rows.get(id)
  if(prior?.state==='cancelled'&&type==='evaluate-reminder'&&prior.due===due)
   return this.store({...prior,state:due>now?'scheduled':'pending',generation:prior.generation+1,updatedAt:now})
  if(prior)return prior
  return this.store({id,type,reference,due,state:due>now?'scheduled':'pending',attempts:0,worker:null,leaseUntil:null,generation:0,failure:null,updatedAt:now})
 }
 claim(worker:string,now:number){
  if(!worker||!Number.isSafeInteger(now))throw Error('Invalid worker claim.')
  while(this.due.head()&&this.due.head().due<=now){
   const entry=this.due.take(),job=this.rows.get(entry.id)!
   if(job.generation!==entry.generation||(!waiting(job)&&!leased(job)))continue
   if(job.attempts>=retryPolicy.attempts){
    this.store({...job,state:'terminal',worker:null,leaseUntil:null,generation:job.generation+1,failure:'transient',updatedAt:now})
    continue
   }
   return this.store({...job,state:'claimed',worker,leaseUntil:now+retryPolicy.leaseMs,attempts:job.attempts+1,generation:job.generation+1,updatedAt:now})
  }
  return null
 }
 private own(id:string,worker:string,generation:number,now:number){
  const job=this.rows.get(id)
  if(!job||!leased(job)||job.worker!==worker||job.generation!==generation||job.leaseUntil===null||job.leaseUntil<=now)throw Error('Job claim expired.')
  return job
 }
 start(id:string,worker:string,generation:number,now:number){
  const job=this.own(id,worker,generation,now)
  if(job.state!=='claimed')throw Error('Job is already running.')
  return this.store({...job,state:'running',updatedAt:now})
 }
 finish(id:string,worker:string,generation:number,now:number,failure:Failure|null=null,retryAfter=0){
  const job=this.own(id,worker,generation,now)
  if(job.state!=='running')throw Error('Job is not running.')
  const safeRetry=Math.min(retryPolicy.maximumMs,Math.max(0,Number.isSafeInteger(retryAfter)?retryAfter:0))
  const retry=(failure==='transient'||failure==='rate-limited')&&job.attempts<retryPolicy.attempts
  const due=retry?now+Math.max(safeRetry,Math.min(retryPolicy.maximumMs,retryPolicy.baseMs*2**(job.attempts-1))):job.due
  return this.store({...job,due,state:retry?'retry':failure==='transient'||failure==='rate-limited'?'terminal':failure?'failed':'succeeded',
   worker:null,leaseUntil:null,generation:job.generation+1,failure,updatedAt:now})
 }
 cancel(id:string,now?:number){
  const job=this.rows.get(id)
  if(job&&(waiting(job)||leased(job)))this.store({...job,state:'cancelled',worker:null,leaseUntil:null,generation:job.generation+1,updatedAt:now??job.updatedAt})
 }
 prune(keep:ReadonlySet<string>,before:number){
  for(const [id,job] of this.rows){
   if(keep.has(job.reference)||job.due>=before||leased(job)||waiting(job))continue
   this.rows.delete(id);this.failures.delete(id)
   this.counts.set(job.state,(this.counts.get(job.state)??1)-1)
  }
 }
 replay(id:string,now:number,authorized:boolean){
  const job=this.rows.get(id)
  if(!authorized||!job||!['process-event','evaluate-reminder','resolve-recipient'].includes(job.type)||
     !['terminal','retry'].includes(job.state)||!['transient','rate-limited'].includes(job.failure??''))throw Error('Job replay unavailable.')
  return this.store({...job,due:now,state:'pending',attempts:0,worker:null,leaseUntil:null,generation:job.generation+1,failure:null,updatedAt:now})
 }
}
