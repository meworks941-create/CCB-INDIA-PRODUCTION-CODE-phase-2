import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { verifyBrandBrowser } from './brand-browser-harness.mjs'
import { RelationshipIndex } from '../lib/connections/model.ts'
import { ReviewIndex } from '../lib/reputation/model.ts'
import { ModerationIndex } from '../lib/moderation/model.ts'
import { reviewCompletion } from '../lib/reputation/eligibility.ts'
import { indexExecution } from '../lib/collaborations/execution-view.ts'
import { executionFixture, step, submitUnit, reviewUnit } from '../tests/fixtures/execution.mjs'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { initialPortfolioSettings, publishPortfolio } from '../lib/portfolio-projection.ts'

const workspace='ccb-india-demo-v1', profileKey=workspace+':portfolio:v2'
const creator={user:'demo-creator',side:'creator',participant:'creator-owner'}
const brand={user:'demo-finedge',side:'brand',participant:'brand-demo-finedge-india'}
const pair={creator:creator.participant,org:brand.participant}
const auth={actor:()=>true,creator:()=>true,organization:()=>true}
const at='2026-12-10T11:00:00.000Z'
const completed=step(reviewUnit(submitUnit(step(executionFixture({id:'e06-browser',single:true}),{kind:'start'},'start'),0),0),{kind:'finish'},'finish')
const evidence=indexExecution([completed.campaign],[completed.application],[completed.record])
const reviews=new ReviewIndex()
reviews.submit(auth,brand,id=>reviewCompletion(evidence,id),completed.record.id,{rating:5,text:'Verified E06 review.',operation:'e06-review'},Date.parse(at))
reviews.submit(auth,creator,id=>reviewCompletion(evidence,id),completed.record.id,{rating:4,text:'Reciprocal E06 review.',operation:'e06-reciprocal'},Date.parse(at))
const owner={id:creator.participant,handle:initialPortfolio.handle}
const policy={...initialPortfolioSettings(owner.id),selectedSections:['about','expertise','analytics','collaborations'],
  selectedCollaborationIds:[completed.record.id],selectedMetrics:[]}
const published=publishPortfolio({...initialPortfolio,name:'Controlled E06 Creator',email:'private@example.test'},policy,owner,[])
assert.ok(published.ok)
const links=new RelationshipIndex()
links.apply(auth,brand,pair,{action:'request',operation:'e06-request',revision:0,attempt:null},at)
links.apply(auth,creator,pair,{action:'accept',operation:'e06-accept',revision:1,attempt:'e06-request'},at)
const mod=new ModerationIndex()
const change=(id,kind,expected,operation,extra={})=>mod.change({reviewer:'fixture-reviewer'},{id,kind,actor:'fixture-reviewer',expected,operation,
  at:Date.parse(at),reason:'Controlled E05 finding.',notice:'Controlled notice.',...extra})
const reviewId=JSON.stringify([completed.record.id,'brand'])
mod.submit({kind:'submit',id:'R-E06-REVIEW',reporter:creator,target:{kind:'review',review:reviewId},category:'inappropriate',
  explanation:'Controlled review report.',operation:'e06-report-a',at:Date.parse(at),
  proof:{party:{side:'brand',id:brand.participant},evidence:[{kind:'review',reference:reviewId,fact:'Published collaboration review.'}]}})
change('R-E06-REVIEW','start',1,'e06-open-review')
change('R-E06-REVIEW','restrict-review',2,'e06-hide-review')
const reviewRestricted=mod.encode()
change('R-E06-REVIEW','reverse',3,'e06-show-review',{restriction:'e06-hide-review'})
const reversed=mod.encode()
mod.submit({kind:'submit',id:'R-E06-PROFILE',reporter:brand,target:{kind:'profile',party:{side:'creator',id:creator.participant}},category:'privacy',
  explanation:'Controlled profile report.',operation:'e06-report-b',at:Date.parse(at),
  proof:{party:{side:'creator',id:creator.participant},evidence:[{kind:'profile',reference:creator.participant,fact:'Professional profile.'}]}})
change('R-E06-PROFILE','start',1,'e06-open-profile')
change('R-E06-PROFILE','restrict-social',2,'e06-hide-profile')
const socialRestricted=mod.encode()
change('R-E06-PROFILE','reverse',3,'e06-show-profile',{restriction:'e06-hide-profile'})
const socialReversed=mod.encode()

await verifyBrandBrowser('E06-view-as-brand',async({base,send,js,wait,check,width,noOverflow,capture,brandButton})=>{
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable')
  const q=s=>'document.querySelector('+JSON.stringify(s)+')'
  const all=s=>'[...document.querySelectorAll('+JSON.stringify(s)+')]'
  const btn=(s,label)=>all(s)+'.find(b=>b.textContent.trim()==='+JSON.stringify(label)+')'
  const tap=async expression=>{await wait('!!('+expression+') && !('+expression+').disabled');await js('('+expression+').click()')}
  const fill=async(s,value)=>{
    await wait('!!'+q(s))
    await js('(()=>{const el='+q(s)+';Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value").set.call(el,'+JSON.stringify(value)+');el.dispatchEvent(new Event(el instanceof HTMLSelectElement?"change":"input",{bubbles:true}))})()')
  }
  const page=async()=>{await send('Page.navigate',{url:base});await wait('!!'+q('.account-menu')+' || !!'+q('.quick-login'))}
  const set=(key,raw)=>js('localStorage.setItem('+JSON.stringify(key)+','+JSON.stringify(raw)+');window.dispatchEvent(new StorageEvent("storage",{key:'+JSON.stringify(key)+'}))')
  const profile='[aria-label="Brand-facing professional profile"]'
  const reputation='[aria-label="Professional reputation"]'
  const preview='.e06-preview'
  const modal='[aria-label="Published creator portfolio"]'
  const text=(s,value)=>q(s)+'?.innerText.includes('+JSON.stringify(value)+')'
  const visibleSnapshot=()=>js('(()=>{const p='+q(profile)+';const r=p.querySelector('+JSON.stringify(reputation)+').cloneNode(true);r.querySelectorAll("button,nav").forEach(n=>n.remove());return {document:p.querySelector(".c14-document").outerHTML,reputation:r.innerHTML}})()')
  const captures=[]
  for(const pixels of [1440,375]){
    console.log('Testing E06 at',pixels)
    await width(pixels);await page()
    await js('localStorage.clear();sessionStorage.clear()')
    await page();await wait('!!localStorage.getItem('+JSON.stringify(workspace)+')')
    const source='(()=>{const row=JSON.parse(localStorage.getItem('+JSON.stringify(workspace)+'));row.campaigns.push('+JSON.stringify(completed.campaign)+
      ');row.applications.push('+JSON.stringify(completed.application)+');row.professional.deals.push('+JSON.stringify(completed.record)+
      ');localStorage.setItem('+JSON.stringify(workspace)+',JSON.stringify(row));localStorage.setItem('+JSON.stringify(profileKey)+','+
      JSON.stringify(JSON.stringify(published.value))+');localStorage.setItem("ccb:reviews:v1",'+JSON.stringify(reviews.encode())+');})()'
    const seeded=await send('Page.addScriptToEvaluateOnNewDocument',{source});await page()
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:seeded.identifier})
    const role=async name=>{
      await wait('!!'+q('.account-menu'))
      await js(q('.account-menu')+'.open=true')
      await tap(brandButton(name))
      await wait('JSON.parse(localStorage.getItem('+JSON.stringify(workspace)+'))?.role==='+JSON.stringify(name==='Wealthcrafter'?'creator':'brand'))
    }
    const nav=async(label,group)=>{
      if(pixels===375)await tap(q('.mobile-menu-button'))
      if(group){
        const toggle=btn('.nav-group-toggle',group)
        await wait('!!('+toggle+')')
        await js('('+toggle+')?.getAttribute("aria-expanded")==="false" && ('+toggle+').click()')
      }
      await tap(btn('.sidebar .nav-item',label))
    }
    const openPreview=async()=>{await nav('My Portfolio','Business');await tap(btn('.portfolio-actions button','View as Brand'));await wait('!!'+q(preview)) }
    const openActual=async()=>{
      await nav('Discover Creators','Discover')
      const card=all('.creator-card')+'.find(card=>card.textContent.includes("Controlled E06 Creator"))'
      await tap('[...('+card+')?.querySelectorAll("button")??[]].find(b=>b.textContent.trim()==="View portfolio")')
      await wait('!!'+q(modal+' '+reputation))
    }
    const closeActual=()=>tap(q('[aria-label="Close portfolio"]'))
    const snapshotBusiness='JSON.stringify(Object.keys(localStorage).sort().filter(key=>key!=='+JSON.stringify(workspace)+').map(key=>[key,localStorage.getItem(key)]))'
    await openPreview()
    await check('!!'+q(preview+' select')+' && '+q(preview+' select')+'.value==="not-connected"')
    await check(text(profile,'Controlled E06 Creator')+' && '+text(reputation,'5.0 / 5')+' && !'+text(profile,'private@example.test'))
    const initial=await visibleSnapshot()
    const before=await js(snapshotBusiness)
    const protectedWorkspace='(()=>{const {campaigns,applications,professional,savedCreatorsByBrand}=JSON.parse(localStorage.getItem('+JSON.stringify(workspace)+'));return JSON.stringify([campaigns,applications,professional,savedCreatorsByBrand])})()'
    const protectedBefore=await js(protectedWorkspace)
    await fill(preview+' select','connected')
    await check(text(preview,'Connected')+' && !!'+q('[aria-label="Illustrative Brand actions"] button')+' && '+q('[aria-label="Illustrative Brand actions"] button')+'.disabled')
    const switchSamples=await js('(()=>{const el='+q(preview+' select')+';const result=[];for(let i=0;i<8;i++){let t=performance.now();Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set.call(el,i%2?"connected":"not-connected");el.dispatchEvent(new Event("change",{bubbles:true}));void el.offsetWidth;result.push(performance.now()-t)}return result})()')
    captures.push({pixels,switchSamples})
    await js(q('[aria-label="Illustrative Brand actions"] button')+'.click()')
    await check(all(profile+' button')+'.every(b=>b.disabled || b.closest('+JSON.stringify('[aria-label="Review pages"]')+'))')
    assert.equal(await js(snapshotBusiness),before)
    assert.equal(await js(protectedWorkspace),protectedBefore)
    await noOverflow();await capture('connected-'+pixels+'.png')
    await tap(btn(preview+' button','Exit preview'))
    await check('!!'+btn('.portfolio-actions button','View as Brand'))
    await role('FinEdge India');await openActual()
    assert.deepEqual(await visibleSnapshot(),initial)
    await check('!!'+btn(modal+' button','Connect')+' && !'+btn(modal+' button','Message'))
    await closeActual()
    await set('ccb:relationships:v1',JSON.stringify({version:1,entries:links.entries}))
    await openActual();const connected=await visibleSnapshot()
    await check('!!'+btn(modal+' button','Message'))
    await closeActual()
    await role('Wealthcrafter');await openPreview();await fill(preview+' select','connected')
    assert.deepEqual(await visibleSnapshot(),connected)

    await tap(btn(preview+' button','Analytics sharing'))
    const sharing='.c14-editor-section'
    await check('document.activeElement?.innerText.includes("Analytics sharing")')
    const metric=all(sharing+' label')+'.find(l=>l.innerText.includes("Selected completed collaborations"))?.querySelector("input")'
    await tap(metric)
    await tap(btn('.portfolio-actions button','Publish changes'))
    await tap(btn('.portfolio-actions button','View as Brand'))
    await check(text(profile,'Selected completed collaborations'))
    const withMetric=await visibleSnapshot()
    await role('FinEdge India');await openActual()
    assert.deepEqual(await visibleSnapshot(),withMetric)
    await closeActual()
    await role('Wealthcrafter');await openPreview();await tap(btn(preview+' button','Analytics sharing'))
    await tap(metric)
    await tap(btn('.portfolio-actions button','View as Brand'))
    await check('!!'+q(profile)+' && !'+text(profile,'Selected completed collaborations'))
    const noMetric=await visibleSnapshot()
    await role('FinEdge India');await openActual()
    assert.deepEqual(await visibleSnapshot(),noMetric)
    await set('ccb:moderation:v1',reviewRestricted);await check(text(reputation,'No verified reviews yet.'))
    const restricted=await visibleSnapshot()
    await closeActual()
    await role('Wealthcrafter');await openPreview();await check(text(reputation,'No verified reviews yet.'))
    assert.deepEqual(await visibleSnapshot(),restricted)
    await set('ccb:moderation:v1',reversed);await check(text(reputation,'5.0 / 5'))
    await set('ccb:moderation:v1',socialRestricted)
    await check(text(preview,'Profile unavailable to Brands')+' && !'+q(profile))
    await role('FinEdge India');await nav('Discover Creators','Discover')
    await wait('!!'+q('.creator-card'))
    await check('!document.querySelector("main")?.innerText.includes("Controlled E06 Creator")')
    await role('Wealthcrafter');await openPreview()
    await check(text(preview,'Profile unavailable to Brands'))
    await set('ccb:moderation:v1',socialReversed);await check(text(profile,'Controlled E06 Creator'))
    await js(q('.account-menu')+'.open=true')
    await tap(btn('.account-popover button','Log out'))
    await check('!'+q(preview)+' && !!'+q('.quick-login'))
    await page()
    await check('!'+q(preview))
    await js('localStorage.clear();sessionStorage.clear()')
    await page()
  }
  await writeFile('docs/ccb-engineering/E06-view-as-brand/verification/browser-modes.json',JSON.stringify(captures,null,2)+'\n')
})
