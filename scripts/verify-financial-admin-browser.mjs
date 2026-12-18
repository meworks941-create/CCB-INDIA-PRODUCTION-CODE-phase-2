import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {writeFile} from 'node:fs/promises'
import {anchor,financeFixture} from '../tests/fixtures/finance.mjs'
import {financialFixtures} from '../lib/financial-admin/policy.ts'
import {accounts,agentUser} from '../lib/trust-access/fixtures.ts'
import {agentEmail,agentPassword} from '../lib/trust-access/agent.ts'
const suite=process.env.CCB_E10_DEV?'E10-financial-admin/dev':'E10-financial-admin'
const fixture=financeFixture(),J=JSON.stringify,root='[data-testid=e10-finance]',rev='[aria-label="Refund history"]'
const persistence=[]
const corrected=financeFixture()
const agentSettlement=corrected.sources.settlements.find(row=>row.id==='e10-short-settlement')
const split=corrected.campaigns.split(agentSettlement.obligation)
corrected.campaigns.observeSettlement(agentSettlement.obligation,{reference:'e10-settlement-remainder',split:split.id,vendor:split.vendor,
 environment:'simulator',amount:50000,currency:'INR',status:'settled',at:agentSettlement.at+1})
const journal='JSON.parse(localStorage.getItem("ccb:e10:financial-admin:v1"))',adminPass='ReviewerDemo1!'
await verifyBrandBrowser(suite,async({base,send,js,wait,check,width,noOverflow,capture})=>{
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable')
 const q=s=>'document.querySelector('+J(s)+')',has=(s,t)=>q(s)+'?.innerText.includes('+J(t)+')'
 const checkText=async expression=>{try{await check(expression)}catch(error){throw Error(error.message+'\n'+await js('document.body.innerText.slice(-2200)'))}}
 const go=async path=>{await send('Page.navigate',{url:base+path});await wait('location.pathname==='+J(path.split('?')[0])+'&&document.readyState==="complete"')}
 async function tap(label,selector='button'){
  const expr='[...document.querySelectorAll('+J(selector)+')].find(e=>e.textContent.trim()==='+J(label)+'&&!e.disabled)'
  try{await wait('!!('+expr+')');await js('('+expr+').click()')}
  catch(error){throw Error(error.message+'\n'+await js('document.body.innerText.slice(-2000)'))}
 }
 async function fill(sel,value){
  await wait('!!'+q(sel));await js('(()=>{const e='+q(sel)+';Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),"value").set.call(e,'+J(value)+');e.dispatchEvent(new Event(e.tagName==="SELECT"?"change":"input",{bubbles:true}))})()')
 }
 async function enter(password){await go('/demo-admin');await tapIfSignOut();await fill('input[type=password]',password);await tap('Sign in as demo reviewer')}
 async function tapIfSignOut(){
  await wait('!!'+q('input[type=password]')+' || '+has('main','Sign out reviewer'))
  if(await js(has('main','Sign out reviewer')))await tap('Sign out reviewer')
  await wait('!!'+q('input[type=password]'))
 }
 const financeTab=label=>tap(label,'[aria-label="Financial Management sections"] button')
 const role=(side,user,screen)=>js('sessionStorage.setItem("ccb:trust-access:session",'+J(user)+')').then(()=>go('/?workspace='+side+'&page='+encodeURIComponent(screen)))
 const reason='Controlled fixture evaluation.'
 async function reasonInput(label,selector=root+' label input:not([type=date])'){
  const expression='[...document.querySelectorAll('+J(selector)+')].find(e=>e.labels[0]?.innerText.includes('+J(label)+'))'
  await wait('!!('+expression+')')
  await js('(()=>{const e='+expression+';Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,'+J(reason)+');e.dispatchEvent(new Event("input",{bubbles:true}))})()')
 }
 const confirmation=()=>js('window.confirm=()=>true')
 async function openRefund(payment){
  const expr='[...document.querySelectorAll('+J(root+' article')+')].find(e=>e.innerText.includes('+J(payment)+'))'
  await wait('!!('+expr+')')
  await js('('+expr+').querySelector("button").click()')
 }
 const paymentBrand=fixture.sources.transactions[0].payment,paymentAgent=fixture.sources.transactions[1].payment
 for(const pixels of [1440,375]){
  console.log('E10 viewport',pixels)
  await width(pixels);await go('/');await js('localStorage.clear();sessionStorage.clear()')
  await go('/agent-access');await tap('Register fictional Agent');await wait(has('h1','Register an Agent'))
  await fill('input[type=email]',agentEmail);await fill('input[type=password]',agentPassword);await tap('Register and enter workspace')
  await checkText(has('.profile-sub','Agent workspace'))
  await js('Object.entries('+J(fixture.storage)+').forEach(([k,v])=>localStorage.setItem(k,v))')
  await enter(adminPass)
  await checkText(has('[aria-label="Trust and Access sections"]','Brand Access Requests')+'&&!'+q(root))
  await tap('Reports & Moderation');await checkText(has('main','Reports and moderation')+'||'+has('main','Reports & Moderation'))
  await enter(financialFixtures[0].password)
  await checkText(has(root,'Gross subscription collections')+'&&'+has(root,'INR 40,000.00'))
  const exportDay=new Date(anchor+19800000).toISOString().slice(0,10)
  await fill(root+' input[type=date]:first-of-type',exportDay)
  const endDate='[...document.querySelectorAll('+J(root+' input[type=date]')+')][1]'
  await js('(()=>{const e='+endDate+';Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,'+
    J(exportDay)+');e.dispatchEvent(new Event("input",{bubbles:true}))})()')
  await js('HTMLAnchorElement.prototype.click=function(){window.e10Export=this.download;fetch(this.href).then(response=>response.text()).then(csv=>{window.e10Csv=csv})}')
  await tap('Export period CSV')
  await checkText('window.e10Export==="ccb-fictional-finance.csv"&&window.e10Csv?.includes("12345")&&window.e10Csv.includes("2000000")&&'+
    journal+'.records.some(row=>row.command.kind==="export")')
  await fill(root+' input[type=date]:first-of-type','')
  await js('(()=>{const e='+endDate+';Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,"");e.dispatchEvent(new Event("input",{bubbles:true}))})()')
  await financeTab('Subscription transactions');await tap('Inspect transaction');await checkText(has('[aria-label="Financial transaction detail"]','creator-pro')+'&&'+has('[aria-label="Financial transaction detail"]','Coverage'))
  await fill('[aria-label="Financial transaction detail"] input[inputmode=decimal]','10.00')
  await fill('[aria-label="Financial transaction detail"] form input[maxlength]',reason);await confirmation();await tap('Propose refund')
  await checkText(has(root,'Fictional financial record updated.'))
  await financeTab('Campaign transactions')
  async function propose(filter,value){
   await fill(root+' input:not([type=date])',filter);await tap('Inspect transaction')
   await checkText(has('[aria-label="Financial transaction detail"]',filter))
   const detail='[aria-label="Financial transaction detail"]'
   await fill(detail+' form input[inputmode=decimal]',value)
   await fill(detail+' form input[maxlength]',reason);await confirmation();await tap('Propose refund')
   await checkText(has(root,'Financial record updated.')+'||'+has(root,'Fictional financial record updated.'))
   await tap('Close detail')
  }
  await propose('E10-brand','5000')
  await propose('E10-agent','20000')
  await financeTab('Creator settlements')
  await checkText(has(root,'INR 17500.00')+'&&'+has(root,'INR 18000.00'))
  await financeTab('Reconciliation');await tap('Check financial sources')
  await checkText(has(root,'settlement amount difference')+'&&'+has(root,'INR 17500.00'))
  await tap('Review case');await reasonInput('Reconciliation reason');await tap('Start reconciliation review');await checkText(has(root,'under review'))
  await noOverflow();await capture('settlement-reconciliation-'+pixels+'.png')
  await tap('Propose corrective action');await tap('Await resolution')
  await js('localStorage.setItem("ccb:e09:campaign-payments:v1",'+J(corrected.campaigns.encode())+');window.dispatchEvent(new StorageEvent("storage",{key:"ccb:e09:campaign-payments:v1"}))')
  await tap('Resolve with evidence');await checkText(has(root,'resolved'))
  await enter(financialFixtures[1].password);await financeTab('Refunds');await confirmation()
  const subscriptionPayment=fixture.sources.transactions[2].payment
  for(const payment of [paymentBrand,paymentAgent,subscriptionPayment]){
   await openRefund(payment);await reasonInput('Decision reason');await tap('Start refund review')
   await tap('Approve refund');await checkText(has(root,'approved'))
  }
  await enter(financialFixtures[2].password);await financeTab('Refunds');await confirmation()
  await openRefund(paymentBrand);await reasonInput('Decision reason');await tap('Prepare refund execution')
  await tap('Record uncertain response');await checkText(has(root,'reconciliation'))
  await tap('Simulate processing');await checkText(has(root,'processing'))
  await tap('Simulate completed');await checkText(has(root,'Verified completed'))
  await openRefund(paymentAgent);await reasonInput('Decision reason');await tap('Prepare refund execution')
  await tap('Simulate submitted');await tap('Simulate completed')
  await checkText(journal+'.records.filter(r=>r.command.kind==="observe"&&r.command.observation.status==="completed").length===2')
  await openRefund(subscriptionPayment);await reasonInput('Decision reason');await tap('Prepare refund execution')
  await tap('Simulate failed');await checkText(has(root,'failed'))
  await financeTab('Financial audit');await checkText(has(root,'verified-provider')+'&&'+has(root,'completed'))
  await noOverflow();await capture('financial-audit-'+pixels+'.png')
  await tap('Sign out reviewer');await checkText(has('main','Reviewer sign-in')+'&&!'+q(root))
  await role('brand',accounts[1].id,'Campaign Payments');await checkText(has(rev,'₹5000.00')+'&&!'+has(rev,'₹20000.00'))
  await role('agent',agentUser,'Campaign Payments');await checkText(has(rev,'₹20000.00')+'&&!'+has(rev,'₹5000.00'))
  await role('creator',accounts[0].id,'Earnings');await checkText(has(rev,'₹5000.00')+'&&'+has(rev,'₹20000.00'))
  await noOverflow();await capture('creator-refund-history-'+pixels+'.png')
  await role('creator',accounts[0].id,'Subscription')
  const e08='[data-testid=e08-billing]'
  await checkText(has(e08,'1 funded period')+'&&'+has(rev,'Refund failed'))
  await tap('Cancel future billing',e08+' button');await tap('Simulate cancellation confirmation',e08+' button')
  await tap('Advance clock to paid period end',e08+' button');await checkText(has('main','Creator Free'))
  await role('creator',accounts[0].id,'Earnings');await checkText(has(rev,'Verified refund'))
  await go('/demo-admin');await checkText(has('main','Reviewer sign-in')+'&&!'+q(root))
  const timing=await js(`(()=>{
   const raw=localStorage.getItem('ccb:e10:financial-admin:v1'),key='ccb:e10:bench',times=[]
   try{for(let i=0;i<23;i++){
    const start=performance.now()
    for(let j=0;j<30;j++){localStorage.setItem(key,JSON.stringify(JSON.parse(raw)));JSON.parse(localStorage.getItem(key))}
    if(i>=3)times.push((performance.now()-start)/30)
   }}finally{localStorage.removeItem(key)}
   times.sort((a,b)=>a-b)
   return {bytes:new TextEncoder().encode(raw).length,samples:times.length,medianMs:times[10],p95Ms:times[18]}
  })()`)
  persistence.push({pixels,...timing})
 }
 await writeFile('docs/ccb-engineering/'+suite+'/verification/browser-storage.json',J(persistence,null,2)+'\n')
},{commandTimeoutMs:45000})
