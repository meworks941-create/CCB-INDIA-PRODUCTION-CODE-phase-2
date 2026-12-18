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
const folder=process.env.CCB_F02_STUDY==='1'?'F02-product-design':'F01-feature-completion'
const directory='docs/ccb-engineering/'+folder
async function session(account,scenario,side='creator',evidence=folder){
 await verifyBrandBrowser(evidence,async({js,send,wait,check,width,click,capture,noOverflow})=>{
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
    await width(size);await noOverflow();if(process.env.CCB_CHECKS_ONLY!=='1')await capture(label+'-'+size+'.png')
   }
   await width(1440)
  }
  const ready=async expression=>{
   for(let i=0;i<150;i++){
    if(await js(expression))break
    await delay(200)
   }
   await check(expression)
  }
  await scenario({width,capture,noOverflow,send,go,has,field,js,click,check:ready,snap,wait})
 },{commandTimeoutMs:30000})
}

import {setTimeout as delay} from 'node:timers/promises'
export {manifest,inventory,directory,session,workspaceHref}

