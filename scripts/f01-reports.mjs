import {internal} from './p09-internal.mjs'
import {one,subject,guard,owner,inventory} from './p12-internal.mjs'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const db=await internal()
try{
 await db.query("begin;set local lock_timeout='2s';select pg_advisory_xact_lock(hashtext('ccb-f01'))")
 const before=await guard(db)
 const exists=await one(db,"select to_regprocedure('ccb_private.f01_report(uuid,uuid)') is not null result")
 if(!exists)await db.query(await readFile('database/increments/20261213004900_f01_reports.sql','utf8'))
 await db.query('savepoint drill')
 for(const i of [0,1,2,3]){
  await subject(db,i)
  const history=await one(db,'select ccb_private.f01_publications($1,0) result',owner(i))
  assert.ok(history.length<=11&&history.every(h=>Object.keys(h).length===4))
 }
 const kinds=new Set()
 for(const i of [4,5,6,7,8,9]){
  const p=owner(i),c=await one(db,'select campaign_id result from ccb_private.collaborations where commercial_owner_participant_id=$1 and scope_confirmed order by id limit 1',p)
  if(!c)continue
  await subject(db,i)
  const read=()=>one(db,'select ccb_private.f01_report($1,$2) result',p,c)
  const initial=await read()
  const change=()=>one(db,"select ccb_private.f01_save_report($1,$2,$3,'publication','2026-01-01','2026-12-31') result",p,c,initial.revision)
  await change()
  const result=await read()
  assert.equal(result.revision,initial.revision+1)
  assert.equal(result.through,'2026-12-31');assert.equal(result.objective,'publication')
  assert.ok(result.published<=result.required&&result.done<=result.total&&result.total<=initial.total)
  await db.query('savepoint conflict');await assert.rejects(change,{code:initial.revision?'P0001':'23505'});await db.query('rollback to conflict')
  await subject(db,i===4?7:4)
  await db.query('savepoint peer');await assert.rejects(read,{code:'42501'});await db.query('rollback to peer')
  kinds.add(inventory[i].kind)
 }
 assert.equal(kinds.size,2)
 await db.query('rollback to drill')
 assert.equal(before,await guard(db))
 console.log('Four histories, Brand and Agent reports, inclusive dates, conflicts and peer denial passed')
 if(!exists&&process.argv.includes('--apply')){await db.query('commit');console.log('04900 applied after rehearsal')}else await db.query('rollback')
}catch(e){await db.query('rollback');console.error(e.code,e.routine,e.stack?.match(/f01-reports.mjs:\d+/g));process.exitCode=1}finally{await db.end()}

