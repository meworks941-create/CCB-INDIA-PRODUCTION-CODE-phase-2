import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {internal} from './p09-internal.mjs'
import {guard,one} from './p12-internal.mjs'
const db=await internal()
try{
 await db.query("begin;set local lock_timeout='2s';select pg_advisory_xact_lock(hashtext('ccb-p15'))")
 if(!await one(db,"select position('23:59' in prosrc)>0 result from pg_proc where oid='ccb_private.p15_due(text,uuid)'::regprocedure")){
  const before=await guard(db)
  const sql=await readFile('database/increments/20261213004600_p16_deadlines.sql','utf8')
  await db.query('savepoint rehearse')
  await db.query(sql)
  await db.query("select * from ccb_private.p15_due('negotiation',gen_random_uuid())")
  await db.query("select * from ccb_private.p15_due('deliverable',gen_random_uuid())")
  assert.equal(before,await guard(db))
  await db.query('rollback to rehearse')
  if(process.argv.includes('--apply')){
   await db.query(sql)
   assert.equal(before,await guard(db))
   await db.query('commit')
   console.log('Deadline correction committed')
  }
 }
 await db.query('rollback')
}catch(e){console.error(e.code,e.message?.slice(0,90));process.exitCode=1}
finally{await db.end()}

