import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {internal} from './p09-internal.mjs'
import {subject,owner,one,guard} from './p12-internal.mjs'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import pg from 'pg'
import {writeFile} from 'node:fs/promises'
const pool=[],checks=[]
async function open(profile=false){
 const c=profile?new pg.Client(postgresOptions('profile')):await internal()
 if(profile)await c.connect()
 pool.push(c)
 await c.query("begin;set local lock_timeout='400ms'")
 await subject(c,0)
 return c
}
const p=owner(0)
async function race(first,other,what){
 await first()
 await assert.rejects(other(),{code:'55P03'})
 checks.push(what)
}
try{
 const db=await open(),before=await guard(db)
 const offer=(await one(db,'select ccb_private.p14_read($1) result',p)).offers[0]
 const customer=await open(true),peer=await open(true)
 const command=(c,cmd,id,rev,v,op=randomUUID())=>one(c,'select ccb_private.p13_command($1,$2,$3,$4,$5,$6) result',p,cmd,id,rev,v,op)
 const reserve=c=>command(c,'subscribe',offer.id,offer.version,{terms:offer.terms,accepted:true})
 const id=await reserve(customer)
 await assert.rejects(reserve(peer),{code:'55P03'})
 checks.push('concurrent profile checkout blocked')
 await peer.query('rollback')
 await command(customer,'abandon',id,1,{})
 assert.equal((await one(customer,'select ccb_private.p12_scope($1) result',p)).status,'free')
 await customer.query('rollback')
 checks.push('restricted owner checkout abandoned and rolled back')
 const o=await one(db,"select to_jsonb(o) result from ccb_private.campaign_payment_obligations o where agreed_minor=52500 order by id limit 1")
 const other=await open()
 const hold=c=>c.query('select id from ccb_private.campaign_payment_obligations where id=$1 for update',[o.id])
 await race(()=>hold(db),()=>hold(other),'canonical obligation row lock')
 await other.query("rollback;begin;set local lock_timeout='400ms'")
 const source=randomUUID()
 const post=c=>c.query("select ccb_private.p14_post($1,'unallocated',2000000,null,0,0,0)",[source])
 await race(()=>post(db),()=>post(other),'duplicate journal effect interlock')
 await other.query('rollback')
 await db.query('rollback;begin')
 await subject(db,0)
 assert.equal(await guard(db),before)
 assert.equal(await one(db,'select count(*)::int result from ccb_private.finance_journal_transactions where source_ref=$1',source),0)
 checks.push('partial write rollback')
 await db.query('savepoint expired')
 const expiration=await db.query("update ccb_private.internal_test_grants set expires_at=statement_timestamp() where participant_id=$1 and permission_key='features.internal_test' and granted_at<statement_timestamp() and expires_at>statement_timestamp() and revoked_at is null",[p])
 assert.ok(expiration.rowCount>0)
 const expired=await one(db,'select ccb_private.p14_read($1) result',p)
 assert.equal(expired.scope.internal,false)
 assert.equal(expired.scope.manage,true)
 await assert.rejects(reserve(db),{code:'42501'})
 await db.query('rollback to expired')
 assert.equal(await guard(db),before)
 checks.push('expired feature grant denies checkout while owner history survives, grant hash restored')
 const sub=await reserve(db)
 const operation=await one(db,'select provider_operation_ref result from ccb_private.subscription_checkout_attempts where subscription_id=$1',sub)
 const gen=await one(db,'select ccb_private.p14_claim($1) result',operation)
 await db.query("select ccb_private.p14_finish($1,$2,'failed')",[operation,gen])
 assert.equal((await one(db,'select ccb_private.p12_scope($1) result',p)).status,'free')
 checks.push('failed checkout closed')
 const retry=await reserve(db)
 assert.notEqual(retry,sub)
 await db.query("update ccb_private.subscription_entitlement_heads set status='suspended' where participant_id=$1",[p])
 assert.equal((await one(db,'select ccb_private.p12_scope($1) result',p)).status,'suspended')
 checks.push('retry and suspension')
 await db.query('rollback')
 await db.query('begin read only')
 assert.equal(await guard(db),before)
 const reviewers=await db.query("select id from auth.users where email like 'ccb-finance-%@example.com' and banned_until>now()")
 for(const row of reviewers.rows){
  await db.query('savepoint denied')
  await subject(db,row.id)
  await assert.rejects(db.query('select ccb_private.p14_admin()'),{code:'42501'})
  await db.query('rollback to denied')
 }
 checks.push('revoked financial queue denials: '+reviewers.rowCount)
 await db.query('rollback')
 await writeFile('docs/ccb-engineering/P14-marketplace-finance/contention.json',JSON.stringify(checks,null,2)+'\n')
 console.log(checks)
}catch(e){console.error('Stopped',e.code,e.routine,e.constraint,e.where?.match(/function .*? line \d+/g),e.stack?.match(/contention.mjs:\d+/g));process.exitCode=1}
finally{for(const c of pool){await c.query('rollback').catch(()=>{});await c.end()}}

