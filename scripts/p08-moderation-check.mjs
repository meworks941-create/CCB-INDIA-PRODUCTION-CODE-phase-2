import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import pg from 'pg'
import { postgresOptions } from '../lib/foundation/postgres.ts'

assert.equal(process.env.CCB_NEW_PROJECT_REF, 'xwywyiinrwjelzcwwgyb')
const {accounts, project} = JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory} = JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const db = new pg.Client(postgresOptions('verification'))
const claim = subject => db.query("select set_config('request.jwt.claim.sub',$1,true)",[subject])
const checks = []
let phase = 'deployment'
async function denied(run) {
  await db.query('savepoint deny_check')
  await assert.rejects(run,{code:'42501'})
  await db.query('rollback to deny_check')
  await db.query('release deny_check')
}
try {
  await db.connect()
  await db.query('begin')
  assert.equal((await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or advertising_enabled or instagram_publishing_enabled)")).rowCount,1)
  const reporter = inventory[0].id
  const {rows:[coll]} = await db.query("select id from ccb_private.collaborations where source_kind='platform' and creator_participant_id=$1 and commercial_owner_participant_id=$2 limit 1",[reporter,inventory[4].id])
  assert.ok(coll)
  // All fixture identity, grant, case and evidence records live in this single rolled-back transaction.
  // No Auth session, external provisioning, password or grant to a participant account is created.
  const subject = randomUUID()
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",[subject,subject+'@rollback.invalid'])
  const {rows:[account]} = await db.query('insert into ccb_core.app_accounts(auth_user_id) values($1) returning id',[subject])
  const {rows:[reviewer]} = await db.query("insert into ccb_private.admin_principals(account_id,status) values($1,'active') returning id",[account.id])
  await db.query("insert into ccb_private.admin_permission_grants(admin_id,permission_key) values($1,'moderation.review')",[reviewer.id])
  await claim(accounts[0].id)
  phase = 'report'
  const operation = randomUUID()
  const report = op => db.query("select ccb_private.p08_report($1,'collaboration',$2,'{}','misconduct',$3,$4) ref",[reporter,coll.id,'Internal P08 rollback verification only.',op])
  const {rows:[receipt]} = await report(operation)
  assert.equal((await report(operation)).rows[0].ref,receipt.ref)
  assert.equal((await report(randomUUID())).rows[0].ref,receipt.ref)
  const getCases = actor => db.query('select * from ccb_private.p08_cases($1,null)',[actor])
  const c = (await getCases(reporter)).rows.find(r=>r.reference===receipt.ref)
  assert.ok(c)
  const inspect = () => db.query('select ccb_private.p08_case_detail($1,$2) detail',[c.id,randomUUID()])
  const action = (actor,rev,name,reason,notice='') => db.query('select ccb_private.p08_case_action($1,$2,$3,$4,$5,$6,$7,null) rev',[actor,c.id,rev,randomUUID(),name,reason,notice])
  await claim(accounts[4].id)
  assert.ok(!(await getCases(inventory[4].id)).rows.some(r=>r.id===c.id))
  await denied(()=>getCases(null))
  await denied(inspect)
  await denied(()=>action(null,1,'start',''))
  checks.push('report replay and incident deduplication, reported party confidentiality, participant moderation denial')
  phase = 'assignment'
  await claim(subject)
  const queue = (await getCases(null)).rows.find(r=>r.id===c.id)
  assert.ok(queue)
  assert.equal(queue.explanation,null)
  await denied(inspect)
  await action(null,1,'start','')
  const {rows:[{detail}]}=await inspect()
  assert.equal(detail.evidence.length,1)
  assert.equal(detail.decisions[0].action,'start')
  assert.equal(detail.accesses.length,1)
  assert.equal((await db.query('select count(*) n from ccb_private.moderation_evidence_access_audit where case_id=$1 and admin_id=$2',[c.id,reviewer.id])).rows[0].n,'1')
  phase = 'decision'
  await action(null,2,'request-information','Please clarify the internal test event.')
  assert.equal((await getCases(null)).rows.find(r=>r.id===c.id).request,null)
  await claim(accounts[0].id)
  assert.equal((await getCases(reporter)).rows.find(r=>r.id===c.id).request,'Please clarify the internal test event.')
  await action(reporter,3,'respond','Internal test clarification.')
  await claim(subject)
  await action(null,4,'restrict-social','Internal case verified.','Internal test notice.')
  const {rows:[{detail:resolved}]}=await inspect()
  assert.equal(resolved.decisions[2].reason,'Internal test clarification.')
  assert.equal(resolved.restrictions.length,1)
  await claim(accounts[4].id)
  const notices=(await db.query('select * from ccb_private.p08_notices($1)',[inventory[4].id])).rows
  assert.ok(notices.some(n=>n.notice==='Internal test notice.'&&!n.reversed))
  assert.ok(!JSON.stringify(notices).includes('Internal case verified.'))
  await denied(()=>db.query('select * from ccb_private.p08_notices($1)',[reporter]))
  await claim(subject)
  await db.query("select ccb_private.p08_case_action(null,$1,5,$2,'reverse','Test complete','',$3)",[c.id,randomUUID(),resolved.restrictions[0].id])
  assert.equal((await inspect()).rows[0].detail.restrictions.length,0)
  const queueMs=[]
  for(let i=0;i<10;i++){
    const start=performance.now()
    await getCases(null)
    queueMs.push(performance.now()-start)
  }
  queueMs.sort((a,b)=>a-b)
  const moderationQueue={samples:10,medianMs:(queueMs[4]+queueMs[5])/2,p95Ms:queueMs[9]}
  await claim(accounts[0].id)
  const result = (await getCases(reporter)).rows.find(r=>r.id===c.id)
  assert.equal(result.status,'resolved')
  assert.ok(!JSON.stringify(result).includes('Internal case verified.'))
  checks.push('case assignment, scoped evidence read and audit, information request, response, resolution and private decision reason')
  await db.query('rollback')
  const dir='docs/ccb-engineering/P08-reviews-moderation'
  await mkdir(dir,{recursive:true})
  checks.push('assigned decision log, audited reads, scoped restriction and reversal')
  await writeFile(join(dir,'case-check.json'),JSON.stringify({checks,moderationQueue,fixtureRolledBack:true},null,2)+'\n')
  console.log(checks)
} catch(error) {
  console.error('Moderation check stopped',phase,error.code??'assertion',error.constraint??'',error.routine??'',error.position??'')
  process.exitCode=1
} finally {
  await db.query('rollback').catch(()=>{})
  await db.end()
}
