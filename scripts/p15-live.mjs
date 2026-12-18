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


import {subject,one,owner} from './p12-internal.mjs'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import pg from 'pg'
import {setTimeout as delay} from 'node:timers/promises'
const db=new pg.Client(postgresOptions('profile'))
const index=2
const times={live:[],fallback:[]}
await db.connect()
try{
 await session(manifest.accounts[index],async({go,send,check,js})=>{
  await check('!!document.querySelector(".app-shell")')
  const root='[data-testid=e11-inbox]'
  const flag='document.querySelector("[data-testid=e11-inbox] li")?.dataset.unread'
  const page=workspaceHref(owner(index),'Notifications')
  await go(page)
  await check('!!document.querySelector("[data-testid=e11-inbox][data-live=true][data-loaded=true]")')
  const reader=new pg.Client(postgresOptions('workspace'))
  await reader.connect()
  let r
  try{
  await reader.query('begin read only; set local role ccb_workspace_runtime')
  await subject(reader,index)
  ;[r]=(await one(reader,"select ccb_private.p15_inbox($1,'',false,0) result",owner(index))).rows
  }finally{await reader.end()}
  const mutate=async read=>{
   await db.query('begin')
   await subject(db,index)
   await one(db,"select ccb_private.p15_update($1,$2,$3,$4,null,null,'{}') result",owner(index),read?'read':'unread',r.id,r.seq)
   await db.query('commit')
  }
  const observe=async (read,mode)=>{
   await check(flag+'==='+JSON.stringify(String(read)))
   await mutate(read)
   const start=performance.now()
   await check(flag+'==='+JSON.stringify(String(!read)))
   times[mode].push(Math.round(performance.now()-start))
  }
  try{
   await delay(1250)
   for(let i=0;i<3;i++){await observe(!r.read,'live');await observe(r.read,'live')}
   await send('Network.setBlockedURLs',{urls:['*/social/live*']})
   await send('Page.reload',{ignoreCache:true})
   await check('!!document.querySelector("[data-testid=e11-inbox][data-live=false][data-loaded=true]")')
   await delay(1500)
   await observe(!r.read,'fallback')
   await observe(r.read,'fallback')
   await send('Network.setBlockedURLs',{urls:[]})
   await send('Page.reload',{ignoreCache:true})
   await check('!!document.querySelector("[data-testid=e11-inbox][data-live=true][data-loaded=true]")')
  }finally{
   await db.query('rollback')
   await mutate(r.read)
  }
 })
 console.log(times)
 await writeFile(directory+'/live.json',JSON.stringify(times,null,2))
}finally{await db.end()}

