import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {workspaceHref} from '../lib/foundation/workspace-navigation.ts'
const base=process.env.CCB_BRAND_DASHBOARD_URL??'http://127.0.0.1:3271'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/)
process.env.CCB_BRAND_DASHBOARD_URL=base
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
for(const [owner,creator] of [[4,0],[7,1]]){
 const title='Internal P05–P08 lifecycle · '+inventory[owner].kind+' 01'
 for(const index of [owner,creator]){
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
  const path=workspaceHref(inventory[index].id,side==='creator'?'Brand Opportunities':'Campaigns')
  await go(path)
  const contains=(selector,text)=>`[...document.querySelectorAll(${JSON.stringify(selector)})].some(x=>x.innerText.includes(${JSON.stringify(text)}))`
  if(side!=='creator'){
   await wait('!!document.querySelector(".campaign-card, .campaign-list .empty-state")&&!document.body.innerText.includes("Loading campaigns")')
   if(!await js(contains('.campaign-card',title))){
    assert.ok(await js('!!document.querySelector(".campaign-card")||document.body.innerText.includes("No campaigns in this workspace")'))
    await click('button','Create campaign');await wait('!!document.querySelector("#campaign-title")')
    await field('#campaign-title',title);await field('#campaign-category','Technology');await field('#campaign-objective','Awareness');await field('#campaign-city','Delhi')
    await field('#campaign-description','Internal lifecycle verification for campaign, application, negotiation and review.')
    for(const size of [1440,375]){await width(size);await noOverflow();await capture(side+'-campaign-create-'+size+'.png')}
    await width(1440)
    for(let i=0;i<3;i++)await click('.campaign-wizard-actions button','Continue')
    await js('document.querySelector(".campaign-choice-options input").click()');await field('#campaign-slots','2')
    await click('.campaign-wizard-actions button','Continue')
    for(const [id,value] of Object.entries({budget:'5000.01',deadline:'2027-01-05',start:'2027-01-06',end:'2027-01-09'}))await field('#campaign-'+id,value)
    await click('.campaign-wizard-actions button','Continue');await click('.campaign-wizard-actions button','Review and publish')
   }
   await check(contains('.campaign-card',title));await go(path);await check(contains('.campaign-card',title))
  }else{
   await check(contains('.opportunity-discovery-card',title))
   for(const size of [375,1440]){await width(size);await noOverflow();await capture(inventory[owner].kind+'-opportunity-'+size+'.png')}
   const card=`[...document.querySelectorAll('.opportunity-discovery-card')].find(x=>x.innerText.includes(${JSON.stringify(title)}))`
   if(!await js(card+'?.innerText.includes("View application")')){
    await js(card+'.querySelector("button.primary").click()');await click('button','Review & apply')
    await field('#opportunity-proposed-fee','500')
    await js('document.querySelector(".opportunity-acknowledgement input")?.click()')
    await click('button','Submit application');await check(card+'?.innerText.includes("View application")')
   }
   await go(path);await check(card+'?.innerText.includes("View application")')
  }
 })
 }}

