import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {workspaceHref} from '../lib/foundation/workspace-navigation.ts'
const base=process.env.CCB_BRAND_DASHBOARD_URL??'http://127.0.0.1:3279'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/)
process.env.CCB_BRAND_DASHBOARD_URL=base
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const {writeFile}=await import('node:fs/promises')
const timing=[]
const folder='P15-notifications-workers'
const directory='docs/ccb-engineering/'+folder
async function session(account,scenario,side='creator'){
 await verifyBrandBrowser(folder,async({js,send,wait,check,width,click,capture,noOverflow})=>{
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await width(1440)
  const go=path=>send('Page.navigate',{url:base+path})
  const field=async(selector,value)=>js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`)
  const has=text=>'document.body?.innerText.toLowerCase().includes('+JSON.stringify(text.toLowerCase())+')'
  await go(side==='creator'?'/login':'/'+side+'-access')
  await wait('!!document.querySelector("[name=email]")')
  await field('[name=email]',account.email);await field('[name=password]',account.password)
  await js('document.querySelector("form").requestSubmit()')
  const snap=async label=>{
   for(const size of [1440,375]){
    await width(size);await noOverflow();await capture(label+'-'+size+'.png')
   }
   await width(1440)
  }
  await scenario({send,go,has,field,js,click,check,snap,wait})
 },{commandTimeoutMs:30000})
}

import {withOperator} from './p15-operator.mjs'
import {main} from './p15-internal.mjs'
import {subject,one} from './p12-internal.mjs'
import {randomUUID} from 'node:crypto'
const seen=new Set()
const begin=process.argv.includes('--before-restart'),resume=process.argv.includes('--resume')
if(process.argv.includes('--operator'))await withOperator(async ([user])=>{
 await session(user,async({check,has,click,snap,field})=>{
  await check(has('Processing status'))
  await check('!!document.querySelector("[data-testid=e11-operations]")')
  await check('!'+has('safe_payload')+'&&!'+has('work_ref'))
  await click('button','Refresh processing status')
  await click('summary','Retention preview')
  await check(has('Dry run only'))
  await snap('operator')
  await field('[data-testid=e11-operations] select','succeeded')
  await check(has('attempts'))
  await snap('operator-history')
 })
 await main(async db=>{
  await subject(db,user.sub)
  const ops=()=>one(db,'select ccb_private.p15_ops() result')
  assert.equal((await ops()).operate,true)
  const item=(await db.query("select id,generation::int gen from ccb_private.background_jobs where state='succeeded' and payload_version='ccb-db-1' and job_type='process-event' limit 1")).rows[0]
  assert.ok(item)
  const act=g=>one(db,"select ccb_private.p15_operate($1,$2,'terminal-failure','replay','temporary-failure',$3) result",item.id,g,randomUUID())
  await db.query("update ccb_private.background_jobs set state='terminal-failure',last_failure_code='transient' where id=$1",[item.id])
  await db.query('savepoint stale')
  await assert.rejects(()=>act(item.gen+1),{code:'P0002'})
  await db.query('rollback to stale')
  await act(item.gen)
  assert.equal((await ops()).audit[0].action,'replay')
  const results=await one(db,"select ccb_private.p15_worker('batch',null,null,8) result")
  assert.ok(results.length&&results.every(v=>v.ok&&!v.effects))
  console.log('Replay audit and fencing passed')
 })
})
else for(const [i,p] of inventory.entries()){
 if(process.argv.includes('--preferences')&&i!==6)continue
 if(begin&&i!==0||i<Number(process.env.CCB_TEST_INDEX??0))continue
 console.log('Participant',i,p.kind)
 await session(manifest.accounts[i],async({send,check,go,field,snap,has,click,js,wait})=>{
  await check('!!document.querySelector(".app-shell")')
  const page=workspaceHref(p.id,'Notifications'),root='[data-testid=e11-inbox]'
  const ready='!!document.querySelector("[data-testid=e11-inbox][data-loaded=true]")'
  const first='document.querySelector("[data-testid=e11-inbox] li")?.dataset.unread'
  const load=async()=>{await go(page);await check(ready)}
  await load()
  await check('!!document.querySelector(".c16-notification-trigger")')
  if(begin){
   await check(first+'==="true"')
   await click(root+' li button','Mark read')
   await check(first+'==="false"')
   await js('document.querySelector(".logout-option").click()')
   await check('!document.querySelector(".app-shell")')
   return
  }
  if(i===0&&resume){
   await check(first+'==="false"')
   await click(root+' li button','Mark unread')
   await check(first+'==="true"')
  }
  await js('document.querySelector(".c16-notification-trigger").click()')
  await check(has('Recent notifications'))
  await click('details button','View all notifications')
  await check(ready)
  await click(root+' button','Unread only')
  await check(ready+'&&!!document.querySelector("[data-testid=e11-inbox] button:nth-child(2)[aria-pressed=true]")')
  await field(root+' select','security')
  await check(ready+'&& !document.querySelector("[data-testid=e11-inbox] li small")?.innerText.includes("network")')
  await field(root+' select','')
  await click(root+' button','All notifications')
  await check(ready)
  await click(root+' summary','Notification preferences')
  await check('document.querySelectorAll("[data-testid=e11-inbox] input").length===3')
  if(process.argv.includes('--preferences')){
   const box='document.querySelector("[data-testid=e11-inbox] input")'
   const initial=await js(box+'.checked')
   const toggle=async value=>{
    await js(box+'.click()')
    await check(box+'.checked==='+value+'&&!'+box+'.disabled')
    await go(workspaceHref(p.id,'Overview'))
    await wait('!!document.querySelector(".app-shell")&&!document.querySelector("[data-testid=e11-inbox]")')
    await load()
    await check(box+'.checked==='+value)
   }
   try{await toggle(!initial)}
   finally{
    if(await js(box+'?.checked!=='+initial)){
     await js('document.querySelector("[data-testid=e11-inbox] details").open=true')
     await toggle(initial)
    }
   }
   return
  }
  if(!seen.has(p.kind)){
   await snap(p.kind+'-inbox')
   if(await js(first+'==="true"')){
    await click(root+' li button','Open')
    await check('!!document.querySelector(".app-shell")&&!document.querySelector("[data-testid=e11-inbox]")')
    await load()
    await check(first+'==="false"')
    await click(root+' li button','Mark unread')
    await check(first+'==="true"')
   }
   seen.add(p.kind)
  }
 },p.kind)
}

