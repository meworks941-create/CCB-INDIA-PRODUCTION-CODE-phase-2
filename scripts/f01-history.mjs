import {readFile} from 'node:fs/promises'
import {internal} from './p09-internal.mjs'
import {inventory,guard,owner,subject,one} from './p12-internal.mjs'
import {randomUUID} from 'node:crypto'
import {homedir} from 'node:os'
import assert from 'node:assert/strict'
const db=await internal()
try{
 await db.query("begin;set local lock_timeout='2s';select pg_advisory_xact_lock(hashtext('ccb-f01'))")
 const before=await guard(db)
 const sql=(q,...a)=>one(db,q,...a)
 const installed=await sql("select to_regclass('ccb_private.report_setting_revisions') is not null result")
 if(!installed)await db.query(await readFile('database/increments/20261213005000_f01_history.sql','utf8'))
 await db.query('savepoint drill')
 if(process.argv.includes('--full')||process.argv.includes('--apply')){
  const {exercise}=await import('./p09-fixture.mjs')
  const manifest=JSON.parse(await readFile(homedir()+'/CCB-Internal-P02/ccb-demo-credentials.json','utf8'))
  assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
  assert.equal((await db.query('select from ccb_private.instagram_accounts limit 1')).rowCount,0)
  await exercise(db,inventory,manifest,undefined,true)
  await db.query('rollback to drill')
 }
 assert.equal(before,await guard(db))
 if(process.argv.includes('--apply')&&!installed){await db.query('commit');console.log('05000 installed, exercises rolled back')}
 else{await db.query('rollback');console.log('Rehearsal rolled back')}
}catch(e){
 await db.query('rollback').catch(()=>{})
 console.error('F01 stopped',e.code,e.message?.replace(/[a-f0-9-]{16,}/gi,'[id]').slice(0,110),e.position,e.where?.match(/function .*? line \d+/g),e.stack?.match(/[^/ ]+\.mjs:\d+/g))
 process.exitCode=1
}finally{await db.end()}



