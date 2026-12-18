import assert from 'node:assert/strict'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {initialPortfolio} from '../lib/portfolio-data.ts'
import {initialPortfolioSettings,publishPortfolio} from '../lib/portfolio-projection.ts'
import {portfolioOwner} from '../lib/portfolio-consumers.ts'
await verifyBrandBrowser('B03-creator-matching',async({base,send,js,width,wait,click,check,noOverflow,capture,brandButton})=>{
  const body=s=>check('document.querySelector(".b03-matching")?.innerText.includes('+JSON.stringify(s)+')')
  const press=s=>click('.b03-matching button',s)
  const change=async(selector,value)=>js('(()=>{const el=document.querySelector('+JSON.stringify(selector)+');Object.getOwnPropertyDescriptor(el.tagName==="INPUT"?HTMLInputElement.prototype:HTMLSelectElement.prototype,"value").set.call(el,'+JSON.stringify(value)+');el.dispatchEvent(new Event(el.tagName==="INPUT"?"input":"change",{bubbles:true}));})()')
  const key=async()=>{for(const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27})}
  await send('Runtime.enable');await send('Page.enable');await send('Network.enable')
  await width(1440);await send('Page.navigate',{url:base});await wait('!!document.querySelector(".account-menu summary")')
  await js('document.querySelector(".account-menu summary").click()');await wait(brandButton('FinEdge India')+'!==undefined');await js(brandButton('FinEdge India')+'.click()')
  await check('document.querySelector("main h1")?.textContent==="FinEdge India"')
  await click('.sidebar button','Recommended Creators');await body('Generate matches')
  await click('.sidebar button','Campaign Planner')
  await click('[role=tab]','Creator matching');await body('Generate matches')
  await press('Find matches');await body('Complete each campaign requirement')
  await press('Try example brief');await body('Recommended (3)');await body('Outside requirements (21)');await body('100% observed fit')
  await click('.b03-matching summary','Worked example');await body('70.25% with 100% coverage');await click('.b03-matching summary','Worked example')
  await noOverflow();await capture('desktop-1440.png')
  await press('View profile');await check('!!document.querySelector(".creator-profile-drawer")');await key();await check('!document.querySelector(".creator-profile-drawer")')
  for(const n of [1,2]){
    const selector='.b03-matching article .creator-card-actions-buttons button:nth-child('+(n+1)+')'
    const old=await js('document.querySelector('+JSON.stringify(selector)+').getAttribute("aria-pressed")')
    await js('document.querySelector('+JSON.stringify(selector)+').click()');await check('document.querySelector('+JSON.stringify(selector)+').getAttribute("aria-pressed")!== '+JSON.stringify(old))
  }
  await change('.b03-rule input','Travel');await press('Find matches');await body('0% observed fit')
  await change('.b03-rule select','price');await change('.b03-rule label:nth-of-type(2) select','required');await change('.b03-rule input','10000');await press('Find matches')
  await press('Needs confirmation');await body('Requires confirmation');await width(375);await noOverflow()
  await js(`document.querySelector('[aria-label="Match groups"]').scrollIntoView({block:'start'})`)
  await capture('mobile-confirmation-375.png')
  await change('.b03-rule select','category');await change('.b03-rule label:nth-of-type(2) select','required');await change('.b03-rule input','Woodwork');await press('Find matches')
  await body('Outside requirements (24)');await body('No creators in this group')
  const settings=initialPortfolioSettings(portfolioOwner.id)
  const published=publishPortfolio({...initialPortfolio,name:'B03 Published Fixture',categories:['Woodwork']},settings,portfolioOwner,[])
  assert.ok(published.ok)
  const update=async data=>js('(()=>{const key="ccb-india-demo-v1:portfolio:v2";localStorage.setItem(key,'+JSON.stringify(JSON.stringify(data))+');window.dispatchEvent(new StorageEvent("storage",{key}));})()')
  await update(published.value);await press('Limited evidence');await body('B03 Published Fixture')
  await update({...published.value,disclosure:{...settings,selectedSections:[]}})
  await body('Needs confirmation (1)');await press('Needs confirmation');await body('B03 Published Fixture')
  await press('View profile');await check('!!document.querySelector(".creator-profile-drawer")')
  await update({...published.value,published:false});await body('Needs confirmation (0)');await check('!document.querySelector(".creator-profile-drawer")');await noOverflow()
})
