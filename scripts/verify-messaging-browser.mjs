import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import { verifyBrandBrowser } from './brand-browser-harness.mjs'
import { executionFixture } from '../tests/fixtures/execution.mjs'
import { RelationshipIndex } from '../lib/connections/model.ts'
import { Conversation } from '../lib/messaging/model.ts'

const store = 'ccb-india-demo-v1'
const relationKey = 'ccb:relationships:v1'
const pair = { creator:'creator-owner', org:'brand-demo-finedge-india' }
const creator = { user:'demo-creator', side:'creator', participant:pair.creator }
const brand = { user:'demo-finedge', side:'brand', participant:pair.org }
const grantUser={user:'demo-nila',side:'brand',participant:'org-nila'}
const grantPair={creator:pair.creator,org:grantUser.participant}
const at = '2026-12-10T11:00:00.000Z'
const authority = { actor:()=>true, organization:()=>true, creator:()=>true }
const index = new RelationshipIndex()
index.apply(authority,brand,pair,{operation:'browser-link',action:'request',revision:0,attempt:null},at)
index.apply(authority,creator,pair,{operation:'browser-accept',action:'accept',revision:1,attempt:'browser-link'},at)
index.apply(authority,creator,grantPair,{operation:'grant-link',action:'request',revision:0,attempt:null},at)
index.apply(authority,grantUser,grantPair,{operation:'grant-accept',action:'accept',revision:1,attempt:'grant-link'},at)
function grant(status){
  const revision=status==='approved'?1:2, id='controlled-e03-access'
  const summary={id,owner:grantUser.user,org:grantPair.org,business:'Nila Paper Studio',name:'Asha',status,revision,updated:at}
  const grant={requestId:id,userId:grantUser.user,orgId:grantPair.org,email:'nila.fixture@gmail.com',revision,status:status==='approved'?'active':'revoked'}
  const detailKey='ccb:trust-access:v1:row:'+id
  const manifest=JSON.stringify({version:1,operations:[],entries:[{summary,detailKey,grant}]})
  return 'localStorage.setItem('+JSON.stringify(detailKey)+','+JSON.stringify(JSON.stringify({...summary,grant,form:{},history:[],events:[]}))+');'+
    'localStorage.setItem("ccb:trust-access:v1",'+JSON.stringify(manifest)+');'
}
const example = executionFixture({id:'e03-obligation',single:true})
const history = new Conversation(pair)
for(let i=1;i<=68;i++)history.send({actor:i%2?brand:creator,authority,relationships:index},
  {text:'History reference '+i,operation:'history-'+i,connectionRevision:2},at)
const storageKey='ccb:messages:v1:'+history.id
const safe='Hello नमस्ते 👋\nతెలుగు · https://example.com/brief\n<img src="https://example.com/never-fetch.png"> <script>ignored()</script> javascript:ignored()'

await verifyBrandBrowser('E03-messaging',async({base,send,js,wait,check,width,noOverflow,capture,brandButton})=>{
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable')
  const q=s=>'document.querySelector('+JSON.stringify(s)+')'
  const list=s=>'[...document.querySelectorAll('+JSON.stringify(s)+')]'
  const button=(s,label)=>list(s)+'.find(b=>b.textContent.trim()==='+JSON.stringify(label)+')'
  const tap=async(expression)=>{
    await wait('!!('+expression+')')
    await js('('+expression+').click()')
  }
  const confirm=async (expression, accept=true)=>{
    await wait('!!('+expression+')')
    const started=js('('+expression+').click()')
    for(let i=0;i<35;i++){
      await delay(70)
      try { await send('Page.handleJavaScriptDialog',{accept});break }
      catch(error){if(!String(error).includes('No dialog'))throw error}
    }
    await started
  }
  const composer='[aria-label="Message composer"]', messages='[aria-label="Private messaging"]', thread='[aria-label="Conversation"]'
  const area=q('#e03-message'), historyBox=q('[aria-label="Message history"]')
  const inbox='[aria-label="Inbox"]'
  const row='[aria-label="Inbox"] button[aria-current], [aria-label="Inbox"] button[class*="row"]'
  const firstRow=q(row)
  const fill=async(select,value)=>js('(()=>{const e='+select+';Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),"value").set.call(e,'+JSON.stringify(value)+');e.dispatchEvent(new Event("input",{bubbles:true}));})()')
  const messageSaved=body=>check(historyBox+'?.innerText.includes('+JSON.stringify(body)+')')

  for(const pixels of [1440,375]){
    console.log('Testing E03 workflows at',pixels)
    await width(pixels)
    await send('Page.navigate',{url:base})
    await wait('!!document.body && (!!'+q('.account-menu')+' || document.body.innerText.includes("Sign in"))')
    await js('localStorage.clear();sessionStorage.clear()')
    await send('Page.navigate',{url:base})
    await wait('!!localStorage.getItem('+JSON.stringify(store)+') && !!'+q('.account-menu'))
    const fixture=await send('Page.addScriptToEvaluateOnNewDocument',{source:
      '(()=>{const s=JSON.parse(localStorage.getItem('+JSON.stringify(store)+'));s.campaigns.push('+JSON.stringify({...example.campaign,status:'Active'})+
      ');s.applications.push('+JSON.stringify(example.application)+');s.professional.deals.push('+JSON.stringify(example.record)+
      ');localStorage.setItem('+JSON.stringify(store)+',JSON.stringify(s));localStorage.setItem('+JSON.stringify(relationKey)+','+
      JSON.stringify(JSON.stringify({version:1,entries:index.entries}))+');})()'})
    await send('Page.navigate',{url:base})
    await wait('!!'+q('.account-menu'))
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:fixture.identifier})
    const role=async (name,side)=>{
      await wait('!!'+q('.account-menu'))
      await js(q('.account-menu')+'.open=true')
      await tap(brandButton(name))
      await wait('!!'+q('.sidebar[aria-label="'+side+' workspace navigation"]'))
    }
    const nav=async(name,group)=>{
      if(pixels===375)await tap(q('.mobile-menu-button'))
      if(group) {
        const toggle=button('.nav-group-toggle',group)
        await js('('+toggle+')?.getAttribute("aria-expanded")==="false" && ('+toggle+').click()')
      }
      await tap(button('.sidebar .nav-item',name))
    }
    const openThread=async()=>{await tap(firstRow);await wait('!!'+historyBox)}
    const submit=async(body)=>{await fill(area,body);await tap(button(composer+' button','Send'));await messageSaved(body.split('\n')[0])}
    const back=()=>tap(button(thread+' button','Inbox'))
    const tab=name=>tap(button('.e02-workspace .audience-tabs button',name))
    const relationshipButton=(label,name)=>'[...('+list('.e02-row')+'.find(r=>r.querySelector("h3").textContent==='+JSON.stringify(name)+')?.querySelectorAll("button")??[])].find(b=>b.textContent.trim()==='+JSON.stringify(label)+')'

    await role('FinEdge India','brand')
    await nav('Connections');await tab('Connected');await tap(button('.e02-row button','Message'))
    await check(historyBox+'?.innerText.includes("Start the conversation") && localStorage.getItem('+JSON.stringify(storageKey)+')===null')
    await submit(safe)
    await check(historyBox+'.querySelectorAll("img, script").length===0 && '+historyBox+'.querySelector("a").href==="https://example.com/brief" && '+historyBox+'.querySelector("a").rel.includes("noopener")')
    await check(historyBox+'.innerText.includes("<script>ignored()</script>") && '+historyBox+'.innerText.includes("తెలుగు")')
    await fill(area,'x'.repeat(4001))
    await check('('+button(composer+' button','Send')+')?.disabled && '+q(composer)+'?.innerText.includes("4,000")')
    await js('window.realMessageSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith("ccb:messages:v1:"))throw new Error("fixture quota");return window.realMessageSet.call(this,k,v)}')
    await fill(area,'Retry preserves this draft')
    await tap(button(composer+' button','Send'))
    await check(area+'?.value==="Retry preserves this draft" && !!'+q(composer+' [role="alert"]'))
    await js('Storage.prototype.setItem=window.realMessageSet;delete window.realMessageSet')
    await tap(button(composer+' button','Retry'));await messageSaved('Retry preserves this draft')
    const long='Proposal discussion only '+ 'x'.repeat(4000-'Proposal discussion only '.length)
    assert.equal(long.length,4000)
    await submit(long)
    await role('Wealthcrafter','creator');await nav('Messages')
    await check(firstRow+'?.innerText.includes("Proposal discussion only") && '+firstRow+'?.textContent.includes("3 unread")')
    await tap(q(inbox+' input[type="checkbox"]'))
    await check(firstRow+'?.textContent.includes("3 unread")')
    const search=q(inbox+' input[type=search]')
    await fill(search,'Unrelated participant')
    await check(q(inbox)+'?.innerText.includes("No conversations match.")')
    await fill(search,'FinEdge')
    await check(firstRow+'?.innerText.includes("FinEdge India")')
    await noOverflow();await capture('inbox-'+pixels+'.png')
    await openThread();await messageSaved('Hello नमस्ते')
    await check('!'+firstRow+' && '+q(inbox)+'?.innerText.includes("No conversations match")')
    await submit('Creator reply')
    await role('FinEdge India','brand');await nav('Messages')
    await check(firstRow+'?.innerText.includes("Creator reply") && '+firstRow+'?.textContent.includes("1 unread")')
    await openThread();await messageSaved('Creator reply')
    await role('Wealthcrafter','creator')
    await wait('JSON.parse(localStorage.getItem('+JSON.stringify(store)+'))?.role==="creator"')
    await send('Page.navigate',{url:base});await wait('!!'+q('.account-menu'))
    await nav('Messages');await check(firstRow+'?.innerText.includes("Creator reply") && !'+firstRow+'?.textContent.includes("unread")')

    // Seed a long history in a separate same-origin tab and observe the real storage event.
    const {targetId}=await send('Target.createTarget',{url:base,background:true})
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
    const peer=async expression=>{
      const reply=await send('Runtime.evaluate',{expression,returnByValue:true},sessionId)
      if(reply.exceptionDetails)throw Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text)
      return reply.result.value
    }
    await wait('document.visibilityState==="visible"')
    for(let i=0;i<100 && await peer('location.origin')!==base;i++)await delay(80)
    await peer('localStorage.setItem('+JSON.stringify(storageKey)+','+JSON.stringify(history.encode())+')')
    await send('Target.closeTarget',{targetId})
    await check(firstRow+'?.innerText.includes("History reference 68")')
    await openThread()
    await check(list('[data-sequence]')+'.length===30 && '+q('[data-sequence]')+'.dataset.sequence==="39"')
    await js(historyBox+'.scrollTop=0')
    await tap(button('[aria-label="Message history"] button','Load earlier messages'))
    await check(list('[data-sequence]')+'.length===60 && '+q('[data-sequence]')+'.dataset.sequence==="9" && '+historyBox+'.scrollTop>0')
    await noOverflow();await capture('thread-'+pixels+'.png')
    await back();await openThread()
    await tap(button(thread+' header button','Profile'))
    await confirm(button('[aria-label="Participant profile"] button','Remove connection'))
    await check(area+'?.disabled && '+q(thread)+'?.innerText.includes("Read-only conversation")')
    await messageSaved('History reference 68')
    await tap(button(thread+' header button','Profile'))
    // Profile stays open on removal. Reopen it if the toggle just collapsed it.
    if(!await js('!!'+q('[aria-label="Participant profile"]')))await tap(button(thread+' header button','Profile'))
    await tap(button('[aria-label="Participant profile"] button','Connect'))
    await role('FinEdge India','brand');await nav('Connections');await tab('Received');await tap(button('.e02-row button','Accept request'))
    await nav('Messages');await openThread();await tap(button(thread+' header button','Profile'))
    await fill(area,'Unsent private draft')
    await js('(()=>{const original=navigator.locks.request;navigator.locks.request=function(...args){navigator.locks.request=original;return new Promise((resolve,reject)=>{window.finishStaleSend=()=>original.apply(navigator.locks,args).then(resolve,reject)})}})()')
    const countBefore=await js('JSON.parse(localStorage.getItem('+JSON.stringify(storageKey)+')).messages.length')
    await tap(button(composer+' button','Send'))
    await wait('typeof window.finishStaleSend==="function"')
    await confirm(button('[aria-label="Participant profile"] button','Block account'))
    await check(q(messages)+'?.innerText.includes("This conversation is unavailable.") && !'+area+' && !'+firstRow)
    await js('window.finishStaleSend()')
    await check('JSON.parse(localStorage.getItem('+JSON.stringify(storageKey)+')).messages.length==='+countBefore)
    await role('Wealthcrafter','creator');await nav('Messages')
    await check(q(messages)+'?.innerText.includes("No conversations yet") && !'+firstRow)
    await role('FinEdge India','brand');await nav('Content Approvals','Manage')
    await check(q('[data-testid="b11-execution"]')+'?.textContent.includes('+JSON.stringify(example.campaign.title)+')')
    await nav('Connections');await tab('Blocked accounts');await confirm(relationshipButton('Unblock account','Creator account'))
    await nav('Messages');await openThread()
    await check(area+'?.disabled && '+q(thread)+'?.innerText.includes("Read-only conversation")')
    await role('UrbanLeaf Studio','brand');await nav('Messages')
    await check(q(messages)+'?.innerText.includes("No conversations yet") && !'+firstRow)
    await role('FinEdge India','brand');await nav('Messages');await openThread()
    await js(q('.account-menu')+'.open=true');await tap(button('.account-popover button','Log out'))
    await check('!'+q(messages)+' && !'+area)

    // An actual E01 exception workspace loses access while its conversation is open.
    await js(grant('approved')+'sessionStorage.setItem("ccb:trust-access:session","demo-nila")')
    await send('Page.navigate',{url:base+'/brand-access'})
    const brandAccessButtons='button'
    await tap(button(brandAccessButtons,'Enter Brand workspace'))
    // Creator initiates into the same E01 organization through the existing connection.
    await js('localStorage.setItem("ccb:messages:v1:"+JSON.stringify(["creator-owner","org-nila"]),'+JSON.stringify((()=>{
      const record=new Conversation(grantPair)
      record.send({actor:creator,authority,relationships:index},{text:'Exception organization message',operation:'grant-hello',connectionRevision:2},at)
      return record.encode()
    })())+');window.dispatchEvent(new Event("ccb-messages-changed"))')
    await tap(button(brandAccessButtons,'Messages'));await openThread();await messageSaved('Exception organization message')
    await fill(area,'This draft must close on revocation')
    await js(grant('revoked')+'window.dispatchEvent(new StorageEvent("storage",{key:"ccb:trust-access:v1"}))')
    await check('!'+area+' && !'+q(messages))
    await js('localStorage.clear();sessionStorage.clear()')
    await send('Page.navigate',{url:base})
    await wait('!!'+q('.account-menu'))
  }
  const raw=history.encode()
  const latency=await js('(()=>{const raw='+JSON.stringify(raw)+';const key="ccb-e03-benchmark";const rows=[];for(let n=0;n<15;n++){let t=performance.now();localStorage.setItem(key,raw);let w=performance.now()-t;t=performance.now();const result=localStorage.getItem(key);let r=performance.now()-t;t=performance.now();JSON.parse(result);if(n>=3) rows.push({write:w,read:r,parse:performance.now()-t});localStorage.removeItem(key)}return {messages:68,serializedBytes:new TextEncoder().encode(raw).length,measurements:rows}})()')
  await writeFile('docs/ccb-engineering/E03-messaging/verification/browser-storage.json',JSON.stringify(latency,null,2)+'\n')
})
