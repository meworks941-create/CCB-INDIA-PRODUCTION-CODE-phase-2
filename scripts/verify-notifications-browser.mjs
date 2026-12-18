import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {accounts,agentUser,agentName} from '../lib/trust-access/fixtures.ts'
import {agentEmail,agentPassword} from '../lib/trust-access/agent.ts'
import {eventOperator} from '../lib/notifications/policy.ts'
import {FinancialJournal} from '../lib/financial-admin/model.ts'
import {financialFixtures,financialPrincipal} from '../lib/financial-admin/policy.ts'
import {anchor,financeFixture} from '../tests/fixtures/finance.mjs'
import {executionFixture,step,submitUnit,reviewUnit} from '../tests/fixtures/execution.mjs'
import assert from 'node:assert/strict'

const today=new Date(Date.now()+19800000).toISOString().slice(0,10)
const fixture=financeFixture(), test=executionFixture({id:'E11-approval',single:true,reelDue:today,endDate:today})
const started=step(test,{kind:'start'},'e11-start',test.actor)
const submitted=submitUnit(started,0)
const reviewed=reviewUnit(submitted,0)
const stageHistory=[
 {status:'Under review',at:'2026-11-10T08:00:00.000Z',note:'Controlled application'},
 {status:'Accepted',at:'2026-11-10T09:00:00.000Z',note:'Controlled selection'}
]
const financial=new FinancialJournal()
const [maker,checker,operator]=financialFixtures.map(row=>financialPrincipal(row.id))
const transaction=fixture.sources.transactions[0],id='refund-e11-fixture',reason='Controlled customer request.'
financial.perform(maker,{kind:'propose',transaction,amount:500000,reason},'e11-fixture',anchor+10)
for(const [principal,action] of [[checker,'review'],[checker,'approve'],[operator,'reserve-execution']])
 financial.perform(principal,{kind:'refund',id,revision:financial.refund(id).revision,action,reason},'e11-'+action,anchor+11)
const beforeCompletion=financial.encode(),refund=financial.refund(id)
const observation={refund:id,originalPayment:transaction.payment,order:transaction.order,reference:refund.providerId,
 amount:refund.amount,currency:'INR',environment:'simulator',status:'completed',at:anchor+20}
assert.equal(financial.observe(observation,anchor+30),true)
assert.equal(financial.observe(observation,anchor+31),false)
const finished=financial.encode(),ledger=fixture.campaigns
const obligation=fixture.sources.settlements.find(row=>row.id==='e10-short-settlement').obligation
const split=ledger.split(obligation),partial=ledger.encode()
ledger.observeSettlement(obligation,{reference:'e11-remainder',split:split.id,vendor:split.vendor,
 environment:'simulator',amount:50000,currency:'INR',status:'settled',at:anchor+12})
const paid=ledger.encode(),mode=process.env.CCB_E11_DEV?'dev':'optimized'
const inbox='[data-testid=e11-inbox]',bell='summary[aria-label^="Open notifications"]',ops='[data-testid=e11-operations]'
const demoKey='ccb-india-demo-v1',payKey='ccb:e09:campaign-payments:v1',financeKey='ccb:e10:financial-admin:v1'
await verifyBrandBrowser('E11-notifications/'+mode,async({base,send,js,wait,check,width,noOverflow,capture})=>{
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable')
 const J=JSON.stringify,q=s=>'document.querySelector('+J(s)+')'
 const has=(s,t)=>q(s)+'?.innerText.includes('+J(t)+')'
 const safe=async work=>{try{return await work()}catch(error){throw Error(error.message+'\n'+await js(q(inbox)+'?.innerText??document.body.innerText.slice(-2100)'))}}
 const ok=expr=>safe(()=>check(expr))
 const go=async path=>{await send('Page.navigate',{url:base+path});await wait('location.href==='+J(base+path)+'&&document.readyState==="complete"')}
 const page=(side,name)=>go('/?workspace='+side+'&page='+encodeURIComponent(name))
 const account=user=>js('sessionStorage.setItem("ccb:trust-access:session",'+J(user)+')')
 const as=async (user,name)=>{await account(user);await page(user===agentUser?'agent':user===accounts[0].id?'creator':'brand',name)}
 const put=(key,raw)=>js('localStorage.setItem('+J(key)+','+J(raw)+');window.dispatchEvent(new StorageEvent("storage",{key:'+J(key)+'}))')
 async function writeFromOtherTab(key,raw){
  const {targetId}=await send('Target.createTarget',{url:'about:blank',background:true})
  try{
   const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
   const navigation=await send('Page.navigate',{url:base+'/icon.svg'},sessionId)
   assert.equal(navigation.errorText,undefined)
   let ready=false
   for(let attempt=0;attempt<180&&!ready;attempt++){
    const state=await send('Runtime.evaluate',{expression:'location.origin==='+J(base)+'&&document.readyState!=="loading"',returnByValue:true},sessionId)
    ready=state.result.value===true
    if(!ready)await new Promise(resolve=>setTimeout(resolve,50))
   }
   assert.ok(ready,'Second Chromium tab must be on the same local origin.')
   const result=await send('Runtime.evaluate',{expression:'localStorage.setItem('+J(key)+','+J(raw)+')'},sessionId)
   assert.equal(result.exceptionDetails,undefined)
  }finally{await send('Target.closeTarget',{targetId})}
 }
 const row=title=>'[...document.querySelectorAll('+J(inbox+' li')+')].find(e=>e.querySelector("strong")?.innerText.startsWith('+J(title)+'))'
 const hasRow=title=>'!!('+row(title)+')'
 async function tap(label,selector='button'){
  const expr='[...document.querySelectorAll('+J(selector)+')].find(e=>e.textContent.trim()==='+J(label)+'&&!e.disabled)'
  await safe(()=>wait('!!('+expr+')'));await js('('+expr+').click()')
 }
 async function fill(selector,value){
  await wait('!!'+q(selector))
  await js('(()=>{const e='+q(selector)+';Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),"value").set.call(e,'+J(value)+');e.dispatchEvent(new Event(e.tagName==="SELECT"?"change":"input",{bubbles:true}))})()')
 }
 async function open(title){const expr=row(title);await wait('!!('+expr+')');await js('('+expr+').querySelector("button").click()')}
 async function connections(user,name){
  await as(user,'Connections');await fill('.e02-workspace .form-control',name);await wait(has('.e02-row',name))
 }
 async function message(label,fromRow=false){
  if(fromRow)await tap('Message','.e02-row button')
  await fill('#e03-message',label)
  await js(q('form[aria-label="Message composer"]')+'.requestSubmit()')
  await ok(has('[aria-label="Message history"]',label))
 }
 async function admin(password){
  await go('/demo-admin')
  await wait('!!'+q('input[type=password]')+'||'+has('main','Sign out reviewer'))
  if(await js(has('main','Sign out reviewer')))await tap('Sign out reviewer')
  await fill('input[type=password]',password);await tap('Sign in as demo reviewer')
 }
 async function setBusiness(context){
  await js('(()=>{const k='+J(demoKey)+',s=JSON.parse(localStorage.getItem(k));s.campaigns=s.campaigns.filter(c=>c.id!=="E11-approval");s.campaigns.push('+J(test.campaign)+
   ');s.applications=s.applications.filter(a=>a.id!=="E11-approval-application");s.applications.push('+J({...test.application,stageHistory})+
   ');s.professional.deals=s.professional.deals.filter(d=>d.id!=='+J(test.record.id)+');s.professional.deals.push('+J(context.record)+
   ');localStorage.setItem(k,JSON.stringify(s));window.dispatchEvent(new StorageEvent("storage",{key:k}))})()')
 }
 for(const px of [1440,375]){
  console.log(mode+' viewport '+px)
  await width(px);await go('/agent-access');await js('localStorage.clear();sessionStorage.clear()')
  await go('/agent-access');await tap('Register fictional Agent');await wait(has('h1','Register an Agent'))
  await fill('input[type=email]',agentEmail);await fill('input[type=password]',agentPassword);await tap('Register and enter workspace')
  await ok(has('.profile-sub','Agent workspace'))
  await wait('!!localStorage.getItem('+J(demoKey)+')')
  await js('Object.entries('+J(fixture.storage)+').forEach(([key,value])=>localStorage.setItem(key,value))')
  await put(financeKey,beforeCompletion);await setBusiness(submitted)

  await as(accounts[1].id,'Notifications')
  await ok(hasRow('Application received')+'&&'+hasRow('Deliverable submitted'))
  await open('Deliverable submitted')
  await ok(q('[data-testid=b11-execution] select')+'?.value==='+J(test.record.id))
  await as(accounts[0].id,'Notifications');await fill('[aria-label="Notification category"]','contract')
  await ok(hasRow('Deliverable deadline approaching'))
  await setBusiness(reviewed)
  await ok(hasRow('Campaign selection')+'&&'+hasRow('Content approved')+'&&!'+hasRow('Deliverable deadline approaching'))
  await fill('[aria-label="Notification category"]','billing');await ok(hasRow('Subscription activated'))
  await fill('[aria-label="Notification category"]','contract')
  await ok('!'+hasRow('Deliverable deadline approaching'))
  await open('Content approved')
  await ok(q('[data-testid=b11-execution] select')+'?.value==='+J(test.record.id))
  await as(accounts[0].id,'Subscription');await ok(has('main','Creator Pro'))

  await connections(agentUser,'FinEdge India');await tap('Connect','.e02-row button')
  await wait(has('.e02-row','Withdraw request'))
  await as(accounts[1].id,'Notifications');await ok(hasRow('Connection requested'))
  await open('Connection requested');await fill('.e02-workspace .form-control',agentName)
  await tap('Accept request','.e02-row button');await message('E11 private Brand message',true)
  await as(agentUser,'Notifications')
  await ok(hasRow('Connection accepted')+'&&'+hasRow('Conversation activity')+'&&!'+has(inbox,'E11 private Brand message'))
  await open('Conversation activity')
  await ok(has('[aria-label="Message history"]','E11 private Brand message'));await message('E11 private Agent reply')
  await connections(agentUser,'FinEdge India');await js('window.confirm=()=>true');await tap('Block account','.e02-row button')
  await wait('JSON.parse(localStorage.getItem("ccb:relationships:v1"))?.entries.at(-1)?.action==="block"')
  await as(accounts[1].id,'Notifications');await ok('!'+hasRow('Conversation activity'))
  await as(accounts[1].id,'Messages');await ok('!'+has('main','E11 private Agent reply'))

  await connections(accounts[0].id,'Ananya');await tap('Connect','.e02-row button')
  await wait(has('.e02-row','Withdraw request'))
  await js('sessionStorage.setItem("ccb:trust-access:session","demo-creator-peer")');await go('/?workspace=creator&page=Connections')
  await ok(has('.profile-handle','Ananya Rao'))
  await fill('.e02-workspace .form-control','Anil');await tap('Accept request','.e02-row button')
  await ok('!'+has('.e02-row','Message'))

  await as(accounts[1].id,'Notifications');await fill('[aria-label="Notification category"]','payments')
  await ok(hasRow('Collection verified')+'&&'+hasRow('Refund approved')+'&&!'+hasRow('Refund verified'))
  await put(financeKey,finished)
  await ok(hasRow('Refund approved')+'&&'+hasRow('Refund verified'))
  await put(financeKey,finished)
  await ok('[...document.querySelectorAll('+J(inbox+' li strong')+')].filter(e=>e.innerText==="Refund verified").length===1')
  await open('Refund verified');await ok(has('[aria-label="Refund history"]','5000.00'))
  await as(accounts[0].id,'Notifications');await fill('[aria-label="Notification category"]','payments')
  await ok(hasRow('Campaign earnings recognized')+'&&'+hasRow('Settlement status updated')+'&&!'+hasRow('Settlement verified'))
  await writeFromOtherTab(payKey,paid)
  await ok(hasRow('Settlement verified'))
  await put(payKey,paid)
  await ok('[...document.querySelectorAll('+J(inbox+' li strong')+')].filter(e=>e.innerText==="Settlement verified").length===1')
  await as(accounts[2].id,'Notifications')
  await ok('!!'+q(inbox)+'&&!'+hasRow('Refund approved')+'&&!'+hasRow('Collection verified')+'&&!'+hasRow('Subscription activated'))
  await as(agentUser,'Notifications');await ok(hasRow('Collection verified')+'&&!'+hasRow('Subscription activated')+'&&!'+hasRow('Refund verified'))

  await as(accounts[0].id,'Notifications')
  const unread=q(inbox+' [role=status]')+'?.innerText'
  await ok('/^[1-9]\\d* unread$/.test('+unread+')&&'+q(bell)+'?.getAttribute("aria-label").endsWith('+unread+')')
  await js(q(bell)+'.click()');await ok(has('details[open]','Recent notifications'));await noOverflow()
  await capture('notification-bell-'+px+'.png')
  await tap('View all notifications')
  await tap('Unread only',inbox+' button');await tap('Mark read',inbox+' button')
  await tap('Mark all as read',inbox+' button')
  await ok(has(inbox+' [role=status]','0 unread')+'&&'+q(bell)+'?.getAttribute("aria-label").endsWith("0 unread")')
  await tap('All notifications',inbox+' button')
  await js(q(inbox+' details summary')+'.click()')
  await js(q(inbox+' details input[type=checkbox]')+'.click()')
  await ok('!'+hasRow('Connection accepted'))
  await as(accounts[0].id,'Notifications');await wait('!!'+q(inbox+' details summary'));await js(q(inbox+' details summary')+'.click()')
  await ok(q(inbox+' details input[type=checkbox]')+'?.checked===false')
  await noOverflow();await capture('creator-inbox-'+px+'.png')

  await account(accounts[3].id);await go('/brand-access')
  await tap('Request Brand Access');await tap('Use fictional example')
  await js(q('input[type=checkbox]')+'.click()');await tap('Submit access request')
  await ok(has('main','Pending review'))
  await admin('ReviewerDemo1!');await tap('Reviewer notifications')
  await ok(hasRow('Brand access request received')+'&&!'+q(ops)+'&&!'+has(inbox,'Refund verified'))
  await open('Brand access request received')
  await ok(has('main','Decision history')+'&&'+has('main','Nila Paper Studio'))
  await tap('Begin review');await fill('textarea','Controlled applicant review.')
  await tap('Confirm decision');await tap('Request additional information')
  await fill('textarea','Please confirm your organization details.')
  await fill('label:nth-of-type(2) textarea','E11 private reviewer note')
  await tap('Confirm decision');await wait('!'+q('textarea'))
  await go('/brand-access')
  await ok(hasRow('Brand access status updated')+'&&!'+has(inbox,'E11 private reviewer note')+'&&!'+has('main','Enter Brand workspace'))
  await admin(eventOperator.password);await ok('!!'+q(ops)+'&&!'+q(inbox))
  await tap('Simulate notification retry');await ok(has(ops,'Retry scheduled 1')+'&&'+has(ops,'transient'))
  await tap('Replay notification job');await ok(has(ops,'Recovered 1')+'&&!'+has(ops,'transient'))
  await tap('Simulate notification retry');await ok(has(ops,'Recovered 1')+'&&!'+has(ops,'transient'))
  await noOverflow();await capture('operator-recovery-'+px+'.png')
  await tap('Sign out reviewer');await ok(has('main','Reviewer sign-in')+'&&!'+q(ops))
  assert.notEqual(paid,partial)
 }
},{commandTimeoutMs:45000})
