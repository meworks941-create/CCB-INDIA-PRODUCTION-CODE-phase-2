import {manifest,inventory,session,workspaceHref} from './f01-session.mjs'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {internal} from './p09-internal.mjs'
import {subject} from './p12-internal.mjs'
const db=await internal()
try{
 const {rows:[pair]}=await db.query(`select t.relationship_id as r,t.id,x.participant_id as p,x.preference_revision as rev
 from ccb_private.conversations t join ccb_private.participant_relationships r on t.relationship_id=r.id
 join ccb_private.conversation_read_positions x on x.conversation_id=t.id
 join ccb_core.app_accounts a on a.id=x.account_id
 where r.state='accepted' and t.last_sequence>0 and x.through_sequence=t.last_sequence and x.participant_id=any($1) and a.auth_user_id=any($2) and not x.muted and not x.disclose_reads
 order by t.id,x.participant_id limit 1`,[inventory.map(x=>x.id),manifest.accounts.map(x=>x.id)])
 assert.ok(pair)
 const i=inventory.findIndex(x=>x.id===pair.p)
 const {default:pg}=await import('pg')
 const {postgresOptions}=await import('../lib/foundation/postgres.ts')
 const reader=new pg.Client(postgresOptions('workspace'))
 await reader.connect()
 try{
 await reader.query('begin read only; set local role ccb_workspace_runtime')
 await subject(reader,i)
 for(const [q,ref] of [['p04_recipient($1,$2)',pair.r],["p04_inbox($1,'',false,null,null,$2)",pair.id],['f01_thread($1,$2)',pair.id]]){
  const query=await reader.query('select * from ccb_private.'+q,[pair.p,ref])
  console.log(i,q,query.rowCount,query.rows[0]?.conversation_id===pair.id)
 }
 }finally{await reader.end()}
 const url=workspaceHref(pair.p,'Messages')+'&relationship='+pair.r
 const verify=async muted=>session(manifest.accounts[i],async({go,check,click,js,has,field,noOverflow,width})=>{
  await check('!!document.querySelector(".app-shell")')
  const prefs='document.querySelector("[role=log] details input[type=checkbox]")'
  async function visit(expected){
   await go(url)
   await check(has('Search by participant'))
   await delay(3200)
   console.log('Thread state',await js('[location.search.includes("relationship"),!!document.querySelector("[role=log]"),document.querySelectorAll("button[aria-current=false]").length]'))
   await check('!!'+prefs)
   await click('summary','Conversation preferences')
   await check(prefs+'.checked==='+expected+'&&!document.querySelectorAll("[role=log] details input[type=checkbox]")[1].checked')
  }
  await visit(muted)
  await check(has('Copy message'))
  await field('[role=log] input[type=search]','f01-unmatched-query')
  await check(has('Latest messages')+'&&!'+has('Copy message'))
  await click('button','Latest messages')
  await check(has('Copy message'))
  if(process.argv.includes('--after-restart')){
   assert.ok(Number(pair.rev)>=2)
   await check('!'+prefs+'.checked')
   console.log('Restored preference persisted across restart',i)
   return
  }
  await js(prefs+'.click()')
  await check(has('Conversation preferences saved.'))
  await check(prefs+'.checked==='+!muted)
  await visit(!muted)
  await width(375);await noOverflow();await width(1440)
  await js('document.querySelector(".account-menu summary").click()')
  await click('.logout-option','Sign out')
  await check('!!document.querySelector("[name=email]")')
 },inventory[i].kind)
 try{await verify(false);if(!process.argv.includes('--after-restart')){await verify(true);console.log('Authenticated mute, reload, sign out, fresh session, restore and message search passed',i)}}
 finally{
  await db.query('begin')
  await subject(db,i)
  const state=(await db.query('select ccb_private.f01_thread($1,$2) s',[pair.p,pair.id])).rows[0].s
  if(!process.argv.includes('--after-restart')&&state.muted&&!state.share&&state.revision===Number(pair.rev)+1)await db.query('select ccb_private.f01_thread_set($1,$2,$3,false,false)',[pair.p,pair.id,state.revision])
  await db.query('commit')
  console.log('Restore checked')
 }
}finally{await db.end()}

