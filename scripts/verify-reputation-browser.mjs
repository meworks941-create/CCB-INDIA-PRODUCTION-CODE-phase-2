import assert from 'node:assert/strict'
import { verifyBrandBrowser } from './brand-browser-harness.mjs'
import { executionFixture, step, submitUnit, reviewUnit } from '../tests/fixtures/execution.mjs'
import { reviewPolicy, ReviewIndex } from '../lib/reputation/model.ts'
import { reviewCompletion } from '../lib/reputation/eligibility.ts'
import { indexExecution } from '../lib/collaborations/execution-view.ts'
import { RelationshipIndex } from '../lib/connections/model.ts'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { initialPortfolioSettings, publishPortfolio } from '../lib/portfolio-projection.ts'
import { setTimeout as delay } from 'node:timers/promises'

const workspaceKey='ccb-india-demo-v1'
const at='2026-12-10T11:00:00.000Z'
const brand={user:'demo-finedge',side:'brand',participant:'brand-demo-finedge-india'}
const creator={user:'demo-creator',side:'creator',participant:'creator-owner'}
const pair={org:brand.participant,creator:creator.participant}
const auth={actor:()=>true,creator:()=>true,organization:()=>true}
const connections=new RelationshipIndex()
connections.apply(auth,brand,pair,{action:'request',operation:'e04-request',revision:0,attempt:null},at)
connections.apply(auth,creator,pair,{action:'accept',operation:'e04-accept',revision:1,attempt:'e04-request'},at)
const work=executionFixture({id:'e04-mutual',single:true})
const aged=Array.from({length:6},(_,i)=>{
  const fixture=executionFixture({id:'e04-hold-'+i,single:true})
  return step(reviewUnit(submitUnit(step(fixture,{kind:'start'},'start'),0),0),{kind:'finish'},'finish')
})
const evidence=indexExecution(aged.map(w=>w.campaign),aged.map(w=>w.application),aged.map(w=>w.record))
const agingIndex=new ReviewIndex()
const agingTime=Date.parse(aged[0].record.workflow.updatedAt)
for(const [i,fixture] of aged.entries()){
  if(i===0)continue
  agingIndex.submit(auth,creator,id=>reviewCompletion(evidence,id),fixture.record.id,
    {rating:5,text:'Earlier verified partnership '+i,operation:'review-aged-'+i},agingTime)
}
const owner={id:creator.participant,handle:initialPortfolio.handle}
const portfolio=publishPortfolio({...initialPortfolio,name:'Controlled E04 Creator'},initialPortfolioSettings(owner.id),owner,[])
assert.ok(portfolio.ok)

await verifyBrandBrowser('E04-reputation',async({base,send,js,wait,check,width,noOverflow,capture,brandButton})=>{
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable')
  const q=s=>'document.querySelector('+JSON.stringify(s)+')'
  const all=s=>'[...document.querySelectorAll('+JSON.stringify(s)+')]'
  const btn=(s,label)=>all(s)+'.find(x=>x.textContent.trim()==='+JSON.stringify(label)+')'
  const tap=async expr=>{await wait('!!('+expr+') && !('+expr+').disabled');await js('('+expr+').click()')}
  const fill=async(selector,value)=>{
    const e=q(selector)
    await wait('!!'+e)
    await js('(()=>{const el='+e+';Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value").set.call(el,'+JSON.stringify(value)+');el.dispatchEvent(new Event(el instanceof HTMLSelectElement?"change":"input",{bubbles:true}))})()')
  }
  const confirm=async expr=>{
    await wait('!!('+expr+')')
    const clicking=js('('+expr+').click()')
    for(let i=0;i<30;i++){
      await delay(80)
      try { await send('Page.handleJavaScriptDialog',{accept:true});break }
      catch(error){if(!String(error).includes('No dialog'))throw error}
    }
    await clicking
  }
  const root='[data-testid="b11-execution"]', unit='[data-testid="b11-unit"]'
  const reputation='[aria-label="Professional reputation"]'
  const form='[aria-label="Collaboration review"]', mine='[aria-label="Your collaboration review"]'
  const has=(selector,copy)=>q(selector)+'?.innerText.includes('+JSON.stringify(copy)+')'
  const row=(selector,copy)=>all(selector)+'.find(x=>x.innerText.includes('+JSON.stringify(copy)+'))'
  const reviewRecords='JSON.parse(localStorage.getItem("ccb:reviews:v1"))?.rows'
  const initialClock=Date.now
  for(const pixels of [1440,375]){
    console.log('Testing E04 workflows at',pixels)
    await width(pixels);await send('Page.navigate',{url:base})
    for(let i=0;i<100 && !await js('!!'+q('.account-menu'));i++)await delay(150)
    await wait('!!'+q('.account-menu'))
    await js('localStorage.clear();sessionStorage.clear()')
    await send('Page.navigate',{url:base})
    await wait('!!localStorage.getItem('+JSON.stringify(workspaceKey)+') && !!'+q('.account-menu'))
    const fixture=await send('Page.addScriptToEvaluateOnNewDocument',{source:
      '(()=>{const s=JSON.parse(localStorage.getItem('+JSON.stringify(workspaceKey)+'));s.campaigns.push(...'+
      JSON.stringify([work,...aged].map(w=>({...w.campaign,status:'Active'})))+');s.applications.push(...'+
      JSON.stringify([work,...aged].map(w=>w.application))+');s.professional.deals.push(...'+JSON.stringify([work,...aged].map(w=>w.record))+
      ');localStorage.setItem('+JSON.stringify(workspaceKey)+',JSON.stringify(s));localStorage.setItem("ccb:relationships:v1",'+
      JSON.stringify(JSON.stringify({version:1,entries:connections.entries}))+');localStorage.setItem("ccb-india-demo-v1:portfolio:v2",'+
      JSON.stringify(JSON.stringify(portfolio.value))+');})()'})
    await send('Page.navigate',{url:base})
    await wait('!!'+q('.account-menu'))
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:fixture.identifier})
    const switchRole=async(name,side)=>{
      await wait('!!'+q('.account-menu'))
      await js(q('.account-menu')+'.open=true')
      await tap(brandButton(name))
      await wait('!!'+q('.sidebar[aria-label="'+side+' workspace navigation"]'))
    }
    const nav=async(name,group)=>{
      if(pixels===375)await tap(q('.mobile-menu-button'))
      if(group){
        const toggle=btn('.nav-group-toggle',group)
        await js('('+toggle+')?.getAttribute("aria-expanded")==="false" && ('+toggle+').click()')
      }
      await tap(btn('.sidebar .nav-item',name))
    }
    const execution=async(name,record,group)=>{
      await nav(name,group)
      await fill(root+' select:first-of-type',record.id)
      await check(q(root+' select:first-of-type')+'?.value==='+JSON.stringify(record.id))
    }
    async function submit(rating,text){
      await tap(btn(root+' button','Leave a review'))
      await tap(q(form+' input[value="'+rating+'"]'))
      await fill(form+' textarea','x'.repeat(reviewPolicy.maxText+1))
      await check('('+btn(form+' button','Submit review')+')?.disabled')
      await fill(form+' textarea',text)
      await js('(()=>{const button='+btn(form+' button','Submit review')+';button.click();button.click()})()')
      await check('!!'+q(mine)+' && !'+q(form))
    }
    const creatorReview='Detailed feedback नमस्ते 👋\nతెలుగు <img src="https://example.com/never-load.png"> <script>not code</script>'
    const brandReview='Clear delivery and thoughtful work.'
    await switchRole('Wealthcrafter','creator')
    await execution('Collaborations',work.record,'Business')
    await check('!'+btn(root+' button','Leave a review'))
    await tap(btn(root+' button','Start execution'))
    await fill(unit+' [name="reference"]','https://example.com/e04-submission')
    await fill(unit+' [name="description"]','Controlled delivery for E04')
    await tap(btn(unit+' button','Submit for delivery'))
    await switchRole('FinEdge India','brand')
    await execution('Content Approvals',work.record,'Manage')
    await confirm(btn(unit+' button','Approve v1'))
    await check('!'+btn(root+' button','Leave a review'))
    await switchRole('Wealthcrafter','creator');await execution('Collaborations',work.record,'Business')
    await confirm(btn(root+' button','Complete collaboration'))
    await submit(5,creatorReview)
    await check(has(mine,'Pending publication')+' && '+reviewRecords+'.length===1')
    await check(q(mine)+'.querySelectorAll("img,script").length===0 && '+has(mine,'తెలుగు'))
    await nav('Connections')
    await tap('[...('+row('.e02-row','FinEdge India')+' ?? '+q('.e02-row')+').querySelectorAll("button")].find(x=>x.textContent.trim()==="Professional profile")')
    await check(has(reputation,'No verified reviews yet.'))
    await switchRole('FinEdge India','brand');await nav('Reviews')
    await check(has(reputation,'No verified reviews yet.')+' && !'+has('[aria-label="Review activity"]','Detailed feedback'))
    await execution('Content Approvals',work.record,'Manage')
    await submit(4,brandReview)
    await check(has(mine,'Review published')+' && '+reviewRecords+'.length===2')
    await nav('Discover Creators','Discover')
    const card=row('.creator-card','Controlled E04 Creator')
    await check('('+card+')?.innerText.includes("1 verified review")')
    await tap('[...('+card+')?.querySelectorAll("button")??[]].find(b=>b.textContent.trim()==="View portfolio")')
    await check(has('[aria-label="Published creator portfolio"]',brandReview))
    await tap(q('[aria-label="Close portfolio"]'))
    await netCreatorProfile()
    async function netCreatorProfile(){
      await nav('Connections')
      await tap(btn('.e02-workspace .audience-tabs button','Connected'))
      await tap('[...('+row('.e02-row','FinEdge India')+' ?? '+q('.e02-row')+').querySelectorAll("button")].find(x=>x.textContent.trim()==="Professional profile")')
      await check(has(reputation,'4.0 / 5')+' && '+has(reputation,brandReview)+' && '+has(reputation,'FinEdge India'))
      await check(q(reputation+' [aria-label="4-star share"]')+'?.value===100')
    }
    await noOverflow();await wait('!'+q('.toast'));await js(q(reputation)+'.scrollIntoView({block:"center"})');await capture('creator-reputation-'+pixels+'.png')
    await switchRole('Wealthcrafter','creator');await nav('Reviews')
    await check(has(reputation,brandReview)+' && '+has('[aria-label="Submitted reviews"]','Published'))
    // Keep the second submission pending, then advance the injected clock to its exact cutoff.
    await execution('Collaborations',aged[0].record,'Business')
    await submit(1,'One-sided review awaiting release.')
    await check(has(mine,'Pending publication'))
    await nav('Connections');await tap('[...('+row('.e02-row','FinEdge India')+' ?? '+q('.e02-row')+').querySelectorAll("button")].find(x=>x.textContent.trim()==="Professional profile")')
    await check(has(reputation,'5.0 / 5')+' && '+has(reputation,'1 verified review'))
    const existing=await js(reviewRecords+'.slice(0,3)')
    const agedRows=JSON.parse(agingIndex.encode()).rows
    await js('localStorage.setItem("ccb:reviews:v1",'+JSON.stringify(JSON.stringify({version:1,rows:[...existing,...agedRows]}))+');window.dispatchEvent(new StorageEvent("storage",{key:"ccb:reviews:v1"}))')
    const future=Math.max(agingTime+reviewPolicy.publicationHoldMs+60_000,initialClock()+60_000)
    await js('window.realReviewNow=Date.now;Date.now=()=>'+future+';window.dispatchEvent(new Event("focus"))')
    await check(has(reputation,'7 verified reviews')+' && '+has(reputation,'4.4 / 5'))
    await check(reviewRecords+'.length===8 && '+reviewRecords+'.every(r=>Number.isSafeInteger(r.publishedAt))')
    await tap(btn(reputation+' nav button','Next'))
    await check(has(reputation,'2 / 2')+' && '+has(reputation,'Detailed feedback'))
    await noOverflow();await wait('!'+q('.toast'));await js(q(reputation)+'.scrollIntoView({block:"center"})');await capture('brand-reputation-'+pixels+'.png')
    await js('Date.now=window.realReviewNow')
    // Reload from an explicit Creator workspace and show the first mutual review remains published.
    await wait('JSON.parse(localStorage.getItem('+JSON.stringify(workspaceKey)+'))?.role==="creator"')
    await send('Page.navigate',{url:base});await wait('!!'+q('.account-menu'))
    await nav('Reviews');await check(has(reputation,brandReview))
    await nav('Connections')
    const finEdge=row('.e02-row','FinEdge India')
    const block='[...('+finEdge+').querySelectorAll("button")].find(b=>b.textContent.trim()==="Block account")'
    await confirm(block)
    await check('!('+finEdge+')')
    await execution('Collaborations',work.record,'Business');await check(has(mine,'Review published'))
    await nav('Messages');await check(has('[aria-label="Inbox"]','No conversations yet'))
    await switchRole('UrbanLeaf Studio','brand');await nav('Reviews')
    await check(has(reputation,'No verified reviews yet.')+' && !'+has('[aria-label="Review activity"]','Detailed feedback'))
    await nav('Content Approvals','Manage');await check('!'+btn(root+' button','Leave a review'))
    await switchRole('FinEdge India','brand');await nav('Reviews')
    await check('!'+has(reputation,'Detailed feedback'))
  }
})
