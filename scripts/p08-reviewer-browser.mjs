import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {randomBytes,randomUUID} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import pg from 'pg'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {workspaceHref} from '../lib/foundation/workspace-navigation.ts'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {publicAuthConfig,adminKey} from '../lib/foundation/config.ts'

const base=process.env.CCB_BRAND_DASHBOARD_URL??'http://127.0.0.1:3275'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/)
process.env.CCB_BRAND_DASHBOARD_URL=base
const {url}=publicAuthConfig(process.env)
assert.equal(url,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,url)
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const admin=createClient(url,adminKey(process.env),{auth:{persistSession:false,autoRefreshToken:false}}).auth.admin
const db=new pg.Client(postgresOptions('verification'))
const marker='Internal P08 browser verification only. No actual misconduct.'
const reviewer={email:'ccb-review-'+randomUUID()+'@example.com',password:randomBytes(34).toString('base64url')}
let subject,principal,phase='guard',reference,revoked=false
async function revoke(){
 if(!principal||revoked)return
 await db.query('begin')
 try{
  await db.query("update ccb_private.admin_permission_grants set revoked_at=clock_timestamp() where admin_id=$1 and permission_key='moderation.review' and revoked_at is null",[principal])
  await db.query("update ccb_private.admin_principals set status='revoked',revoked_at=clock_timestamp(),authz_revision=authz_revision+1 where id=$1 and status='active'",[principal])
  await db.query('commit')
  revoked=true
 }catch(error){await db.query('rollback');throw error}
}
async function session(account,scenario){
 await verifyBrandBrowser('P08-reviews-moderation',async({js,send,wait,check,width,click,capture,noOverflow})=>{
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await width(1440)
  const go=path=>send('Page.navigate',{url:base+path})
  const field=async(selector,value)=>js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`)
  const has=text=>'document.body?.innerText.toLowerCase().includes('+JSON.stringify(text.toLowerCase())+')'
  await go('/login')
  await wait('!!document.querySelector("[name=email]")')
  await field('[name=email]',account.email);await field('[name=password]',account.password)
  await js('document.querySelector("form").requestSubmit()')
  const snap=async label=>{
   for(const size of [1440,375]){
    await width(size);await noOverflow();await capture(label+'-'+size+'.png')
   }
   await width(1440)
  }
  await scenario({go,has,field,js,click,check,snap,wait})
 },{commandTimeoutMs:30000})
}
try{
 await db.connect()
 assert.equal((await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or advertising_enabled or instagram_publishing_enabled)")).rowCount,1)
 const lookup=async()=> (await db.query("select public_reference,status from ccb_private.moderation_cases where reporter_participant_id=$1 and reported_participant_id=$2 and explanation=$3 and target_kind='collaboration'",[inventory[0].id,inventory[4].id,marker])).rows
 const existing=await lookup()
 assert.ok(existing.length<=1)
 if(existing.length===0){
  phase='report via Creator 01'
  await session(manifest.accounts[0],async({check,go,has,click,field,snap})=>{
   await check('!!document.querySelector(".app-shell")')
   await go(workspaceHref(inventory[0].id,'Content Approvals'))
   await check(has('Report collaboration conduct'))
   await check(has('Internal P05–P08 lifecycle · brand 01'))
   await click('button','Report collaboration conduct')
   await check('!!document.querySelector("dialog[open] select")')
   await field('dialog select','misconduct');await field('dialog textarea',marker)
   await click('dialog button','Submit report')
   await check(has('Report received.'))
   await snap('creator-report')
  })
 }
 const [report]=await lookup()
 assert.ok(report)
 reference=report.public_reference
 if(report.status==='submitted'){
  phase='temporary internal reviewer'
  const created=await admin.createUser({...reviewer,email_confirm:true})
  assert.ok(created.data.user)
  subject=created.data.user.id
  await db.query('begin')
  const {rows:[account]}=await db.query('insert into ccb_core.app_accounts(auth_user_id) values($1) returning id',[subject])
  const {rows:[principalRow]}=await db.query("insert into ccb_private.admin_principals(account_id,status) values($1,'active') returning id",[account.id])
  principal=principalRow.id
  await db.query("insert into ccb_private.admin_permission_grants(admin_id,permission_key,expires_at) values($1,'moderation.review',now()+interval '10 minutes')",[principal])
  await db.query('commit')
  phase='sign-in and assignment'
  await session(reviewer,async({go,check,js,has,field,snap,click})=>{
   await check(has('Moderation queue'))
   await check(has(reference))
   await js(`[...document.querySelectorAll('article')].find(x=>x.innerText.includes(${JSON.stringify(reference)})).querySelector('button').click()`)
   await check('!!document.querySelector("[data-action=start]")')
   await js('document.querySelector("[data-action=start]").click()')
   await check('!!document.querySelector("[data-action=resolve]")')
   phase='review evidence'
   await click('button','Inspect case evidence')
   await check(has(marker))
   await check(has('Evidence access history'))
   await snap('assigned-reviewer')
   phase='resolve'
   await field('textarea','Internal browser test completed. No enforcement.')
   await js('document.querySelector("[data-action=resolve]").click()')
   await check(has('Resolved'))
   await check('!!document.querySelector("[data-action=reopen]")')
   phase='revoke'
   await revoke()
   await go('/demo-admin/moderation')
   await check(has('404'))
   await check('!'+has('Moderation queue'))
  })
 }
 phase='resolution audit'
 const verified=await db.query("select 1 from ccb_private.moderation_cases c join ccb_private.moderation_evidence_access_audit e on e.case_id=c.id join ccb_private.admin_principals p on p.id=e.admin_id where c.public_reference=$1 and c.status='resolved' and p.status='revoked' and not exists(select 1 from ccb_private.admin_permission_grants g where g.admin_id=p.id and g.revoked_at is null)",[reference])
 assert.ok(verified.rowCount>0)
 await writeFile('docs/ccb-engineering/P08-reviews-moderation/browser.json',JSON.stringify({resolved:true,evidenceReads:verified.rowCount,reviewerRevoked:true},null,2)+'\n')
 console.log('Confirmed assigned review, audited evidence, resolution and reviewer revocation')
}catch(error){
 await db.query('rollback').catch(()=>{})
 console.error('Reviewer verification stopped',phase,error.code??'browser',error.constraint??'')
 process.exitCode=1
}finally{
 try{await revoke()}finally{
  if(subject){
   const result=await admin.updateUserById(subject,{ban_duration:'876000h',password:randomBytes(34).toString('base64url')})
   if(result.error){console.error('Temporary Auth disablement needs verification');process.exitCode=1}
   else console.log('Temporary Auth login disabled')
  }
  await db.end()
 }
}
