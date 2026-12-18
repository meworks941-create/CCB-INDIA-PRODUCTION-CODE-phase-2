import {internal} from './p09-internal.mjs'
import {one,subject,guard,owner,inventory} from './p12-internal.mjs'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
const db=await internal()
try{
 await db.query("begin;set local lock_timeout='2s';select pg_advisory_xact_lock(hashtext('ccb-f01'))")
 const before=await guard(db),sql=(q,...a)=>one(db,q,...a)
 const exists=await sql("select to_regprocedure('ccb_private.f01_thread(uuid,uuid)') is not null result")
 if(!exists)await db.query(await readFile('database/increments/20261213004800_f01_thread.sql','utf8'))
 await db.query('savepoint drill')
 const pair=await sql("select jsonb_build_array(t.id,r.left_participant_id,r.right_participant_id,r.id,t.last_sequence) result from ccb_private.conversations t join ccb_private.participant_relationships r on r.id=t.relationship_id where r.state='accepted' and t.last_sequence>0 and r.left_participant_id=any($1) and r.right_participant_id=any($1) limit 1",inventory.map(x=>x.id))
 const [c,p,q,r,n]=pair
 const as=p=>subject(db,inventory.findIndex(x=>x.id===p))
 const read=x=>sql("select ccb_private.f01_thread($1,$2) result",x,c)
 const set=(rev,m,s)=>sql('select ccb_private.f01_thread_set($1,$2,$3,$4,$5) result',p,c,rev,m,s)
 await as(p)
 const own=await read(p)
 await sql('select ccb_api.mark_conversation_read($1,$2,$3) result',p,c,n)
 await set(own.revision,true,true)
 await as(q)
 assert.equal((await read(q)).seen,String(n))
 const send=async()=>{
  await sql('select ccb_api.send_message($1,$2,$3,$4) result',q,r,'F01 private rollback',randomUUID())
  await sql("select ccb_private.p15_worker('dispatch') result")
  const batch=await sql("select ccb_private.p15_worker('batch',null,null,8) result")
  assert.ok(batch.every(x=>x.ok))
  return sql("select outcome result from ccb_private.event_consumer_receipts x join ccb_private.domain_events e on e.id=x.event_id where e.source_ref=$1 and e.kind='message-received' order by e.occurred_at desc limit 1",c)
 }
 assert.equal(await send(),'disabled')
 await as(p);await set(own.revision+1,false,false)
 await as(q);assert.equal((await read(q)).seen,null)
 assert.equal(await send(),'delivered')
 await as(p)
 const ref=await sql("select jsonb_build_array(id,sort_sequence::text) result from ccb_private.notifications where scope_id=ccb_private.p15_current($1) and source_ref=$2 and kind='message-received' order by sort_sequence desc limit 1",p,c)
 assert.ok(ref)
 const resolve=(actor,seq=ref[1])=>sql('select ccb_private.f01_notice_thread($1,$2,$3) result',actor,ref[0],seq)
 assert.equal(await resolve(p),r)
 assert.equal(await resolve(p,'-1'),null)
 await as(q)
 assert.equal(await resolve(q),null)
 console.log('Message destination resolves only for current owner and exact notification sequence')
 await subject(db,inventory.findIndex(x=>![p,q].includes(x.id)))
 await db.query('savepoint denied')
 await assert.rejects(()=>read(q),{code:'42501'})
 await db.query('rollback to drill')
 assert.equal(before,await guard(db))
 console.log('Actual positions, mute, unmute, revocation and isolation passed')
 if(!exists&&process.argv.includes('--apply')){await db.query('commit');console.log('04800 applied after rollback')}
 else await db.query('rollback')
}catch(e){await db.query('rollback');console.error(e.code,e.message?.replace(/[a-f0-9-]{16,}/gi,'[id]').slice(0,100),e.stack?.match(/f01-thread.mjs:\d+/g));process.exitCode=1}finally{await db.end()}

