import assert from 'node:assert/strict'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {randomBytes,pbkdf2Sync,createHmac,createHash} from 'node:crypto'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'

const root='.ccb-private'
export async function internal(){
 assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
 const db=new pg.Client(postgresOptions('verification'))
 await db.connect()
 const gate=await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or advertising_enabled or instagram_publishing_enabled)")
 if(!gate.rowCount){await db.end();throw Error('Wrong deployment')}
 return db
}
async function install(db,apply){
 await db.query('begin')
 await db.query("set local lock_timeout='2s'")
 await db.query("select pg_advisory_xact_lock(hashtext('ccb-p09-install'))")
 const existing=(await db.query("select count(*)::int n from pg_proc where pronamespace='ccb_private'::regnamespace and proname ~ '^p(09|10|11)_'")).rows[0].n
 if(existing)throw Error('Already installed or partial deployment')
 const inventory=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8')).inventory
 assert.equal(inventory.length,10)
 const accounts=async()=> (await db.query("select id,kind,status,authz_revision from ccb_core.participants where id=any($1) order by id",[inventory.map(p=>p.id)])).rows
 const before=await accounts()
 assert.equal(before.length,10)
 assert.equal((await db.query('select 1 from ccb_private.instagram_accounts limit 1')).rowCount,0)
 console.log('Verified target, deployment flags and 10 participants')
 await mkdir(root,{recursive:true,mode:0o700})
 const file=root+'/instagram-runtime.json'
 const role='ccb_p09_worker'
 const exists=(await db.query('select 1 from pg_roles where rolname=$1',[role])).rowCount
 assert.equal(exists,0)
 if(!apply)await db.query('create role ccb_p09_worker nologin noinherit nosuperuser nocreatedb nocreaterole nobypassrls connection limit 3')
 else {
  const password=randomBytes(36).toString('hex'),key=randomBytes(32).toString('base64')
  const salt=randomBytes(16),k=pbkdf2Sync(password,salt,4096,32,'sha256')
  const h=s=>createHmac('sha256',k).update(s).digest()
  const verifier='SCRAM-SHA-256$4096:'+salt.toString('base64')+'$'+createHash('sha256').update(h('Client Key')).digest('base64')+':'+h('Server Key').toString('base64')
  await writeFile(file,JSON.stringify({password,key}),{flag:'wx',mode:0o600})
  await db.query("create role ccb_p09_worker login noinherit nosuperuser nocreatedb nocreaterole nobypassrls connection limit 3 password '"+verifier+"'")
 }
 if(apply)await readFile(file)
 await db.query('grant usage on schema ccb_private to ccb_p09_worker')
 for(const [file,signature] of [
  ['20261213003800_p09_connection.sql','p09_start(uuid,text,text)'],
  ['20261213003900_p09_ingestion.sql','p09_commit(uuid,bigint,uuid,jsonb)'],
  ['20261213004000_p10_workspace.sql','p10_read(uuid)'],
  ['20261213004100_p11_disclosure.sql','p11_features(uuid,uuid[])'],
 ]){
  const sql=await readFile('database/increments/'+file,'utf8')
  assert.ok(sql.trim())
  console.log('Validating',file,createHash('sha256').update(sql).digest('hex').slice(0,12))
  assert.ok(!/^\s*(drop|truncate|alter|commit|rollback)\b/im.test(sql))
  const done=(await db.query("select to_regprocedure('ccb_private.'||$1) installed",[signature])).rows[0].installed
  if(!done)await db.query(sql)
 }
 const grants=(await db.query(`select proname from pg_proc where pronamespace='ccb_private'::regnamespace and has_function_privilege('ccb_p09_worker',oid,'execute') order by proname`)).rows.map(r=>r.proname)
 console.log('Private capabilities',grants)
 assert.deepEqual(grants,['p09_bind','p09_claim','p09_commit','p09_slot'])
 assert.equal((await db.query(`select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('auth','ccb_private','ccb_core')
 and c.relkind in ('r','p','v','m') and has_table_privilege('ccb_p09_worker',c.oid,'select,insert,update,delete')`)).rowCount,0)
 assert.deepEqual(await accounts(),before)
 if(!apply){
  const manifest=JSON.parse(await readFile((await import('node:os')).homedir()+'/CCB-Internal-P02/ccb-demo-credentials.json','utf8'))
  for(const i of [0,4,7]){
   await db.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[i].id])
   const id=inventory[i].id
   console.log('Checking',inventory[i].kind)
   if(i===0){
    assert.equal((await db.query('select ccb_private.p10_read($1) data',[id])).rows[0].data.state,'disconnected')
    await db.query('select * from ccb_private.p11_publications($1)',[id])
   }else await db.query('select * from ccb_private.p11_features($1,null)',[id])
  }
  await (await import('./p09-fixture.mjs')).exercise(db,inventory,manifest)
 }
 await db.query(apply?'commit':'rollback')
 console.log(apply?'Committed four increments':'Preflight rolled back')
}
if(process.argv[1]?.endsWith('p09-internal.mjs')){
 let db
 try{
  db=await internal()
  console.log((await db.query(`select (select count(*) from ccb_private.instagram_accounts) accounts,
   (select count(*) from ccb_private.metric_definitions) definitions,
   (select count(*) from ccb_private.provider_metric_mappings) mappings,
   (select count(*) from ccb_private.instagram_connections where revoked_at is null) active,
   (select count(*) from ccb_private.account_observations) observations,
   (select count(*) from ccb_private.instagram_media) media`)).rows[0])
  console.log((await db.query("select proname,pg_get_function_identity_arguments(oid) args from pg_proc where pronamespace='ccb_private'::regnamespace and proname ~ '(analytics|credential|job_|sync_|consent|instagram|lock_actor|workspace_test)'")).rows)
  if(process.argv.includes('--apply')||process.argv.includes('--preflight'))await install(db,process.argv.includes('--apply'))
 }catch(e){await db?.query('rollback').catch(()=>{})
 console.error('Internal check stopped',e.code??'guard',e.routine??'',e.position??'',e.where?.match(/function [\w.]+\([^)]*\) line \d+/g),e.code==='ERR_ASSERTION'?e.stack.split('\n').find(l=>l.includes('file:///')):'');process.exitCode=1}
 finally{await db?.end()}
}
