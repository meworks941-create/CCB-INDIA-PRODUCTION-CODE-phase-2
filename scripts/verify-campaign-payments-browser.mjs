import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {writeFile} from 'node:fs/promises'
import {executionFixture} from '../tests/fixtures/execution.mjs'
import {accounts,agentName,agentUser,agentOrg} from '../lib/trust-access/fixtures.ts'
import {agentEmail,agentPassword} from '../lib/trust-access/agent.ts'
import {RelationshipIndex} from '../lib/connections/model.ts'
import {canonicalPair} from '../lib/connections/participants.ts'
import {ModerationIndex} from '../lib/moderation/model.ts'
const suite=process.env.CCB_E09_DEV?'E09-campaign-payments/dev':'E09-campaign-payments'
const fixture=Object.fromEntries(['FinEdge India',agentName].map((name,i)=>[name,executionFixture({id:i?'e09-agent':'e09-brand',single:true,commercialActor:{role:'brand',id:name}})]))
const ledgerKey='ccb:e09:campaign-payments:v1',workspaceKey='ccb-india-demo-v1',sessionKey='ccb:trust-access:session'
const root='[data-testid="e09-payments"]',billing='[data-testid="e08-billing"]',J=JSON.stringify
const persistence=[]
await verifyBrandBrowser(suite,async({base,send,js,wait,check,width,noOverflow,capture})=>{
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable')
 const q=s=>'document.querySelector('+J(s)+')',has=(s,t)=>q(s)+'?.innerText.includes('+J(t)+')'
 const evidence=(t)=>has(root,t)
 const go=async path=>{
  await send('Page.navigate',{url:base+path})
  await wait('location.pathname==='+J(path.split('?')[0])+'&&document.readyState==="complete"')
 }
 async function tap(label,selector='button'){
  const expr='[...document.querySelectorAll('+J(selector)+')].find(e=>e.textContent.trim()==='+J(label)+'&&!e.disabled)'
  try{await wait('!!('+expr+')');await js('('+expr+').click()')}
  catch(error){throw Error(error.message+'\n'+await js('document.body.innerText.slice(-1600)'))}
 }
 async function fill(sel,value){
  await wait('!!'+q(sel));await js('(()=>{const e='+q(sel)+';Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),"value").set.call(e,'+J(value)+');e.dispatchEvent(new Event(e.tagName==="SELECT"?"change":"input",{bubbles:true}))})()')
 }
 const account=user=>js('sessionStorage.setItem('+J(sessionKey)+','+J(user)+')')
 const page=(side,name,extra='')=>go('/?workspace='+side+'&page='+encodeURIComponent(name)+extra)
 const pay=(label)=>tap(label,root+' button')
 const log='JSON.parse(localStorage.getItem('+J(ledgerKey)+'))'
 for(const pixels of (process.env.CCB_E09_MOBILE_ONLY?[375]:[1440,375])){
  console.log('E09 viewport',pixels)
  await width(pixels);await go('/');await js('localStorage.clear();sessionStorage.clear()')
  await go('/agent-access');await tap('Register fictional Agent');await wait(has('h1','Register an Agent'))
  await fill('input[type=email]',agentEmail);await fill('input[type=password]',agentPassword);await tap('Register and enter workspace');await check(has('.profile-sub','Agent workspace'))
  await wait('!!localStorage.getItem('+J(workspaceKey)+')')
  await js('(()=>{const k='+J(workspaceKey)+',state=JSON.parse(localStorage.getItem(k));for(const x of '+J(Object.values(fixture))+
   '){state.campaigns.push(x.campaign);state.applications.push(x.application);state.professional.deals.push(x.record)}localStorage.setItem(k,JSON.stringify(state))})()')
  await page('agent','Campaign Payments')
  await fill(root+' select',fixture[agentName].record.id);await pay('Create payment request')
  await check(evidence('Awaiting payment'));await pay('Open simulated checkout')
  await page('agent','Campaign Payments','&success=true&amount=1');await check(evidence('Checkout initiated'))
  await pay('Simulate return and verify');await check(evidence('Collected from payer ₹0.00'))
  await pay('Simulate verified payment');await check(evidence('Collection verified'))
  await check(evidence('Creator allocation ₹18000.00')+'&&!'+evidence('e09-brand'))
  await account(accounts[1].id);await page('brand','Campaign Payments')
  await check(evidence('No campaign payment requests'))
  await fill(root+' select',fixture['FinEdge India'].record.id);await pay('Create payment request')
  await pay('Simulate checkout timeout');await check(evidence('Reconciliation required'));await pay('Verify original checkout')
  await pay('Simulate failed payment');await check(evidence('Failed'));await pay('Simulate verified payment')
  await pay('Replay verified payment');await check(log+'.events.filter(e=>e.type==="payment-observed"&&e.value.status==="success").length===2')
  await pay('Simulate excess collection');await check(evidence('1 unresolved item'))
  await js(q(root+' input[type=checkbox]')+'.click()');await pay('Submit test split');await check(has(root+' [role=status]','unavailable'))
  await js(q(root+' input[type=checkbox]')+'.click()');await pay('Submit test split');await check(evidence('Provider split submitted'))
  await pay('Confirm test split');await pay('Record pending settlement');await check(evidence('Settlement pending'))
  await pay('Record verified settlement');await check(evidence('Settlement Settled'))
  await noOverflow();await capture('brand-campaign-payments-'+pixels+'.png')
  const creator={side:'creator',id:'creator-owner'},brand={side:'brand',id:accounts[1].org}
  const pair=canonicalPair(creator,brand),index=new RelationshipIndex()
  index.apply({actor:()=>true,creator:()=>true,organization:()=>true},{side:'creator',participant:'creator-owner',user:accounts[0].id},pair,
    {action:'block',attempt:null,operation:'e09-block',revision:0},new Date().toISOString())
  await js('localStorage.setItem("ccb:relationships:v1",'+J(J({version:1,entries:index.entries}))+')')
  const moderation=new ModerationIndex(),at=Date.now(),id='R-E09'
  moderation.submit({kind:'submit',id,reporter:{side:'brand',participant:brand.id,user:accounts[1].id},target:{kind:'profile',party:creator},
   category:'harassment',explanation:'Fictional social restriction fixture.',operation:'e09-report',at,
   proof:{party:creator,evidence:[{kind:'profile',reference:creator.id,fact:'Fictional professional profile.'}]}})
  for(const [expected,kind] of [[1,'start'],[2,'restrict-social']])
   moderation.change({reviewer:'fixture-reviewer'},{id,kind,expected,actor:'fixture-reviewer',operation:'e09-'+kind,
    at:at+expected,reason:'Release verification fixture.',notice:'Test social restriction.'})
  await js('localStorage.setItem("ccb:moderation:v1",'+J(moderation.encode())+')')
  await account(accounts[0].id);await page('creator','Earnings')
  await check(evidence('Recognized test earnings')+'&&'+evidence('₹36,000.00')+'&&'+evidence('₹18,000.00'))
  try{await noOverflow()}catch(error){
   const offenders=await js('[...document.querySelectorAll("main *")].filter(e=>e.getBoundingClientRect().right>375).slice(0,12).map(e=>[e.tagName,String(e.className),e.getBoundingClientRect().right])')
   throw Error(error.message+' '+J(offenders))
  }
  await capture('creator-campaign-earnings-'+pixels+'.png')
  await page('creator','Subscription');await check(has(billing,'No test payments yet.'))
  await tap('Prepare test checkout',billing+' button');await tap('Open simulated checkout',billing+' button')
  await tap('Authorize test mandate',billing+' button');await check(has(billing,'Mandate authorized'))
  await fill(billing+' select','pay');await tap('Apply simulated outcome',billing+' button');await check(has('main','Creator Pro'))
  await tap('Cancel future billing',billing+' button');await tap('Simulate cancellation confirmation',billing+' button')
  await tap('Advance clock to paid period end',billing+' button');await check(has('main','Creator Free'))
  await page('creator','Earnings');await check(evidence('₹36,000.00'))
  await account(agentUser);await page('agent','Campaign Payments');await check(evidence('e09-agent')+'&&!'+evidence('e09-brand'))
  await noOverflow();await capture('agent-campaign-payments-'+pixels+'.png')
  const timing=await js(`(()=>{
   const raw=localStorage.getItem(${J(ledgerKey)}),key='ccb:e09:benchmark',samples=[]
   try{for(let i=0;i<23;i++){
     const start=performance.now()
     for(let j=0;j<40;j++){localStorage.setItem(key,JSON.stringify(JSON.parse(raw)));JSON.parse(localStorage.getItem(key))}
     if(i>=3)samples.push((performance.now()-start)/40)
   }}finally{localStorage.removeItem(key)}
   samples.sort((a,b)=>a-b)
   return {bytes:new TextEncoder().encode(raw).length,calls:40,measured:20,medianMs:samples[10],p95Ms:samples[18]}
  })()`)
  persistence.push({pixels,...timing})
 }
 await writeFile('docs/ccb-engineering/'+suite+'/verification/browser-storage.json',J(persistence,null,2)+'\n')
},{commandTimeoutMs:45000})
