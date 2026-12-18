import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {internal} from './p09-internal.mjs'
import {subject,owner,guard,one,inventory} from './p12-internal.mjs'
const first=await internal()
let second
try{
 second=await internal()
 for(const db of [first,second]){
  await db.query("begin;set local lock_timeout='1800ms';set local statement_timeout='6s'")
  await subject(db,0)
 }
 const id=randomUUID()
 const save=db=>db.query("select ccb_private.f01_write($1,'template',null,$2,0,'save',$3,$4)",[owner(0),id,{title:'rollback',body:'rollback',day:'2026-12-13'},randomUUID()])
 await save(first)
 await second.query('savepoint locked')
 await assert.rejects(save(second),{code:'55P03'})
 await second.query('rollback to locked')
 await first.query('rollback')
 await save(second)
 await second.query('rollback')
 assert.equal((await first.query('select 1 from ccb_private.professional_notes where id=$1',[id])).rowCount,0)
 console.log('Two independent transactions, competing create fenced, lock released, retry succeeded, no retained note')
 const before=await guard(first)
 const w=await one(first,"select to_jsonb(w) result from ccb_private.collaborations w join ccb_private.accepted_agreements a on a.collaboration_id=w.id where w.lifecycle='confirmed' limit 1")
 const p=w.creator_participant_id,q=w.commercial_owner_participant_id
 const start=async(db,who)=>{
  await db.query("begin;set local lock_timeout='1300ms';set local statement_timeout='6s'")
  await subject(db,inventory.findIndex(x=>x.id===who))
 }
 await start(first,p)
 await start(second,q)
 const state=await one(first,"select ccb_private.f01_read($1,'amendment',$2,0,false) result",p,w.id)
 const u=state.units[0]
 const propose=(db,side)=>db.query("select ccb_private.f01_write($1,'amendment',$2,$3,$4,'propose',$5,$6)",[side,w.id,randomUUID(),state.revision,{unit:u.id,unitRevision:String(u.revision),instructions:'Test clarification only',body:'Rollback only'},randomUUID()])
 await propose(first,p)
 await assert.rejects(propose(second,q),{code:'55P03'})
 await second.query('rollback')
 await first.query('rollback')
 await start(second,q)
 await propose(second,q)
 await second.query('rollback')
 assert.equal(before,await guard(first))
 console.log('Competing proposals by opposite parties fenced. Retry succeeded after rollback with obligations unchanged.')
}finally{
 await Promise.all([first,second].filter(Boolean).map(async db=>{try{await db.query('rollback')}finally{await db.end()}}))
}

