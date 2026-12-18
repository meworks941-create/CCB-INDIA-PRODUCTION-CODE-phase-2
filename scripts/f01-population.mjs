import {internal} from './p09-internal.mjs'
import {one,subject,owner,guard,inventory} from './p12-internal.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const db=await internal()
try{
 await db.query("begin; set local lock_timeout='2s';select pg_advisory_xact_lock(hashtext('ccb-f01'))")
 const before=await guard(db),sql=(q,...a)=>one(db,q,...a)
 const exists=await sql("select to_regprocedure('ccb_private.f01_plan_population(uuid,uuid)') is not null result")
 if(!exists)await db.query(await readFile('database/increments/20261214005500_f01_population.sql','utf8'))
 const denied=async f=>{
  await db.query('savepoint denied')
  await assert.rejects(f,{code:'42501'})
  await db.query('rollback to denied')
 }
 const roles=new Set()
 for(let i=0;i<10;i++){
  const p=owner(i)
  const c=await sql('select id result from ccb_private.campaigns where owner_participant_id=$1 order by id limit 1',p)
  await subject(db,i)
  const finance=(b,n)=>sql('select ccb_private.f01_finance_detail($1,$2,$3) result',p,b,n)
  const discover=(q='',order='name',n=0,connected=false)=>sql("select ccb_private.f01_discovery($1,$2,'','',$3,$4,$5) result",p,q,connected,order,n)
  const pool=()=>sql('select ccb_private.f01_plan_population($1,$2) result',p,c)
  for(const b of [true,false])for(const n of [0,60])assert.ok((await finance(b,n)).length<=(b?26:31))
  if(i<4)await denied(()=>discover())
  else{
   const group=await discover()
   assert.equal(group.rows.length,Math.min(20,group.total))
   assert.deepEqual((await discover('','reverse')).rows.map(x=>x.participant_id).sort(),group.rows.map(x=>x.participant_id).sort())
   assert.equal((await discover('','name',group.total)).rows.length,0)
   assert.ok((await discover('','connected',0,true)).rows.every(x=>x.state==='accepted'))
   assert.equal((await discover('f01-empty-49999')).total,0)
   if(c){
    const current=await pool()
    assert.equal(current.people.length,group.total)
    assert.equal(new Set(current.people.map(x=>x.id)).size,group.total)
    roles.add(inventory[i].kind)
   }
  }
  await subject(db,(i+1)%10)
  await denied(()=>discover())
  await denied(()=>finance(false,0))
  if(c)await denied(pool)
 }
 assert.equal(roles.size,2)
 assert.equal(await guard(db),before)
 if(!exists&&process.argv.includes('--apply'))await db.query('commit');else await db.query('rollback')
 console.log('Ten accounts, both commercial pools, filters, sort, financial paging, peer denial, obligations and grants verified',exists?'existing':process.argv.includes('--apply')?'installed':'rolled back')
}catch(e){await db.query('rollback');console.error(e.code,e.routine,e.message?.replace(/[0-9a-f-]{15,}/gi,'[id]').slice(0,95),e.where?.match(/function .*? line \d+/g),e.stack?.match(/f01-population.mjs:\d+/g));process.exitCode=1}finally{await db.end()}
