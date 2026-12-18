import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {writeFile} from 'node:fs/promises'
import {executionFixture} from '../tests/fixtures/execution.mjs'
import {initialPortfolio} from '../lib/portfolio-data.ts'
import {initialPortfolioSettings,publishPortfolio} from '../lib/portfolio-projection.ts'
import {RelationshipIndex} from '../lib/connections/model.ts'
import {ModerationIndex} from '../lib/moderation/model.ts'

const work=executionFixture({id:'e08-accepted',single:true})
const owner='creator-owner',org='brand-demo-finedge-india',actor={side:'creator',user:'demo-creator',participant:owner}
const links=new RelationshipIndex(),mod=new ModerationIndex(),now=new Date().toISOString()
links.apply({actor:()=>true,creator:()=>true,organization:()=>true},actor,{creator:owner,org},{action:'block',operation:'e08-block',revision:0,attempt:null},now)
mod.submit({kind:'submit',id:'R-E08',reporter:{side:'brand',user:'demo-finedge',participant:org},target:{kind:'profile',party:{side:'creator',id:owner}},category:'privacy',explanation:'Fixture case.',operation:'e08-case',at:Date.parse(now),proof:{party:{side:'creator',id:owner},evidence:[{kind:'profile',reference:owner,fact:'Professional profile.'}]}})
for(const [i,kind] of ['start','restrict-social'].entries())mod.change({reviewer:'fixture-reviewer'},{id:'R-E08',kind,actor:'fixture-reviewer',expected:i+1,operation:'case-'+kind,at:Date.parse(now),reason:'Controlled finding.',notice:'Controlled notice.'})
const profile=publishPortfolio({...initialPortfolio,name:'Billing fixture creator'},initialPortfolioSettings(owner),{id:owner,handle:initialPortfolio.handle},[])
if(!profile.ok)throw Error('Fixture publication failed.')
const moduleName=process.env.CCB_E08_RUN==='dev'?'E08-billing/dev':'E08-billing'
await verifyBrandBrowser(moduleName,async({base,send,js,wait,check,width,noOverflow,capture,brandButton})=>{
  await send('Runtime.enable');await send('Network.enable');await send('Page.enable')
  const snapshot='JSON.parse(localStorage.getItem("ccb-india-demo-v1"))',panel='[data-testid=e08-billing]'
  const persistence=[]
  const q=s=>'document.querySelector('+JSON.stringify(s)+')'
  const has=(label,selector='main')=>q(selector)+'?.innerText.includes('+JSON.stringify(label)+')'
  const tap=async label=>{
    const target='[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==='+JSON.stringify(label)+' && !b.disabled)'
    await wait('!!('+target+')');await js('('+target+').click()')
  }
  const goto=async path=>{await send('Page.navigate',{url:base+path});await wait('document.readyState==="complete"')}
  const page=(side,name)=>goto('/?workspace='+side+'&page='+encodeURIComponent(name))
  async function choose(name){
    await wait('!!'+q('.account-menu'));await js(q('.account-menu')+'.open=true')
    await wait('!!'+brandButton(name));await js(brandButton(name)+'.click()')
    await wait(snapshot+'.brandName==='+JSON.stringify(name)+' && '+snapshot+'.role==="brand"')
    await page('brand','Subscription');await wait('!!'+q(panel))
  }
  async function outcome(kind){
    await wait('!!'+q(panel+' select')+' && '+has('Simulator outcome',panel))
    const sel=q(panel+' select')
    await js('(()=>{const el='+sel+';el.value='+JSON.stringify(kind)+';el.dispatchEvent(new Event("change",{bubbles:true}))})()')
    await tap('Apply simulated outcome')
  }
  async function showBilling(){await js(q(panel)+'.scrollIntoView({block:"start"})')}
  const store=(k,v)=>js('localStorage.setItem('+JSON.stringify(k)+','+JSON.stringify(v)+');window.dispatchEvent(new StorageEvent("storage",{key:'+JSON.stringify(k)+'}))')
  for(const pixels of [1440,375]){
    console.log('E08 viewport',pixels)
    await width(pixels);await goto('/');await wait('!!'+q('.account-menu'))
    await js('localStorage.clear();sessionStorage.clear()');await goto('/');await wait(snapshot+'?.professional')
    await js('(()=>{const r='+snapshot+';r.campaigns.push('+JSON.stringify(work.campaign)+');r.applications.push('+JSON.stringify(work.application)+');r.professional.deals.push('+JSON.stringify(work.record)+');localStorage.setItem("ccb-india-demo-v1",JSON.stringify(r));localStorage.setItem("ccb-india-demo-v1:portfolio:v2",'+JSON.stringify(JSON.stringify(profile.value))+')})()')
    await page('creator','Subscription');await check(has('No test payments yet.',panel))
    await tap('Simulate checkout timeout');await check(has('uncertain provider response',panel))
    await tap('Return and verify status');await check(has('Checkout ready',panel));await tap('Open simulated checkout');await check(has('Mandate authorization pending',panel))
    await tap('Authorize test mandate');await check(has('Awaiting verified payment',panel)+' && '+has('Creator Free'))
    await goto('/?workspace=creator&page=Subscription&success=true&subscription_id=foreign')
    await check(has('Creator Free')+' && '+has('No test payments yet.',panel))
    await page('creator','Reports');await check('!!'+q('[data-entitlement="plan-denied"]'))
    await page('creator','Subscription');await outcome('fail');await check(has('Payment failed',panel)+' && '+has('Creator Free'))
    await outcome('pay');await check(has('1 funded period',panel)+' && '+has('Creator Pro'))
    await page('creator','Reports');await check('!!'+q('.c15-workspace'))
    await page('creator','Subscription');await outcome('renew');await check(has('2 funded periods',panel))
    await outcome('duplicate');await check(q(panel)+'.querySelectorAll("article").length===3 && '+has('2 funded periods',panel))
    await showBilling();await noOverflow();await capture('creator-billing-'+pixels+'.png')
    const storageTiming=await js(`(()=>{
      const key='ccb:e08:sim:'+JSON.stringify(['creator','creator-owner'])
      const head=JSON.parse(localStorage.getItem(key)), raw=localStorage.getItem(key+'/'+head.slot)
      const scratch='ccb:e08:benchmark',samples=[]
      try { for(let i=0;i<23;i++){
        const start=performance.now()
        for(let j=0;j<50;j++){localStorage.setItem(scratch,JSON.stringify(JSON.parse(raw)));JSON.parse(localStorage.getItem(scratch))}
        if(i>=3)samples.push(performance.now()-start)
      }}finally{localStorage.removeItem(scratch)}
      samples.sort((a,b)=>a-b)
      return {bytes:new TextEncoder().encode(raw).length,batch:50,medianMs:samples[10],p95Ms:samples[18]}
    })()`)
    persistence.push({pixels,...storageTiming})
    await tap('Cancel future billing');await check(has('Cancellation pending',panel))
    await tap('Simulate cancellation confirmation');await check(has('Future billing cancelled',panel)+' && '+has('Creator Pro'))
    await tap('Advance clock to paid period end');await check(has('Paid access expired',panel)+' && '+has('Creator Free'))
    await page('creator','Reports');await check('!!'+q('[data-entitlement="expired"]'))
    await page('creator','Collaborations')
    const sel=q('[data-testid=b11-execution] select')
    await wait('!!'+sel);await js('(()=>{const el='+sel+';el.value='+JSON.stringify(work.record.id)+';el.dispatchEvent(new Event("change",{bubbles:true}))})()')
    await tap('Start execution');await check(snapshot+'.professional.deals.some(d=>d.id==='+JSON.stringify(work.record.id)+'&&d.workflow.lifecycle==="in-progress")')
    await page('creator','Safety reports');await check(has('Safety reports','.page-wrap')+' && !'+q('[data-entitlement]'))
    await choose('FinEdge India');await check(has('No test payments yet.',panel))
    await tap('Prepare test checkout');await tap('Open simulated checkout');await tap('Authorize test mandate')
    await outcome('withhold');await check(has('Brand Free'));await tap('Return and verify status');await check(has('1 funded period',panel)+' && '+has('Brand Pro'))
    await page('brand','Subscription');await check(has('1 funded period',panel)+' && '+q(panel)+'.querySelectorAll("article").length===1')
    await showBilling();await noOverflow();await capture('brand-billing-'+pixels+'.png')
    const route='/portfolio/'+initialPortfolio.handle.slice(1)
    await goto(route);await check(has('Billing fixture creator','.c14-document')+' && !'+has('Selected completed collaborations','.c14-document'))
    await store('ccb:relationships:v1',JSON.stringify({version:1,entries:links.entries}));await check(has('Portfolio unavailable'))
    await store('ccb:relationships:v1',JSON.stringify({version:1,entries:[]}));await check(has('Billing fixture creator','.c14-document'))
    await store('ccb:moderation:v1',mod.encode());await check(has('Portfolio unavailable'));await js('localStorage.removeItem("ccb:moderation:v1")')
    await goto('/');await choose('UrbanLeaf Studio');await check(has('Brand Free')+' && '+has('No test payments yet.',panel))
    await choose('FinEdge India');await check(has('Brand Pro')+' && '+has('1 funded period',panel))
  }
  await writeFile('docs/ccb-engineering/'+moduleName+'/verification/browser-storage.json',JSON.stringify(persistence,null,2)+'\n')
},{commandTimeoutMs:45000})
