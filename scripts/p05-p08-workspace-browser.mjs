import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {workspaceHref} from '../lib/foundation/workspace-navigation.ts'
const base=process.env.CCB_BRAND_DASHBOARD_URL??'http://127.0.0.1:3274'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/)
process.env.CCB_BRAND_DASHBOARD_URL=base
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const {writeFile}=await import('node:fs/promises')
const results=[]
for(const index of [8,2,3,1,4,7,0,5,6,9]){
 if(process.env.CCB_TEST_INDEX&&index!==Number(process.env.CCB_TEST_INDEX))continue
 const verified=[]
 console.log('Checking workspace',index)
 const side=inventory[index].kind
 await verifyBrandBrowser('P05-campaigns-applications',async({send,wait,js,check,click,width,capture,noOverflow})=>{
  await send('Page.enable');await send('Network.enable');await send('Runtime.enable');await width(1440)
  const go=path=>send('Page.navigate',{url:base+path})
  const field=async(selector,value)=>js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`)
  await go(side==='creator'?'/login':'/'+side+'-access')
  await wait('!!document.querySelector("[name=email]")')
  const account=manifest.accounts[index]
  await field('[name=email]',account.email);await field('[name=password]',account.password);await js('document.querySelector("form").requestSubmit()')

  await wait('!!document.querySelector(".app-shell")')
  const has=text=>'document.body?.innerText.includes('+JSON.stringify(text)+')'
  async function view(page,text,label){
    const start=performance.now()
    await go(workspaceHref(inventory[index].id,page))
    await check('document.querySelector("[data-workspace-page='+JSON.stringify(JSON.stringify(page)).slice(1,-1)+']") && '+has(text))
    const elapsed=performance.now()-start
    if(label){
     for(const size of [1440,375]){await width(size);await noOverflow();await capture(side+'-'+label+'-'+size+'.png')}
     await width(1440)
    }
    verified.push({page,elapsed})
  }
  if([4,7,0,1].includes(index)){
    const title='Internal P05–P08 lifecycle · '+([4,0].includes(index)?'brand':'agent')+' 01'
    await view('Reviews','Partner review')
    await check(has('Your review'))
    await check('!'+has('Internal P05–P08 lifecycle · '+([4,0].includes(index)?'agent':'brand')))
    await view('Collaborations',title)
    await js(`[...document.querySelectorAll("nav button")].find(button=>button.innerText.includes(${JSON.stringify(title)}))?.click()`)
    await check(has('Terms agreed'))
    if(side!=='creator'){
     await view('Campaigns',title)
     await click('summary','Revision history')
     await check(has('Requirements 1'))
     await view('Applications',title)
     await click('button','Compare applicants')
     await check(has('Campaign fit'))
    }else{
     await view('My Applications',title)
     await view('Brand Opportunities','Eligibility on this page')
     await check('document.querySelector(".opportunity-discovery-grid") && !'+has('Loading opportunities'))
    }
  }
  if(side==='creator'){
   await view('Capacity','Record external work',index===0?'capacity':null)
   await check('!!document.querySelector("input[name=blockedDate]")')
   if(await js(has('Schedule work'))){
    await check(has('Save private plan'))
    await check(has('Private plans leave capacity unchanged until booked.'))
   }
  }else{
   if(index===8){
    await view('Applications','Internal P05 concurrency · agent 02')
    await click('button','Compare applicants')
    await check(has('Campaign fit'))
    await check('Array.from(document.querySelectorAll("th")).some(th=>th.textContent==="Evidence coverage"&&th.closest("table").querySelector("tbody tr")) || '+has('No current applicant matches'))
    await check('Array.from(document.querySelectorAll("th")).some(th=>th.textContent==="Evidence coverage"&&th.closest("table").querySelector("tbody tr"))')
   }
   await view('Saved Creators','Manage shortlists',[4,7].includes(index)?'saved':null)
   await check('!'+has('Unable to read'))
   if([4,7].includes(index)){
    await view('Budget optimizer','Plan a creator allocation','planner')
    await check(has('creators in scope'))
    await check('!'+has('Fictional worked example'))
   }
  }
  await view('Safety reports','Your safety reports')
  await go('/demo-admin/moderation')
  await check('location.pathname==="/demo-admin/moderation" && '+has('404'))
  await check('!'+has('Moderation queue'))
  verified.push({page:'Admin denied'})
 },{commandTimeoutMs:30000})
 results.push({index,verified})
}
if(results.length===10)await writeFile('docs/ccb-engineering/P05-campaigns-applications/workspace-check.json',JSON.stringify(results,null,2)+'\n')

