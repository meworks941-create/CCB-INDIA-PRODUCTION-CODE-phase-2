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
 const installed=await sql("select to_regprocedure('ccb_private.f01_attach(uuid,uuid,bigint,uuid,bigint,uuid)') is not null result")
 if(!installed)await db.query(await readFile('database/increments/20261213005100_f01_scope.sql','utf8'))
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
 const proposal={unit:unit.id,unitRevision:String(unit.revision),instructions:'Include the campaign name in the caption',body:'Clarify delivery instructions'}
 const id=randomUUID()
 await denied(()=>write(p,'amendment',w.id,id,state.revision,'propose',{...proposal,amount:'1'}))
 await denied(()=>write(p,'amendment',w.id,id,state.revision,'propose',{...proposal,unitRevision:'-1'}))
 await write(p,'amendment',w.id,id,state.revision,'propose',proposal)
 await denied(()=>write(p,'amendment',w.id,id,state.revision+1,'accept'))
 await actor(q)
 const pending=(await read(q,'amendment',w.id)).rows[0]
 assert.equal(pending.instructions,proposal.instructions)
 assert.equal(pending.previous,unit.requirements)
 await write(q,'amendment',w.id,id,state.revision+1,'accept')
 const current=(await read(q,'amendment',w.id)).units.find(x=>x.id===unit.id)
 assert.equal(current.requirements,proposal.instructions);assert.equal(current.day,unit.day)
 await denied(()=>write(q,'amendment',w.id,id,state.revision+1,'accept'))
 for(const cmd of ['decline','withdraw']){
  const key=randomUUID(),rev=(await read(q,'amendment',w.id)).revision
  await write(q,'amendment',w.id,key,rev,'propose',{...proposal,instructions:'Alternative',unitRevision:String(current.revision),day:next})
  await actor(cmd==='decline'?p:q)
  await write(cmd==='decline'?p:q,'amendment',w.id,key,rev+1,cmd)
  await actor(q)
  assert.equal((await read(q,'amendment',w.id)).units.find(x=>x.id===unit.id).requirements,proposal.instructions)
 }
 console.log('Requirements-only consent, combined proposals, decline, withdrawal, stale and price denial passed')
 await subject(db,0)
 const u=owner(0),resource=randomUUID(),note=randomUUID()
 await sql("select ccb_private.p07_schedule($1,$2,0,'external',$3,$4) result",u,resource,{title:'Exercise',organization:'Internal',deliverable:'Brief'},randomUUID())
 await write(u,'external-feedback',resource,note,0,'save',{title:'Example',body:'Selected excerpt',day:'2026-12-01'})
 const rep=await sql("select ccb_private.p08_report($1,'profile',$2,'{}','other','Rollback exercise',$3) result",u,owner(4),randomUUID())
 const c=await sql('select id result from ccb_private.moderation_cases where public_reference=$1',rep)
 const opts=()=>sql('select ccb_private.f01_case_notes($1,$2,0) result',u,c)
 assert.ok((await opts()).available.some(x=>x.id===note))
 const op=randomUUID()
 const attach=(v,key=op)=>sql('select ccb_private.f01_attach($1,$2,1,$3,$4,$5) result',u,c,note,v,key)
 await denied(()=>attach(0))
 const evidence=await attach(1)
 assert.equal(await attach(1),evidence);assert.equal(await attach(1,randomUUID()),evidence)
 await write(u,'external-feedback',resource,note,1,'save',{title:'Private',body:'Private change',day:'2026-12-01'})
 assert.equal(await sql('select selected_excerpt result from ccb_private.moderation_case_evidence where id=$1',evidence),'Selected excerpt')
 assert.equal((await opts()).shared.length,1)
 await subject(db,1)
 await denied(()=>opts());await denied(()=>attach(2,randomUUID()))
 await denied(()=>sql("select ccb_private.p08_case_detail($1,$2) result",c,randomUUID()))
 await subject(db,0)
 await sql("select ccb_private.p08_case_action($1,$2,1,$3,'withdraw','Exercise complete','',null) result",u,c,randomUUID())
 await denied(()=>attach(2,randomUUID()))
 console.log('External evidence opt-in, replay, stale edit, snapshot, withdrawal, peer and non-reviewer denial passed')
 await db.query('rollback to drill')
 assert.equal(before,await guard(db))
 if(!installed&&process.argv.includes('--apply')){await db.query('commit');console.log('05100 installed after rollback')}else await db.query('rollback')
}catch(e){
 await db.query('rollback').catch(()=>{})
 console.error(e.code,e.message?.replace(/[a-f0-9-]{16,}/gi,'[id]').slice(0,90),e.where?.match(/function .*? line \d+/g),e.stack?.match(/f01-scope.mjs:\d+/g));process.exitCode=1
}finally{await db.end()}

