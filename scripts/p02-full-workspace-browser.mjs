import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {authenticatedPages,workspaceHref} from '../lib/foundation/workspace-navigation.ts'

const base=process.env.CCB_BRAND_DASHBOARD_URL
assert.match(base??'',/^http:\/\/127\.0\.0\.1:\d+$/)
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const dir='docs/ccb-engineering/P02-identity-provisioning'
const {inventory}=JSON.parse(await readFile(dir+'/security.json','utf8'))
const result={accounts:[],pages:{},pairs:[],screenshots:[],isolation:[]}
const overviewOnly=process.argv.includes('--overview-only')
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'')
const article=page=>'document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page)
const stateGuard='!document.body.innerText.includes("Switch demo account") && !document.body.innerText.includes("Wealthcrafter")'
const sharedNav={}
const persistedKeys='JSON.stringify([Object.keys(localStorage).sort(),Object.keys(sessionStorage).sort()])'

await verifyBrandBrowser('P02-identity-provisioning/full-workspace',async({base,send,js,wait,check,width,noOverflow,capture})=>{
 await send('Page.enable')
 const go=path=>send('Page.navigate',{url:base+path})
 const click=selector=>js('document.querySelector('+JSON.stringify(selector)+').click()')
 const login=async(row)=>{
  await go(row.kind==='creator'?'/login':'/'+row.kind+'-access')
  await wait('document.readyState==="complete" && !!document.querySelector("[name=email]")')
  await js('document.querySelector("[name=email]").value='+JSON.stringify(row.email))
  await js('document.querySelector("[name=password]").value='+JSON.stringify(row.password))
  await js('document.querySelector("form").requestSubmit()')
 }
 const openNav=async size=>{
  if(size===375)await click('.mobile-menu-button')
  await js('[...document.querySelectorAll(".nav-group-toggle[aria-expanded=false]")].forEach(x=>x.click())')
  return js('[...document.querySelectorAll(".nav-groups .nav-item")].map(b=>b.getAttribute("aria-label"))')
 }
 const representative=new Map([['creator',0],['brand',4],['agent',7]])
 const capturePage=async(size,side,page)=>{
  await noOverflow()
  const name=size+'-'+side+'-'+slug(page)+'.png'
  await capture(name);result.screenshots.push(name)
 }
 await width(1440)
 await go('/?workspace=agent&page=Campaigns')
 await check('location.pathname==="/login"')
 for(const [index,row] of manifest.accounts.entries()){
  const item=inventory[index],side=item.kind
  assert.equal(row.email,item.email)
  await width(1440);await login(row)
  const active='document.querySelector(".app-shell")?.dataset.workspace==='+JSON.stringify(side)+' && document.querySelector(".profile-handle")?.innerText==='+JSON.stringify(item.profile)
  await check(active+' && '+stateGuard)
  await check(side==='creator'?'!!document.querySelector(".kpi-grid")':'!!document.querySelector(".b01-metric-grid")')
  result.accounts.push({email:row.email,workspace:item.profile,kind:side})
  if(index===representative.get(side)){
   const baseline=await js(persistedKeys)
   const seen=await openNav(1440)
   const sizes=[1440,375]
   const all=authenticatedPages(side)
   assert.ok(seen.length>=25)
   assert.ok(seen.every(p=>all.includes(p)))
   assert.ok(!seen.some(x=>['Published Content','Meta ads'].includes(x)))
   if(side==='brand'||side==='agent')sharedNav[side]=seen.filter(x=>x!=='Discover Brands')
   for(const size of sizes){
    await width(size)
    await go(workspaceHref(item.id))
    await check(active)
    await capturePage(size,side,'Overview')
    if(overviewOnly)continue
    if(size===375){
     await click('.mobile-menu-button')
     await check('!!document.querySelector(".sidebar.mobile-open")')
     await click('.sidebar .nav-item[aria-label=Connections]')
     await check(article('Connections')+' && !document.querySelector(".sidebar.mobile-open")')
    }
    const selected= size===1440 ? all : side==='creator'?['Growth Analytics','Content Studio','Settings','Connections']:seen.filter(page=>page!=='Overview')
    for(const page of selected.filter(p=>p!=='Overview')){
      await go(workspaceHref(item.id,page))
      await check(active+' && '+article(page)+' && !!document.querySelector("main h1")')
      const structure=await js('[...document.querySelectorAll("main h1,main h2,main th,[role=tablist]")].map(x=>x.tagName+":"+x.textContent.trim())')
      ;(result.pages[side]??={})[size+':'+page]=structure
      if(side!=='creator'||size===375||['Growth Analytics','Content Studio','Settings','Connections','Collaborations','Earnings'].includes(page))await capturePage(size,side,page)
    }
   }
   if(!overviewOnly){
    await go(workspaceHref(item.id,'Settings'))
    await check(article('Settings')+' && !!document.querySelector("form input[name=revision]")')
    if(side==='agent'){
     await js('document.querySelector("main form").requestSubmit()')
     await check(article('Settings')+' && document.querySelector("[role=status]")?.textContent==="Profile saved."')
    }
   }
   await go(workspaceHref(inventory[index+1].id,'Settings'))
   await check('document.querySelector("h1")?.textContent==="Workspace access unavailable"')
   await go(workspaceHref(item.id,'Published Content'));await check(active+' && !document.querySelector("[data-workspace-page]")')
   await go(workspaceHref(item.id,'Meta ads'));await check(active+' && !document.querySelector("[data-workspace-page]")')
   await go(workspaceHref(item.id,'Campaigns')+'&workspace='+ (side==='creator'?'agent':'creator'))
   await check('document.querySelector("h1")?.textContent==="Workspace access unavailable"')
   assert.equal(await js(persistedKeys),baseline)
   result.isolation.push(side+' foreign ID, role mismatch, released exclusions and browser storage passed')
   await go(workspaceHref(item.id))
   await check(active)
   if(side!=='creator'){
    await check('document.querySelector(".header-primary-action").disabled && document.querySelector(".export-action").disabled')
   }
   if(side==='agent'){
    await go(workspaceHref(item.id,'Discover Brands'))
    await check(article('Discover Brands')+' && document.querySelector("main .e02-workspace, main tbody")?.innerText.includes("CCB Brand 01")')
   }
  }
  await js('document.querySelector(".account-menu").open=true')
  await check(stateGuard+' && document.querySelector(".account-entry-current strong")?.innerText==='+JSON.stringify(item.profile))
  await js('document.querySelector(".account-menu form").requestSubmit()')
  await check('location.pathname==="/login" && !!document.querySelector("[name=email]")')
 }
 assert.deepEqual(sharedNav.agent,sharedNav.brand)
 for(const [id,structure] of Object.entries(result.pages.brand??{})){
  if(id.endsWith(':Connections'))continue // participant visibility and professional results are scoped separately
  assert.deepEqual(result.pages.agent[id],structure,id);result.pairs.push(id)
 }
})
await writeFile(dir+(overviewOnly?'/final-overviews.json':'/full-workspace-browser.json'),JSON.stringify(result,null,2)+'\n')
