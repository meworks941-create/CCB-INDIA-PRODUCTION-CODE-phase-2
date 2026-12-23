import 'server-only'
import pg from 'pg'
import {postgresOptions} from '../foundation/postgres'
import {settings} from './config'
import {scheduler,type Store} from './worker'
import {fetchSnapshot} from './rss'
import type {Market} from './topics'

const host=globalThis as typeof globalThis & {ccbF04Timers?:NodeJS.Timeout[];ccbF04Stop?:()=>Promise<void>}
// Check effective grants (including PUBLIC) before using a new runner session.
// Approved command signatures are the only private access for the worker.
const capabilityCheck=`
 with actors as (
  select * from pg_catalog.pg_roles where rolname in (session_user,'ccb_f04_worker')
 )
 select session_user='ccb_f04_runner' and current_user=session_user and count(*)=2
 and bool_and(not (rolinherit or rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls)
  and rolcanlogin=(rolname=session_user)
  and not exists(select from pg_catalog.pg_roles b where b.oid<>a.oid and b.rolname<>'ccb_f04_worker'
     and pg_has_role(a.oid,b.oid,'MEMBER'))
  and not exists(select from pg_catalog.pg_namespace n where has_schema_privilege(a.oid,n.oid,'CREATE'))
  and not exists(select from pg_catalog.pg_class c where c.relnamespace='ccb_private'::regnamespace
    and c.relkind in ('r','v','m','p','f') and (has_table_privilege(a.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      or has_any_column_privilege(a.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')))
  and not exists(select from pg_catalog.pg_proc f where f.pronamespace='ccb_private'::regnamespace
    and has_function_privilege(a.oid,f.oid,'EXECUTE') and (a.rolname<>'ccb_f04_worker' or (f.proname,pg_catalog.oidvectortypes(f.proargtypes)) not in (
     ('f04_claim','text, integer, integer'),
     ('f04_finish','text, bigint, uuid, jsonb, text, timestamp with time zone'),
     ('f04_sweep','text, integer')))))
  as safe from actors a`
function workerStore(minutes:number,days:number){
 const checked=new WeakMap<pg.PoolClient,number>()
 const options=postgresOptions('trends')
 const pool=new pg.Pool({...options,max:2,application_name:'ccb-f04',idleTimeoutMillis:10000,allowExitOnIdle:true})
 pool.on('error',()=>console.warn('[F04] disconnected'))
 async function tx<T>(sql:string,args:unknown[]):Promise<T>{
  const db=await pool.connect()
  let discard=false
  try{
   await db.query('begin isolation level read committed')
   await db.query("set local lock_timeout='2s'")
   if((checked.get(db)??0)<=Date.now()){
    if((await db.query(capabilityCheck)).rows[0]?.safe!==true){discard=true;throw Error('Runner privileges')}
    checked.set(db,Date.now()+60000)
   }
   await db.query('set local role ccb_f04_worker')
   const {rows}=await db.query(sql,args)
   await db.query('commit')
   return rows[0].result
  }catch(e){try{await db.query('rollback')}catch{discard=true}throw e}
  finally{db.release(discard)}
 }
 const store:Store & {close:()=>Promise<void>}={
  close:()=>pool.end(),
  claim:g=>tx('select ccb_private.f04_claim($1,$2,$3) result',[g,minutes,days]),
  finish:(l,r)=>tx('select ccb_private.f04_finish($1,$2,$3,$4,$5,$6) result',
   [l.geo,l.generation,l.token,'items' in r?JSON.stringify(r.items):null,'error' in r?r.error:null,'error' in r?r.retry:null]),
  sweep:g=>tx('select ccb_private.f04_sweep($1,$2) result',[g,days])
 }
 return store
}
export function startTrendWorker(){
 const cfg=settings(process.env)
 if(host.ccbF04Timers||!cfg.sweep.length||!cfg.clean&&!cfg.ingest)return
 let store:ReturnType<typeof workerStore>
 try{store=workerStore(cfg.minutes??30,cfg.days??7)}catch{console.warn('[F04] restricted runner unavailable');return}
 const timers=host.ccbF04Timers=[] as NodeJS.Timeout[]
 const start=Date.now(),last=new Map<Market,number>()
 const worker=scheduler(store,geo=>fetchSnapshot(geo,cfg.links,async(url,init)=>{
  const response=await fetch(url,init)
  console.info('[F04]',JSON.stringify({geo,status:response.status,cache:response.headers.get('cache-control')?.slice(0,100),type:response.headers.get('content-type')?.slice(0,70),robots:response.headers.get('x-robots-tag')?.slice(0,60)}))
  return response
 }),d=>{
  if(d.status==='accepted')last.set(d.geo,Date.now())
  console.info('[F04]',JSON.stringify({...d,at:new Date().toISOString()}))
 })
 let cursor=0
 const pending=new Set<Promise<void>>()
 let stopping=false
 function track(task:Promise<void>){
  pending.add(task)
  void task.finally(()=>pending.delete(task))
 }
 const clean=()=>{if(!stopping)track((async()=>{for(const g of cfg.sweep){if(stopping)return;await worker.sweep(g)}})())}
 const tick=()=>{if(!stopping&&cfg.ingest&&cfg.regions.length)track(worker.run(cfg.regions[cursor++%cfg.regions.length]))}
 const health=()=>{
  if(cfg.ingest)for(const g of cfg.regions)if(Date.now()-(last.get(g)??start)>3600000)console.warn('[F04]',g,'no recent local success')
 }
 const stop=async()=>{
  if(stopping)return
  stopping=true
  timers.forEach(t=>clearInterval(t))
  process.off?.('SIGTERM',stop);process.off?.('SIGINT',stop)
  await Promise.allSettled(pending)
  await store.close()
  delete host.ccbF04Timers;delete host.ccbF04Stop
 }
 host.ccbF04Stop=stop
 process.once?.('SIGTERM',stop);process.once?.('SIGINT',stop)
 console.info?.('[F04]',JSON.stringify({status:'registered',markets:cfg.regions.length,interval:cfg.minutes,retention:cfg.days}))
 clean()
 timers.push(setInterval(clean,300000),setInterval(health,600000))
 if(cfg.ingest){tick();timers.push(setInterval(tick,3000))}
 timers.forEach(t=>t.unref())
}

export async function stopTrendWorker(){
 await host.ccbF04Stop?.()
}

// A suspended Preview instance cannot own an interval. A successful Creator
// read can wake one market after the response. SQL still owns the global
// cooldown, lease, manual pause and next due time across cold starts.
const previewAttempts = new Map<Market,number>()
const previewSweeps = new Map<Market,number>()
let previewBusy = false
export async function runPreviewTrendCycle(geo:Market){
 const env=process.env
 if(env.VERCEL!=='1'||env.VERCEL_ENV!=='preview'||env.VERCEL_GIT_COMMIT_REF!=='internal-preview'||
    env.CCB_ENVIRONMENT!=='internal_test'||previewBusy)return
 const cfg=settings(env)
 if(!cfg.read||!cfg.regions.includes(geo))return
 const now=Date.now()
 const ingest=cfg.ingest&&now-(previewAttempts.get(geo)??-Infinity)>=60000
 const sweep=cfg.clean&&cfg.sweep.find(g=>now-(previewSweeps.get(g)??-Infinity)>=3300000)
 if(!ingest&&!sweep)return
 previewBusy=true
 if(ingest)previewAttempts.set(geo,now)
 let store:ReturnType<typeof workerStore>|undefined
 try{
  store=workerStore(cfg.minutes??30,cfg.days??7)
  const worker=scheduler(store,g=>fetchSnapshot(g,cfg.links,fetch),d=>{
   if(d.status==='swept')previewSweeps.set(d.geo,Date.now())
   console.info('[F04]',JSON.stringify(d))
  })
  if(ingest)await worker.run(geo)
  if(sweep)await worker.sweep(sweep)
 }catch{console.warn('[F04] Preview runner unavailable')}
 finally{
  try{await store?.close()}finally{previewBusy=false}
 }
}
