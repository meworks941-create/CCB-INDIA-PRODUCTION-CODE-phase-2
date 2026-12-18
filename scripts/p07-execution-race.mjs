// A real lock wait on an existing internal fixture. All writes roll back.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {randomUUID,createHash} from 'node:crypto'
import {join} from 'node:path'
import {homedir} from 'node:os'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'

assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const campaign=createHash('sha256').update('CCB internal P05 race v1 / campaign').digest('hex').slice(0,32)
const observer=new pg.Client(postgresOptions('verification'))
const writers=[new pg.Client(postgresOptions('profile')),new pg.Client(postgresOptions('profile'))]
const [a,b]=writers
let phase='guard'
try{
 await observer.connect()
 await observer.query('begin read only')
 assert.equal((await observer.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or advertising_enabled or instagram_publishing_enabled)")).rowCount,1)
 const inspect=async()=> (await observer.query(`select w.id,w.creator_participant_id actor,w.revision,w.lifecycle,u.id unit,u.format,u.current_submission_id,
 (select count(*) from ccb_private.domain_events where source_ref=w.id and kind='collaboration-completed') completions
 from ccb_private.collaborations w join ccb_private.collaboration_deliverables u on u.collaboration_id=w.id
 where w.campaign_id=$1 and w.commercial_owner_participant_id=$2`,[campaign,inventory[5].id])).rows
 const rows=await inspect()
 assert.equal(rows.length,1)
 const w=rows[0],i=inventory.findIndex(row=>row.id===w.actor)
 assert.ok([2,3].includes(i))
 assert.equal(w.lifecycle,'confirmed')
 const pids=await Promise.all(writers.map(async db=>{
  await db.connect()
  await db.query('begin')
  await db.query("set local statement_timeout='12s'")
  return (await db.query("select set_config('request.jwt.claim.sub',$1,true),pg_backend_pid() pid",[manifest.accounts[i].id])).rows[0].pid
 }))
 const ops=[randomUUID(),randomUUID(),randomUUID()]
 const act=(db,kind,idx)=>db.query('select ccb_private.p07_execute($1,$2,$3,$4,$5,$6,null,$7,$8,$9)',[w.actor,w.id,Number(w.revision)+(idx===1?1:0),ops[idx],kind,idx===1?w.unit:null,idx===1?'https://example.com/internal-overlap':null,idx===1?'Rollback only':null,idx===1?w.format:null])
 phase='stage incomplete work'
 await act(a,'start',0)
 await act(a,'submit',1)
 phase='race finish'
 const pending=act(b,'finish',2).then(()=>null,error=>error.code)
 let blocked=false
 for(let attempt=0;attempt<12&&!blocked;attempt++)
  blocked=(await observer.query('select $1::int=any(pg_blocking_pids($2)) blocked',pids)).rows[0].blocked
 await a.query('rollback')
 const result=await pending
 assert.ok(blocked)
 assert.equal(result,'P0001')
 await b.query('rollback')
 phase='rollback verification'
 assert.deepEqual(await inspect(),rows)
 assert.equal((await observer.query('select 1 from ccb_private.operation_receipts where operation_id=any($1::uuid[])',[ops])).rowCount,0)
 assert.equal((await observer.query('select 1 from ccb_private.domain_events where operation_ref=any($1::uuid[])',[ops])).rowCount,0)
 const report={blocked,completionDenied:result,stateUnchanged:true,leakedReceipts:0,leakedEvents:0}
 await writeFile('docs/ccb-engineering/P07-collaboration-execution/overlap.json',JSON.stringify(report,null,2)+'\n')
 console.log(report)
}catch(error){console.error(phase,error.code??'assertion',error.routine??'');process.exitCode=1}
finally{
 for(const db of [...writers,observer]){await db.query('rollback').catch(()=>{});await db.end()}
}
