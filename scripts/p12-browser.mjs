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
import {withReviewers} from './p14-reviewers.mjs'
import {run} from './p12-internal.mjs'
import {exercise as verifyLedger} from './p12-exercise.mjs'
const timing=[]
const folder=process.argv.includes('--p15-regression')?'P15-notifications-workers':'P14-marketplace-finance'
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
  await scenario({go,has,field,js,click,check,snap,wait})
 },{commandTimeoutMs:30000})
}

async function admin(people){
 await run(async function exercise(db){await verifyLedger(db,people)})
 if(process.exitCode)return
 for(const [index,user] of people.entries()){
  await session(user,async({check,has,click,snap})=>{
   await check(has('Current permissions'))
   for(const right of user.rights)await check(has('finance.'+right))
   await check('!'+has('finance.refund.execute'))
   await snap('financial-reviewer-'+index)
   await click('button',index===2?'Reconciliation':'Refunds')
   await check(has('No matching records'))
   await snap('financial-queue-'+index)
  })
 }
}
const seen=new Set(),dialogs=new Set()
async function customers(){
 for(const [i,p] of inventory.entries()){
  if(process.env.CCB_TEST_INDEX&&i!==Number(process.env.CCB_TEST_INDEX))continue
  console.log('Participant',i,p.kind)
  await session(manifest.accounts[i],async({go,has,check,snap,js,click})=>{
   await check('!!document.querySelector(".app-shell")')
   const visit=async page=>{
    const start=performance.now()
    await go(workspaceHref(p.id,page))
    await check('document.querySelector("[data-finance]")?.dataset.finance==='+JSON.stringify(page))
    timing.push({kind:p.kind,page,ms:Math.round(performance.now()-start),bytes:await js('performance.getEntriesByType("navigation")[0].transferSize')})
   }
   await visit('Subscription')
   await check(has('Internal feature grant'))
   await check(has('Billing history'))
   await check(has('Feature availability')+' && !'+has('Feature availability is awaiting policy approval'))
   await check('document.querySelectorAll("[data-finance] .notification-row").length>10')
   if(!seen.has(p.kind))await snap(p.kind+'-billing')
   await click('[data-finance] button','Review checkout')
   await check('!!document.querySelector("dialog[open] input[required]")')
   await check('!document.querySelector("dialog[open] form").checkValidity()')
   if(!seen.has(p.kind))await snap(p.kind+'-checkout')
   await click('dialog button','Close')
   await visit(p.kind==='creator'?'Earnings':'Campaign Payments')
   await check(has('Agreement obligations'))
   await check(has('Payment history'))
   if(!seen.has(p.kind))await snap(p.kind+'-finance')
   if(await js(has('View payment details'))){
    await click('[data-finance] button','View payment details')
    await check(has('Financial terms are pending'))
    if(!dialogs.has(p.kind))await snap(p.kind+'-obligation')
    await click('dialog button','Close')
    await click('[data-finance] button','Raise dispute')
    await check('!!document.querySelector("dialog[open] select")')
    if(!dialogs.has(p.kind))await snap(p.kind+'-dispute')
    await click('dialog button','Close')
    dialogs.add(p.kind)
   }
   if(!seen.has(p.kind)){
    await visit(p.kind==='creator'?'Earnings & invoices':'Reports & Finance')
    await check(has('Payment history'))
   }
   seen.add(p.kind)
  },p.kind)
 }
 if(!process.env.CCB_TEST_INDEX){
  assert.equal(dialogs.size,3)
  await writeFile(directory+'/browser-timing.json',JSON.stringify(timing,null,2)+'\n')
 }
}
if(process.argv.includes('--reviewers'))await withReviewers(admin)
else await customers()

