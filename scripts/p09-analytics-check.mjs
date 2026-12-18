import {internal} from './p09-internal.mjs'
import {manifest,inventory} from './f01-session.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const db=await internal()
const acl=async()=>(await db.query("select oid,proowner,proacl,prosecdef,proconfig from pg_proc where pronamespace='ccb_private'::regnamespace and proname ~ '^p(09|10|11)_' order by oid")).rows
const read=async()=> (await db.query("select ccb_private.p10_read($1) data",[inventory[1].id])).rows[0].data
try{
 await db.query('begin')
 await db.query("set local lock_timeout='3s'")
 await db.query("select pg_advisory_xact_lock(hashtext('ccb-p09-install'))")
 await db.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[1].id])
 const before=await read(),access=await acl()
 await db.query(await readFile('database/increments/20261217006200_p09_analytics.sql','utf8'))
 const after=await read()
 assert.deepEqual(await acl(),access)
 assert.equal(after.route,'unified-login')
 assert.equal(after.import.purpose,'initial')
 assert.deepEqual(after.media,before.media)
 assert.deepEqual(after.balances,before.balances)
 await db.query('savepoint probe')
 const job=(await db.query('select ccb_private.p09_queue($1) j',[inventory[1].id])).rows[0].j
 await db.query("select set_config('ccb.instagram_job',$1,true)",[job])
 const claim=(await db.query('select ccb_private.p09_claim() data')).rows[0].data
 assert.equal(claim?.cursor.historyDays,60)
 assert.equal(claim.account,process.env.INSTAGRAM_TEST_02_ACCOUNT_ID)
 await db.query('rollback to probe')
 const apply=process.argv.includes('--apply')
 await db.query(apply?'commit':'rollback')
 console.log('Owner measurements, grants and history claim checked',apply?'committed':'rehearsed')
}catch(e){await db.query('rollback');console.error('Check stopped',e.code,e.name,e.constraint,e.position,e.where?.match(/function [\w.]+\([^)]*\) line \d+/g));process.exitCode=1}
finally{await db.end()}
