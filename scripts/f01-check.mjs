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
 const installed=await sql("select to_regclass('ccb_private.delivery_amendments') is not null result")
 if(!installed)await db.query(await readFile('database/increments/20261213004700_f01_product.sql','utf8'))
 await db.query('savepoint drill')
 const denied=async f=>{
  await db.query('savepoint blocked')
  await assert.rejects(f,e=>['P0001','P0002','42501','23505','23514'].includes(e.code))
  await db.query('rollback to blocked')
 }
 const read=(p,k,r=null)=>sql("select ccb_private.f01_read($1,$2,$3,0,false) result",p,k,r)
 const write=(p,k,r,id,rev,cmd,v={},op=randomUUID())=>sql("select ccb_private.f01_write($1,$2,$3,$4,$5,$6,$7,$8) result",p,k,r,id,rev,cmd,v,op)
 for(const [i,u] of inventory.entries()){
  await subject(db,i)
  const id=randomUUID(),k=u.kind==='creator'?'expense':'brief',op=randomUUID(),v={title:'F01',day:'2026-12-12',body:'Private',...(k==='expense'?{minor:'101'}:{})}
  const add=()=>write(u.id,k,null,id,0,'save',v,op)
  assert.equal(await add(),id);assert.equal(await add(),id)
  assert.ok((await read(u.id,k)).rows.some(x=>x.id===id))
  await denied(()=>write(u.id,k,null,id,0,'save',{...v,title:'changed'},op))
  await write(u.id,k,null,id,1,'archive')
  await denied(()=>write(u.id,k,null,id,1,'restore'))
  await write(u.id,k,null,id,2,'restore')
  await subject(db,(i+1)%10)
  await denied(()=>read(u.id,k))
 }
 console.log('Ten owners, receipts, archive, stale and peer denials passed')
 const w=await sql("select to_jsonb(w) result from ccb_private.collaborations w join ccb_private.accepted_agreements a on a.collaboration_id=w.id where w.lifecycle='confirmed' limit 1")
 const p=w.creator_participant_id,q=w.commercial_owner_participant_id
 const actor=p=>subject(db,inventory.findIndex(x=>x.id===p))
 await actor(p)
 const state=await read(p,'amendment',w.id),unit=state.units[0],next=await sql("select (current_date+120)::text result")
 const id=randomUUID(),action=(p,cmd,v={})=>write(p,'amendment',w.id,id,state.revision+(cmd==='propose'?0:1),cmd,v)
 await action(p,'propose',{day:next,unit:unit.id,body:'Test'})
 await denied(()=>action(p,'accept'))
 await actor(q)
 await denied(()=>action(q,'withdraw'))
 await action(q,'accept')
 await denied(()=>action(q,'accept'))
 assert.equal((await read(q,'amendment',w.id)).units.find(x=>x.id===unit.id).day,next)
 assert.equal(before,await guard(db))
 console.log('Bilateral revision, integrity and repeat denial passed')
 await db.query('rollback to drill')
 if(process.argv.includes('--full')||process.argv.includes('--apply')){
  const {exercise}=await import('./p09-fixture.mjs')
  const manifest=JSON.parse(await readFile(homedir()+'/CCB-Internal-P02/ccb-demo-credentials.json','utf8'))
  assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
  assert.equal((await db.query('select from ccb_private.instagram_accounts limit 1')).rowCount,0)
  await exercise(db,inventory,manifest,undefined,true)
  await db.query('rollback to drill')
 }
 assert.equal(before,await guard(db))
 if(process.argv.includes('--apply')&&!installed){await db.query('commit');console.log('04700 installed, exercises rolled back')}
 else{await db.query('rollback');console.log('Rehearsal rolled back')}
}catch(e){
 await db.query('rollback').catch(()=>{})
 console.error('F01 stopped',e.code,e.message?.replace(/[a-f0-9-]{16,}/gi,'[id]').slice(0,110),e.position,e.where?.match(/function .*? line \d+/g),e.stack?.match(/[^/ ]+\.mjs:\d+/g))
 process.exitCode=1
}finally{await db.end()}

