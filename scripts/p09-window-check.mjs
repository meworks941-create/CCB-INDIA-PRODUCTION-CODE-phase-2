import {internal} from './p09-internal.mjs'
import {manifest,inventory} from './f01-session.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const db=await internal()
const read=async()=> (await db.query("select ccb_private.p10_read($1) data",[inventory[0].id])).rows[0].data
const acl=async()=>(await db.query("select oid,proowner,proacl,prosecdef,proconfig from pg_proc where pronamespace='ccb_private'::regnamespace and proname ~ '^p(09|10|11)_' order by oid")).rows
try{
 await db.query('begin')
 await db.query("set local lock_timeout='3s'")
 await db.query("select pg_advisory_xact_lock(hashtext('ccb-p09-install'))")
 await db.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[0].id])
 const before=await read(),access=await acl()
 await db.query(await readFile('database/increments/20261217006100_p09_instagram_progress.sql','utf8'))
 const after=await read()
 assert.deepEqual(await acl(),access)
 assert.equal(after.route,'unified-login')
 assert.ok(after.import.clock)
 assert.deepEqual(after.import.totals,before.import.totals)
 assert.deepEqual(after.media,before.media)
 assert.deepEqual(after.balances,before.balances)
 const apply=process.argv.includes('--apply')
 await db.query(apply?'commit':'rollback')
 console.log('Live owner records and grants unchanged',apply?'committed':'rehearsed')
}catch(e){await db.query('rollback');console.error('Check stopped',e.code,e.name,e.position);process.exitCode=1}
finally{await db.end()}
