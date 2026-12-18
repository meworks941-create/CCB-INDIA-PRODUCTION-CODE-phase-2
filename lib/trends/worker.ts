import type {Market} from './topics.ts'
import type {Outcome} from './rss.ts'
export type Lease={geo:Market;generation:string;token:string;until:string}
export interface Store {
 claim:(geo:Market)=>Promise<Lease|null>
 finish:(lease:Lease,outcome:Outcome)=>Promise<boolean>
 sweep:(geo:Market)=>Promise<void>
}
export type Diagnostic={geo:Market;status:string;elapsed?:number;count?:number;missing?:number}
export function scheduler(store:Store,get:(geo:Market)=>Promise<Outcome>,report:(d:Diagnostic)=>void,now=Date.now){
 let active=false,paused=false
 const last=new Map<Market,number>(),errors=new Map<Market,number>(),swept=new Map<Market,number>()
 async function sweep(geo:Market){
  if(now()-(swept.get(geo)??-Infinity)<3300000)return
  try{await store.sweep(geo);swept.set(geo,now());report({geo,status:'swept'})}
  catch{report({geo,status:'sweep-failed'})}
 }
 async function run(geo:Market){
  if(active||paused)return
  active=true
  const start=now()
  try{
   const lease=await store.claim(geo)
   if(!lease)return
   const left=Date.parse(lease.until)-now()
   if(lease.geo!==geo||typeof lease.generation!=='string'||!/^[1-9]\d*$/.test(lease.generation)||
    !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(lease.token)||!Number.isFinite(left)||left<20000){
    report({geo,status:'lease-unsafe'});return
   }
   let answer:Outcome
   try{answer=await get(geo)}catch{answer={error:'network',retry:null}}
   if('error' in answer&&answer.manual){paused=true;report({geo,status:'manual-pause-required'})}
   let accepted=false
   try{accepted=await store.finish(lease,answer)}
   catch(err){
    // A known validation rollback can be closed as invalid. After ambiguous commit replay only the same input.
    if((err as {code?:string})?.code?.startsWith('22')&&'items' in answer)answer={error:'invalid',retry:null}
    if(Date.parse(lease.until)-now()<6000){report({geo,status:'lease-expired'});return}
    accepted=await store.finish(lease,answer)
   }
   if(!accepted){report({geo,status:'lease-rejected'});return}
   const elapsed=now()-start
   if('error' in answer){
    const count=(errors.get(geo)??0)+1;errors.set(geo,count)
    report({geo,status:answer.error,elapsed,count})
    if(count>=3)report({geo,status:'repeated-failures'})
   }else{
    errors.delete(geo)
    const count=answer.items.length
    if(count*2<(last.get(geo)??0))report({geo,status:'count-drop',count})
    last.set(geo,count);report({geo,status:'accepted',elapsed,count,missing:answer.missing})
   }
  }catch{report({geo,status:'transaction-failed'})}
  finally{active=false}
 }
 return {run,sweep}
}
