import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {randomUUID,randomBytes} from 'node:crypto'
import pg from 'pg'
import {internal} from './p09-internal.mjs'
import {exercise} from './p09-fixture.mjs'
import {workerQuery} from '../lib/instagram/worker.ts'
import {storeToken,readToken,destroyToken} from '../lib/instagram/vault.ts'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {runtime} from '../lib/instagram/vault.ts'
import {prepare} from '../lib/instagram/prepare.ts'
const root='docs/ccb-engineering'
const {inventory}=JSON.parse(await readFile(root+'/P02-identity-provisioning/security.json','utf8'))
const manifest=JSON.parse(await readFile(homedir()+'/CCB-Internal-P02/ccb-demo-credentials.json','utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const clients=[],samples={},report={worker:{},samples}
function record(name,value){(samples[name]??=[]).push(value)}
const measure=async(name,run)=>{const start=performance.now();const result=await run();record(name,performance.now()-start);return result}
let phase='guard'
try{
 const db=await internal()
 clients.push(db)
 const empty=async()=>assert.equal((await db.query('select id from ccb_private.instagram_accounts limit 1')).rowCount,0)
 await empty()
 assert.equal((await db.query("select count(*)::int n from ccb_private.metric_definitions where semantic_version='p09.1'")).rows[0].n,10)
 phase='worker login'
 const role=await workerQuery(`select jsonb_build_object('worker',current_user='ccb_p09_worker','privileged',rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication or rolinherit,
 'createSchema',has_database_privilege(current_user,current_database(),'CREATE'),'createPrivate',has_schema_privilege(current_user,'ccb_private','CREATE'),
 'membership',exists(select 1 from pg_auth_members where member=r.oid),'connectionLimit',rolconnlimit) result from pg_roles r where rolname=current_user`)
 assert.deepEqual(role,{worker:true,privileged:false,createSchema:false,createPrivate:false,membership:false,connectionLimit:3})
 report.worker=role
 phase='worker permissions'
 assert.equal(await workerQuery("select ccb_private.p09_slot('ccb-demo-creator01') result"),inventory[0].id)
 assert.equal(await workerQuery('select ccb_private.p09_claim() result'),null)
 const denies=['auth.users','ccb_core.app_accounts','ccb_private.instagram_credential_refs','ccb_private.account_observations','ccb_private.admin_principals','ccb_private.campaign_payment_obligations','ccb_private.creator_studio_drafts','ccb_private.campaigns']
 for(const table of denies)await assert.rejects(()=>workerQuery('select 1 from '+table+' limit 0'),{code:'42501'})
 await assert.rejects(()=>workerQuery('select ccb_private.p10_read($1)',[inventory[0].id]),{code:'42501'})
 report.worker.denied=denies.length+1
 console.log('Worker privileges, slot lookup, idle claim and denials passed')
 phase='vault'
 const secret=randomBytes(48).toString('hex')
 const ref=await storeToken(secret)
 try{
  assert.ok(!((await readFile('.ccb-private/ig-secrets/'+ref)).includes(secret)))
  assert.ok(await readToken(ref)===secret)
 }finally{await destroyToken(ref)}
 await assert.rejects(readToken(ref))
 phase='worker transaction'
 const config=postgresOptions('workspace')
 const worker=new pg.Client({...config,user:config.user.replace(/^ccb_p01_reader/,'ccb_p09_worker'),password:(await runtime()).password})
 clients.push(worker)
 await worker.connect()
 await worker.query('begin')
 const {rows:[{job}]}=await worker.query("select ccb_private.p09_bind($1,'9999999','99999999991','BUSINESS','controlled_p09',$2,now()+interval '1 day',null) job",[inventory[3].id,randomBytes(32).toString('hex')])
 const claim=async()=> (await worker.query('select ccb_private.p09_claim() v')).rows[0].v
 const controlled=await claim()
 assert.equal(controlled.job,job.job)
 const page={family:'profile',account:[{key:'followers_count',value:0}],retention:60,media:[],activity:[],audience:[],calls:1,failures:[],next:{phase:'media',anchor:controlled.cursor.anchor},at:new Date(controlled.cursor.anchor*1000).toISOString()}
 const commit=(lease,data)=>worker.query('select ccb_private.p09_commit($1,$2,$3,$4)',[lease.job,lease.lease,lease.run,data])
 await commit(controlled,page)
 for(let i=0;i<10;i++){
  const batch=Array.from({length:5},(_,j)=>({id:String(90000+5*i+j),format:'image',product:'FEED',publishedAt:page.at,values:{reach:120,views:130,comments:0,total_interactions:10,saved:1}}))
  await measure('workerClaimAndFiveWritesMs',async()=>{
   const task=await claim()
   await commit(task,{...page,family:'media',media:batch,account:[],next:i===9?null:page.next})
  })
 }
 await worker.query('rollback')
 await empty()
 report.worker.rolledBackMedia=50
 phase='fixture'
 await db.query('begin')
 await db.query("set local lock_timeout='2s'")
 await empty()
 const monitored={async query(q,args){
  const label=q.includes('select ccb_private.p09_commit(')?'pageOrControlMs':q.includes('select ccb_private.p10_save(')?'creatorCommandMs':null
  return label?measure(label,()=>db.query(q,args)):db.query(q,args)
 }}
 await exercise(monitored,inventory,manifest,{record,measure,prepare,report})
 await db.query('rollback')
 await empty()
 phase='concurrent writes'
 async function profile(){
  const c=new pg.Client(postgresOptions('profile'))
  await c.connect()
  clients.push(c)
  await c.query('begin')
  await c.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[0].id])
  return c
 }
 const [a,b]=await Promise.all([profile(),profile()])
 const testId=randomUUID(),operation=randomUUID()
 const save=c=>c.query("select ccb_private.p10_save($1,'draft',$2,0,$3,$4) id",[inventory[0].id,testId,{title:'Controlled P09 race',format:'image',status:'idea',caption:'test'},operation])
 assert.equal((await save(a)).rows[0].id,testId)
 await b.query("set local lock_timeout='350ms'")
 await assert.rejects(save(b),{code:'55P03'})
 await b.query('rollback')
 await a.query('rollback')
 assert.equal((await db.query('select id from ccb_private.creator_studio_drafts where id=$1',[testId])).rowCount,0)
 phase='read latency'
 const readers=await Promise.all([0,1,2].map(async i=>{
  const c=new pg.Client(postgresOptions('workspace'))
  await c.connect();clients.push(c)
  await c.query('begin read only')
  await c.query('set local role ccb_workspace_runtime')
  await c.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[i].id])
  return ()=>c.query('select ccb_private.p10_read($1) v',[inventory[i].id])
 }))
 await Promise.all(readers.map(r=>r()))
 for(let i=0;i<12;i++){
  await measure('ownerReadMs',readers[0])
  await measure('parallelThreeMs',()=>Promise.all(readers.map(r=>r())))
 }
 for(const [key,list] of Object.entries(samples)){
  list.sort((a,b)=>a-b)
  const q=v=>Number(list[Math.ceil(list.length*v)-1].toFixed(3))
  samples[key]={n:list.length,median:q(.5),p95:q(.95)}
 }
 await writeFile(root+'/P09-instagram-sync/hosted.json',JSON.stringify(report,null,2)+'\n')
 console.log('Rollback, conflicting writer, isolation and concurrent reads passed',samples)
}catch(e){
 console.error('Hosted check stopped',phase,e.code??'guard',e.routine??'',e.where?.match(/function [\w.]+\([^)]*\) line \d+/g),e.stack?.split('\n').filter(l=>l.startsWith('    at ')&&l.includes('scripts/p09-')).slice(0,2));process.exitCode=1
}finally{await Promise.all(clients.map(async c=>{await c.query('rollback').catch(()=>{});await c.end()}))}

