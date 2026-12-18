import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {withWorkspaceReader,workspacePool} from '../lib/foundation/reader.ts'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const {accounts}=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const ids=inventory.map(x=>x.id), connection=new pg.Client(postgresOptions('verification'))
const pool=workspacePool(), checks=[], durations={}, plans={}
let phase='target'
const timed=async(label,query)=>{
 const t=performance.now(),result=await query()
 ;(durations[label]??=[]).push(performance.now()-t)
 return result
}
const claim=async n=>{await connection.query("select set_config('request.jwt.claim.sub',$1,true)",[accounts[n].id])}
async function deny(query,code){
 await connection.query('savepoint denial')
 await assert.rejects(query,code?{code}:undefined)
 await connection.query('rollback to denial')
 await connection.query('release denial')
}
const rel=async (a,b,action,rev,op=randomUUID())=>(await connection.query(
 'select ccb_private.p03_relationship($1,$2,$3,$4,$5) v',[ids[a],ids[b],action,rev,op])).rows[0].v
const message=async(a,r,text,op=randomUUID())=>(await connection.query(
 'select ccb_api.send_message($1,$2,$3,$4) v',[ids[a],r,text,op])).rows[0].v
const draft=async n=>(await connection.query('select ccb_private.p03_portfolio_draft($1) v',[ids[n]])).rows[0].v
const portfolio=async (n,command,fields={})=>connection.query('select ccb_private.p03_update_portfolio($1,$2,$3,$4)',[
 ids[n],(await draft(n)).revision,fields,command])
const view=async (who,owner,mode=null)=>(await connection.query('select * from ccb_private.p03_portfolio_projection($1,$2,$3)',[ids[who],ids[owner],mode])).rows
try{
 await connection.connect();await connection.query('begin')
 assert.equal((await connection.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or instagram_publishing_enabled or advertising_enabled)")).rowCount,1)
 phase='pair matrix'
 await claim(4);await deny(()=>rel(4,5,'request',0),'42501')
 await claim(7);await deny(()=>rel(7,8,'request',0),'42501')
 await deny(()=>rel(7,7,'request',0),'42501')
 await claim(9);await deny(()=>rel(0,4,'request',0),'42501')
 checks.push('Unsupported pairs, self-connections and forged actor denied')
 // Use an unused pair, selected in the same transaction, to preserve existing internal activity.
 const candidates=[[3,9],[2,9],[1,9],[2,8],[1,8]]
 let pair
 for(const [a,b] of candidates){
  const r=await connection.query('select id from ccb_private.participant_relationships where left_participant_id=least($1::uuid,$2::uuid) and right_participant_id=greatest($1::uuid,$2::uuid)',[ids[a],ids[b]])
  if(!r.rowCount){pair=[a,b];break}
 }
 assert.ok(pair)
 const [a,b]=pair
 phase='requests and messages'
 await claim(a)
 const op=randomUUID(),requested=await rel(a,b,'request',0,op)
 assert.equal((await rel(a,b,'request',0,op)).replayed,true)
 await deny(()=>rel(a,b,'request',1))
 await claim(b);await deny(()=>rel(b,a,'request',0))
 const accepted=await rel(b,a,'accept',requested.revision)
 assert.equal(accepted.state,'accepted')
 const first=randomUUID()
 const sent=await timed('messageInsert',()=>message(b,accepted.id,'P04 rollback verification',first))
 const replay=await message(b,accepted.id,'P04 rollback verification',first)
 assert.equal(sent.id,replay.id);assert.equal(replay.replayed,true)
 await claim(a);const received=await message(a,accepted.id,'Reply in rollback fixture')
 assert.equal(received.conversationId,sent.conversationId);assert.equal(received.sequence,2)
 const history=()=>connection.query('select * from ccb_api.list_messages($1,$2,null,20)',[ids[a],sent.conversationId])
 const inbox=()=>connection.query("select * from ccb_private.p04_inbox($1,'',false,null,null,$2)",[ids[a],sent.conversationId])
 assert.equal((await inbox()).rows[0].count_unread,'1')
 const ack=n=>connection.query('select ccb_api.mark_conversation_read($1,$2,$3) v',[ids[a],sent.conversationId,n])
 assert.equal((await ack(2)).rows[0].v,'2');assert.equal((await ack(1)).rows[0].v,'2')
 await deny(()=>ack(3));assert.equal((await inbox()).rows[0].count_unread,'0')
 await claim(5)
 assert.equal((await history()).rowCount,0)
 await deny(()=>message(a,accepted.id,'Unauthorized'),'42501')
 await claim(a)
 for(let n=0;n<10;n++){
  await timed('discovery',()=>connection.query("select * from ccb_private.p03_network($1,'discover','all','',null)",[ids[a]]))
  await timed('requests',()=>connection.query("select * from ccb_private.p03_network($1,'received','all','',null)",[ids[a]]))
  await timed('connections',()=>connection.query("select * from ccb_private.p03_network($1,'connected','all','',null)",[ids[a]]))
  await timed('inboxAndUnread',inbox);await timed('history',history)
  const name='Rollback sample '+n
  await timed('messageInsert',()=>message(a,accepted.id,name))
 }
 for(const [key,sql,parameters] of [
  ['pair','select id from ccb_private.participant_relationships where left_participant_id=least($1::uuid,$2::uuid) and right_participant_id=greatest($1::uuid,$2::uuid)',[ids[a],ids[b]]],
  ['history','select sequence from ccb_private.messages where conversation_id=$1 and sequence<$2 order by sequence desc limit 20',[sent.conversationId,3]],
  ['readPosition','select through_sequence from ccb_private.conversation_read_positions where conversation_id=$1 and participant_id=$2 and account_id=$3',[sent.conversationId,ids[a],inventory[a].account]]
 ]){
  const result=(await connection.query('explain(analyze,buffers,format json) '+sql,parameters)).rows[0]['QUERY PLAN'][0]
  plans[key]={milliseconds:result['Execution Time'],node:result.Plan['Node Type'],index:result.Plan['Index Name']??result.Plan.Plans?.[0]?.['Index Name']}
 }
 checks.push('Idempotent request and message, reciprocal rejection, one conversation, ordered history, account-specific monotonic reads and forged reads denied')
 phase='blocks and read-only history'
 const removed=await rel(a,b,'remove',accepted.revision)
 assert.equal((await inbox()).rows[0].can_send,false)
 assert.ok((await history()).rowCount>0)
 await deny(()=>message(a,accepted.id,'Sending denied'),'42501')
 const blocked=await rel(a,b,'block',removed.revision)
 assert.equal((await history()).rowCount,0)
 assert.equal((await inbox()).rowCount,0)
 await claim(b)
 const reverse=await rel(b,a,'block',blocked.revision)
 await claim(a)
 await rel(a,b,'unblock',reverse.revision)
 assert.equal((await history()).rowCount,0)
 assert.equal((await connection.query("select 1 from ccb_private.domain_events d join ccb_private.event_outbox o on o.event_id=d.id where d.operation_ref=$1 and d.kind='message-received'",[first])).rowCount,1)
 checks.push('Disconnection reads history, block suppresses history and unread, reverse block persists, event and outbox atomic')
 phase='portfolio'
 await claim(0)
 await portfolio(0,'save',{name:'P03 rollback-only portfolio',headline:'Approved profile information',bio:'Publisher snapshot',location:'',template:'editorial',details:{sections:['about','analytics']}})
 await portfolio(0,'consent',{metrics:['followers']})
 await portfolio(0,'publish')
 const before=(await view(0,0,'connected'))[0]
 assert.deepEqual(before.metrics,['followers'])
 assert.deepEqual((await view(0,0,'not-connected'))[0].metrics,['followers'])
 await portfolio(0,'save',{name:'Unpublished edit',headline:'Draft only',bio:'Private draft',location:'',template:'editorial',details:{sections:['about']}})
 assert.equal((await view(0,0,'not-connected'))[0].snapshot.name,before.snapshot.name)
 await claim(4)
 for(let n=0;n<10;n++)assert.deepEqual((await timed('portfolioProjection',()=>view(4,0)))[0].metrics,['followers'])
 await claim(7);assert.equal((await view(7,0)).length,0)
 await claim(1);assert.equal((await view(1,0)).length,0)
 await deny(()=>connection.query("select ccb_private.p03_update_portfolio($1,1,'{}','unpublish')",[ids[0]]),'42501')
 await claim(0);await portfolio(0,'consent',{metrics:[]})
 await claim(4);assert.deepEqual((await view(4,0))[0].metrics,[])
 await claim(0);await portfolio(0,'unpublish')
 await claim(4);assert.equal((await view(4,0)).length,0)
 checks.push('Draft isolation, publication, Brand-only consent, matching preview modes, immediate revocation and unpublication; rollback-only records')
 await connection.query('rollback')
 phase='pool cleanup'
 for(const n of [0,4,7]) await withWorkspaceReader(pool,accounts[n].id,async db=>{
  assert.equal((await db.query("select current_setting('request.jwt.claim.sub',true) sub")).rows[0].sub,accounts[n].id)
 })
 await assert.rejects(withWorkspaceReader(pool,accounts[0].id,db=>db.query('select 1/0')),{code:'22012'})
 const reset=await pool.query("select nullif(current_setting('request.jwt.claim.sub',true),'') sub")
 assert.equal(reset.rows[0].sub,null)
 checks.push('Reader context isolated after normal completion and SQL rollback')
 const result={checks,plans,milliseconds:Object.fromEntries(Object.entries(durations).map(([k,v])=>{
  v.sort((x,y)=>x-y);return [k,{n:v.length,median:v[Math.ceil(v.length*.5)-1],p95:v[Math.ceil(v.length*.95)-1]}]
 }))}
 await mkdir('docs/ccb-engineering/P03-connections-consent',{recursive:true})
 await writeFile('docs/ccb-engineering/P03-connections-consent/database-results.json',JSON.stringify(result,null,2)+'\n')
 console.log(result)
}catch(e){console.error('Verification stopped at',phase,e.code??'assertion',e.detail??'',e.where?.split('\n').at(-1)??'');process.exitCode=1}
finally{await connection.query('rollback').catch(()=>{});await connection.end();await pool.end()}

