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
 const installed=await sql("select to_regprocedure('ccb_private.f01_candidates(uuid,text,integer)') is not null result")
 if(!installed)await db.query(await readFile('database/increments/20261213005300_f01_search.sql','utf8'))
 await db.query('savepoint drill')
 const denied=async f=>{
  await db.query('savepoint blocked')
  await assert.rejects(f,e=>['P0001','P0002','42501','23505','23514'].includes(e.code))
  await db.query('rollback to blocked')
 }
 const history=(p,b=false,n=0,query='',status='',lo=null,hi=null,asc=false)=>sql('select ccb_private.f01_history($1,$2,$3,$4,$5,$6,$7,$8) result',p,b,query,status,lo,hi,asc,n)
 const ids=(p,q='',n=0)=>sql('select ccb_private.f01_candidates($1,$2,$3) result',p,q,n)
 for(let i=0;i<10;i++){
  const p=owner(i)
  await subject(db,i)
  for(const billing of [true,false]){
   const r=await history(p,billing)
   assert.ok(r.rows.length<=11&&r.rows.every(x=>(x.kind==='subscription')===billing&&!('id' in x)&&r.statuses.includes(x.status)))
  }
  if(i<4)await denied(()=>ids(p))
  else{
   const pool=await ids(p)
   const rows=(await db.query('select id,name from ccb_private.p11_features($1,null)',[p])).rows
   assert.deepEqual(pool.slice(0,500).sort(),rows.map(r=>r.id).sort())
   assert.deepEqual(await ids(p,'',500),[])
   if(rows.length)assert.ok((await ids(p,rows[0].name)).includes(rows[0].id))
  }
  await subject(db,(i+1)%10)
  await denied(()=>ids(p))
  await denied(()=>history(p))
 }
 await subject(db,0)
 // Projection fixtures only. No charge, financial command, event dispatch or committed item.
 await db.query(`insert into ccb_private.financial_history_items(participant_id,visibility_kind,source_kind,source_ref,occurred_at,safe_status,amount_minor,currency)
 select $1,'owner','exercise',gen_random_uuid(),timestamptz '2026-12-01 00:00+05:30'-i*interval '1 minute','f01-rollback',i,'INR' from generate_series(0,50)i`,[owner(0)])
 const h=(...params)=>history(owner(0),false,...params)
 assert.equal((await h(40,'exercise','f01-rollback')).rows.length,11)
 assert.equal((await h(0,'0.49','f01-rollback')).rows[0].amount,'49')
 assert.equal((await h(0,'','f01-rollback','2026-12-01','2026-12-01')).rows.length,1)
 assert.equal((await h(0,'','f01-rollback',null,null,true)).rows[0].amount,'50')
 assert.equal((await history(owner(0),true,0,'exercise','f01-rollback')).rows.length,0)
 console.log('Owner, party, other-account denial, search, older history, date boundary, billing isolation and sort passed')
 await db.query('rollback to drill')
 assert.equal(before,await guard(db))
 if(!installed&&process.argv.includes('--apply'))await db.query('commit');else await db.query('rollback')
 console.log('Rehearsal rolled back. Existing obligations and grants unchanged',installed?'previous installation':process.argv.includes('--apply')?'installed':'rehearsed')
}catch(e){await db.query('rollback');console.error(e.code,e.message?.slice(0,90),e.stack?.match(/f01-search.mjs:\d+/g));process.exitCode=1}finally{await db.end()}



