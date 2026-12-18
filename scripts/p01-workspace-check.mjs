import assert from 'node:assert/strict'
import pg from 'pg'
import { createClient } from '@supabase/supabase-js'
import { randomUUID, randomBytes } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { publicAuthConfig, adminKey } from '../lib/foundation/config.ts'
import { postgresOptions } from '../lib/foundation/postgres.ts'
import { withWorkspaceReader, workspaceContext } from '../lib/foundation/reader.ts'

const {url,key} = publicAuthConfig(process.env)
const options = {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const admin=createClient(url,adminKey(process.env),options).auth.admin
const owner=new pg.Client(postgresOptions('verification'))
const pool=new pg.Pool({...postgresOptions('workspace'),max:1})
const ids=[], accounts=[], people=[], sessions=[], times={}, plans={}, checks=[]
let phase='trusted connection'
async function timed(name,action) {
  const start=performance.now(), result=await action()
  ;(times[name]??=[]).push(performance.now()-start)
  return result
}
async function claims(id) {
  await owner.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[id,JSON.stringify({sub:id,role:'authenticated'})])
}
try {
  await owner.connect()
  phase='private schema exposure'
  for(const schema of ['ccb_core','ccb_private']) {
    const res=await fetch(url+'/rest/v1/ccb_p01_nonexistent_probe?limit=0',{headers:{apikey:key,'Accept-Profile':schema},redirect:'error'})
    assert.equal(res.status,406); assert.equal((await res.json()).code,'PGRST106')
  }
  checks.push(phase)
  phase='verified identities'
  for(let n=0;n<2;n++) {
    const email='ccb-p01-'+randomUUID()+'@example.com',password=randomBytes(30).toString('base64url')
    const created=await admin.createUser({email,password,email_confirm:true})
    assert.ok(created.data.user);ids.push(created.data.user.id)
    const auth=createClient(url,key,options).auth
    assert.ok(!(await auth.signInWithPassword({email,password})).error)
    assert.equal((await auth.getUser()).data.user?.id,ids[n]);sessions.push(auth)
  }
  checks.push(phase)
  phase='restricted pool and rollback isolation'
  await pool.query('select 1')
  for(let n=0;n<6;n++){
    const cold=new pg.Client(postgresOptions('workspace'));try{await timed('coldReaderConnect',()=>cold.connect())}finally{await cold.end()}
    const db=await timed('warmPoolAcquire',()=>pool.connect());db.release()
  }
  for(const id of ids) {
    const context=await withWorkspaceReader(pool,id,db=>workspaceContext(db))
    assert.equal(context,null)
    await assert.rejects(withWorkspaceReader(pool,id,async(db)=>{
      assert.equal((await db.query("select current_setting('request.jwt.claim.sub') as sub")).rows[0].sub,id)
      await db.query('select 1/0')
    }),{code:'22012'})
    const after=(await pool.query("select current_user, nullif(current_setting('request.jwt.claim.sub',true),'') as sub")).rows[0]
    assert.deepEqual(after,{current_user:'ccb_p01_reader',sub:null})
  }
  checks.push(phase)
  phase='rollback-only canonical fixtures'
  await owner.query('begin')
  await owner.query("set local idle_in_transaction_session_timeout='30s'")
  for(const id of ids) {
    const a=(await owner.query('insert into ccb_core.app_accounts(auth_user_id) values($1) returning id',[id])).rows[0].id
    const p=(await owner.query("insert into ccb_core.participants(kind) values('creator') returning id")).rows[0].id
    await owner.query('insert into ccb_core.creator_accounts(participant_id,owner_account_id,public_ccb_id) values($1,$2,$3)',[p,a,'p01-'+randomUUID()])
    accounts.push(a);people.push(p)
  }
  const org=(await owner.query("insert into ccb_core.participants(kind) values('brand') returning id")).rows[0].id
  await owner.query("insert into ccb_core.organizations(participant_id,kind,display_name) values($1,'brand','P01 rollback fixture')",[org])
  await owner.query("insert into ccb_core.organization_memberships(organization_id,account_id,role) values($1,$2,'owner')",[org,accounts[0]])
  const agency=(await owner.query("insert into ccb_core.participants(kind) values('agent') returning id")).rows[0].id
  await owner.query("insert into ccb_core.organizations(participant_id,kind,display_name) values($1,'agent','P01 rollback agency')",[agency])
  await owner.query("insert into ccb_core.organization_memberships(organization_id,account_id,role) values($1,$2,'owner')",[agency,accounts[1]])
  await owner.query('set constraints all immediate')
  checks.push(phase)
  phase='reader role fixture verification'
  // The temporary grant allows the fixture transaction to assume exactly the application's NOLOGIN role.
  // It is rolled back with the test rows and never granted to any Supabase API role.
  await owner.query('grant ccb_workspace_runtime to current_user')
  await owner.query('set local role ccb_workspace_runtime')
  for(const n of [0,1]) {
    await claims(ids[n])
    assert.equal((await workspaceContext(owner,people[n])).current.participant_id,people[n])
    assert.equal(await workspaceContext(owner,people[1-n]),null)
    assert.equal(await workspaceContext(owner,people[n],'agent'),null)
    assert.equal(await workspaceContext(owner,org),null)
    assert.equal((await owner.query('select id from ccb_core.app_accounts')).rowCount,1)
    assert.equal((await owner.query('select * from ccb_api.get_workspace_access($1)',[people[1-n]])).rowCount,0)
  }
  checks.push('separate Creator owners, cross-account denial, role escalation denial, ineligible Brand denial')
  await owner.query('reset role')
  await owner.query('update ccb_private.deployment_state set demo_access_enabled=true where singleton')
  await owner.query("insert into ccb_private.internal_test_grants(account_id,participant_id,permission_key,environment_key,expires_at,issued_by) values($1,$2,'workspace.eligibility','internal_test',now()+interval '1 hour','p01-rollback')",[accounts[0],org])
  await owner.query('set local role ccb_workspace_runtime');await claims(ids[0])
  assert.equal((await workspaceContext(owner,org)).current.member_role,'owner')
  await claims(ids[1]);assert.equal(await workspaceContext(owner,org),null)
  assert.equal(await workspaceContext(owner,agency),null)
  await owner.query('reset role')
  await owner.query("insert into ccb_private.internal_test_grants(account_id,participant_id,permission_key,environment_key,expires_at,issued_by) values($1,$2,'workspace.eligibility','internal_test',now()+interval '1 hour','p01-rollback')",[accounts[1],agency])
  await owner.query('set local role ccb_workspace_runtime')
  assert.equal((await workspaceContext(owner,agency,'agent')).current.kind,'agent')
  assert.equal(await workspaceContext(owner,agency,'brand'),null)
  await claims(ids[0]);assert.equal(await workspaceContext(owner,agency),null)
  checks.push('independent Agent eligibility and ownership, Brand role rejected')
  await owner.query('reset role')
  await owner.query("insert into ccb_core.organization_memberships(organization_id,account_id,role) values($1,$2,'owner')",[org,accounts[1]])
  await owner.query("update ccb_core.organization_memberships set status='revoked',revoked_at=now(),revision=revision+1 where organization_id=$1 and account_id=$2",[org,accounts[0]])
  await owner.query('set local role ccb_workspace_runtime');await claims(ids[0])
  assert.equal(await workspaceContext(owner,org),null)
  checks.push('eligible organization switching, foreign membership denial, current-session revocation')
  phase='plans and warm lookup timings'
  const queries = {
    account:['select id from ccb_core.app_accounts where id=ccb_private.current_account_id()',[]],
    participant:['select id from ccb_core.participants where id=$1',[people[0]]],
    membership:['select ccb_private.is_current_member($1)',[people[0]]],
    entitlement:['select eligible,internal_test_access,simulated_paid_coverage from ccb_api.get_workspace_access($1)',[people[0]]],
    workspaces:['select participant_id,kind,member_role from ccb_api.list_my_workspaces() where eligible limit 50',[]]
  }
  for(const [name,[sql,args]] of Object.entries(queries)) {
    for(let i=0;i<10;i++)await timed(name,()=>owner.query(sql,args))
    const plan=(await owner.query('explain (analyze,buffers,format json) '+sql,args)).rows[0]['QUERY PLAN'][0]
    const nodes=[];const walk=node=>{nodes.push({node:node['Node Type'],index:node['Index Name'],rows:node['Actual Rows']});for(const p of node.Plans??[])walk(p)}
    walk(plan.Plan);plans[name]={executionMs:plan['Execution Time'],planningMs:plan['Planning Time'],nodes}
  }
  for(let i=0;i<10;i++)await timed('resolveContext',()=>workspaceContext(owner,people[0]))
  await owner.query('reset role');await owner.query('set local role authenticated');await claims(ids[1])
  assert.equal((await owner.query('select participant_id from ccb_api.list_my_workspaces()')).rows[0].participant_id,people[1])
  assert.equal((await owner.query('select * from ccb_api.get_workspace_access($1)',[people[0]])).rowCount,0)
  await owner.query('reset role');await owner.query('set local role anon')
  await assert.rejects(owner.query('select * from ccb_api.list_my_workspaces()'),{code:'42501'})
  checks.push('authenticated and anonymous function privileges')
  await owner.query('rollback')
  assert.equal((await owner.query('select id from ccb_core.app_accounts where id=any($1::uuid[])',[accounts])).rowCount,0)
  checks.push('canonical fixtures rolled back')
} catch(e) {console.error('Workspace verification stopped at',phase, /^[A-Z0-9_]+$/.test(e.code)?e.code:'unexpected result');process.exitCode=1}
finally {
  await owner.query('rollback').catch(()=>{});await owner.end();await pool.end()
  for(const auth of sessions)await auth.signOut({scope:'local'})
  for(const id of ids){if((await admin.deleteUser(id)).error){console.error('Temporary Auth cleanup requires attention.');process.exitCode=1}}
  const latency=Object.fromEntries(Object.entries(times).map(([key,v])=>{v.sort((a,b)=>a-b);return [key,{n:v.length,medianMs:v[Math.ceil(v.length*.5)-1],p95Ms:v[Math.ceil(v.length*.95)-1]}]}))
  const report={verifiedAt:new Date().toISOString(),complete:!process.exitCode,checks,latency,plans}
  await writeFile('docs/ccb-engineering/P01-supabase-foundation/workspace-check.json',JSON.stringify(report,null,2)+'\n')
  console.log(JSON.stringify({complete:report.complete,checks,latency}))
}
