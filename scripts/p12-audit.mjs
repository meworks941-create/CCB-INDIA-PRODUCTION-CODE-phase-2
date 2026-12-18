import assert from 'node:assert/strict'
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {internal} from './p09-internal.mjs'
const dir='docs/ccb-engineering/P14-marketplace-finance'
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const protectedRuntime=JSON.parse(await readFile('.ccb-private/instagram-runtime.json','utf8'))
const secrets=[protectedRuntime.password,protectedRuntime.key,...manifest.accounts.map(a=>a.password),...Object.entries(process.env).filter(([k,v])=>/SECRET|PASSWORD|DATABASE_URL|ACCESS_TOKEN|SERVICE_ROLE/.test(k)&&v.length>7).map(([,v])=>v)]
let scanned=0
for(const root of ['.next/static',dir,'lib/finance','app/finance','app/demo-admin/finance','docs/ccb-engineering/P12-entitlements','docs/ccb-engineering/P13-subscriptions-billing']){
 for(const path of await readdir(root,{recursive:true,withFileTypes:true})){
  if(!path.isFile())continue
  const buffer=await readFile(join(path.parentPath,path.name))
  if(secrets.some(secret=>buffer.includes(secret)))throw Error('Secret isolation failed')
  scanned++
 }
}
console.log('Static and screenshot byte scan',scanned)
const additional=['docs/ccb-engineering/P12-P14-VERIFICATION.md','app/social/portfolio-actions.ts','scripts/p09-browser.mjs','docs/ccb-engineering/MASTER-PROGRESS.md','docs/ccb-engineering/PRODUCTION-INTEGRATION-ROADMAP.md','docs/ccb-engineering/P02-identity-provisioning/workspace-coverage.csv','app/commercial/actions.ts','lib/foundation/workspace.server.ts','lib/instagram/access.ts','components/ccb/verified-workspace.tsx','components/ccb/subscription.tsx','components/ccb/authenticated-workspace-pages.tsx','components/ccb/authenticated-finance.tsx','components/trust-access/financial-queue.tsx','components/trust-access/financial-management.tsx']
for(const root of ['scripts','tests','database/increments']){
 for(const f of await readdir(root))if(/^(p1[234]-|20261213004[34]00_)/.test(f))additional.push(join(root,f))
}
for(const name of additional){
 const buffer=await readFile(name)
 if(secrets.some(secret=>buffer.includes(secret)))throw Error('Secret isolation failed')
 scanned++
}
console.log('All checked files',scanned)
if(!process.argv.includes('--hosted'))process.exit()
let db
try{
 db=await internal()
 await db.query('begin isolation level repeatable read read only')
 const scope=(await db.query(`select
 (select count(*)::int from ccb_private.subscription_entitlement_heads where status='free') free,
 (select count(*)::int from ccb_private.subscription_offer_versions where approval_state='fixture') offers,
 (select count(*)::int from ccb_private.subscriptions) subscriptions,
 (select count(*)::int from ccb_private.settlement_observations) settlements,
 (select count(*)::int from ccb_private.creator_vendor_bindings) vendors,
 (select count(*)::int from ccb_private.split_instructions) splits,
 (select count(*)::int from ccb_private.provider_operations where merchant_scope_id=ccb_private.p12_merchant()) intents,
 (select count(*)::int from ccb_private.verified_collections) collections,
 (select count(*)::int from ccb_private.verified_refunds) refunds,
 (select count(*)::int from ccb_private.finance_journal_transactions) postings,
 (select count(*)::int from ccb_private.admin_permission_grants where permission_key like 'finance.%' and revoked_at is null) grants,
 (select count(*)::int from ccb_private.admin_permission_grants where permission_key like 'finance.%' and revoked_at is not null) revoked,
 (select count(*)::int from auth.users where email like 'ccb-finance-%@example.com' and banned_until>now()) disabled,
 (select array_agg(agreed_minor::int order by agreed_minor) from ccb_private.campaign_payment_obligations where lifecycle='unpaid') unpaid`)).rows[0]
 console.log(scope)
 assert.equal(scope.grants+scope.settlements+scope.vendors+scope.splits+scope.intents+scope.collections+scope.refunds+scope.postings+scope.subscriptions,0)
 assert.equal(scope.free,10);assert.equal(scope.offers,6);assert.equal(scope.unpaid.filter(n=>n===52500).length,2)
 const tables=(await db.query(`select relname,relrowsecurity,pg_total_relation_size(oid)::int bytes,has_table_privilege('ccb_workspace_runtime',oid,'insert,update,delete') writer
 from pg_class where relnamespace='ccb_private'::regnamespace and relkind='r' and relname ~ '^(subscription|financial_|finance_|campaign_payment|refund_|verified_|provider_|payment_|collection_|settlement_|creator_vendor_|split_|vendor_|campaign_allocation_|campaign_financial_|campaign_checkout_)' order by relname`)).rows
 const objects=tables.map(t=>t.relname)
 const constraints=(await db.query(`select count(*) filter(where contype='f')::int foreign_keys,
 count(*) filter(where contype in ('u','p'))::int unique_or_primary,
 count(*) filter(where not convalidated)::int unvalidated
 from pg_constraint k join pg_class t on t.oid=k.conrelid where t.relnamespace='ccb_private'::regnamespace and t.relname=any($1)`,[objects])).rows[0]
 const worker=(await db.query(`select
 (select array_agg(proname::text order by proname) from pg_proc where pronamespace='ccb_private'::regnamespace and has_function_privilege('ccb_p14_controlled',oid,'EXECUTE')) executable,
 (select count(*)::int from pg_class t join pg_namespace n on n.oid=t.relnamespace
 where n.nspname in ('auth','ccb_private','ccb_core','ccb_api') and relkind in ('r','v','p','m') and has_table_privilege('ccb_p14_controlled',t.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) direct`)).rows[0]
 console.log('Relational integrity',constraints,'Worker direct grants',worker.direct,'function count',worker.executable?.length)
 assert.ok(constraints.foreign_keys>0&&constraints.unique_or_primary>0&&constraints.unvalidated===0)
 assert.equal(worker.direct,0)
 assert.deepEqual(worker.executable,['p14_claim','p14_evidence','p14_finish'])

 const leaks=await db.query(`select proname from pg_proc where pronamespace='ccb_private'::regnamespace and proname ~ '^p1[234]_' and
   (has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute') or has_function_privilege('service_role',oid,'execute'))`)
 assert.equal(leaks.rowCount,0)
 const scans=[]
 for(const query of [
 'select * from ccb_private.subscription_entitlement_heads where participant_id=$1',
 'select * from ccb_private.campaign_payment_obligations where creator_participant_id=$1 or payer_participant_id=$1 order by created_at desc,id desc limit 21',
 'select * from ccb_private.financial_history_items where participant_id=$1 order by occurred_at desc limit 40',
 'select * from ccb_private.subscriptions where participant_id=$1 order by created_at desc limit 25',
 'select * from ccb_private.refund_requests where requester_participant_id=$1 order by created_at desc limit 30']){
  const plan=(await db.query('explain(analyze,buffers,format json) '+query,[inventory[0].id])).rows[0]['QUERY PLAN'][0]
  const nodes=[]
  function walk(n){nodes.push([n['Node Type'],n['Index Name']??null,n['Actual Rows']]);for(const ch of n.Plans??[])walk(ch)}
  walk(plan.Plan);scans.push({table:query.split('ccb_private.')[1].split(' ')[0],nodes,ms:plan['Execution Time']})
 }
 await db.query('rollback');await db.end()
 db=new pg.Client(postgresOptions('workspace'))
 await db.connect()
 const results=[]
 for(const [i,p] of inventory.entries()){
  await db.query('begin read only; set local role ccb_workspace_runtime')
  await subject(db,i)
  const own=await one(db,'select ccb_private.p14_read($1) result',p.id)
  assert.equal(own.scope.owner,p.id);assert.equal(own.scope.internal,true)
  await assert.rejects(db.query('select ccb_private.p14_read($1)',[inventory[(i+1)%10].id]),{code:'42501'})
  await db.query('rollback')
  assert.ok(!await one(db,"select current_setting('request.jwt.claim.sub',true) result"))
  results.push({kind:p.kind,own:true,peer:false,clean:true})
 }
 assert.ok(tables.every(t=>t.relrowsecurity&&!t.writer))
 await writeFile(dir+'/audit.json',JSON.stringify({scanned,scope,tables,constraints,worker,scans,results},null,2)+'\n')
 console.log('Read roles verified',results.length,'RLS',tables.length,'Plans',scans.length)
}catch(e){console.error('Audit stopped',e.code,e.routine,e.stack?.match(/p12-audit.mjs:\d+/g));process.exitCode=1}finally{await db?.end()}
import {subject,one} from './p12-internal.mjs'

