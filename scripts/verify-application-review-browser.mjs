import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {initialPortfolio} from '../lib/portfolio-data.ts'
import {initialPortfolioSettings,publishPortfolio} from '../lib/portfolio-projection.ts'

await verifyBrandBrowser('B09-application-review',async ({base,send,js,wait,check,click,width,noOverflow,capture,brandButton})=>{
  await send('Page.enable');await send('Network.enable');await send('Runtime.enable')
  await width(1440)
  await send('Page.navigate',{url:base})
  const select=async (label,value)=>{
    const expr='[...document.querySelectorAll("main label")].find(e=>e.firstChild?.textContent.trim()==='+JSON.stringify(label)+')?.querySelector("select")'
    await wait('!!('+expr+')')
    await js('(()=>{const t='+expr+';t.value='+JSON.stringify(value)+';t.dispatchEvent(new Event("change",{bubbles:true}))})()')
  }
  const workspace=async(name,role)=>{
    await wait('!!document.querySelector(".account-menu summary")')
    await js('document.querySelector(".account-menu").open=true')
    await wait(brandButton(name)+'!==undefined')
    await js(brandButton(name)+'.click()')
    await wait('!!document.querySelector('+JSON.stringify('.sidebar[aria-label="'+role+' workspace navigation"]')+')')
  }
  const nav=label=>click('.sidebar .nav-item',label)
  const storage='ccb-india-demo-v1'
  const baseCampaign={id:'b09-main',title:'B09 selection fixture',brand:'FinEdge India',category:'Finance',city:'Mumbai',description:'Controlled application review fixture.',objective:'Awareness',
    budget:456789,creators:1,status:'Open',deadline:'2027-05-20',startDate:'2027-05-21',endDate:'2027-05-30',timezone:'Asia/Kolkata',revision:1,requirementsRevision:2,
    requiredFormats:['Reel'],deliverableRequirements:[{id:'reel',format:'reel',quantityPerCreator:2}]}
  const withdrawal={...baseCampaign,id:'b09-withdraw',title:'B09 withdrawal fixture',creators:2}
  const app=(id,creatorId,creator,campaign,status)=>({id,creatorId,creator,campaignId:campaign.id,campaign:campaign.title,brand:campaign.brand,status,rate:12000,submittedRequirementsRevision:1,
    stageHistory:[{status:'Under review',at:'2026-12-09T09:00:00Z',note:'PRIVATE-DECISION-NOTE'}]})
  const records=[app('b09-owner','creator-owner','B09 Applicant',baseCampaign,'Under review'),
    app('b09-peer','creator-1','Ananya Rao',baseCampaign,'Shortlisted'),app('b09-withdrawal','creator-owner','B09 Applicant',withdrawal,'Under review'),
    app('b09-review-1','creator-2','Bulk Applicant One',withdrawal,'Shortlisted'),
    app('b09-review-2','creator-3','Bulk Applicant Two',withdrawal,'Shortlisted')]
  const owner={id:'creator-owner',handle:initialPortfolio.handle}
  const policy={...initialPortfolioSettings(owner.id),selectedSections:['expertise','services','analytics'],selectedMetrics:['followers']}
  const release=publishPortfolio({...initialPortfolio,name:'B09 published profile',skills:['Shared B09 skill'],services:['Reel']},policy,owner,[])
  if(!release.ok)throw Error('Could not publish fixture')
  const releaseKey='ccb-india-demo-v1:portfolio:v2'
  const store=async (value,event=true)=>js('(()=>{const key='+JSON.stringify(releaseKey)+';localStorage.setItem(key,'+JSON.stringify(JSON.stringify(value))+');'+(event?'window.dispatchEvent(new StorageEvent("storage",{key}));':'')+'})()')
  await wait('!!localStorage.getItem('+JSON.stringify(storage)+')')
  await js('(()=>{const k='+JSON.stringify(storage)+',s=JSON.parse(localStorage.getItem(k));s.campaigns.push(...'+JSON.stringify([baseCampaign,withdrawal])+');s.applications.push(...'+JSON.stringify(records)+');localStorage.setItem(k,JSON.stringify(s))})()')
  await store(release.value,false)
  await send('Page.navigate',{url:base})
  await workspace('FinEdge India','brand')
  await nav('Applications')
  await select('Campaign','b09-main')
  await check('document.querySelector(".b09-review").innerText.includes("2 received")')
  await check('document.querySelector(".b09-review").innerText.includes("1 of 1 creator slots remaining")')
  const applicant=(name)=>'[...document.querySelectorAll(".b09-applicant")].find(e=>e.innerText.includes('+JSON.stringify(name)+'))'
  const row=applicant('B09 Applicant')
  const action=(expression,label)=>js('[...('+expression+').querySelectorAll("button")].find(b=>b.innerText.trim()==='+JSON.stringify(label)+').click()')
  const summary=expression=>js('('+expression+').querySelector("summary").click()')
  await summary(row)
  await check('('+row+').innerText.includes("Applied under earlier requirements")')
  await check('('+row+').innerText.includes("Evidence coverage") && ('+row+').innerText.includes("Needs confirmation")')
  await select('Status','Shortlisted')
  await check('document.querySelectorAll(".b09-applicant").length===1')
  await select('Status','')
  await select('Order','compatibility')
  await js('(()=>{const input=document.querySelector(".b09-review input[type=search]");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"ANANYA");input.dispatchEvent(new Event("input",{bubbles:true}))})()')
  await check('document.querySelectorAll(".b09-applicant").length===1 && !!('+applicant('Ananya Rao')+')')
  await js('(()=>{const input=document.querySelector(".b09-review input[type=search]");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"");input.dispatchEvent(new Event("input",{bubbles:true}))})()')
  await action(row,'Shortlist applicant')
  await check('document.querySelector(".b09-confirmation").open && document.activeElement.textContent==="Cancel"')
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
  await check('!document.querySelector(".b09-confirmation").open')
  await action(row,'Shortlist applicant');await click('.b09-confirmation button','Confirm decision')
  await check('('+row+').innerText.includes("Shortlisted")')
  await js('document.querySelectorAll(".b09-applicant input[type=checkbox]").forEach(input=>input.click())')
  await click('.b09-review button','Select applicants')
  await check('document.querySelector(".b09-review").innerText.includes("exceeds the 1 remaining creator slots")')
  await check('JSON.parse(localStorage.getItem('+JSON.stringify(storage)+')).applications.filter(x=>["b09-owner","b09-peer"].includes(x.id)&&x.status==="Shortlisted").length===2')
  await click('.b09-review button','Compare checked')
  await check('document.querySelector(".b04-selection").innerText.includes("Ananya Rao")')
  await nav('Applications');await select('Campaign','b09-main');await summary(row)
  await action(row,'View profile and evaluation')
  await check('document.querySelector(".b05-heading h2").innerText==="B09 published profile"')
  await nav('Applications');await select('Campaign','b09-main');await summary(row)
  await check('('+row+').innerText.includes("Shared B09 skill")')
  await store({...release.value,disclosure:{...policy,selectedSections:['services'],selectedMetrics:[]}})
  await check('!document.querySelector(".b09-review").innerText.includes("Shared B09 skill")')
  await store({...release.value,published:false})
  await check('('+row+').innerText.includes("Current public profile is unavailable")')
  await action(row,'Select applicant')
  await check('document.querySelector(".b09-confirmation").innerText.includes("still needs confirmation")')
  await click('.b09-confirmation button','Confirm decision')
  await check('('+row+').innerText.includes("Accepted") && document.querySelector(".b09-review").innerText.includes("0 of 1 creator slots remaining")')
  await check('(()=>{const d=JSON.parse(localStorage.getItem('+JSON.stringify(storage)+')).professional.deals.filter(x=>x.applicationId==="b09-owner");return d.length===1&&d[0].agreed===0&&d[0].paid===0&&d[0].workflow.scopeConfirmed!==true})()')
  await action(applicant('Ananya Rao'),'Select applicant')
  await check('document.querySelector(".b09-review").innerText.includes("exceeds the 0 remaining creator slots")')
  await noOverflow();await capture('applications-desktop.png')
  await width(375);await noOverflow();await capture('applications-mobile.png');await width(1440)
  await send('Page.navigate',{url:base});await workspace('UrbanLeaf Studio','brand');await nav('Applications')
  await check('!document.querySelector(".b09-review").innerText.includes("B09 selection fixture")')
  await workspace('Wealthcrafter','creator')
  const business='[...document.querySelectorAll(".nav-group-toggle")].find(e=>e.textContent.trim()==="Business")'
  await js('if(('+business+').getAttribute("aria-expanded")==="false")('+business+').click()')
  await nav('My Applications')
  const creatorRows='document.querySelector(".creator-application-history")'
  await check(creatorRows+'.innerText.includes("B09 selection fixture") && '+creatorRows+'.innerText.includes("Accepted")')
  await js('[...'+creatorRows+'.querySelectorAll("summary")].forEach(e=>e.click())')
  await check('!(/4,56,789|456789|PRIVATE-DECISION-NOTE/).test('+creatorRows+'.innerText)')
  const withdrawalRow='[...'+creatorRows+'.querySelectorAll("tr")].find(row=>row.innerText.includes("B09 withdrawal fixture"))'
  const withdrawing=action(withdrawalRow,'Withdraw application')
  await new Promise(resolve=>setTimeout(resolve,250))
  await send('Page.handleJavaScriptDialog',{accept:true})
  await withdrawing
  await check('('+withdrawalRow+').innerText.includes("Withdrawn")')
  await workspace('FinEdge India','brand');await nav('Applications');await select('Campaign','b09-withdraw')
  await check('document.querySelector(".b09-review").innerText.includes("1 withdrawn")')
  await select('Status','Shortlisted')
  await check('document.querySelectorAll(".b09-applicant").length===2')
  await js('document.querySelectorAll(".b09-applicant input[type=checkbox]").forEach(input=>input.click())')
  await click('.b09-review button','Reject applicants')
  await check('document.querySelector(".b09-confirmation").innerText.includes("Bulk Applicant One") && document.querySelector(".b09-confirmation").innerText.includes("Bulk Applicant Two")')
  await click('.b09-confirmation button','Confirm decision')
  await check('document.querySelector(".b09-review").innerText.includes("2 rejected")')
  await select('Status','')
  await select('Campaign','b09-main')
  await action(applicant('Ananya Rao'),'Reject applicant')
  await click('.b09-confirmation button','Confirm decision')
  await check('('+applicant('Ananya Rao')+').innerText.includes("Rejected")')
  await js('(()=>{const k='+JSON.stringify(storage)+',s=JSON.parse(localStorage.getItem(k));const c=s.campaigns.find(row=>row.id==="b09-main");c.revision++;c.requirementsRevision++;c.deliverableRequirements[0].quantityPerCreator=3;localStorage.setItem(k,JSON.stringify(s))})()')
  await send('Page.navigate',{url:base});await workspace('FinEdge India','brand');await nav('Applications');await select('Campaign','b09-main')
  await check('document.querySelector(".b09-review").innerText.includes("revision 3") && document.querySelector(".b09-review").innerText.includes("3 reel")')
  await check('('+row+').innerText.includes("Accepted")')
})
