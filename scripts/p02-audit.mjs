import pg from 'pg'
import assert from 'node:assert/strict'
import {readFile,writeFile,readdir} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {withWorkspaceReader,workspaceContext,workspacePool} from '../lib/foundation/reader.ts'
import {randomUUID} from 'node:crypto'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
const owner=new pg.Client(postgresOptions('verification')), writer=new pg.Client(postgresOptions('profile')), reader=workspacePool()
const inventory=[],times={},checks=[]
const timed=async(key,fn)=>{const t=performance.now(),r=await fn();(times[key]??=[]).push(performance.now()-t);return r}
const claims=(db,id)=>db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[id,JSON.stringify({sub:id,role:'authenticated'})])
const file='docs/ccb-engineering/P02-identity-provisioning/security.json'
let phase='initialization'
try {
 await owner.connect();await writer.connect()
 for(const acct of manifest.accounts){
   phase='independent account'
   const result=await withWorkspaceReader(reader,acct.id,async db=>{
     const ctx=await timed('workspaceContext',()=>workspaceContext(db))
     assert.equal(ctx.choices.length,1);assert.equal(ctx.current.kind,acct.kind);assert.ok(ctx.access.internal_test_access&&!ctx.access.simulated_paid_coverage)
     const id=ctx.current.participant_id
     const profile=(await timed('profileRead',()=>db.query('select display_name,revision from ccb_private.professional_profiles where participant_id=$1',[id]))).rows[0]
     assert.ok(profile)
     for(const [key,sql] of [['membership','select ccb_private.is_current_member($1) ok'],['eligibility','select ccb_private.can_enter_workspace($1) ok']])assert.ok((await timed(key,()=>db.query(sql,[id]))).rows[0].ok)
     return {id,account:ctx.accountId,profile:profile.display_name}
   })
   const grants=(await owner.query("select permission_key,expires_at from ccb_private.internal_test_grants where account_id=$1 and participant_id=$2 and environment_key='internal_test' and issued_by='ccb-demo-bootstrap' and revoked_at is null and expires_at>now() order by 1",[result.account,result.id])).rows
   assert.deepEqual(grants.map(g=>g.permission_key),['features.internal_test','workspace.eligibility'])
   assert.equal((await owner.query('select 1 from ccb_private.admin_principals where account_id=$1',[result.account])).rowCount,0)
   assert.equal((await owner.query('select 1 from ccb_private.notification_scopes where account_id=$1 and participant_id=$2 and retired_at is null',[result.account,result.id])).rowCount,1)
   inventory.push({email:acct.email,kind:acct.kind,...result,expiresAt:grants[0].expires_at})
 }
 assert.equal(new Set(inventory.map(r=>r.id)).size,10)
 checks.push('10 independent canonical owners, scopes, grant pairs and unpaid eligible workspaces')
 phase='restricted profile writes'
 for(const [i,j] of [[0,1],[4,5],[7,8],[4,7],[7,4]]){
   await writer.query('begin');await claims(writer,manifest.accounts[i].id)
   await assert.rejects(writer.query("select ccb_private.edit_owned_profile($1,1,'forbidden','','','','')",[inventory[j].id]),{code:'42501'})
   await writer.query('rollback')
 }
 for(const [i,entry] of inventory.entries()){
   await writer.query('begin');await claims(writer,manifest.accounts[i].id)
   const rev=(await owner.query('select revision from ccb_private.professional_profiles where participant_id=$1',[entry.id])).rows[0].revision
   const args=[entry.id,rev,'P02 rollback check','','','','']
   const sql='select ccb_private.edit_owned_profile($1,$2,$3,$4,$5,$6,$7)'
   await timed('profileUpdate',()=>writer.query(sql,args))
   await assert.rejects(writer.query(sql,args),{code:'P0001'})
   await writer.query('rollback')
   assert.equal((await writer.query("select nullif(current_setting('request.jwt.claim.sub',true),'') as sub")).rows[0].sub,null)
 }
 checks.push('cross-owner and cross-role writes denied, stale version rejected and session context cleared')
 phase='Brand access history'
 await owner.query('begin');await claims(owner,manifest.accounts[4].id)
 const form={name:'P02',business:'Test',email:manifest.accounts[4].email,phone:'1234567890',industry:'Technology',country:'India',state:'Delhi',city:'Delhi',link:'',description:'Rollback test',reason:'Verification',consent:true}
 const req=(await owner.query('select ccb_private.p02_request_access($1,$2,$3) id',[inventory[4].id,form,randomUUID()])).rows[0].id
 assert.ok((await owner.query('select request_id from ccb_private.p02_access_list(false)')).rows.some(r=>r.request_id===req))
 await claims(owner,manifest.accounts[5].id)
 assert.ok(!(await owner.query('select request_id from ccb_private.p02_access_list(false)')).rows.some(r=>r.request_id===req))
 await owner.query('savepoint forbidden')
 await assert.rejects(owner.query('select * from ccb_private.p02_access_list(true)'),{code:'42501'})
 await owner.query('rollback to forbidden')
 // Exercise reviewer decisions under a temporary scoped principal. Roll back the grant and all case records.
 const admin=(await owner.query("insert into ccb_private.admin_principals(account_id,status) values($1,'active') returning id",[inventory[5].account])).rows[0].id
 await owner.query("insert into ccb_private.admin_permission_grants(admin_id,permission_key) values($1,'access.review')",[admin])
 await owner.query('savepoint evidence')
 await assert.rejects(owner.query("select ccb_private.p02_review_access($1,1,'approved','test','',$2)",[req,randomUUID()]),{code:'42501'})
 await owner.query('rollback to evidence')
 await owner.query("select ccb_private.p02_review_access($1,1,'rejected','Evidence required','private reviewer note',$2)",[req,randomUUID()])
 await claims(owner,manifest.accounts[4].id)
 const row=(await owner.query('select * from ccb_private.p02_access_list(false) where request_id=$1',[req])).rows[0]
 assert.equal(row.status,'rejected');assert.equal(row.explanation,'Evidence required');assert.ok(!JSON.stringify(row).includes('private reviewer note'))
 await owner.query('rollback')
 checks.push('current Brand membership, private case history, reviewer scope, synthetic mailbox denial and revisioned rejection')
 phase='artifact scan'
 const secrets=[...manifest.accounts.map(a=>a.password),...['SUPABASE_SECRET_KEY','DATABASE_URL','CCB_PROFILE_DATABASE_URL','CCB_WORKSPACE_DATABASE_URL','INSTAGRAM_APP_SECRET',...['01','02','03','04'].map(n=>'INSTAGRAM_TEST_'+n+'_ACCESS_TOKEN')].map(k=>process.env[k]).filter(Boolean)]
 let scanned=0
 for(const dir of ['.next/static','docs/ccb-engineering/P02-identity-provisioning']){
  for(const f of await readdir(dir,{recursive:true,withFileTypes:true})){if(!f.isFile())continue;const bytes=await readFile(join(f.parentPath,f.name));assert.ok(!secrets.some(v=>bytes.includes(v)));scanned++}
 }
 const latency=Object.fromEntries(Object.entries(times).map(([k,v])=>{v.sort((a,b)=>a-b);return [k,{n:v.length,medianMs:v[Math.ceil(v.length*.5)-1],p95Ms:v[Math.ceil(v.length*.95)-1]}]}))
 await writeFile(file,JSON.stringify({checks,inventory,latency,scanned},null,2))
 console.log(JSON.stringify({checks,latency,scanned}))
}catch(e){console.error(phase,e.code??'assertion failed');process.exitCode=1}finally{await owner.end();await writer.end();await reader.end()}
