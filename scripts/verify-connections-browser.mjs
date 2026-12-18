import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {initialPortfolio} from '../lib/portfolio-data.ts'
import {initialPortfolioSettings,publishPortfolio} from '../lib/portfolio-projection.ts'
import {executionFixture} from '../tests/fixtures/execution.mjs'

const owner={id:'creator-owner',handle:initialPortfolio.handle}
const person='E02 Fixture Creator', organization='FinEdge India'
const policy={...initialPortfolioSettings(owner.id),selectedSections:['analytics','expertise'],selectedMetrics:['followers']}
const published=publishPortfolio({...initialPortfolio,name:person,skills:['Controlled E02 expertise']},policy,owner,[])
assert.ok(published.ok)
const portfolioKey='ccb-india-demo-v1:portfolio:v2', store='ccb-india-demo-v1'
const example=executionFixture({id:'e02-obligation',single:true})
await verifyBrandBrowser('E02-connections',async({base,send,js,wait,check,width,noOverflow,capture,brandButton})=>{
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable')
  const q=s=>'document.querySelector('+JSON.stringify(s)+')'
  const all=s=>'[...document.querySelectorAll('+JSON.stringify(s)+')]'
  const button=(s,label)=>all(s)+'.find(b=>b.textContent.trim()==='+JSON.stringify(label)+')'
  const tap=async(expr)=>{try{await wait('!!('+expr+')')}catch(e){console.error(await js('document.querySelector("main")?.innerText.slice(0,1400)'));throw e};await js('('+expr+').click()')}
  const publish=async value=>js('localStorage.setItem('+JSON.stringify(portfolioKey)+','+JSON.stringify(JSON.stringify(value))+');window.dispatchEvent(new StorageEvent("storage",{key:'+JSON.stringify(portfolioKey)+'}))')
  for(const pixels of [1440,375]){
    console.log('Testing relationship workflows at',pixels)
    await width(pixels);await send('Page.navigate',{url:base})
    for(let i=0;i<120 && !await js('!!'+q('.account-menu'));i++)await delay(250)
    await wait('!!'+q('.account-menu'))
    await js('localStorage.clear();sessionStorage.clear()')
    await send('Page.navigate',{url:base})
    await wait('!!localStorage.getItem('+JSON.stringify(store)+') && !!'+q('.account-menu'))
    await publish(published.value)
    const seeded=await send('Page.addScriptToEvaluateOnNewDocument',{source:'(()=>{const s=JSON.parse(localStorage.getItem("ccb-india-demo-v1"));s.campaigns.push('+JSON.stringify({...example.campaign,status:'Active'})+');s.applications.push('+JSON.stringify(example.application)+');s.professional.deals.push('+JSON.stringify(example.record)+');localStorage.setItem("ccb-india-demo-v1",JSON.stringify(s))})()'})
    await send('Page.navigate',{url:base})
    await wait('!!'+q('.account-menu'))
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:seeded.identifier})
    const workspace=async(side)=>{
      await wait('!!'+q('.account-menu'))
      await js(q('.account-menu')+'.open=true')
      await tap(brandButton(side==='brand'?organization:'Wealthcrafter'))
      await wait('!!'+q('.sidebar[aria-label="'+side+' workspace navigation"]'))
    }
    const nav=async(label,group)=>{
      if(pixels===375)await tap(q('.mobile-menu-button'))
      if(group)await js(button('.nav-group-toggle',group)+'?.getAttribute("aria-expanded")==="false" && '+button('.nav-group-toggle',group)+'.click()')
      await tap(button('.sidebar .nav-item',label))
    }
    const connections=async(side)=>{await workspace(side);await nav('Connections');await wait('!!'+q('.e02-workspace .audience-tabs'))}
    const tab=name=>tap(button('.e02-workspace .audience-tabs button',name))
    const row=name=>all('.e02-row')+'.find(x=>x.querySelector("h3").textContent==='+JSON.stringify(name)+')'
    const status=(name,label)=>check('('+row(name)+')?.querySelector(".e02-actions>span")?.textContent==='+JSON.stringify(label))
    const act=async(name,label,confirm=false)=>{
      const expr='[...(('+row(name)+')?.querySelectorAll("button")??[])].find(b=>b.textContent==='+JSON.stringify(label)+')'
      await wait('!!('+expr+')')
      if(!confirm){await tap(expr);return}
      const clicked=js('('+expr+').click()')
      for(let i=0;i<30;i++){await delay(80);try{await send('Page.handleJavaScriptDialog',{accept:true});break}catch(e){if(!String(e).includes('No dialog'))throw e}}
      await clicked
    }
    await workspace('brand');await nav('Discover Creators')
    const card=all('.creator-card')+'.find(x=>x.textContent.includes('+JSON.stringify(person)+'))'
    const fromCard=label=>'[...(('+card+')?.querySelectorAll("button")??[])].find(b=>b.textContent.toLowerCase().includes('+JSON.stringify(label)+'))'
    await tap(fromCard('portfolio'));await wait('!!'+q('[aria-label="Published creator portfolio"]'))
    await tap(button('[aria-label="Published creator portfolio"] button','Connect'))
    await check(q('[aria-label="Published creator portfolio"] .e02-actions>span')+'?.textContent==="Sent"')
    await tap(q('[aria-label="Close portfolio"]'))
    await connections('creator');await tab('Received');await status(organization,'Received')
    await act(organization,'Accept request');await tab('Connected');await status(organization,'Connected')
    await connections('brand');await tab('Connected');await status(person,'Connected')
    await act(person,'Professional profile');await check(q('.e02-row section')+'?.innerText.includes("Connected since")')
    await noOverflow();await capture('connected-'+pixels+'.png')
    // Change the canonical publication policy while both sides are still connected.
    await nav('Discover Creators');await tap(fromCard('portfolio'))
    const dlg=q('[aria-label="Published creator portfolio"]')
    await check(dlg+'?.innerText.includes("Controlled E02 expertise")')
    await publish({...published.value,disclosure:{...policy,selectedMetrics:[],selectedSections:[]}})
    await check(dlg+' && !'+dlg+'.innerText.includes("Controlled E02 expertise")&&!'+dlg+'.innerText.toLowerCase().includes("followers")')
    await tap(q('[aria-label="Close portfolio"]'))
    await check('('+card+')?.innerText.includes("Followers unavailable")')
    const search=q('input[aria-label="Search creators"]')
    await js('(()=>{const el='+search+';Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"Controlled E02 expertise");el.dispatchEvent(new Event("input",{bubbles:true}))})()')
    await check(q('main')+'?.innerText.includes("No creators match")')
    await connections('brand');await tab('Connected');await act(person,'Remove connection',true)
    await connections('creator');await act(organization,'Connect')
    await connections('brand');await tab('Received');await act(person,'Decline request',true)
    await tab('Discover');await status(person,'Declined')
    await connections('creator');await status(organization,'Declined')
    await act(organization,'Connect');await tab('Sent');await act(organization,'Withdraw request',true)
    await send('Page.navigate',{url:base});await connections('creator');await status(organization,'Withdrawn')
    await act(organization,'Connect');await connections('brand');await tab('Received');await act(person,'Accept request')
    await tab('Connected');await act(person,'Block account',true);await tab('Blocked accounts');await status('Creator account','Blocked by you')
    await capture('blocked-'+pixels+'.png')
    await tab('Discover');await check('!('+row(person)+')')
    await nav('Discover Creators');await wait('!!'+q('.creator-card'));await check('!('+card+')')
    await nav('Content Approvals','Manage')
    const obligation=q('[data-testid="b11-execution"]')+'?.textContent.includes('+JSON.stringify(example.campaign.title)+')'
    try{await check(obligation)}catch(e){console.error(await js('JSON.stringify({page:document.querySelector("main")?.innerText.slice(-900),fixtures:JSON.parse(localStorage.getItem("ccb-india-demo-v1")).professional.deals.map(r=>r.campaign)})'));throw e}
    await send('Page.navigate',{url:base+'/portfolio/'+owner.handle.replace(/^@/,'')})
    await check('document.body?.innerText.includes("Portfolio unavailable")')
    await send('Page.navigate',{url:base})
    await connections('creator');await check('!('+row(organization)+')')
    await tab('Blocked accounts');await check('!('+row(organization)+')')
    await connections('brand');await tab('Blocked accounts');await act('Creator account','Unblock account',true)
    await tab('Connected');await check('!('+row(person)+')')
    await tab('Discover');await status(person,'Available');await act(person,'Connect');await status(person,'Sent')
    await js('sessionStorage.setItem("ccb:trust-access:session","demo-nila")')
    const url=base+'/portfolio/'+owner.handle.replace(/^@/,'')
    await send('Page.navigate',{url})
    await check('document.body?.innerText.includes("Portfolio unavailable")')
    await js('sessionStorage.removeItem("ccb:trust-access:session")')
    await send('Page.navigate',{url})
    await check('document.querySelector(".c14-document h1")?.textContent==='+JSON.stringify(person))
    await js('localStorage.removeItem("ccb-india-demo-v1")')
  }
})

