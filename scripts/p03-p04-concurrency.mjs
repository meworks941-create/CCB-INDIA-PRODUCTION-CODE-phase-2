import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const {accounts}=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const ids=inventory.map(row=>row.id)
const owner=new pg.Client(postgresOptions('verification'))
const left=new pg.Client(postgresOptions('profile')),right=new pg.Client(postgresOptions('profile'))
const checks=[]
const tx=async(db,n)=>{
 await db.query('begin')
 await db.query("select set_config('request.jwt.claim.sub',$1,true)",[accounts[n].id])
}
const relation=async(db,actor,target,action,revision)=>(
 await db.query('select ccb_private.p03_relationship($1,$2,$3,$4,$5) result',[ids[actor],ids[target],action,revision,randomUUID()])
).rows[0].result
async function waits(backend){
 for(let i=0;i<30;i++){
  const {rows}=await owner.query("select wait_event_type='Lock' waiting from pg_stat_activity where pid=$1",[backend])
  if(rows[0]?.waiting)return true
  await delay(45)
 }
 return false
}
try {
 await Promise.all([owner.connect(),left.connect(),right.connect()])
 assert.equal((await owner.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or instagram_publishing_enabled or advertising_enabled)")).rowCount,1)
 const a=1,b=8
 const pair=()=>owner.query('select id from ccb_private.participant_relationships where left_participant_id=least($1::uuid,$2::uuid) and right_participant_id=greatest($1::uuid,$2::uuid)',[ids[a],ids[b]])
 assert.equal((await pair()).rowCount,0)
 const pid=(await right.query('select pg_backend_pid() as id')).rows[0].id
 await tx(left,a);await tx(right,b)
 assert.equal((await relation(left,a,b,'request',0)).state,'pending')
 const competing=relation(right,b,a,'request',0).then(value=>({value}),error=>({error}))
 assert.ok(await waits(pid),'Reciprocal request should wait for pair locking')
 await left.query('rollback')
 const result=await competing
 assert.equal(result.value?.state,'pending')
 await right.query('rollback')
 assert.equal((await pair()).rowCount,0)
 checks.push('Independent reciprocal writers serialized, failed writer rolled back, no automatic acceptance or durable fixture')
 // Creator 01 / Brand 01 is the browser-verified accepted pair, preserved by rolling back both mutations.
 const active=(await owner.query("select id,revision from ccb_private.participant_relationships where left_participant_id=least($1::uuid,$2::uuid) and right_participant_id=greatest($1::uuid,$2::uuid) and state='accepted'",[ids[0],ids[4]])).rows[0]
 assert.ok(active)
 const operation=randomUUID()
 await tx(left,0);await tx(right,4)
 await left.query('select ccb_api.send_message($1,$2,$3,$4)',[ids[0],active.id,'Rollback send/block test',operation])
 const blocked=relation(right,4,0,'block',active.revision).then(value=>({value}),error=>({error}))
 assert.ok(await waits(pid),'Block should wait for the same pair as a concurrent send')
 await left.query('rollback')
 assert.equal((await blocked).value?.state,'removed')
 await right.query('rollback')
 assert.equal((await owner.query('select 1 from ccb_private.messages where operation_id=$1',[operation])).rowCount,0)
 assert.equal((await owner.query('select state from ccb_private.participant_relationships where id=$1',[active.id])).rows[0].state,'accepted')
 checks.push('Send and block serialize consistently; both fixtures rolled back')
 // Use a separate observing connection so the owner transaction remains untouched while the sender waits.
 const monitor=new pg.Client(postgresOptions('verification'))
 try{
  await monitor.connect()
  await owner.query('begin')
  await owner.query("insert into ccb_core.organization_memberships(organization_id,account_id,role) values($1,$2,'owner')",[ids[4],inventory[5].account])
  const revoked=await owner.query("update ccb_core.organization_memberships set status='revoked',revoked_at=now(),revision=revision+1 where organization_id=$1 and account_id=$2 and status='active'",[ids[4],inventory[4].account])
  assert.equal(revoked.rowCount,1)
  await tx(right,4)
  const operation=randomUUID()
  const send=right.query('select ccb_api.send_message($1,$2,$3,$4)',[ids[4],active.id,'Rollback membership race',operation]).then(value=>({value}),error=>({error}))
  let queued=false
  for(let i=0;i<20&&!queued;i++){
   queued=(await monitor.query("select wait_event_type='Lock' waiting from pg_stat_activity where pid=$1",[pid])).rows[0]?.waiting===true
   if(!queued)await delay(35)
  }
  await owner.query('rollback')
  assert.ok(queued,'Message must wait for the membership transaction')
  assert.equal((await send).value?.rowCount,1)
  await right.query('rollback')
  assert.equal((await owner.query('select 1 from ccb_private.messages where operation_id=$1',[operation])).rowCount,0)
  checks.push('Send serialized with a membership revocation attempt and succeeded only after the revocation rolled back')
 }finally{await monitor.end()}
 if(process.argv.includes('--expanded')){
  const x=3,y=8
  const distinctPair='select id,state,revision,sender_participant_id from ccb_private.participant_relationships where left_participant_id=least($1::uuid,$2::uuid) and right_participant_id=greatest($1::uuid,$2::uuid)'
  let pending=(await owner.query(distinctPair,[ids[x],ids[y]])).rows[0]
  if(pending){
   assert.ok(process.argv.includes('--resume-pending') && pending.state==='pending' && pending.revision==='1' && pending.sender_participant_id===ids[x],
    'The fixture may only resume the first request created during this run.')
  }else{
   await tx(left,x)
   pending=await relation(left,x,y,'request',0)
   await left.query('commit')
  }
  const leftPid=(await left.query('select pg_backend_pid() as id')).rows[0].id
  await tx(right,y);await tx(left,x)
  const approval=await relation(right,y,x,'accept',pending.revision)
  const withdrawal=relation(left,x,y,'withdraw',pending.revision).then(value=>({value}),error=>({error}))
  assert.ok(await waits(leftPid),'Withdrawal must await the in-flight acceptance')
  // The losing command must recheck the old revision after the winner commits.
  await right.query('commit')
  assert.equal((await withdrawal).error?.code,'P0001')
  await left.query('rollback')
  checks.push('Accept versus withdraw committed the acceptance once and rejected the stale withdrawal')

  await tx(left,x);await tx(right,y)
  const send=(db,actor,body)=>db.query('select ccb_api.send_message($1,$2,$3,$4) result',[ids[actor],approval.id,body,randomUUID()])
  const first=(await send(left,x,'P04 internal concurrency verification: first message')).rows[0].result
  const contender=send(right,y,'P04 internal concurrency verification: reply').then(value=>({value}),error=>({error}))
  assert.ok(await waits(pid),'Second first-message attempt must wait for pair serialization')
  await left.query('commit')
  const second=(await contender).value?.rows[0].result
  assert.equal(second?.conversationId,first.conversationId)
  assert.deepEqual([first.sequence,second.sequence],[1,2])
  await right.query('commit')
  checks.push('Concurrent first messages committed to one conversation with sequences 1 and 2')

  await tx(left,x)
  const removed=await relation(left,x,y,'remove',approval.revision)
  const reopened=await relation(left,x,y,'request',removed.revision)
  await left.query('commit')
  await tx(left,x);await tx(right,y)
  const blockedFirst=await relation(left,x,y,'block',reopened.revision)
  const rival=relation(right,y,x,'accept',reopened.revision).then(value=>({value}),error=>({error}))
  assert.ok(await waits(pid),'Acceptance must wait for the pair block transaction')
  await left.query('commit')
  assert.equal((await rival).error?.code,'42501')
  await right.query('rollback')
  await tx(left,x)
  const unblocked=await relation(left,x,y,'unblock',blockedFirst.revision)
  assert.equal(unblocked.state,'removed')
  await left.query('commit')
  checks.push('Block won against acceptance and unblocking did not restore access')
 }
 const evidence=process.argv.includes('--expanded')?'concurrency-results.json':'concurrency-rollback-results.json'
 await writeFile('docs/ccb-engineering/P04-messaging-realtime/'+evidence,JSON.stringify({checks},null,2)+'\n')
 console.log(checks)
} catch(e){console.error('Concurrency verification stopped',e.code??'assertion',e.code==='ERR_ASSERTION'?e.message:'');process.exitCode=1}
finally{await Promise.all([owner.end(),left.end(),right.end()])}
