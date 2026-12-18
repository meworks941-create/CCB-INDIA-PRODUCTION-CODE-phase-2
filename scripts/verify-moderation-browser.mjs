import { writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { verifyBrandBrowser } from './brand-browser-harness.mjs'
import { RelationshipIndex } from '../lib/connections/model.ts'
import { Conversation } from '../lib/messaging/model.ts'
import { ReviewIndex } from '../lib/reputation/model.ts'
import { reviewCompletion } from '../lib/reputation/eligibility.ts'
import { indexExecution } from '../lib/collaborations/execution-view.ts'
import { executionFixture, step, submitUnit, reviewUnit } from '../tests/fixtures/execution.mjs'

const at='2026-12-10T11:00:00.000Z', workspaceKey='ccb-india-demo-v1'
const creator={user:'demo-creator',side:'creator',participant:'creator-owner'}
const brand={user:'demo-finedge',side:'brand',participant:'brand-demo-finedge-india'}
const pair={creator:creator.participant,org:brand.participant}
const authority={actor:()=>true,creator:()=>true,organization:()=>true}
const relationships=new RelationshipIndex()
relationships.apply(authority,brand,pair,{action:'request',operation:'e05-request',revision:0,attempt:null},at)
relationships.apply(authority,creator,pair,{action:'accept',operation:'e05-accept',revision:1,attempt:'e05-request'},at)
const thread=new Conversation(pair)
for(const [i,text] of ['Selected message evidence for the case','Unrelated private text for confidentiality check'].entries()){
  thread.send({actor:brand,authority,relationships},{text,operation:'e05-message-'+i,connectionRevision:2},at)
}
const complete=step(reviewUnit(submitUnit(step(executionFixture({id:'e05-reviewed',single:true}),{kind:'start'},'start'),0),0),{kind:'finish'},'finish')
const ongoing=executionFixture({id:'e05-ongoing',single:true})
const execution=indexExecution([complete.campaign],[complete.application],[complete.record])
const reviews=new ReviewIndex()
for(const [actor,rating,text,operation] of [[brand,5,'Preserved original review', 'e05-brand-review'],[creator,3,'Reciprocal review', 'e05-creator-review']]){
  reviews.submit(authority,actor,id=>reviewCompletion(execution,id),complete.record.id,{rating,text,operation},Date.parse(at))
}

await verifyBrandBrowser('E05-moderation',async({base,send,js,wait,check,width,noOverflow,capture,brandButton})=>{
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable')
  const q=s=>'document.querySelector('+JSON.stringify(s)+')'
  const all=s=>'[...document.querySelectorAll('+JSON.stringify(s)+')]'
  const btn=(selector,text)=>all(selector).concat('.find(b=>b.textContent.trim()===',JSON.stringify(text),')')
  const has=(selector,text)=>q(selector)+'?.innerText.includes('+JSON.stringify(text)+')'
  const tap=async expr=>{await wait('!!('+expr+') && !('+expr+').disabled');await js('('+expr+').click()')}
  const fill=async(selector,value)=>{
    const e=q(selector)
    await wait('!!'+e)
    await js('(()=>{const el='+e+';Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value").set.call(el,'+JSON.stringify(value)+');el.dispatchEvent(new Event(el instanceof HTMLSelectElement?"change":"input",{bubbles:true}))})()')
  }
  const go=async path=>{await send('Page.navigate',{url:base+path});await wait('document.readyState==="complete"')}
  const confirm=async expr=>{
    await wait('!!('+expr+')')
    const clicked=js('('+expr+').click()')
    for(let i=0;i<30;i++){
      await delay(80)
      try {await send('Page.handleJavaScriptDialog',{accept:true});break}
      catch(error){if(!String(error).includes('No dialog'))throw error}
    }
    await clicked
  }
  const shell='[aria-label="Reports and moderation"]', casePanel='[aria-label="Moderation case"]'
  const reportDialog='dialog[open]', reporterHistory='[aria-label="Submitted reports"]'
  const adminEnabled=process.env.CCB_E05_RELEASE!=='1'
  for(const pixels of [1440,375]){
    console.log('Testing E05 workflows at',pixels, adminEnabled?'development':'optimized')
    await width(pixels);await go('/')
    await wait('!!'+q('.account-menu'))
    await js('localStorage.clear();sessionStorage.clear()')
    await go('/');await wait('!!localStorage.getItem('+JSON.stringify(workspaceKey)+')')
    const data=[complete,ongoing]
    const source='(()=>{const row=JSON.parse(localStorage.getItem('+JSON.stringify(workspaceKey)+'));row.campaigns.push(...'+
      JSON.stringify(data.map(f=>({...f.campaign,status:'Active'})))+');row.applications.push(...'+
      JSON.stringify(data.map(f=>f.application))+');row.professional.deals.push(...'+JSON.stringify(data.map(f=>f.record))+
      ');localStorage.setItem('+JSON.stringify(workspaceKey)+',JSON.stringify(row));localStorage.setItem("ccb:relationships:v1",'+
      JSON.stringify(JSON.stringify({version:1,entries:relationships.entries}))+');localStorage.setItem('+JSON.stringify('ccb:messages:v1:'+thread.id)+','+
      JSON.stringify(thread.encode())+');localStorage.setItem("ccb:reviews:v1",'+JSON.stringify(reviews.encode())+');})()'
    const seeded=await send('Page.addScriptToEvaluateOnNewDocument',{source})
    await go('/');await wait('!!'+q('.account-menu'))
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:seeded.identifier})
    const nav=async(label,group)=>{
      if(pixels===375)await tap(q('.mobile-menu-button'))
      if(group){
        const toggle=btn('.nav-group-toggle',group)
        await wait('!!('+toggle+')')
        await js('('+toggle+')?.getAttribute("aria-expanded")==="false" && ('+toggle+').click()')
      }
      await tap(btn('.sidebar .nav-item',label))
    }
    const role=async(name)=>{
      await wait('!!'+q('.account-menu'))
      await js(q('.account-menu')+'.open=true')
      await tap(brandButton(name))
      await wait('JSON.parse(localStorage.getItem('+JSON.stringify(workspaceKey)+'))?.role==='+JSON.stringify(name==='Wealthcrafter'?'creator':'brand'))
    }
    const report=async(category,text)=>{
      await fill(reportDialog+' select',category)
      await fill(reportDialog+' textarea',text)
      await tap(btn(reportDialog+' button','Submit report'))
      await check(has(reportDialog,'Report received.'))
      const id=await js(q(reportDialog+' strong')+'.innerText')
      await tap(btn(reportDialog+' button','Close'))
      return id
    }
    const admin=async(id)=>{
      if(!await js('location.pathname==="/demo-admin"'))await go('/demo-admin')
      await wait('!!'+q('input[type=password]')+' || !!'+q('[aria-label="Trust and Access sections"]'))
      if(await js('!!'+q('input[type=password]'))){
        await fill('input[type=password]','ReviewerDemo1!')
        await tap(btn('button','Sign in as demo reviewer'))
      }
      await tap(btn('[aria-label="Trust and Access sections"] button','Reports & Moderation'))
      if(id) {
        await fill(shell+' input',id)
        await tap(btn(shell+' button','Open '+id))
      }
    }
    const action=async(kind,reason,restriction)=>{
      await fill(casePanel+' [aria-label="Reviewer findings"] select',kind)
      if(restriction)await fill(casePanel+' [aria-label="Reviewer findings"] label:nth-of-type(2) select',restriction)
      if(reason)await fill(casePanel+' textarea',reason)
      if(['resolve','dismiss','restrict-review','restrict-social','reverse','warn','reopen'].includes(kind))
        await confirm(btn(casePanel+' button','Record action'))
      else await tap(btn(casePanel+' button','Record action'))
      await check(has(casePanel,'Decision recorded.'))
    }
    const openProfile=async()=>{
      await nav('Connections')
      const row=all('.e02-row')+'.find(row=>row.innerText.includes("FinEdge India"))'
      await tap('[...('+row+')?.querySelectorAll("button")??[]].find(b=>b.textContent==="Professional profile")')
    }
    await openProfile()
    await tap(btn('[aria-label="Professional profile"] button','Report profile'))
    await fill(reportDialog+' select','harassment')
    await fill(reportDialog+' textarea','x'.repeat(2001))
    await check('('+btn(reportDialog+' button','Submit report')+')?.disabled')
    const profile=await report('harassment','Controlled profile conduct నమస్తే <img src="https://example.com/never.png">')
    await nav('Messages')
    await tap(q('[aria-label="Inbox"] button[class*="row"]'))
    await check(has('[aria-label="Message history"]','Selected message evidence'))
    await tap(btn('[data-sequence="1"] button','Report message'))
    const message=await report('harassment','Only the first private message was selected.')
    await nav('Reviews')
    await check(has('[aria-label="Professional reputation"]','5.0 / 5'))
    await tap(btn('[aria-label="Professional reputation"] button','Report review'))
    const review=await report('inappropriate','Controlled review moderation report.')
    await nav('Safety reports','Account')
    await check(has(reporterHistory,profile)+' && '+has(reporterHistory,message)+' && '+has(reporterHistory,review))
    await noOverflow();await capture((adminEnabled?'reporter-':'release-reporter-')+pixels+'.png')
    if(adminEnabled){
      await go('/demo-admin')
      await check('!'+q(shell)+' && !!'+q('input[type=password]'))
      await admin(message)
      await check(has(casePanel,'1 selected source record'))
      await tap(btn('[aria-label="Restricted evidence"] button','Inspect selected evidence'))
      await check(has('[aria-label="Restricted evidence"]','Selected message evidence for the case')+' && !'+has(casePanel,'Unrelated private text'))
      await check(has('[aria-label="Case audit history"]','Evidence accessed')+' && '+has('[aria-label="Case audit history"]','fixture-reviewer'))
      await js(q('[aria-label="Restricted evidence"]')+'.scrollIntoView({block:"center"})')
      await noOverflow();await capture('reviewer-evidence-'+pixels+'.png')
      await action('start')
      await action('note','Private reviewer finding')
      await action('request-information','What was the incident date?')
      await go('/');await nav('Safety reports','Account')
      await check(has(reporterHistory,'What was the incident date?')+' && !'+has(reporterHistory,'Private reviewer finding'))
      await fill(reporterHistory+' textarea','The incident occurred during the controlled collaboration.')
      await tap(btn(reporterHistory+' button','Send information'))
      await check(has(reporterHistory,'Under review'))
      await admin(message);await action('resolve','Information received and evaluated.')
      await admin(profile);await action('start');await action('restrict-social','Confirmed repeated conduct from case evidence.')
      const social=await js('JSON.parse(localStorage.getItem("ccb:moderation:v1")).entries.find(e=>e.id==='+JSON.stringify(profile)+'&&e.kind==="restrict-social").operation')
      await admin(review);await action('start');await action('restrict-review','Case evidence supports review visibility restriction.')
      const hidden=await js('JSON.parse(localStorage.getItem("ccb:moderation:v1")).entries.find(e=>e.id==='+JSON.stringify(review)+'&&e.kind==="restrict-review").operation')
      await go('/');await nav('Reviews')
      await check(has('[aria-label="Professional reputation"]','No verified reviews yet.'))
      await nav('Messages')
      await check(has('[aria-label="Inbox"]','No conversations yet')+' && !'+q('#e03-message'))
      await nav('Connections')
      await wait('!!'+q('.e02-workspace'));await check('!'+has('.e02-workspace','FinEdge India'))
      await nav('Collaborations','Business')
      await check(all('[data-testid="b11-execution"] select option')+'.some(option=>option.textContent.includes("e05-ongoing"))')
      await admin(review);await action('reverse','Restored after a controlled oversight review.',hidden)
      await go('/');await nav('Reviews')
      await check(has('[aria-label="Professional reputation"]','5.0 / 5'))
      await check('localStorage.getItem("ccb:reviews:v1")==='+JSON.stringify(reviews.encode()))
      await admin(profile);await action('reverse','Social restriction reversed in the controlled case.',social)
      await go('/');await nav('Messages')
      await tap(q('[aria-label="Inbox"] button[class*="row"]'))
      await check('!!'+q('#e03-message')+' && !'+q('#e03-message')+'.disabled')
      await admin(message);await tap(btn('button','Sign out reviewer'))
      await check('!'+q(shell)+' && !'+q(casePanel))
      await go('/');await nav('Safety reports','Account')
      await check(has(reporterHistory,'Resolved'))
      // E01 access approval through the same reviewer session and navigation.
      await go('/brand-access')
      await fill('input[type=email]','nila.fixture@gmail.com')
      await tap(btn('button','Check eligibility'))
      await fill('input[type=password]','BrandAccessDemo1!')
      await tap(btn('button','Sign in to continue'))
      await tap(btn('button','Request Brand Access'))
      await tap(btn('button','Use fictional example'))
      await tap(q('input[type=checkbox]'))
      await tap(btn('button','Submit access request'))
      await check(has('body','Request submitted.'))
      await admin()
      await tap(btn('[aria-label="Trust and Access sections"] button','Brand Access Requests'))
      await tap(q('button[aria-label="Review Nila Paper Studio"]'))
      await tap(btn('button','Begin review'))
      await tap(btn('button','Confirm decision'))
      await tap(btn('button','Approve access'))
      await fill('textarea','Controlled E01 approval from Trust & Access.')
      await tap(btn('button','Confirm decision'))
      await check(has('body','Revoke access'))
      await tap(btn('button','Sign out reviewer'))
      await go('/brand-access')
      await check(has('body','Your individual exception is active.'))
    } else {
      await go('/demo-admin')
      await check('!'+q(shell)+' && '+has('body','404'))
    }
    await go('/')
    await wait('!!'+q('.account-menu')+' || !!'+q('.quick-login'))
    if(await js('!!'+q('.account-menu')))await role('UrbanLeaf Studio')
    else await tap(all('.quick-login button')+'.find(b=>b.innerText.includes("UrbanLeaf Studio"))')
    await nav('Safety reports','Account')
    await check(has(reporterHistory,'No reports submitted.')+' && !'+has(reporterHistory,profile))
    if(pixels===375){
      const sample=await js('(()=>{const raw=localStorage.getItem("ccb:moderation:v1");const key="ccb:moderation-bench";const timings=[];for(let i=0;i<15;i++){let t=performance.now();localStorage.setItem(key,raw);let write=performance.now()-t;t=performance.now();const value=localStorage.getItem(key);let read=performance.now()-t;t=performance.now();const entries=JSON.parse(value).entries;if(i>=3)timings.push({write,read,parse:performance.now()-t,entries:entries.length});localStorage.removeItem(key)}return {bytes:new TextEncoder().encode(raw).length,timings}})()')
      await writeFile('docs/ccb-engineering/E05-moderation/verification/'+(adminEnabled?'browser-storage.json':'release-browser-storage.json'),JSON.stringify(sample,null,2)+'\n')
    }
    await js('localStorage.clear();sessionStorage.clear()')
    await go('/');await wait('!!'+q('.account-menu'))
  }
})
