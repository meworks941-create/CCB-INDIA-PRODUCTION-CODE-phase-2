import {readFile,writeFile} from 'node:fs/promises'
import {randomBytes,pbkdf2Sync,createHmac,createHash,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {internal} from './p09-internal.mjs'
import {guard,subject,owner,one,inventory} from './p12-internal.mjs'
import {policies} from '../lib/notifications/policy.ts'

export async function prepare(db,apply){
 const exists=await one(db,"select to_regprocedure('ccb_private.p15_service()') is not null result")
 if(exists)return false
 const file='.ccb-private/events-runtime.json'
 const role="create role ccb_p15_worker noinherit nosuperuser nocreatedb nocreaterole nobypassrls connection limit 3 "
 if(apply){
  let password
  try{password=JSON.parse(await readFile(file,'utf8')).password}
  catch(e){if(e.code!=='ENOENT')throw e
   password=randomBytes(36).toString('hex')
   await writeFile(file,JSON.stringify({password}),{flag:'wx',mode:0o600})
  }
  assert.match(password,/^[a-f0-9]{72}$/)
  const salt=randomBytes(16),k=pbkdf2Sync(password,salt,4096,32,'sha256')
  const h=s=>createHmac('sha256',k).update(s).digest()
  const verifier='SCRAM-SHA-256$4096:'+salt.toString('base64')+'$'+createHash('sha256').update(h('Client Key')).digest('base64')+':'+h('Server Key').toString('base64')
  await db.query(role+"login password '"+verifier+"'")
 }else await db.query(role+'nologin')
 const catalog=Object.fromEntries(Object.entries(policies).map(([key,{category,destination,resource,groupMinutes,days,priority}])=>[key,{category,destination,resource,groupMinutes,days,priority}]))
 const data=JSON.stringify(catalog)
 if(data.includes('$'))throw Error()
 await db.query((await readFile('database/increments/20261213004500_p15_notifications.sql','utf8')).replace('__E11_POLICY__',data))
 return true
}
export async function verify(db){
 const action=(cmd,j)=>one(db,'select ccb_private.p15_worker($1,$2,$3,32) result',cmd,j?.job,j?.gen)
 const inbox=p=>one(db,"select ccb_private.p15_inbox($1,'',false,0) result",p)
 const change=(p,c,n,water,cat=null,flag=null)=>one(db,"select ccb_private.p15_update($1,$2,$3,$4,$5,$6,'{}') result",p,c,n,water,cat,flag)
 const denied=async(fn)=>{
  await db.query('savepoint blocked')
  await assert.rejects(fn,e=>['42501','40001','P0002','P0001'].includes(e.code))
  await db.query('rollback to blocked')
 }
 await db.query("set local ccb.p15_verify='yes'")
 let processed=0,delivered=0
 for(let i=0;i<8;i++){
  await action('dispatch')
  const jobs=await action('claim')
  if(!jobs.length)break
  for(const j of jobs){
   const x=await action('process',j)
   assert.ok(x.ok);delivered+=x.effects;processed++
  }
  await denied(()=>action('process',jobs[0]))
 }
 console.log({processed,delivered})
 const summary=(await db.query('select kind,count(*)::int as n from ccb_private.notifications group by kind order by kind')).rows
 console.log('Kinds',summary.map(x=>x.kind+'='+x.n).join(','))
 let visible=0
 for(const [i,person] of inventory.entries()){
  await subject(db,i)
  const p=person.id,first=await inbox(p)
  visible+=first.total
  const pref=first.preferences.network
  await change(p,'preference',null,pref?.rev??0,'network',false)
  assert.equal((await inbox(p)).preferences.network.value,false)
  await denied(()=>inbox(owner((i+1)%10)))
  await denied(()=>one(db,'select ccb_private.p15_ops() result'))
  if(first.rows.length){
   const next=await inbox(p),r=next.rows[0]
   if(r){
    await change(p,'read',r.id,r.seq)
    assert.equal((await inbox(p)).rows[0].read,true)
    await change(p,'unread',r.id,r.seq)
    assert.equal((await inbox(p)).rows[0].read,false)
    assert.ok(await change(p,'open',r.id,r.seq))
   }
   await change(p,'all',null,next.watermark)
   assert.equal((await inbox(p)).count,0)
  }
 }
 console.log('Visible',visible,'across',inventory.length,'owners')
 assert.ok(visible>0)
 await db.query('set constraints all immediate')
 await db.query('set constraints all deferred')
 if(process.argv.includes('--finance')){
  await db.query('savepoint finance')
  const {exercise}=await import('./p12-exercise.mjs')
  await exercise(db)
  await db.query('set constraints all deferred')
  for(let i=0;i<5;i++){
   await action('dispatch')
   const claimed=await action('claim')
   if(!claimed.length)break
   for(const j of claimed)assert.ok((await action('process',j)).ok)
  }
  const kinds=(await db.query("select distinct kind from ccb_private.notifications where category in ('billing','payments')")).rows.map(x=>x.kind)
  console.log('Controlled effects',kinds)
  for(const key of ['billing-activated','billing-failed','payment-collected','creator-earnings-recognized','settlement-completed','refund-requested'])assert.ok(kinds.includes(key),key)
  await db.query('rollback to finance')
 }
}
export async function main(check=verify,apply=false){
 const db=await internal()
 try{
  await db.query("begin;set local lock_timeout='2s';select pg_advisory_xact_lock(hashtext('ccb-p15'))")
  const before=await guard(db)
  const installed=await prepare(db,apply)
  await db.query('savepoint rehearsal')
  await check(db)
  await db.query('rollback to rehearsal')
  assert.equal(await guard(db),before)
  if(apply&&installed&&check===verify){await db.query('commit');console.log('04500 applied, tests rolled back')}
  else{await db.query('rollback');console.log('Rehearsal rolled back')}
 }catch(e){
  await db.query('rollback').catch(()=>{})
  console.error('Stopped',e.code,e.constraint,e.message?.replace(/[0-9a-f-]{16,}/gi,'[id]').slice(0,120),e.position,e.where?.match(/function .*? line \d+/g),e.stack?.match(/p1\d-.*?mjs:\d+/g))
  process.exitCode=1
 }finally{await db.end()}
}
if(process.argv[1]?.endsWith('p15-internal.mjs'))await main(verify,process.argv.includes('--apply'))

