import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {executionFixture,step,submitUnit,reviewUnit} from '../tests/fixtures/execution.mjs'
import {initialPortfolio} from '../lib/portfolio-data.ts'
import {initialPortfolioSettings,publishPortfolio} from '../lib/portfolio-projection.ts'
import {RelationshipIndex} from '../lib/connections/model.ts'
import {ModerationIndex} from '../lib/moderation/model.ts'

const build=process.env.CCB_E07_RUN??'dev',variant=build==='variant'
const dir='E07-entitlements/verification/'+build
const evidence='docs/ccb-engineering/'+dir+'/verification'
const owner='creator-owner',org='brand-demo-finedge-india'
const brand={side:'brand',user:'demo-finedge',participant:org}
const creator={side:'creator',user:'demo-creator',participant:owner}
const pair={creator:owner,org},auth={actor:()=>true,creator:()=>true,organization:()=>true}
const now=new Date().toISOString(), links=new RelationshipIndex(),mod=new ModerationIndex()
links.apply(auth,creator,pair,{action:'block',operation:'e07-block',revision:0,attempt:null},now)
mod.submit({kind:'submit',id:'R-E07',reporter:brand,target:{kind:'profile',party:{side:'creator',id:owner}},category:'privacy',
 explanation:'Controlled case.',operation:'e07-case',at:Date.parse(now),proof:{party:{side:'creator',id:owner},evidence:[{kind:'profile',reference:owner,fact:'Professional profile.'}]}})
for(const [i,kind] of ['start','restrict-social'].entries())mod.change({reviewer:'fixture-reviewer'},{id:'R-E07',kind,actor:'fixture-reviewer',expected:i+1,operation:'e07-'+kind,at:Date.parse(now),reason:'Controlled finding.',notice:'Controlled notice.'})
const work=executionFixture({id:'e07-active',single:true})
const completed=step(reviewUnit(submitUnit(step(executionFixture({id:'e07-completed',single:true}),{kind:'start'},'start'),0),0),{kind:'finish'},'finish')
const policy={...initialPortfolioSettings(owner),selectedSections:['about','analytics','collaborations'],selectedCollaborationIds:[completed.record.id],selectedMetrics:['completedCollaborations']}
const profile=publishPortfolio({...initialPortfolio,name:'E07 fixture creator'},policy,{id:owner,handle:initialPortfolio.handle},[])
assert.ok(profile.ok)
await verifyBrandBrowser(dir,async({base,send,js,wait,check,width,noOverflow,capture,brandButton})=>{
  await send('Runtime.enable');await send('Network.enable');await send('Page.enable')
  const q=s=>'document.querySelector('+JSON.stringify(s)+')'
  const text=(s,t)=>q(s)+'?.innerText.includes('+JSON.stringify(t)+')'
  const button=t=>'[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==='+JSON.stringify(t)+')'
  const tap=async expr=>{
    try {await wait('!!('+expr+') && !('+expr+').disabled')}
    catch(error){
      const view=await js('({url:location.pathname+location.search,heading:document.querySelector("main h1")?.textContent,workspace:document.querySelector(".profile-handle")?.textContent,status:document.querySelector("[data-entitlement]")?.dataset.entitlement})')
      throw new Error('Missing fixture control on '+JSON.stringify(view),{cause:error})
    }
    await js('('+expr+').click()')
  }
  const goto=async(path='/')=>{console.log('Opening',path);await send('Page.navigate',{url:base+path});await wait('document.readyState==="complete"')}
  const page=(side,name)=>goto('/?workspace='+side+'&page='+encodeURIComponent(name))
  const switchTo=async name=>{
    await wait('!!'+q('.account-menu'))
    await js(q('.account-menu')+'.open=true')
    await tap(brandButton(name))
    const isCreator=name==='Wealthcrafter'
    await wait(text('.profile-handle',isCreator?'@askwealthcrafter':name))
    // A deep-link reload starts a new document. Wait for the shell's persistence effect first.
    await wait(snapshot+'.role==='+JSON.stringify(isCreator?'creator':'brand')+
      (isCreator?'':' && '+snapshot+'.brandName==='+JSON.stringify(name)))
  }
  const set=(key,value)=>js('localStorage.setItem('+JSON.stringify(key)+','+JSON.stringify(value)+');window.dispatchEvent(new StorageEvent("storage",{key:'+JSON.stringify(key)+'}))')
  const snapshot='JSON.parse(localStorage.getItem("ccb-india-demo-v1"))'
  const timings=[]
  for(const pixels of [1440,375]){
    console.log(build,pixels)
    await width(pixels);await goto();await wait('!!'+q('.account-menu'));await js('localStorage.clear();sessionStorage.clear()');await goto();await wait(snapshot+'?.professional')
    await js('(()=>{const r='+snapshot+';r.campaigns.push(...'+JSON.stringify([work.campaign,completed.campaign])+');r.applications.push(...'+JSON.stringify([work.application,completed.application])+');r.professional.deals.push(...'+JSON.stringify([work.record,completed.record])+');localStorage.setItem("ccb-india-demo-v1",JSON.stringify(r));localStorage.setItem("ccb-india-demo-v1:portfolio:v2",'+JSON.stringify(JSON.stringify(profile.value))+')})()')
    await page('creator','Reports');await check('!!'+q('[data-entitlement="plan-denied"]')+' && !'+q('.c15-workspace'))
    await tap(button('View subscription'));await check(text('main','Creator Free'))
    await tap(button('Activate fixture Pro'));await check(text('main','Creator Pro'));await noOverflow();await capture('creator-pro-'+pixels+'.png')
    await page('creator','Reports');await check('!!'+q('.c15-workspace'))
    const key='ccb:e07:fixture:'+JSON.stringify(['creator',owner])
    // Shorten the already-effective fixture period and leave the page open across its exact expiry.
    await js('(()=>{const k='+JSON.stringify(key)+';const row=JSON.parse(localStorage.getItem(k));row.state.end=Date.now()+400;localStorage.setItem(k,JSON.stringify(row));window.dispatchEvent(new StorageEvent("storage",{key:k}))})()')
    await check('!!'+q('[data-entitlement="expired"]')+' && !'+q('.c15-workspace'))
    await check('JSON.parse(localStorage.getItem('+JSON.stringify(key)+')).events.filter(e=>e.type==="subscription.expired").length===1')
    await js('history.pushState(null,"","/?workspace=creator&page=Subscription");dispatchEvent(new PopStateEvent("popstate"))')
    await check(text('main','Creator Free'));await js('history.back()')
    await check('!!'+q('[data-entitlement="expired"]')+' && !'+q('.c15-workspace'))
    await page('creator','Collaborations');await check(text('[data-testid="b11-execution"]',work.campaign.title))
    await js('(()=>{const el=document.querySelector("[data-testid=b11-execution] select");el.value='+JSON.stringify(work.record.id)+';el.dispatchEvent(new Event("change",{bubbles:true}))})()')
    await tap(button('Start execution'));await check(snapshot+'.professional.deals.some(r=>r.id==='+JSON.stringify(work.record.id)+' && r.workflow.lifecycle==="in-progress")')
    await page('creator','Safety reports');await check(text('.page-wrap','Safety reports')+' && !'+q('[data-entitlement]'))
    await switchTo('FinEdge India');await page('brand','Campaigns')
    if(variant) await check(text('main','Campaign summary'));else await check('!!'+q('[data-entitlement="plan-denied"]'))
    if(pixels===375)await tap(q('.mobile-menu-button'))
    await check(q('.nav-item[aria-label="Campaigns"]')+'?.textContent.includes("Locked")==='+String(!variant))
    if(pixels===375)await tap(q('.mobile-menu-button'))
    await tap(q('[aria-label="Create campaign"]'))
    if(variant){await check('!!'+q('.campaign-wizard'));await page('brand','Subscription')}
    else {await check('!'+q('.campaign-wizard')+' && !!'+q('.toast'));await tap(button('View subscription'))}
    const samples=[]
    for(let i=0;i<7;i++){
      const renderStart=await js('performance.now()')
      await tap(button('Activate fixture Pro'));await wait(text('main','Brand Pro'))
      samples.push((await js('performance.now()'))-renderStart)
      if(i<6){await tap(button('Use fixture Free'));await wait(text('main','Brand Free'))}
    }
    await check(text('main','Brand Pro'))
    samples.sort((a,b)=>a-b)
    timings.push({pixels,samples,medianMs:samples[3],p95Ms:samples[6]})
    await page('brand','Campaigns');await check(text('main','Campaign summary'));await tap(q('[aria-label="Create campaign"]'));await check('!!'+q('.campaign-wizard'))
    await js('(()=>{const el=document.querySelector("#campaign-title");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"E07 controlled draft");el.dispatchEvent(new Event("input",{bubbles:true}))})()')
    for(let step=0;step<5;step++)await tap(button('Continue'))
    await wait('!!('+button('Save draft')+')')
    const before=await js(snapshot+'.campaigns.length'),brandKey='ccb:e07:fixture:'+JSON.stringify(['brand',org])
    // Alter fixture state without notifying React. Submit must check the current repository itself.
    await js('(()=>{const k='+JSON.stringify(brandKey)+';const r=JSON.parse(localStorage.getItem(k));r.state.status="expired";localStorage.setItem(k,JSON.stringify(r));[...document.querySelectorAll(".campaign-wizard button")].find(b=>b.textContent.includes("Save draft")).click();window.dispatchEvent(new StorageEvent("storage",{key:k}))})()')
    await check(snapshot+'.campaigns.length==='+String(before+(variant?1:0)))
    if(!variant)await check('!'+q('.campaign-wizard')+' && !!'+q('[data-entitlement="expired"]'))
    await page('brand','Subscription');await tap(button('Activate fixture Pro'));await check(text('main','Brand Pro'))
    await switchTo('UrbanLeaf Studio');await page('brand','Subscription');await check(text('main','Brand Free'))
    await switchTo('FinEdge India');await page('brand','Subscription');await check(text('main','Brand Pro'))
    await page('brand','Content Approvals');await check(text('[data-testid="b11-execution"]',work.campaign.title))
    const publicRoute='/portfolio/'+initialPortfolio.handle.replace(/^@/,'')
    await goto(publicRoute);await check(text('.c14-document','Selected completed collaborations'))
    await set('ccb:relationships:v1',JSON.stringify({version:1,entries:links.entries}));await check(text('main','Portfolio unavailable'))
    await set('ccb:relationships:v1',JSON.stringify({version:1,entries:[]}));await check(text('.c14-document','Selected completed collaborations'))
    await set('ccb:moderation:v1',mod.encode());await check(text('main','Portfolio unavailable'))
    await js('localStorage.removeItem("ccb:moderation:v1")');await goto();await wait('!!'+q('.account-menu'))
    await page('brand','Subscription');await tap(button('Use fixture Free'));await check(text('main','Brand Free'))
    await goto(publicRoute);await check(text('.c14-document','E07 fixture creator')+' && !'+text('.c14-document','Selected completed collaborations'))
    await goto();await wait('!!'+q('.account-menu'));await switchTo('Wealthcrafter');await page('creator','View as Brand')
    await check(text('.e06-profile','E07 fixture creator')+' && !'+text('.e06-profile','Selected completed collaborations'))
    await js('(()=>{const el=document.querySelectorAll(".e06-controls select")[1];el.value="pro";el.dispatchEvent(new Event("change",{bubbles:true}))})()')
    await check(text('.e06-profile','Selected completed collaborations')+' && '+q('[aria-label="Illustrative Brand actions"] button')+'?.disabled')
    await tap(button('Analytics sharing'));const metric='[...document.querySelectorAll(".c14-editor-section label")].find(l=>l.innerText.includes("Selected completed collaborations"))?.querySelector("input")'
    await tap(metric);await tap(button('View as Brand'))
    await js('(()=>{const el=document.querySelectorAll(".e06-controls select")[1];el.value="pro";el.dispatchEvent(new Event("change",{bubbles:true}))})()')
    await check(text('.e06-profile','E07 fixture creator')+' && !'+text('.e06-profile','Selected completed collaborations'))
    await noOverflow();await capture('preview-'+pixels+'.png')
  }
  await mkdir(evidence,{recursive:true});await writeFile(evidence+'/render.json',JSON.stringify(timings,null,2))
},{commandTimeoutMs:45000})
