import {internal} from './p09-internal.mjs'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {offers} from '../lib/billing/offers.ts'
import {developmentConfiguration,registry} from '../lib/entitlements/catalog.ts'
import {releaseScope} from '../lib/release-scope.ts'
export const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
assert.equal(inventory.length,10)
export const owner=i=>inventory[i].id
export const subject=async(db,i)=>{
 const sub=typeof i==='number'?manifest.accounts[i].id:i
 await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[sub,JSON.stringify({sub,role:'authenticated'})])
}
export const one=async(db,sql,...args)=>(await db.query(sql,args)).rows[0]?.result
export const guard=async db=>{
 const rows=await one(db,`select jsonb_agg(jsonb_build_array(p.kind,o.lifecycle,o.agreed_minor,o.currency,o.id,o.accepted_agreement_id,o.creator_participant_id,o.payer_participant_id) order by o.id) result from ccb_private.campaign_payment_obligations o join ccb_core.participants p on p.id=o.payer_participant_id join ccb_private.accepted_agreements a on a.id=o.accepted_agreement_id`)
 for(const role of ['brand','agent'])assert.ok(rows.some(([k,state,n,c])=>k===role&&state==='unpaid'&&n===52500&&c==='INR'))
 const grants=await one(db,'select jsonb_agg(to_jsonb(g) order by id) result from ccb_private.internal_test_grants g where participant_id=any($1)',inventory.map(p=>p.id))
 assert.ok(grants.length>=10)
 return hash([rows,grants])
}
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
export async function run(test){
 const db=await internal()
 try{
  await db.query("begin;set local lock_timeout='2s';select pg_advisory_xact_lock(hashtext('ccb-p12-14'))")
  const before=await guard(db)
  const installed=await one(db,"select to_regprocedure('ccb_private.p12_scope(uuid)') is not null result")
  if(!installed){
   assert.equal(await one(db,"select count(*)::int result from pg_proc where pronamespace='ccb_private'::regnamespace and proname ~ '^p1[234]_'"),0)
   await db.query(await readFile('database/increments/20261213004300_p12_p14_internal.sql','utf8'))
   await db.query("insert into ccb_private.entitlement_policy_versions(policy_version,content_digest,release_scope_digest,catalog_schema_version,state,deployed_at) values('e07.1-internal',$1,$2,'e07.1','internal_test',now())",[hash([registry,developmentConfiguration]),hash(releaseScope)])
   for(const o of offers)await db.query(`with row as(insert into ccb_private.subscription_offer_versions(offer_key,version,participant_kind,plan_id,currency,amount_minor,interval_unit,interval_count,provider_plan_mapping_ref,terms_version,approval_state,environment)
   values($1,$2,$3,$4,$5,$6,$7,$8,$9,'internal-only-v1','fixture','internal_test') returning id)
   insert into ccb_private.subscription_offer_availability(offer_version_id,available,effective_from) select id,true,now() from row`,[o.id,o.version,o.workspace,o.plan,o.currency,o.paise,o.interval,o.count,o.providerPlan])
   const boot=await db.query(`insert into ccb_private.subscription_entitlement_heads(participant_id,purpose,effective_plan_id,status,coverage_revision,policy_version)
   select id,'workspace',kind::text||'-free','free',0,'e07.1-internal' from ccb_core.participants where id=any($1) and status='active'`,[inventory.map(p=>p.id)])
   assert.equal(boot.rowCount,10)
  }
  const observations=await one(db,"select to_regprocedure('ccb_private.p14_export()') is not null result")
  if(!observations)await db.query(await readFile('database/increments/20261213004400_p14_observations.sql','utf8'))
  await db.query('savepoint fixture')
  await test(db)
  await db.query('set constraints all immediate')
  await db.query('rollback to fixture')
  assert.equal(await guard(db),before)
  if(!observations&&installed&&process.argv.includes('--observations')&&test.name==='exercise'){
   await db.query('commit')
   console.log('04400 applied after fixture rollback.')
  }else if(!installed&&process.argv.includes('--install')&&test.name==='exercise'){
   await db.query('commit')
   console.log('04300 + observations committed once. All fixture activity rolled back.')
  }else{
   await db.query('rollback')
   console.log(installed?'Installed. Checks rolled back.':'Rehearsal rolled back.')
  }
 }catch(e){
  await db.query('rollback').catch(()=>{})
  console.error('Stopped',e.code,e.constraint,e.message?.replace(/[0-9a-f-]{16,}/gi,'[id]').slice(0,150),e.where?.match(/function .*? line \d+/g),e.stack?.match(/p1\d-.*?mjs:\d+/g))
  process.exitCode=1
 }finally{await db.end()}
}

