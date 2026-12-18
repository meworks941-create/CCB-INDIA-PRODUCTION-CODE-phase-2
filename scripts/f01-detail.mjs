import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {internal} from './p09-internal.mjs'
import {guard,subject,owner,inventory,one} from './p12-internal.mjs'
const db=await internal(),sql=(q,...params)=>one(db,q,...params)
try{
 await db.query("begin; set local lock_timeout='2s';select pg_advisory_xact_lock(hashtext('ccb-f01'))")
 const before=await guard(db)
 const installed=await sql("select to_regprocedure('ccb_private.f01_contributions(uuid,uuid,bigint,integer)') is not null result")
 if(!installed)await db.query(await readFile('database/increments/20261213005400_f01_detail.sql','utf8'))
 await db.query('savepoint drill')
 const denied=async fn=>{
  await db.query('savepoint denied')
  await assert.rejects(fn,{code:'42501'})
  await db.query('rollback to denied')
 }
 const roles=new Set()
 let previous=0
 for(const [i,{kind}] of inventory.entries()){
  const p=owner(i),k=i<4?'template':'brief',label=randomUUID()
  await subject(db,i)
  const find=(term,old=false)=>sql("select ccb_private.f01_find_notes($1,$2,null,0,false,$3,$4) result",p,k,term,old)
  for(const day of ['2026-11-01','2026-11-02']){
   await sql("select ccb_private.f01_write($1,$2,null,$3,0,'save',$4,$5) result",p,k,randomUUID(),{title:label,body:'Private filter example',day},randomUUID())
  }
  assert.equal((await find(label,true)).rows[0].day,'2026-11-01')
  assert.equal((await find(label)).rows[0].day,'2026-11-02')
  assert.equal((await find(label+'x')).rows.length,0)
  const c=await sql("select w.campaign_id result from ccb_private.collaborations w join ccb_private.accepted_agreements a on a.collaboration_id=w.id where w.commercial_owner_participant_id=$1 and w.scope_confirmed and w.lifecycle in ('confirmed','in-progress','completed') order by w.id limit 1",p)
  const detail=v=>sql('select ccb_private.f01_contributions($1,$2,$3,0) result',p,c,v)
  if(c){
   const read=()=>sql('select ccb_private.f01_report($1,$2) result',p,c)
   const check=async()=>{
    const report=await read(),d=await detail(report.revision)
    assert.equal(d.rows.length,report.contributors)
    for(const key of ['done','total','published','required'])assert.equal(d.rows.reduce((n,r)=>n+r[key],0),report[key])
    assert.ok(d.rows.every(x=>Object.keys(x).sort().join(',')==='done,name,published,required,total'))
    await denied(()=>detail(report.revision+1))
    return {report,d}
   }
   const {report}=await check()
   const date=await sql("select min(d.due_date)::text result from ccb_private.collaborations w join ccb_private.collaboration_deliverables d on w.id=d.collaboration_id where w.campaign_id=$1 and w.scope_confirmed and d.mandatory and d.state<>'cancelled' and w.lifecycle in ('confirmed','in-progress','completed')",c)
   if(date){
    await sql("select ccb_private.f01_save_report($1,$2,$3,'fulfillment',$4::date+1,$4::date+1) result",p,c,report.revision,date)
    const {d}=await check()
    assert.equal(d.previous.from,date)
    assert.equal(d.previous.through,date)
    assert.ok(d.previous.total>0)
    previous++
   }
   roles.add(kind)
  }
  await subject(db,(i+1)%10)
  await denied(()=>find(label))
  if(c)await denied(()=>detail(0))
 }
 assert.equal(roles.size,2)
 await db.query('rollback to drill')
 assert.equal(before,await guard(db))
 if(!installed&&process.argv.includes('--apply'))await db.query('commit')
 else await db.query('rollback')
 console.log('Ten owners and peer denials, both commercial roles reconciled. Dated comparisons:',previous,'Installed:',installed||process.argv.includes('--apply'))
}catch(e){
 await db.query('rollback')
 console.error(e.code,e.routine,e.where?.match(/function .*? line \d+/g),e.stack?.match(/f01-detail.mjs:\d+/g))
 process.exitCode=1
}finally{await db.end()}
