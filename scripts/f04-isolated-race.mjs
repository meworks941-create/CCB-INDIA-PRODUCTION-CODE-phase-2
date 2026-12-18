// Temporary local PostgreSQL 17 process only. No env files, migration runner or hosted connection.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,unlinkSync,readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {randomBytes,createHash} from 'node:crypto'
import {createServer} from 'node:net'
import assert from 'node:assert/strict'
import pg from 'pg'
const sql=readFileSync('database/increments/20261218006600_f04_google_trends.sql','utf8')
assert.equal(createHash('sha256').update(sql).digest('hex'),'64ff8cf8bf84c7a751f2b33bea584a63919d81d10218b8a5266a65c77cdba77f')
const bin=resolve('.tmp/f04-pg/node_modules/@embedded-postgres/windows-x64/native/bin')
const root=mkdtempSync(resolve('.ccb-private/f04-local-')),file=join(root,'pw'),folder=join(root,'data')
const host='127.0.0.1',password=randomBytes(36).toString('hex')
const bind=createServer()
await new Promise(r=>bind.listen(0,host,r))
const port=bind.address().port
await new Promise(r=>bind.close(r))
function run(program,...args){
 return execFileSync(join(bin,program+'.exe'),args,{windowsHide:true,stdio:program==='pg_ctl'?'ignore':'pipe',timeout:45000,env:{SystemRoot:process.env.SystemRoot,PATH:process.env.PATH,TEMP:process.env.TEMP,TMP:process.env.TMP,USERPROFILE:process.env.USERPROFILE,COMSPEC:process.env.COMSPEC}})
}
const a=new pg.Client({host,port,user:'fixture',password,database:'postgres',ssl:false})
const b=new pg.Client({host,port,user:'fixture',password,database:'postgres',ssl:false})
let started=false,phase='initialize'
try{
 writeFileSync(file,password+'\n',{mode:0o600,flag:'wx'})
 try{run('initdb','-D',folder,'-U','fixture','-A','scram-sha-256','--pwfile='+file,'--locale=C','-E','UTF8')}finally{unlinkSync(file)}
 phase='start'
 run('pg_ctl','-D',folder,'-l',join(root,'local.log'),'-o','-h '+host+' -p '+port+' -c shared_buffers=16MB','-w','start')
 started=true
 await Promise.all([a.connect(),b.connect()])
 phase='local contract'
 const local=s=>s.replaceAll('ccb_private.','exercise.').replaceAll('security definer','security invoker')
 await a.query("create schema exercise; create view exercise.deployment_state as select true singleton,'internal_test'::text environment_key,true demo_access_enabled,false external_payments_enabled,false external_delivery_enabled,false instagram_publishing_enabled,false advertising_enabled;create function exercise.p09_owner(uuid) returns boolean language sql as $$select false$$")
 await a.query(local(sql.slice(sql.indexOf('create table'),sql.indexOf('alter table'))).replaceAll('create table','create unlogged table'))
 await a.query(local(sql.slice(sql.indexOf('create function'),sql.indexOf('revoke all on function'))))
 phase='competition'
 const claim=async(c,g='IN')=>(await c.query('select exercise.f04_claim($1,30,7) result',[g])).rows[0].result
 const finish=async(c,m,error=null,retry=null)=>(await c.query('select exercise.f04_finish($1,$2,$3,$4,$5,$6) ok',[m.geo,m.generation,m.token,error?null:JSON.stringify([{title:'Unit test',key:'unit test',published:null,traffic:'100+',sources:[]}]),error,retry])).rows[0].ok
 const due=()=>a.query("update exercise.trend_markets set attempted_at=now()-interval '1 hour',due_at=now()-interval '1 second'")
 await Promise.all([a.query('begin'),b.query('begin')])
 const leases=await Promise.all([claim(a),claim(b)])
 assert.equal(leases.filter(Boolean).length,1)
 await Promise.all([a.query('commit'),b.query('commit')])
 const m=leases.find(Boolean)
 assert.equal(await claim(b,'GB'),null)
 assert.equal(await finish(a,{...m,token:'11111111-1111-4111-a111-111111111111'}),false)
 assert.equal(await finish(a,m),true)
 assert.equal(await finish(b,m),false)
 await due()
 const next=await claim(b)
 assert.equal(await finish(b,next),true)
 assert.equal((await a.query('select count(*)::int n from exercise.trend_observations')).rows[0].n,1)
 phase='cooldown'
 for(const reason of ['403','429']){
  await due()
  const leased=await claim(a)
  assert.ok(await finish(b,leased,reason,new Date(Date.now()+7200000)))
  await due()
  assert.equal(await claim(b,'GB'),null)
  assert.ok((await b.query("select pause_until>now()+interval '119 minutes' ok from exercise.trend_markets")).rows[0].ok)
  await a.query('update exercise.trend_markets set pause_until=null')
 }
 console.log('PASS two simultaneous claim transactions, one lease, different-market exclusion, wrong token, identical snapshot, replay, 403/429 Retry-After')
}catch(e){
 console.error('isolated failure',phase,e.code??e.status,e.stderr?.toString().slice(-320));process.exitCode=1
}finally{
 await Promise.allSettled([a.end(),b.end()])
 if(started)run('pg_ctl','-D',folder,'-m','fast','-w','stop')
}