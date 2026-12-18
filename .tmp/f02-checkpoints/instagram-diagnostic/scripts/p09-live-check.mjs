import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {internal} from './p09-internal.mjs'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
const i=0
const account=manifest.accounts[i]
const p=inventory[0]
const db=await internal()
try{
 await session(account,async({go,check,click,has})=>{
  await check('!!document.querySelector(".app-shell")')
  await go(workspaceHref(p.id,'Overview'))
  await check(has('Sync Instagram Data'))
  const start=Date.now()
  await click('main button','Sync Instagram Data')
  await check(has('expired')+'||'+has('could not verify'))
  console.log('Creator sync action returned sanitized credential failure',Date.now()-start,'ms')
 })
 const row=(await db.query(`select count(*)::int n from ccb_private.background_jobs where job_type='p09-sync' and work_ref in (select id from ccb_private.instagram_accounts) and state in ('pending','claimed','running','retry-scheduled')`)).rows[0]
 console.log('Active Instagram sync jobs',row.n)
}finally{await db.end()}
