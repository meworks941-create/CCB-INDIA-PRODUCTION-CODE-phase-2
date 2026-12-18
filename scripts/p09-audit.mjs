import assert from 'node:assert/strict'
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {internal} from './p09-internal.mjs'
const dir='docs/ccb-engineering/P09-instagram-sync'
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const protectedRuntime=JSON.parse(await readFile('.ccb-private/instagram-runtime.json','utf8'))
const secrets=[protectedRuntime.password,protectedRuntime.key,...manifest.accounts.map(a=>a.password),...Object.entries(process.env).filter(([k,v])=>/SECRET|PASSWORD|DATABASE_URL|ACCESS_TOKEN|SERVICE_ROLE/.test(k)&&v.length>7).map(([,v])=>v)]
let scanned=0
for(const root of ['.next/static',dir,'docs/ccb-engineering/P10-creator-intelligence','docs/ccb-engineering/P11-commercial-intelligence','lib/instagram','app/instagram']){
 for(const path of await readdir(root,{recursive:true,withFileTypes:true})){
  if(!path.isFile())continue
  const buffer=await readFile(join(path.parentPath,path.name))
  if(secrets.some(secret=>buffer.includes(secret)))throw Error('Secret isolation failed')
  scanned++
 }
}
console.log('Static and screenshot byte scan',scanned)
const additional=['lib/market-finder/contracts.ts','components/ccb/authenticated-negotiations.tsx','.env.example','components/ccb/creator-dashboard.tsx','lib/foundation/instagram.server.ts','lib/campaigns/opportunity-view.ts','lib/growth-planner/constraints.ts','docs/ccb-engineering/P09-P11-ACCEPTANCE.md','docs/ccb-engineering/P02-identity-provisioning/workspace-coverage.csv','components/ccb/authenticated-workspace-pages.tsx','docs/ccb-engineering/P09-P11-VERIFICATION.md','docs/ccb-engineering/MASTER-PROGRESS.md','docs/ccb-engineering/PRODUCTION-INTEGRATION-ROADMAP.md',
 'app/commercial/actions.ts','app/social/portfolio-actions.ts',...['authorized-connections','instagram-commercial','instagram-workspace','private-insights','publishing-intelligence'].map(f=>'components/ccb/'+f+'.tsx')]
for(const root of ['scripts','tests','database/increments']){
 for(const f of await readdir(root))if(/^(p09-|2026121300(38|39|40|41|42)00_)/.test(f))additional.push(join(root,f))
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
 const scope=(await db.query(`select (select count(*)::int from ccb_private.instagram_accounts) accounts,
  (select count(*)::int from ccb_private.instagram_connections where revoked_at is null) active,
  (select count(*)::int from ccb_private.instagram_media) media,
  (select count(*)::int from ccb_private.account_observations) observations,
  (select count(*)::int from ccb_private.metric_definitions) definitions,
  (select count(*)::int from ccb_private.provider_metric_mappings) mappings,
  to_regprocedure('ccb_private.p10_read(uuid)') is not null installed`)).rows[0]
 const tables=(await db.query(`select relname,relrowsecurity,pg_total_relation_size(oid)::int bytes,has_table_privilege('ccb_workspace_runtime',oid,'insert,update,delete') writer
 from pg_class where relnamespace='ccb_private'::regnamespace and relname in ('account_observations','media_metric_values','media_observation_sets','instagram_credential_refs','instagram_oauth_attempts','instagram_accounts','instagram_connections','analytics_feature_cache','audience_datasets')`)).rows
 assert.equal(tables.length,9)
 const objects=tables.map(t=>t.relname)
 const constraints=(await db.query(`select count(*) filter(where contype='f')::int foreign_keys,
 count(*) filter(where contype in ('u','p'))::int unique_or_primary,
 count(*) filter(where not convalidated)::int unvalidated
 from pg_constraint k join pg_class t on t.oid=k.conrelid where t.relnamespace='ccb_private'::regnamespace and t.relname=any($1)`,[objects])).rows[0]
 const worker=(await db.query(`select
 (select array_agg(proname::text order by proname) from pg_proc where pronamespace='ccb_private'::regnamespace and has_function_privilege('ccb_p09_worker',oid,'EXECUTE')) executable,
 (select count(*)::int from pg_class t join pg_namespace n on n.oid=t.relnamespace
 where n.nspname in ('auth','ccb_private','ccb_core','ccb_api') and relkind in ('r','v','p','m') and has_table_privilege('ccb_p09_worker',t.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) direct`)).rows[0]
 console.log('Relational integrity',constraints,'Worker direct grants',worker.direct,'function count',worker.executable?.length)
 assert.ok(constraints.foreign_keys>0&&constraints.unique_or_primary>0&&constraints.unvalidated===0)
 assert.equal(worker.direct,0)
 assert.deepEqual(worker.executable,['p09_bind','p09_claim','p09_commit','p09_slot'])
 const query=await db.query("explain (analyze,buffers,format json) select count_value from ccb_private.account_observations where account_id=$1 and collected_at>now()-interval '60 days' order by collected_at desc limit 512",[inventory[0].id])
 const plan=query.rows[0]['QUERY PLAN'][0]
 const scans=[]
 function walk(node){scans.push([node['Node Type'],node['Index Name']??null,node['Actual Rows']]);for(const child of node.Plans??[])walk(child)}
 walk(plan.Plan)
 const results=[]
 await db.query('rollback')
 await db.end()
 db=new pg.Client(postgresOptions('workspace'))
 await db.connect()
 await db.query('begin isolation level repeatable read read only')
 await db.query('set local role ccb_workspace_runtime')
 for(const [i,p] of inventory.entries()){
  await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[manifest.accounts[i].id,JSON.stringify({sub:manifest.accounts[i].id,role:'authenticated'})])
  const rows=await db.query('select participant_id from ccb_api.list_my_workspaces() where eligible')
  assert.ok(rows.rows.some(r=>r.participant_id===p.id))
  assert.ok(!rows.rows.some(r=>r.participant_id===inventory[(i+1)%inventory.length].id))
  const credentialRead=(await db.query("select has_table_privilege(current_user,'ccb_private.instagram_credential_refs','select') allowed")).rows[0].allowed
  assert.equal(credentialRead,false)
  if(scope.installed){
   if(p.kind==='creator')await db.query('select ccb_private.p10_read($1) is not null',[p.id])
   else {
    const r=await db.query('select followers from ccb_private.p11_features($1,null)',[p.id])
    if(p.kind==='agent')assert.ok(r.rows.every(x=>x.followers===null))
   }
   await db.query('savepoint denied')
   await assert.rejects(db.query('select ccb_private.p10_read($1)',[inventory[i===0?1:0].id]),{code:'42501'})
   await db.query('rollback to savepoint denied')
  }
  results.push({index:i,kind:p.kind,own:true,other:false,credentialRead})
 }
 await db.query('rollback')
 const report={scanned,scope,worker,constraints,tables,scans,executionMs:plan['Execution Time'],results}
 await writeFile(dir+'/audit.json',JSON.stringify(report,null,2)+'\n')
 console.log(scope,scans,'checked',results.length)
 assert.ok(tables.every(t=>t.relrowsecurity&&!t.writer))
}catch(e){console.error('Read-only audit stopped',e.code??'guard',e.routine??'');process.exitCode=1}finally{await db?.end()}

