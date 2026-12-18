import assert from 'node:assert/strict'
import {randomUUID,randomBytes} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {createClient} from '@supabase/supabase-js'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {adminKey,publicAuthConfig} from '../lib/foundation/config.ts'
const dir='docs/ccb-engineering/P02-identity-provisioning'
const {inventory}=JSON.parse(await readFile(dir+'/security.json','utf8'))
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
const {url,key}=publicAuthConfig(process.env)
assert.equal(url,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const options={auth:{persistSession:false,autoRefreshToken:false}}
const admin=createClient(url,adminKey(process.env),options).auth.admin
const db=new pg.Client(postgresOptions('verification'))
const checks=[];let subject,phase='deployment state'
const claim=id=>db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[id,JSON.stringify({sub:id,role:'authenticated',user_metadata:{role:'admin'}})])
const eligible=async id=>(await db.query('select ccb_private.can_enter_workspace($1) ok',[id])).rows[0].ok
try{
 await db.connect()
 assert.equal((await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or instagram_publishing_enabled or advertising_enabled)")).rowCount,1)
 const email='ccb-p02-'+randomUUID()+'@policy-test.invalid',password=randomBytes(32).toString('base64url')
 const created=await admin.createUser({email,password,email_confirm:false})
 assert.ok(created.data.user);subject=created.data.user.id
 assert.ok((await createClient(url,key,options).auth.signInWithPassword({email,password})).error)
 // Isolated synthetic provider fixture. No email, external DNS verification or persistent domain proof.
 assert.ok(!(await admin.updateUserById(subject,{email_confirm:true})).error)
 await db.query('begin')
 await claim(subject)
 assert.equal((await db.query('select ccb_private.current_account_id() id')).rows[0].id,null)
 const account=(await db.query('insert into ccb_core.app_accounts(auth_user_id) values($1) returning id',[subject])).rows[0].id
 const org=inventory[4].id,other=inventory[5].id
 await db.query("insert into ccb_core.organization_memberships(organization_id,account_id,role) values($1,$2,'member')",[org,account])
 assert.equal(await eligible(org),false)
 const domain=(await db.query("insert into ccb_private.organization_domain_evidence(organization_id,normalized_ascii_domain,method,provider_reference,checked_at,policy_version) values($1,'policy-test.invalid','rollback fixture','controlled test',now(),'E01') returning id",[org])).rows[0].id
 assert.ok(await eligible(org));assert.equal(await eligible(other),false)
 await db.query('update ccb_private.organization_domain_evidence set revoked_at=now() where id=$1',[domain])
 assert.equal(await eligible(org),false);checks.push('unconfirmed login denied, unbound identity denied, current domain proof restricted to exact organization and membership, revocation effective')
 const fields={email,name:'Test',business:'Test',phone:'1234567890',industry:'Other',country:'India',state:'Delhi',city:'Delhi',link:'',description:'test',reason:'rollback verification',consent:true}
 const req=(await db.query('select ccb_private.p02_request_access($1,$2,$3) id',[org,fields,randomUUID()])).rows[0].id
 const reviewer=(await db.query("insert into ccb_private.admin_principals(account_id,status) values($1,'active') returning id",[inventory[5].account])).rows[0].id
 await db.query("insert into ccb_private.admin_permission_grants(admin_id,permission_key) values($1,'access.review')",[reviewer])
 await claim(manifest.accounts[5].id)
 await db.query("select ccb_private.p02_review_access($1,1,'approved','Approved for this organization','',$2)",[req,randomUUID()])
 await claim(subject);assert.ok(await eligible(org));assert.equal(await eligible(other),false)
 await claim(manifest.accounts[5].id)
 await db.query("select ccb_private.p02_review_access($1,2,'revoked','Eligibility withdrawn','',$2)",[req,randomUUID()])
 await claim(subject);assert.equal(await eligible(org),false)
 checks.push('individual approval, scoped grant and revocation under controlled reviewer')
 await claim(manifest.accounts[4].id);assert.ok(await eligible(org))
 await db.query("update ccb_private.internal_test_grants set granted_at=now()-interval '31 days',expires_at=now()-interval '1 day' where participant_id=$1 and permission_key='workspace.eligibility'",[org])
 assert.equal(await eligible(org),false)
 await db.query("update ccb_core.organization_memberships set status='revoked',revoked_at=now() where account_id=$1 and organization_id=$2",[inventory[4].account,org])
 assert.equal((await db.query('select ccb_private.is_current_member($1) ok',[org])).rows[0].ok,false)
 await db.query('rollback');checks.push('expired eligibility and revoked membership rejected')
 for(const table of ['finance_journal_entries','subscriptions','campaigns','collaborations'])assert.equal((await db.query('select 1 from ccb_private.'+table+' limit 1')).rowCount,0)
 const permissions=(await db.query("select has_function_privilege('authenticated','ccb_api.save_professional_profile(uuid,text,text,text,bigint)','execute') legacy,has_function_privilege('ccb_p01_reader','ccb_private.edit_owned_profile(uuid,bigint,text,text,text,text,text)','execute') writer")).rows[0]
 assert.deepEqual(permissions,{legacy:false,writer:false})
 checks.push('empty commercial histories, legacy and reader profile writes denied')
} catch(e){console.error('P02 policy check stopped',phase,e.code??'assertion');process.exitCode=1}
finally {
 await db.query('rollback').catch(()=>{});await db.end()
 if(subject && (await admin.deleteUser(subject)).error){console.error('Temporary Auth cleanup failed');process.exitCode=1}
 if(!process.exitCode){await writeFile(dir+'/policy-check.json',JSON.stringify({checks,fixtureRemoved:true},null,2));console.log(checks)}
}
