import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'

assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const root='docs/ccb-engineering'
const {inventory}=JSON.parse(await readFile(root+'/P02-identity-provisioning/security.json','utf8'))
const db=new pg.Client(postgresOptions('verification'))
const reader=new pg.Client(postgresOptions('workspace'))
const ids=inventory.map(i=>i.id),checks=[],overviewMs=[],plans={}
const claim=index=>db.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[index].id])
let phase='guard'
async function denied(operation){
 await db.query('savepoint should_deny')
 await assert.rejects(operation,{code:'42501'})
 await db.query('rollback to should_deny')
 await db.query('release should_deny')
}
try{
 await db.connect()
 await reader.connect()
 await db.query('begin')
 assert.equal((await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or advertising_enabled or instagram_publishing_enabled)")).rowCount,1)
 const reviewers=Number((await db.query("select count(distinct p.id) n from ccb_private.admin_principals p join ccb_private.admin_permission_grants g on g.admin_id=p.id where p.status='active' and g.permission_key='moderation.review'")).rows[0].n)
 for(const [owner,creator] of [[4,0],[7,1]]){
  phase='dashboard'
  await claim(owner)
  let stats
  for(let i=0;i<6;i++){
   const start=performance.now()
   stats=(await db.query('select ccb_private.p05_overview($1) data',[ids[owner]])).rows[0].data
   overviewMs.push(performance.now()-start)
  }
  assert.equal(stats.confirmedCollaborations,1)
  assert.equal(stats.committed,'52500')
  const {rows:[c]}=await db.query("select w.id,w.campaign_id,w.application_id,w.lifecycle,ag.id agreement,o.payer_participant_id,o.lifecycle payment,o.agreed_minor from ccb_private.collaborations w join ccb_private.accepted_agreements ag on ag.collaboration_id=w.id join ccb_private.campaign_payment_obligations o on o.accepted_agreement_id=ag.id where w.creator_participant_id=$1 and w.commercial_owner_participant_id=$2",[ids[creator],ids[owner]])
  assert.equal(c.lifecycle,'completed')
  assert.equal(c.payment,'unpaid')
  assert.equal(c.payer_participant_id,ids[owner])
  assert.equal(c.agreed_minor,'52500')
  assert.ok((await db.query('select * from ccb_private.p05_history($1,$2,null)',[ids[owner],c.campaign_id])).rowCount>0)
  phase='runtime RLS'
  for(const index of [6,9,3,owner]){
   await reader.query('begin read only')
   await reader.query('set local role ccb_workspace_runtime')
   await reader.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[index].id])
   const {rows:[evidence]}=await reader.query(`select
    exists(select 1 from ccb_private.campaign_payment_obligations where accepted_agreement_id=$1) obligation,
    exists(select 1 from ccb_private.accepted_agreements where id=$1) agreement,
    exists(select 1 from ccb_private.deliverable_submissions s join ccb_private.collaboration_deliverables u on u.id=s.deliverable_id where u.collaboration_id=$2) submission`,[c.agreement,c.id])
   for(const [key,value] of Object.entries(evidence)){
    phase='RLS '+key+' '+(index===owner?'owner':'foreign')
    assert.equal(value,index===owner)
   }
   await reader.query('rollback')
  }
  phase='protection'
  await db.query('savepoint protected_history')
  const revision=(await db.query('select revision from ccb_private.participant_relationships where left_participant_id=least($1::uuid,$2::uuid) and right_participant_id=greatest($1::uuid,$2::uuid)',[ids[owner],ids[creator]])).rows[0]?.revision??0
  await db.query("select ccb_private.p03_relationship($1,$2,'block',$3,$4)",[ids[owner],ids[creator],revision,randomUUID()])
  assert.equal((await db.query('select ccb_private.no_pair_block($1,$2) ok',[ids[owner],ids[creator]])).rows[0].ok,false)
  for(const index of [creator,owner]){
   await claim(index)
   const rows=(await db.query('select * from ccb_private.p06_agreements($1,null)',[ids[index]])).rows
   assert.ok(rows.some(r=>r.application.id===c.application_id&&r.negotiation.agreement&&!r.can_propose))
   assert.ok((await db.query('select * from ccb_private.p07_execution_page($1,null)',[ids[index]])).rows.some(r=>r.header.id===c.id))
  }
  await db.query('rollback to protected_history')
  phase='unrelated accounts'
  for(const index of [6,9,3]){
   await claim(index)
   assert.ok(!(await db.query('select * from ccb_private.p06_agreements($1,null)',[ids[index]])).rows.some(r=>r.application.id===c.application_id))
   await denied(()=>db.query("select ccb_private.p07_execute($1,$2,1,$3,'approved',null,null,null,null,null)",[ids[index],c.id,randomUUID()]))
   await denied(()=>db.query('select * from ccb_private.p05_history($1,$2,null)',[ids[index],c.campaign_id]))
   assert.equal((await db.query('select * from ccb_private.p08_feedback($1,$2)',[ids[index],c.id])).rowCount,0)
  }
  checks.push(inventory[owner].kind+' internal completion, exact unpaid payer, block preserves protected history, unrelated Creator/Brand/Agent denied')
 }
 phase='permissions'
 for(const role of ['ccb_workspace_runtime','ccb_p02_profile']){
  for(const table of ['campaign_payment_obligations','moderation_case_evidence','accepted_agreements','deliverable_submissions']){
   const privileges=role==='ccb_workspace_runtime'&&table!=='moderation_case_evidence'?'INSERT,UPDATE,DELETE':'SELECT,INSERT,UPDATE,DELETE'
   const access=await db.query("select has_table_privilege($1,$2,$3) permitted",[role,'ccb_private.'+table,privileges])
   if(access.rows[0].permitted)console.log('Table privilege found',role,table)
   assert.equal(access.rows[0].permitted,false)
  }
 }
 checks.push('No direct write privileges on sampled tables, no direct evidence read, RLS filters agreements, obligations and submissions for three unrelated actors')
 for(const role of ['anon','authenticated','service_role']){
  phase='function permissions '+role
  assert.equal((await db.query("select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='ccb_private' and p.proname ~ '^p0[5-8]_' and has_function_privilege($1,p.oid,'EXECUTE')",[role])).rowCount,0)
 }
 phase='plans'
 const queries={
  campaigns:'select id from ccb_private.campaigns where owner_participant_id=$1 order by updated_at desc,id desc limit 21',
  applications:'select id from ccb_private.campaign_applications where creator_participant_id=$1 order by updated_at desc,id desc limit 21',
  calendar:'select id from ccb_private.creator_unavailable_intervals where creator_participant_id=$1 limit 201',
  saved:'select creator_participant_id from ccb_private.saved_creator_refs where owner_participant_id=$1 order by creator_participant_id limit 21',
  moderation:'select id from ccb_private.moderation_cases where reporter_participant_id=$1 order by id limit 21'
 }
 function nodes(plan){return [{node:plan['Node Type'],index:plan['Index Name'],rows:plan['Actual Rows']},...(plan.Plans??[]).flatMap(nodes)]}
 for(const [key,query] of Object.entries(queries)){
  const {rows}=await db.query('explain (analyze,buffers,format json) '+query,[ids[['campaigns','saved'].includes(key)?4:0]])
  const report=rows[0]['QUERY PLAN'][0]
  plans[key]={executionMs:report['Execution Time'],nodes:nodes(report.Plan)}
 }
 await db.query('rollback')
 phase='secret isolation'
 const secrets=[...manifest.accounts.map(a=>a.password),...Object.entries(process.env).filter(([key])=>/^(SUPABASE_SECRET_KEY|(?:CCB_\w+_)?DATABASE_URL|INSTAGRAM_.*(?:SECRET|TOKEN))$/.test(key)).map(([,v])=>v).filter(Boolean)]
 let files=0
 for(const dir of ['.next/static',...(await readdir(root,{withFileTypes:true})).filter(d=>d.isDirectory()&&/^P0[5-8]-/.test(d.name)).map(d=>join(root,d.name))]){
  for(const entry of await readdir(dir,{recursive:true,withFileTypes:true})){
   if(!entry.isFile())continue
   const data=await readFile(join(entry.parentPath,entry.name))
   assert.ok(!secrets.some(secret=>data.includes(secret)))
   files++
  }
 }
 overviewMs.sort((a,b)=>a-b)
 const dashboard={samples:overviewMs.length,medianMs:(overviewMs[5]+overviewMs[6])/2,p95Ms:overviewMs[11]}
 const out={checks,files,reviewerPrincipalsWithGrantRecords:reviewers,dashboard,plans}
 await writeFile(join(root,'P05-campaigns-applications','audit.json'),JSON.stringify(out,null,2)+'\n')
 console.log(out)
}catch(e){console.error('Audit stopped',phase,e.code??'assertion',e.routine??'',e.position??'');process.exitCode=1}
finally{await reader.end();await db.query('rollback').catch(()=>{});await db.end()}
