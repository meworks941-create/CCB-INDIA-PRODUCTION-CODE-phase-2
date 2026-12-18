import assert from 'node:assert/strict'
import { verifyBrandBrowser } from './brand-browser-harness.mjs'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { initialPortfolioSettings, publishPortfolio } from '../lib/portfolio-projection.ts'
import { portfolioOwner } from '../lib/portfolio-consumers.ts'
import { emptyWorkflow } from '../lib/collaborations/workflow.ts'
import { initialProfessionalState } from '../lib/professional-data.ts'

await verifyBrandBrowser('B05-creator-evaluation',async({base,send,js,width,wait,click,check,noOverflow,capture,brandButton})=>{
  const nav=s=>click('.sidebar .nav-item',s)
  const screen='.b05-evaluation'
  const body=s=>check('document.querySelector(".b05-evaluation")?.innerText.includes('+JSON.stringify(s)+')')
  const absent=s=>check('!document.querySelector(".b05-evaluation")?.innerText.includes('+JSON.stringify(s)+')')
  const pick=id=>js('(()=>{let el=document.querySelector(".b05-evaluation select");el.value='+JSON.stringify(id)+';el.dispatchEvent(new Event("change",{bubbles:true}))})()')
  const workspace=async name=>{await js('document.querySelector(".account-menu summary").click()');await wait(brandButton(name)+'!==undefined');await js(brandButton(name)+'.click()');await wait('!document.querySelector(".account-menu")?.open')}
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable')
  await width(1440); await send('Page.navigate',{url:base}); await wait('!!document.querySelector(".account-menu summary")')
  await workspace('FinEdge India');await nav('Discover Creators');await wait('!!document.querySelector(".b02-search article button")')
  await click('.b02-search article button','View profile'); await click('.creator-profile-drawer button','Evaluate creator')
  await body('Dated performance evidence is unavailable');await body('Prices and future booking capacity require separate confirmation.')
  await click(screen+' button','View profile');await check('!!document.querySelector(".creator-profile-drawer")')
  await js('document.querySelector(".creator-profile-drawer button.drawer-close").click()')
  await check('!document.querySelector(".creator-profile-drawer")')
  await click(screen+' button','Compare')
  await nav('Creator Comparison');await wait('!!document.querySelector(".b04-selection button")')
  await click('.b04-selection button','View profile');await click('.creator-profile-drawer button','Evaluate creator');await body('Historical delivery')
  await nav('Recommended Creators');await click('.b03-matching button','Try example brief');await click('.b03-matching article button','View profile')
  await click('.creator-profile-drawer button','Evaluate creator');await body('Audience composition')
  const status=await js('document.querySelector(".b05-heading button[aria-pressed]").getAttribute("aria-pressed")')
  await js('document.querySelector(".b05-heading button[aria-pressed]").click()')
  await check('document.querySelector(".b05-heading button[aria-pressed]").getAttribute("aria-pressed")!=='+JSON.stringify(status))
  await click(screen+' button','Open fictional worked example')
  for(const label of ['Marigold Studio','6,000 median views','4% weighted engagement per reach','6.25%','5 followers per day','Effective category count 1.85','49.02%–94.33%','12 comparable CCB creators','8 of 10 dated completions']) await body(label)
  await wait('!document.querySelector(".toast")');await noOverflow();await capture('desktop-1440.png')
  await width(375);await noOverflow();await body('4% weighted engagement per reach');await js('window.scrollTo(0,0);document.querySelector("main").scrollTop=0');await capture('mobile-375.png')
  await js('document.querySelector(".b05-evaluation button").focus()')
  await check('document.activeElement.matches(".b05-evaluation button")')
  for(const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32})
  await absent('Marigold Studio');await width(1440)
  const id='b05-controlled-completion'
  const flow=emptyWorkflow({ownerCreatorId:portfolioOwner.id,sourceKind:'internal',brandId:'FinEdge India',opportunityId:'b05-fixture',provenance:'accepted-application',at:'2026-11-15T12:00:00Z'})
  const record={...initialProfessionalState.deals[0],id,status:'Completed',workflow:{...flow,lifecycle:'completed',scopeConfirmed:true}}
  const key='ccb-india-demo-v1:portfolio:v2'
  const policy={...initialPortfolioSettings(portfolioOwner.id),selectedMetrics:['completedCollaborations'],selectedCollaborationIds:[id],
    selectedSections:['expertise','collaborations','analytics']}
  const publication=publishPortfolio({...initialPortfolio,name:'B05 Published Fixture',skills:['Storyboarding']},policy,portfolioOwner,[])
  assert.ok(publication.ok)
  const store=async value=>js('(()=>{let key='+JSON.stringify(key)+';localStorage.setItem(key,'+JSON.stringify(JSON.stringify(value))+');window.dispatchEvent(new StorageEvent("storage",{key}))})()')
  await js('localStorage.setItem('+JSON.stringify(key)+','+JSON.stringify(JSON.stringify(publication.value))+')')
  await js('(()=>{const key="ccb-india-demo-v1",s=JSON.parse(localStorage.getItem(key));s.professional.deals.push('+JSON.stringify(record)+');localStorage.setItem(key,JSON.stringify(s))})()')
  await send('Page.navigate',{url:base});await wait('document.querySelector("main h1")?.textContent.includes("FinEdge")')
  await nav('Creator Evaluation');await pick(portfolioOwner.id);await body('Storyboarding');assert.ok(await js('JSON.parse(localStorage.getItem("ccb-india-demo-v1")).professional.deals.some(r=>r.id==="b05-controlled-completion" && r.workflow?.lifecycle==="completed")'),'controlled record restored');await body('1 selected completed collaboration')
  await store({...publication.value,disclosure:{...policy,selectedMetrics:[]}});await absent('1 selected completed collaboration')
  await send('Page.navigate',{url:base});await wait('document.querySelector("main h1")?.textContent.includes("FinEdge")')
  await nav('Creator Evaluation');await body('B05 Published Fixture');await absent('1 selected completed collaboration');await body('Benchmark unavailable')
  await store({...publication.value,published:false});await body('Choose a discoverable creator');await absent('Storyboarding')
  await check('!sessionStorage.getItem("ccb:b05:creator:FinEdge India")')
  await workspace('Wealthcrafter');await check('!document.querySelector(".b05-evaluation")')
  await wait('document.querySelector(".sidebar")?.getAttribute("aria-label")==="creator workspace navigation"')
  await js('[...document.querySelectorAll(".sidebar button")].find(b=>b.textContent.trim()==="Business").click()');await nav('My Portfolio');await click('details.c14-editor-section summary','Analytics sharing')
  const boxes='[...document.querySelectorAll(".c14-metric-group")].find(el=>el.querySelector("legend")?.textContent==="Brand evaluation details").querySelectorAll("input")'
  await check('Array.from('+boxes+').every(x=>!x.checked)');await js(boxes+'[0].click()')
  await check('JSON.parse(localStorage.getItem('+JSON.stringify(key)+')).disclosure.evaluationGrants.includes("growthTrend")')
  await click('button.c14-publish-action','Publish portfolio')
  await check('JSON.parse(localStorage.getItem('+JSON.stringify(key)+')).publishedSnapshot?.evaluationGrants.includes("growthTrend")')
  await js(boxes+'[0].click()')
  await check('!JSON.parse(localStorage.getItem('+JSON.stringify(key)+')).disclosure.evaluationGrants.length')
  await workspace('UrbanLeaf Studio');await nav('Creator Evaluation');await body('Choose a discoverable creator');await noOverflow()
})

