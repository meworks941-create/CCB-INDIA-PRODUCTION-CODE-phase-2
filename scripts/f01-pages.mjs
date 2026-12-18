// Exercise the installed read paths with synthetic histories. No financial mutations.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {internal} from './p09-internal.mjs'
import {subject,one,owner,guard} from './p12-internal.mjs'
const db=await internal()
try{
 await db.query("begin; set local lock_timeout='2s'")
 const before=await guard(db)
 const src=(await readFile('database/increments/20261214005500_f01_population.sql','utf8')).split('create function ccb_private.f01_finance_detail')[1]
 const installed=await one(db,"select prosrc result from pg_proc where oid='ccb_private.f01_finance_detail(uuid,boolean,integer)'::regprocedure")
 assert.equal(installed.replaceAll('\r',''),src.split('$$')[1].replaceAll('\r',''))
 const parts=src.match(/return to_jsonb\(array\(select .*?\)t\)\);/gs)
 assert.equal(parts.length,2)
 for(const [i,part] of parts.entries()){
  const size=i===0?25:30
  const sql=part.slice(7,-1).replaceAll('ccb_private.','').replace('offset n','offset $1')
   .replace('participant_id=p','participant_id=1').replace('requester_participant_id=p','requester_participant_id=1').replace('scope_id=m','scope_id=2')
  const fixtures=`with subscriptions as (
   select n id,n revision,'test' checkout_state,'test' mandate_state,'test' commitment_state, n/10 created_at,null::int closed_at,
    case when n=81 then 2 else 1 end participant_id,case when n=82 then 3 else 2 end provider_merchant_scope_id from generate_series(1,82) n),
   subscription_purchase_terms as (select id subscription_id,id amount_minor,1 plan_id,'m' interval_unit,1 terms_version from subscriptions),
   subscription_funded_cycles as (select 1 subscription_id where false),
   subscription_payment_links as (select 1 subscription_id,null::text reason_code,'test' qualification_state,1 payment_id where false),
   payment_attempts as (select 1 id,1 first_seen_at),
   refund_requests as (select id,revision,created_at,'test' state,id requested_minor,1 reason_code,participant_id requester_participant_id from subscriptions where id<82)
   select `
  const ids=[]
  for(let n=0;n<80;n+=size){
   const rows=await one(db,fixtures+sql+' result',n)
   assert.equal(rows.length,Math.min(80-n,size+1))
   ids.push(...rows.slice(0,size).map(x=>x.id))
  }
  assert.deepEqual(ids,Array.from({length:80},(_,k)=>80-k))
 }
 console.log('Installed subscription and refund projections: 80 rows each with tied times, lookahead, peer and merchant exclusions passed')
 for(const i of [4,7]){
  const id=randomUUID(),p=owner(i)
  await subject(db,i)
  const group=await one(db,"select ccb_private.f01_discovery($1,'','','',false,'name',0) result",p)
  const members=group.rows.slice(0,2).map(r=>r.participant_id)
  assert.equal(members.length,2)
  const write=(cmd,revision,ids=[])=>one(db,'select ccb_private.p05_list_command($1,$2,$3,$4,$5,null,$6,$7) result',p,id,revision,cmd,'F01 rollback '+cmd,ids,randomUUID())
  const size=()=>one(db,'select count(*)::int result from ccb_private.p05_saved_creators($1,$2,null)',p,id)
  await write('create',0)
  await write('rename',1)
  await write('add',2,members)
  assert.equal(await size(),2)
  await write('remove',3,members)
  assert.equal(await size(),0)
  await write('delete',4)
  assert.equal(await one(db,'select count(*)::int result from ccb_private.p05_lists($1) where id=$2',p,id),0)
 }
 assert.equal(before,await guard(db))
 console.log('Brand and Agent shortlist create, rename, add, remove and delete passed under rollback')
} catch(e){console.error('Page verification failed',e.code,e.routine,e.position,e.stack?.match(/f01-pages.mjs:\d+/g));process.exitCode=1}
finally{await db.query('rollback');await db.end()}
