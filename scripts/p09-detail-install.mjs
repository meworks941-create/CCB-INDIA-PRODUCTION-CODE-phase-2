import {internal} from './p09-internal.mjs'
import {manifest,inventory} from './f01-session.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const acl=async db=>(await db.query("select oid,proowner,proacl,prosecdef,proconfig from pg_proc where pronamespace='ccb_private'::regnamespace and proname ~ '^p(09|10|11)_' order by oid")).rows
let db
try{
 db=await internal()
 await db.query("begin;set local lock_timeout='3s';select pg_advisory_xact_lock(hashtext('ccb-p09-install'))")
 const before=await acl(db)
 await db.query(await readFile('database/increments/20261217006400_p09_measurements.sql','utf8'))
 assert.deepEqual(await acl(db),before)
 assert.equal((await db.query("select relrowsecurity and relforcerowsecurity and not has_table_privilege('authenticated',oid,'select') and not has_table_privilege('ccb_p09_worker',oid,'insert') ok from pg_class where oid='ccb_private.instagram_detail_values'::regclass")).rows[0].ok,true)
 await db.query('savepoint probe')
 const p=inventory[0].id
 await db.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[0].id])
 const read=async()=> (await db.query('select ccb_private.p10_read($1) data',[p])).rows[0].data
 assert.deepEqual((await read()).facts,[])
 const j=(await db.query('select ccb_private.p09_queue($1) j',[p])).rows[0].j
 await db.query("select set_config('ccb.instagram_job',$1,true)",[j])
 const task=(await db.query("select ccb_private.p09_claim() task")).rows[0].task
 assert.equal(task?.account,process.env.INSTAGRAM_TEST_01_ACCOUNT_ID)
 await db.query('select ccb_private.p09_commit($1,$2,$3,$4)',[j,task.lease,task.run,{family:'profile',at:task.clock,account:[],activity:[],audience:[],media:[],failures:[],calls:0,retention:60,facts:[{group:'profile',key:'follows_count',value:0}],next:null}])
 assert.equal((await read()).facts[0]?.value,0)
 await db.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[1].id])
 await db.query('savepoint denied')
 let denied=false
 try{denied=!(await read())?.facts?.length}catch(e){denied=e.code==='42501'}
 await db.query('rollback to denied')
 assert.ok(denied)
 await db.query('rollback to probe')
 assert.equal((await db.query('select count(*) n from ccb_private.instagram_detail_values')).rows[0].n,'0')
 const apply=process.argv.includes('--apply')
 await db.query(apply?'commit':'rollback')
 console.log('Function ACLs, forced RLS, fenced commit, zero preservation and cross-owner isolation passed',apply?'installed':'rolled back')
}catch(e){
 await db?.query('rollback').catch(()=>{})
 console.error('Stopped',e.code,e.name,e.constraint,e.position,e.where?.match(/function [\w.]+\([^)]*\) line \d+/g),e.message?.match(/^(unchanged|unexpected source|counter substitution failed|batch substitution failed|column reference "[a-z_]+" is ambiguous)/)?.[0])
 process.exitCode=1
}finally{await db?.end()}
