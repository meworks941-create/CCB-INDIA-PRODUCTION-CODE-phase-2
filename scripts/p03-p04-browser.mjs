import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {randomUUID} from 'node:crypto'

const base=process.env.CCB_BRAND_DASHBOARD_URL
assert.match(base??'',/^http:\/\/127\.0\.0\.1:\d+$/)
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const stamp='CCB P04 internal verification '+new Date().toISOString()
const fallbackOnly=process.argv.includes('--fallback-only')
const portfolioOnly=process.argv.includes('--portfolio-only')
const existingOnly=process.argv.includes('--existing-only')
const latencyOnly=process.argv.includes('--latency-only')
const j=JSON.stringify, checks=[], latency=[], used=new Set()
function scenario(browser) {
 const {js,send,check,wait}=browser
 const go=path=>send('Page.navigate',{url:base+path})
 const text=expression=>'document.body.innerText.includes('+j(expression)+')'
 const click=async expr=>{await wait(expr+'.length>0');await js(expr+'[0].click()')}
 const button=(label,scope='main')=>'[...document.querySelectorAll('+j(scope+' button')+')].filter(x=>x.getClientRects().length&&!x.disabled&&x.textContent.trim()==='+j(label)+')'
 const row=name=>'[...document.querySelectorAll(".e02-row")].find(x=>x.querySelector("h3")?.textContent==='+j(name)+')'
 const relationship=(name,label)=>'['+row(name)+'?.querySelectorAll("button")].flatMap(x=>x?[...x]:[]).filter(x=>!x.disabled&&x.textContent.trim()==='+j(label)+')'
 async function field(selector,value,controlled=true){
  await wait('!!document.querySelector('+j(selector)+')')
  await js('(()=>{const e=document.querySelector('+j(selector)+');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),"value").set.call(e,'+j(value)+');'+(controlled?'e.dispatchEvent(new Event("input",{bubbles:true}));':'')+'})()')
 }
 async function login(index){
  const a=manifest.accounts[index], b=inventory[index]
  await go(a.kind==='creator'?'/login':'/'+a.kind+'-access')
  await wait('document.readyState==="complete" && !!document.querySelector("[name=email]")')
  await field('[name=email]',a.email,false);await field('[name=password]',a.password,false)
  await js('document.querySelector("form").requestSubmit()')
  await check('document.querySelector(".profile-handle")?.textContent==='+j(b.profile)+' && document.querySelector(".app-shell")?.dataset.workspace==='+j(b.kind))
  used.add(index)
 }
 async function out(){
  await wait('!!document.querySelector(".account-menu")')
  await js('document.querySelector(".account-menu").open=true;document.querySelector(".account-menu form").requestSubmit()')
  await check('location.pathname==="/login"')
 }
 async function page(index,name){await go('/?participant='+inventory[index].id+'&page='+encodeURIComponent(name));await check('document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+j(name))}
 async function actions(index,tab,label){
  await page(index,'Connections')
  if(tab!=='Discover')await click(button(tab))
  await wait('!!'+row(label))
 }
 async function act(name,label){await click(relationship(name,label));await check(text('Connection updated.'))}
 async function confirm(name,label){
  const dispatch=js('setTimeout(()=>'+relationship(name,label)+'[0].click(),0); true')
  await dispatch
  let accepted=false
  for(let i=0;i<15&&!accepted;i++){
   try{await send('Page.handleJavaScriptDialog',{accept:true});accepted=true}catch{await new Promise(r=>setTimeout(r,100))}
  }
  assert.ok(accepted);await check(text('Connection updated.'))
 }
 async function say(message){
  await field('#professional-message',message)
  await wait(button('Send')+'.length>0')
  await js('document.querySelector("#professional-message").closest("form").requestSubmit()')
  const history='document.querySelector("[aria-label=\'Message history\']")?.innerText.includes('+j(message)+')'
  const failure='document.querySelector("#professional-message")?.closest("form").querySelector("[role=status]")?.innerText'
  await wait('('+history+' ? true : /request could not|interrupted|no longer available|record changed/i.test('+failure+'??"") ? "failed" : null)')
  await check(history)
 }
 return {...browser,go,text,click,button,row,relationship,field,login,out,page,actions,act,confirm,say}
}
async function link(a,b,permitMessage){
 await verifyBrandBrowser('P03-connections-consent',async outer=>{
  const left=scenario(outer)
  await left.send('Page.enable');await left.width(1440);await left.login(a)
  await left.actions(a,'Discover',inventory[b].profile)
  if(!existingOnly&&!latencyOnly&&await left.js(left.relationship(inventory[b].profile,'Connect')+'.length'))await left.act(inventory[b].profile,'Connect')
  await verifyBrandBrowser('P04-messaging-realtime',async inner=>{
   const right=scenario(inner)
   await right.send('Page.enable');await right.width(375);await right.login(b)
   if(!existingOnly&&!latencyOnly){
   await right.page(b,'Connections')
   await right.click(right.button('Received'))
   if(await right.js(right.relationship(inventory[a].profile,'Accept request')+'.length')||!await right.js(right.text('No accounts in this view.'))){
    // Wait for the server's bounded result so a loading screen cannot be mistaken for an empty list.
    const state=await right.wait('('+right.relationship(inventory[a].profile,'Accept request')+'.length?"received":'+right.text('No accounts in this view.')+'?"empty":null)')
    if(state==='received')await right.act(inventory[a].profile,'Accept request')
   }
   }
   await right.actions(b,'Connected',inventory[a].profile)
   await left.actions(a,'Connected',inventory[b].profile)
   if(!permitMessage){
    await left.check(left.relationship(inventory[b].profile,'Message')+'.length===0')
    checks.push('Creator peers connected without messaging')
    return
   }
   if(fallbackOnly){
    await right.send('Network.enable')
    await right.send('Network.setBlockedURLs',{urls:[base+'/social/live*']})
   }
   await right.click(right.relationship(inventory[a].profile,'Message'));await left.click(left.relationship(inventory[b].profile,'Message'))
   await left.check('!!document.querySelector("#professional-message")')
   await right.check('!!document.querySelector("#professional-message")')
   await left.check('document.body.textContent.includes("Live updates")')
   await right.check('document.body.textContent.includes('+j(fallbackOnly?'Checking periodically':'Live updates')+')')
   if(existingOnly){
    const verified='document.querySelector("[role=log]")?.innerText.includes("CCB P04 internal verification")'
    await left.check(verified);await right.check(verified)
    await right.check('(()=>{const send=document.querySelector("#professional-message")?.closest("form").querySelector("button");const nav=document.querySelector(".mobile-nav");return !!send&&!!nav&&send.getBoundingClientRect().bottom<=nav.getBoundingClientRect().top})()')
    await left.noOverflow();await right.noOverflow()
    await left.capture('1440-messages-'+a+'-'+b+'.png');await right.capture('375-messages-'+a+'-'+b+'.png')
    checks.push('Existing canonical history and live channels survived process replacement for '+a+'-'+b)
    return
   }
   if(latencyOnly){
    for(let sample=1;sample<=3;sample++){
     const text=stamp+' latency sample '+sample
     await left.field('#professional-message',text)
     await left.wait(left.button('Send')+'.length>0')
     const started=performance.now()
     await left.js('document.querySelector("#professional-message").closest("form").requestSubmit()')
     await right.check('document.querySelector("[role=log]")?.innerText.includes('+j(text)+')')
     latency.push(Math.round(performance.now()-started))
    }
    checks.push('Three real form-submit to recipient-render samples over an authorized live channel')
    return
   }
   const t=performance.now()
   if(fallbackOnly){
    assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
    const {default:pg}=await import('pg')
    const {postgresOptions}=await import('../lib/foundation/postgres.ts')
    const db=new pg.Client(postgresOptions('profile'))
    try{
     const relationshipId=await left.js('new URL(location.href).searchParams.get("relationship")')
     await db.connect();await db.query('begin')
     await db.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[a].id])
     await db.query('select ccb_api.send_message($1,$2,$3,$4)',[inventory[a].id,relationshipId,stamp+' outgoing '+a+'-'+b,randomUUID()])
     await db.query('commit')
    }finally{await db.end()}
   }else await left.say(stamp+' outgoing '+a+'-'+b)
   await right.check('document.querySelector("[role=log]")?.innerText.includes('+j(stamp+' outgoing '+a+'-'+b)+')')
   latency.push(Math.round(performance.now()-t))
   if(fallbackOnly){
    await right.send('Network.setBlockedURLs',{urls:[]})
    await right.send('Page.reload')
    await right.check('document.body.textContent.includes("Live updates")')
    await right.check(right.text(stamp+' outgoing '+a+'-'+b))
    checks.push('Supabase stream blocked, bounded refresh delivered the message, and reconnect restored the live subscription')
    return
   }
   await right.say(stamp+' reply '+a+'-'+b)
   await left.check('document.querySelector("[role=log]")?.innerText.includes('+j(stamp+' reply '+a+'-'+b)+')')
   await left.noOverflow();await right.noOverflow()
   await left.capture('1440-messages-'+a+'-'+b+'.png');await right.capture('375-messages-'+a+'-'+b+'.png')
   await left.send('Page.reload')
   await left.check(left.text(stamp+' reply '+a+'-'+b))
   checks.push('Real messaging and persistence for '+a+'-'+b)
  },{commandTimeoutMs:15000})
 },{commandTimeoutMs:15000})
}
if(!portfolioOnly)await link(0,4,true)
if(latencyOnly){
 latency.sort((a,b)=>a-b)
 await writeFile('docs/ccb-engineering/P04-messaging-realtime/realtime-latency.json',JSON.stringify({checks,n:latency.length,medianMs:latency[1],p95Ms:latency.at(-1),samplesMs:latency},null,2)+'\n')
 process.exit(0)
}
if(fallbackOnly){
 await writeFile('docs/ccb-engineering/P04-messaging-realtime/recovery-results.json',JSON.stringify({checks,interactionToReceiveMs:latency},null,2)+'\n')
 process.exit(0)
}
if(!portfolioOnly){
 await link(1,2,false)
 await link(7,0,true)
 await link(8,5,true)
}
await verifyBrandBrowser('P03-connections-consent',async browser=>{
 const ctl=scenario(browser);await ctl.send('Page.enable');await ctl.width(1440)
 if(!portfolioOnly)for(const [index,other] of [[4,5],[7,8],[9,8]]){
  await ctl.login(index);await ctl.page(index,'Connections')
  await ctl.wait('!!document.querySelector(".e02-row")')
  await ctl.check('!'+ctl.row(inventory[other].profile))
  await ctl.out()
 }
 await ctl.login(3)
 if(!portfolioOnly&&!existingOnly){
 await ctl.actions(3,'Discover',inventory[6].profile);await ctl.act(inventory[6].profile,'Connect')
 await ctl.out()
 await ctl.login(6);await ctl.actions(6,'Received',inventory[3].profile);await ctl.confirm(inventory[3].profile,'Decline request');await ctl.out()
 await ctl.login(3);await ctl.actions(3,'Discover',inventory[6].profile);await ctl.act(inventory[6].profile,'Connect')
 await ctl.actions(3,'Sent',inventory[6].profile);await ctl.confirm(inventory[6].profile,'Withdraw request')
 checks.push('Unsupported pairs excluded, pending request received, declined and withdrawn')
 }
 if(existingOnly){
  await ctl.page(3,'Connections');await ctl.click(ctl.button('Sent'))
  await ctl.check(ctl.text('No accounts in this view.'))
  await ctl.out();await ctl.login(6);await ctl.page(6,'Connections');await ctl.click(ctl.button('Received'))
  await ctl.check(ctl.text('No accounts in this view.'))
  checks.push('Withdrawn fixture absent from both pending lists')
  return
 }
 await ctl.page(3,'My Portfolio')
 await ctl.check(ctl.text('Private portfolio draft'));await ctl.noOverflow()
 await ctl.capture('1440-portfolio.png')
 const original=await ctl.js('document.querySelector("[name=headline]").value')
 const headline='P03 controlled internal publication'
 const activePublication=await ctl.js(ctl.text('Published version active'))
 if(original===headline||!original&&!activePublication){
  if(original!==headline){
   await ctl.field('[name=headline]',headline,false)
   await ctl.click(ctl.button('Save draft'));await ctl.check(ctl.text('Portfolio draft saved.'))
  }
  if(!activePublication){
   await ctl.click(ctl.button('Publish saved draft'));await ctl.check(ctl.text('Portfolio published.'))
  }
  await ctl.click(ctl.button('Preview connected'));await ctl.check('!!document.querySelector(".c14-document")')
  await ctl.capture('1440-owner-preview.png')
  await ctl.out();await ctl.login(6)
  await ctl.go('/portfolio/'+inventory[3].id)
  await ctl.check('document.querySelector(".c14-document")?.innerText.includes('+j(headline)+')')
  await ctl.go('/media-kit/'+inventory[3].id)
  await ctl.check('document.querySelector(".c14-document")?.innerText.includes('+j(headline)+')')
  await ctl.capture('1440-brand-media-kit.png')
  await ctl.go('/');await ctl.out();await ctl.login(3);await ctl.page(3,'My Portfolio')
  await ctl.js('setTimeout(()=>'+ctl.button('Unpublish')+'[0].click(),0);true')
  let accepted=false
  for(let i=0;i<20&&!accepted;i++){
   try{await ctl.send('Page.handleJavaScriptDialog',{accept:true});accepted=true}catch{await new Promise(r=>setTimeout(r,100))}
  }
  assert.ok(accepted);await ctl.check(ctl.text('Portfolio unpublished.'))
  await ctl.field('[name=headline]','',false)
  await ctl.click(ctl.button('Save draft'));await ctl.check(ctl.text('Portfolio draft saved.'))
  await ctl.out();await ctl.login(6);await ctl.go('/portfolio/'+inventory[3].id)
  await ctl.check('!document.querySelector(".c14-document") && document.body.innerText.includes("404")')
  await ctl.go('/media-kit/'+inventory[3].id)
  await ctl.check('!document.querySelector(".c14-document") && document.body.innerText.includes("404")')
  checks.push('Live portfolio draft, publication, Brand visibility, owner preview and unpublication')
 }
 if(portfolioOnly)assert.ok(checks.length,'An unrelated portfolio already exists.')
})
if(!portfolioOnly)assert.equal(used.size,10)
const report=portfolioOnly?'docs/ccb-engineering/P03-connections-consent/portfolio-browser.json':'docs/ccb-engineering/P04-messaging-realtime/browser-results.json'
await writeFile(report,JSON.stringify({checks,used:used.size,interactionToReceiveMs:latency},null,2)+'\n')

