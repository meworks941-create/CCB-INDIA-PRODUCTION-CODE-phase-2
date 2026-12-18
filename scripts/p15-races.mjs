import {main} from './p15-internal.mjs'
import {internal} from './p09-internal.mjs'
import {inventory,owner,one,subject} from './p12-internal.mjs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {writeFile} from 'node:fs/promises'

await main(async db=>{
 const peer=await internal()
 try{
  await db.query("set local ccb.p15_verify='yes'")
  const sql=(q,...a)=>one(db,q,...a)
  const run=async()=>{
   await sql("select ccb_private.p15_worker('dispatch') result")
   const data=await sql("select ccb_private.p15_worker('batch',null,null,8) result")
   assert.ok(data.every(r=>r.ok))
  }
  await peer.query("begin;set local lock_timeout='250ms'")
  const p=owner(4)
  await subject(db,4)
  await subject(peer,4)
  const read=()=>sql("select ccb_private.p15_inbox($1,'',false,0) result",p)
  const r=(await read()).rows[0]
  assert.ok(r)
  await db.query('savepoint held')
  await db.query("select scope_id from ccb_private.notification_scope_heads where scope_id=ccb_private.p15_current($1) for update",[p])
  const mark=()=>one(peer,"select ccb_private.p15_update($1,'all',null,$2,null,null,'{}') result",p,r.seq)
  await peer.query('savepoint race')
  await assert.rejects(mark,{code:'55P03'})
  await db.query('rollback to held')
  await peer.query('rollback to race')
  await mark()
  await peer.query('rollback')
  console.log('Independent mark-read waits on delivery lock, succeeds after release')
  const message=(x,y,action,rev)=>sql('select ccb_private.p03_relationship($1,$2,$3,$4,$5) result',owner(x),owner(y),action,rev,randomUUID())
  const [a,b]=await sql("select jsonb_build_array(i-1,j-1) result from generate_series(1,4)i,generate_series(5,10)j where not exists(select from ccb_private.participant_relationships where left_participant_id=least(($1::uuid[])[i],($1::uuid[])[j]) and right_participant_id=greatest(($1::uuid[])[i],($1::uuid[])[j])) order by i desc,j desc limit 1",inventory.map(x=>x.id))
  await subject(db,a)
  const q=await message(a,b,'request',0)
  await db.query('savepoint member')
  await subject(db,b)
  const revoked=await db.query("update ccb_core.organization_memberships set status='revoked',revoked_at=now(),revision=revision+1 where organization_id=$1 and account_id=ccb_private.current_account_id()",[owner(b)])
  assert.equal(revoked.rowCount,1)
  await run()
  assert.equal(await sql("select count(*)::int result from ccb_private.notifications where source_ref=$1",q.id),0)
  await db.query('savepoint denied')
  await assert.rejects(()=>sql("select ccb_private.p15_inbox($1,'',false,0) result",owner(b)),{code:'42501'})
  await db.query('rollback to member')
  await subject(db,b)
  const rel=await message(b,a,'accept',q.revision)
  await run()
  const samples=[]
  for(let i=0;i<10;i++){
   await subject(db,b)
   const inserted=await sql('select ccb_api.send_message($1,$2,$3,$4) result',owner(b),rel.id,'Test inside rollback '+i,randomUUID())
   const start=performance.now()
   await run()
   await subject(db,a)
   const inbox=await sql("select ccb_private.p15_inbox($1,'network',false,0) result",owner(a))
   assert.equal(inbox.rows[0].kind,'message-received')
   assert.ok(inserted.id)
   samples.push(Math.round(performance.now()-start))
  }
  console.log('Membership denial and rollback visibility',samples)
  await db.query('savepoint finance_replay')
  const before=await sql('select count(*)::int result from ccb_private.finance_journal_transactions')
  const affected=await db.query("select ccb_private.p15_notify(e) result from ccb_private.domain_events e where kind='obligation-created'")
  assert.ok(affected.rowCount&&affected.rows.every(r=>!r.result))
  assert.equal(await sql('select count(*)::int result from ccb_private.finance_journal_transactions'),before)
  await db.query('rollback to finance_replay')
  await writeFile('docs/ccb-engineering/P15-notifications-workers/staged.json',JSON.stringify({rollbackMessageToInboxMs:samples,financialReceiptReplays:affected.rowCount},null,2))
 }finally{await peer.end()}
})

