import assert from 'node:assert/strict'
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {internal} from './p09-internal.mjs'
const dir='docs/ccb-engineering/P15-notifications-workers'
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const protectedRuntime=JSON.parse(await readFile('.ccb-private/instagram-runtime.json','utf8'))
const secrets=[JSON.parse(await readFile('.ccb-private/events-runtime.json','utf8')).password,protectedRuntime.password,protectedRuntime.key,...manifest.accounts.map(a=>a.password),...Object.entries(process.env).filter(([k,v])=>/SECRET|PASSWORD|DATABASE_URL|ACCESS_TOKEN|SERVICE_ROLE/.test(k)&&v.length>7).map(([,v])=>v)]
let scanned=0
for(const root of ['.next/static',dir,'lib/notifications','app/notifications','app/demo-admin/operations','docs/ccb-engineering/P16-demo-cleanup']){
 for(const path of await readdir(root,{recursive:true,withFileTypes:true})){
  if(!path.isFile())continue
  const buffer=await readFile(join(path.parentPath,path.name))
  if(secrets.some(secret=>buffer.includes(secret)))throw Error('Secret isolation failed')
  scanned++
 }
}
console.log('Static and screenshot byte scan',scanned)
const additional=['components/ccb/canonical-notifications.tsx','components/trust-access/operational-jobs.tsx','components/ccb/identity-workspace.tsx','app/social/live/route.ts','docs/ccb-engineering/MASTER-PROGRESS.md','docs/ccb-engineering/PRODUCTION-INTEGRATION-ROADMAP.md','docs/ccb-engineering/P02-identity-provisioning/workspace-coverage.csv']
additional.push('scripts/p09-browser.mjs','scripts/p12-browser.mjs','scripts/p09-fixture.mjs','app/brand-verification/page.tsx','app/demo-admin/finance/page.tsx','app/demo-admin/moderation/page.tsx','components/ccb/verified-workspace.tsx','components/ccb/authenticated-workspace-pages.tsx','components/ccb/authenticated-campaigns.tsx','components/ccb/workspace-pages.tsx','components/ccb/use-social-refresh.ts','components/ccb/instagram-workspace.tsx','components/trust-access/admin-notices.tsx','lib/instagram/provider.ts','lib/instagram/transport.ts','lib/instagram/worker.ts','docs/ccb-engineering/P15-P16-CLOSURE.md')
for(const root of ['scripts','tests','database/increments']){
 for(const f of await readdir(root))if(/^(p1[56]-|20261213004[567]00_)/.test(f))additional.push(join(root,f))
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
 Object.assign(scope,(await db.query(`select
 (select count(*)::int from ccb_private.admin_permission_grants where permission_key like 'events.%' and revoked_at is null) operators,
 (select count(*)::int from ccb_private.admin_permission_grants where permission_key like 'events.%' and revoked_at is not null) revokedEvents,
 (select count(*)::int from auth.users where email like 'ccb-events-%@example.com' and banned_until>now()) disabledEvents,
 (select count(*)::int from ccb_private.domain_events) events,
 (select count(*)::int from ccb_private.event_outbox where state='pending') pending,
 (select count(*)::int from ccb_private.event_consumer_receipts) receipts,
 (select count(*)::int from ccb_private.notifications) notices,
 (select count(*)::int from ccb_private.notifications where safe_parameters<>'{}') parameters,
 (select count(*)::int from ccb_private.background_jobs where state in ('failed','terminal-failure')) failed,
 (select count(*)::int from pg_stat_activity where application_name like 'ccb-%') connections`)).rows[0])
 console.log(scope)
 assert.equal(scope.operators+scope.parameters+scope.failed,0)
 assert.ok(scope.revokedevents>=2&&scope.disabledevents>=1)
 assert.equal(scope.grants+scope.settlements+scope.vendors+scope.splits+scope.intents+scope.collections+scope.refunds+scope.postings+scope.subscriptions,0)
 assert.equal(scope.free,10);assert.equal(scope.offers,6);assert.equal(scope.unpaid.filter(n=>n===52500).length,2)
 const tables=(await db.query(`select relname,relrowsecurity,pg_total_relation_size(oid)::int bytes,has_table_privilege('ccb_workspace_runtime',oid,'insert,update,delete') writer
 from pg_class where relnamespace='ccb_private'::regnamespace and relkind='r' and relname ~ '^(event_|notification|domain_events|background_jobs|reminders|job_)' order by relname`)).rows
 const objects=tables.map(t=>t.relname)
 const constraints=(await db.query(`select count(*) filter(where contype='f')::int foreign_keys,
 count(*) filter(where contype in ('u','p'))::int unique_or_primary,
 count(*) filter(where not convalidated)::int unvalidated
 from pg_constraint k join pg_class t on t.oid=k.conrelid where t.relnamespace='ccb_private'::regnamespace and t.relname=any($1)`,[objects])).rows[0]
 const worker=(await db.query(`select
 (select array_agg(proname::text order by proname) from pg_proc where pronamespace='ccb_private'::regnamespace and has_function_privilege('ccb_p15_worker',oid,'EXECUTE')) executable,
 (select count(*)::int from pg_class t join pg_namespace n on n.oid=t.relnamespace
 where n.nspname in ('auth','ccb_private','ccb_core','ccb_api') and relkind in ('r','v','p','m') and has_table_privilege('ccb_p15_worker',t.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) direct`)).rows[0]
 console.log('Relational integrity',constraints,'Worker direct grants',worker.direct,'function count',worker.executable?.length)
 assert.ok(constraints.foreign_keys>0&&constraints.unique_or_primary>0&&constraints.unvalidated===0)
 assert.equal(worker.direct,0)
 assert.deepEqual(worker.executable,['p15_worker'])

 const leaks=await db.query(`select proname from pg_proc where pronamespace='ccb_private'::regnamespace and proname ~ '^p1[56]_' and
   (has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute') or has_function_privilege('service_role',oid,'execute'))`)
 assert.equal(leaks.rowCount,0)
 const scans=[]
 for(const query of [
 'select id from ccb_private.notifications where scope_id=$1 and expires_at>now() order by sort_sequence desc limit 10',
 'select id from ccb_private.event_outbox where event_id=$1',
 'select id from ccb_private.background_jobs where work_ref=$1 and state in (\'pending\',\'scheduled\')',
 'select id from ccb_private.reminders where source_ref=$1',
 'select id from ccb_private.event_consumer_receipts where event_id=$1'
 ]){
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
  const own=await one(db,'select ccb_private.p15_inbox($1,\'\',false,0) result',p.id)
  assert.ok(own.rows.length<=10&&own.total>=own.rows.length);assert.ok(own.rows.every(r=>Object.keys(r).every(k=>['seq','kind','id','count','created','read'].includes(k))))
  await assert.rejects(db.query('select ccb_private.p15_inbox($1,\'\',false,0)',[inventory[(i+1)%10].id]),{code:'42501'})
  await db.query('rollback')
  assert.ok(!await one(db,"select current_setting('request.jwt.claim.sub',true) result"))
  results.push({kind:p.kind,own:true,peer:false,clean:true})
 }
 assert.ok(tables.every(t=>t.relrowsecurity&&!t.writer))
 await writeFile(dir+'/audit.json',JSON.stringify({scanned,scope,tables,constraints,worker,scans,results},null,2)+'\n')
 console.log('Read roles verified',results.length,'RLS',tables.length,'Plans',scans.length)
}catch(e){console.error('Audit stopped',e.code,e.routine,e.stack?.match(/p15-audit.mjs:\d+/g));process.exitCode=1}finally{await db?.end()}
import {subject,one} from './p12-internal.mjs'



