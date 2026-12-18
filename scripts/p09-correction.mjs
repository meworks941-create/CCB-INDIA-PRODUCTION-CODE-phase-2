import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {homedir} from 'node:os'
import {internal} from './p09-internal.mjs'
import {exercise} from './p09-fixture.mjs'
const db=await internal()
const patch=await readFile('database/increments/20261213004200_p09_scoped_sync.sql','utf8')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const manifest=JSON.parse(await readFile(homedir()+'/CCB-Internal-P02/ccb-demo-credentials.json','utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const inventoryCheck=async()=>(await db.query('select id,kind,status,authz_revision from ccb_core.participants where id=any($1) order by id',[inventory.map(p=>p.id)])).rows
const permissions=async()=>(await db.query("select oid,proowner,proacl,prosecdef,proconfig from pg_proc where pronamespace='ccb_private'::regnamespace and proname ~ '^p(09|10|11)_' order by oid")).rows
try{
 await db.query('begin')
 await db.query("set local lock_timeout='2s'")
 await db.query("select pg_advisory_xact_lock(hashtext('ccb-p09-install'))")
 const before=await inventoryCheck(),acl=await permissions()
 assert.equal(before.length,10)
 assert.equal((await db.query('select 1 from ccb_private.instagram_accounts limit 1')).rowCount,0)
 const installed=await db.query("select position('ccb.instagram_job' in prosrc)>0 installed from pg_proc where oid='ccb_private.p09_claim()'::regprocedure")
 if(installed.rows[0].installed)throw Error('Already installed')
 await db.query(patch)
 assert.deepEqual(await permissions(),acl)
 await db.query('savepoint probe')
 await exercise(db,inventory,manifest,undefined,true)
 await db.query('rollback to probe')
 assert.deepEqual(await inventoryCheck(),before)
 assert.equal((await db.query('select 1 from ccb_private.instagram_accounts limit 1')).rowCount,0)
 const apply=process.argv.includes('--commit-correction')
 await db.query(apply?'commit':'rollback')
 console.log(apply?'04200 committed, fixtures rolled back':'04200 rehearsal rolled back','10 participants, unchanged owners and grants')
}catch(e){
 await db.query('rollback')
 console.error('Correction stopped',e.code??e.name,e.constraint??'',e.where?.match(/function [\w.]+\([^)]*\) line \d+/g),e.stack?.match(/p09-\w+.mjs:\d+/g))
 process.exitCode=1
}finally{await db.end()}

