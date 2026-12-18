// Explicit operator-only preflight, one-time provisioning and aggregate monitoring.
import {internal} from './p09-internal.mjs'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {settings} from '../lib/trends/config.ts'
import pg from 'pg'
import {randomBytes,pbkdf2Sync,createHmac,createHash} from 'node:crypto'
import {readFile,open} from 'node:fs/promises'
const ref='xwywyiinrwjelzcwwgyb'
const mode=process.argv[2]
function ensure(ok){if(!ok)throw Error('guard')}
let step='target'
async function run(){
 ensure(['status','provision','check','activate'].includes(mode))
 const env=process.env
 ensure(env.CCB_NEW_PROJECT_REF===ref&&env.CCB_OLD_PROJECT_REF!==ref&&settings({...env,CCB_F04_STORAGE:'1'}).storage)
 const o=postgresOptions('verification')
 ensure(o.ssl.rejectUnauthorized&&o.port===5432&&o.database==='postgres'&&(o.user==='postgres.'+ref&&o.host.endsWith('.pooler.supabase.com')||o.user==='postgres'&&o.host==='db.'+ref+'.supabase.co'))
 if(mode==='check')return check()
 step='deployment'
 const db=await internal()
 try{
  await db.query(mode==='provision'?'begin':'begin read only')
  await db.query("set local lock_timeout='2s'")
  await db.query('select ccb_private.f04_gate()')
  step='catalog'
  const q=async sql=>(await db.query(sql)).rows
  if(mode==='provision')await q("select pg_advisory_xact_lock(hashtext('ccb-f04-login'))")
  const roles=await q("select rolname,rolcanlogin,rolinherit,rolbypassrls,rolsuper,rolcreatedb,rolcreaterole,rolreplication from pg_roles where rolname in ('ccb_f04_worker','ccb_f04_runner')")
  ensure(roles.some(r=>r.rolname==='ccb_f04_worker'&&!r.rolcanlogin))
  ensure(roles.every(r=>!r.rolinherit&&!r.rolsuper&&!r.rolbypassrls&&!r.rolcreatedb&&!r.rolcreaterole&&!r.rolreplication))
  const grants=await q("select proname,has_function_privilege('ccb_f04_worker',oid,'execute') worker,has_function_privilege('ccb_workspace_runtime',oid,'execute') reader from pg_proc where pronamespace='ccb_private'::regnamespace and left(proname,4)='f04_'")
  ensure(grants.length===6&&grants.every(r=>r.worker===['f04_claim','f04_finish','f04_sweep'].includes(r.proname)&&r.reader===(r.proname==='f04_read')))
  const exposure=await q("select count(*)::int writable from pg_namespace where has_schema_privilege('ccb_f04_worker',oid,'create')")
  const other=await q("select count(*)::int extra from pg_proc where pronamespace='ccb_private'::regnamespace and left(proname,4)<>'f04_' and has_function_privilege('ccb_f04_worker',oid,'execute')")
  console.log({target:'pinned internal',gate:'pass',runner:roles.length===2,functions:grants.length,...exposure[0],...other[0],flags:settings(env)})
  const health=await q("select geo,cadence_min,keep_days,generation::text,success_at,due_at,pause_until,last_error,failures,lease_until>now() active from ccb_private.trend_markets order by geo")
  const counts=await q("select count(*)::int retained,count(*) filter(where left_at is null)::int current_count,count(*) filter(where left_at is not null)::int absent,count(*) filter(where traffic is not null)::int traffic,count(*) filter(where jsonb_array_length(sources)>0)::int linked,count(*)-count(distinct (geo,topic_key)) duplicates,(select count(*) from ccb_private.trend_observations) events,(select count(*)-count(distinct (geo,topic_id,generation)) from ccb_private.trend_observations) duplicate_events from ccb_private.trend_topics")
  const storage=await q("select relname,relrowsecurity,pg_total_relation_size(oid) bytes from pg_class where relnamespace='ccb_private'::regnamespace and relname in ('trend_topics','trend_observations','trend_markets')")
  ensure(storage.length===3&&storage.every(r=>r.relrowsecurity))
  const breakdown=await q(`select m.geo,
   (select count(*) from ccb_private.trend_topics t where t.geo=m.geo and t.left_at is null) current_count,
   (select count(*) from ccb_private.trend_topics t where t.geo=m.geo) retained,
   (select count(*) from ccb_private.trend_topics t where t.geo=m.geo and t.left_at is null and t.traffic is not null) known_traffic,
   (select count(*) from ccb_private.trend_topics t where t.geo=m.geo and jsonb_array_length(t.sources)>0) linked,
   (select count(*) from ccb_private.trend_observations o where o.geo=m.geo) events,
   (select count(*) from ccb_private.trend_observations o where o.geo=m.geo and o.event_kind='traffic') changes,
   (select count(*) from ccb_private.trend_observations o where o.geo=m.geo and o.event_kind='leave') departures
   from ccb_private.trend_markets m order by geo`)
  console.log(health,breakdown,counts,storage,'total bytes',storage.reduce((n,r)=>n+Number(r.bytes),0))
  if(mode!=='status'){
   ensure(!other[0].extra&&!exposure[0].writable)
   if(mode==='provision'&&roles.length===1)await provision(db)
   else ensure(roles.length===2&&!!env.CCB_F04_WORKER_DATABASE_URL)
  }
  await db.query('commit')
 }finally{await db.end()}
 if(mode!=='status')await check()
 if(mode==='activate')await activate()
}
run().catch(e=>{console.error('F04 stopped',step,/^[A-Z0-9_]{3,26}$/.test(e?.code)?e.code:'guard');process.exitCode=1})

async function append(values){
 const file='.env.local',handle=await open(file,'a+')
 try{
  const text=await handle.readFile('utf8')
  for(const key in values)ensure(!new RegExp('^\\s*(?:export\\s+)?'+key+'\\s*=','m').test(text)&&!process.env[key])
  await handle.appendFile('\r\n'+Object.entries(values).map(([k,v])=>k+'='+v).join('\r\n')+'\r\n')
  await handle.sync()
  Object.assign(process.env,values)
 }finally{await handle.close()}
}
async function provision(db){
 step='runner setup'
 const secret=process.env.CCB_F04_WORKER_DATABASE_URL?postgresOptions('trends').password:randomBytes(36).toString('hex')
 ensure(/^[0-9a-f]{72}$/.test(secret))
 const salt=randomBytes(16),k=pbkdf2Sync(secret,salt,4096,32,'sha256')
 const h=s=>createHmac('sha256',k).update(s).digest()
 const verifier='SCRAM-SHA-256$4096:'+salt.toString('base64')+'$'+createHash('sha256').update(h('Client Key')).digest('base64')+':'+h('Server Key').toString('base64')
 await db.query("create role ccb_f04_runner login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls connection limit 3 password '"+verifier+"'")
 step='worker membership'
 await db.query('grant ccb_f04_worker to ccb_f04_runner')
 const grants=(await db.query("select roleid='ccb_f04_worker'::regrole ok,admin_option from pg_auth_members where member='ccb_f04_runner'::regrole")).rows
 ensure(grants.length===1&&grants[0].ok&&!grants[0].admin_option)
 if(!process.env.CCB_F04_WORKER_DATABASE_URL){
  step='local secure slot'
  const uri=new URL(process.env.DATABASE_URL)
  uri.username='ccb_f04_runner'+(uri.hostname.endsWith('.pooler.supabase.com')?'.'+ref:'')
  uri.password=secret;uri.search=''
  await append({CCB_F04_WORKER_DATABASE_URL:uri.href})
 }
}
async function check(){
 step='runner auth'
 const db=new pg.Client(postgresOptions('trends'))
 await db.connect()
 try{
  await db.query('begin read only')
  step='effective runner grants'
  const code=await readFile('lib/trends/runtime.server.ts','utf8')
  const sql=code.split('const capabilityCheck=`')[1].split('`')[0]
  try{ensure((await db.query(sql)).rows[0].safe===true)}catch(e){
   if(/^permission denied for (schema|table|function) [a-z_0-9]+$/.test(e.message))console.error(e.message)
   throw e
  }
  await db.query('set local role ccb_f04_worker')
  step='role isolation'
  ensure((await db.query("select current_user='ccb_f04_worker' and session_user='ccb_f04_runner' ok")).rows[0].ok)
  for(const sql of ["select * from ccb_private.trend_topics limit 0","select * from ccb_private.instagram_media limit 0","select ccb_private.f04_read(null,'IN','current',null)"]){
   await db.query('savepoint guard')
   try{await db.query(sql);throw Error('unexpected access')}catch(e){ensure(e.code==='42501')}
   await db.query('rollback to guard')
  }
  await db.query('commit')
  ensure((await db.query('select session_user=current_user ok')).rows[0].ok)
  console.log('restricted connection, local role, three denials and role reset passed')
 }finally{await db.end()}
}
async function activate(){
 step='internal flags'
 await append({CCB_F04_STORAGE:1,CCB_F04_READ:1,CCB_F04_INGEST:1,CCB_F04_LINKS:1,CCB_F04_SWEEP:1,CCB_F04_MARKETS:'IN,GB'})
 console.log(settings(process.env))
}
