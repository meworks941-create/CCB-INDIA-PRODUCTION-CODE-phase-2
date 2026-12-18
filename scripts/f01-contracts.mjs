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
 const installed=await sql("select to_regprocedure('ccb_private.f01_contracts(uuid,text,text,date,date,text,integer)') is not null result")
 if(!installed)await db.query(await readFile('database/increments/20261213005200_f01_contracts.sql','utf8'))
 await db.query('savepoint drill')
 const denied=async f=>{
  await db.query('savepoint blocked')
  await assert.rejects(f,e=>['P0001','P0002','42501','23505','23514'].includes(e.code))
  await db.query('rollback to blocked')
 }
 for(let i=0;i<10;i++){
  const p=owner(i),creator=i<4
  await subject(db,i)
  const read=(mode,q='',n=0)=>sql("select ccb_private.f01_contracts($1,$2,$3,null,null,'',$4) result",p,mode,q,n)
  const result=await read(creator?'passport':'activity')
  assert.ok(result.rows.length<=11&&result.rows.every(x=>x.amount===null&&(!creator||x.lifecycle==='completed')))
  if(!creator){
   for(const mode of ['reports','conflicts','feed','rates']){
    const data=await read(mode)
    if(mode==='rates')assert.ok(data.rows.every(x=>typeof x.amount==='string'))
    if(mode==='conflicts')assert.ok(data.rows.every(x=>x.units.some(u=>u.simultaneous>1)))
    if(data.rows.length){
     assert.equal((await read(mode,data.rows[0].partner)).rows.length>0,true)
     assert.ok((await read(mode,'',1)).rows.every(x=>x.id!==data.rows[0].id))
    }
   }
  }
  await denied(()=>read(creator?'rates':'passport'))
  await subject(db,(i+1)%10)
  await denied(()=>read(creator?'passport':'activity'))
 }
 await db.query('rollback to drill')
 assert.equal(before,await guard(db))
 if(!installed&&process.argv.includes('--apply'))await db.query('commit');else await db.query('rollback')
 console.log('Agreement projections, date conflicts, partner filtering, ownership and cursor exclusion passed for ten participants')
}catch(e){await db.query('rollback');console.error(e.code,e.message?.slice(0,90),e.stack?.match(/f01-contracts.mjs:\d+/g));process.exitCode=1}finally{await db.end()}

