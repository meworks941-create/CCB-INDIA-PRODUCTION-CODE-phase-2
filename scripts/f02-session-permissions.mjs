// Isolated, unconnected and unpublished internal Creator. Restore initial preferences on exit.
import assert from 'node:assert/strict'
import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {internal} from './p09-internal.mjs'
import {metricIds} from '../lib/portfolio-disclosure.ts'
import {commercialInstagramDisclosure} from '../lib/release-scope.ts'
import {setTimeout as delay} from 'node:timers/promises'
assert.equal(commercialInstagramDisclosure,false)
const account=manifest.accounts[3],owner=inventory[3].id
const db=await internal()
const state=async()=>{
 const {rows:[{draft,linked}]}=await db.query(`select ccb_private.p03_portfolio_draft($1) draft,
 exists(select from ccb_private.instagram_accounts where creator_participant_id=$1 and state='connected') linked`,[owner])
 assert.ok(!linked&&!draft.published)
 return draft.metrics.sort()
}
const selection='[...document.querySelectorAll(".consent-card input[name=metrics]")].map(n=>n.value).sort()'
const notice='[data-testid=e11-inbox] details input[type=checkbox]'
const values='[...document.querySelectorAll('+JSON.stringify(notice)+')].map(n=>n.checked)'
const equal=(expr,expected)=>'JSON.stringify('+expr+')==='+JSON.stringify(JSON.stringify(expected))
let stage='preconditions',started=false,initial
const run=fn=>session(account,async b=>{
 await b.check('!!document.querySelector(".app-shell")')
 await fn(b)
})
async function sharing(b,expected){
 await b.go(workspaceHref(owner,'Sharing'))
 await b.check('document.querySelectorAll(".consent-card [role=switch]").length===4')
 await b.js('document.querySelector(".portfolio-options").open=true')
 await b.check(b.has('Unpublished'))
 await b.check(equal(selection,expected))
 await b.check('document.querySelectorAll(".consent-card .vi-category").length===4')
 assert.deepEqual(await state(),expected)
}
async function notices(b){
 await b.go(workspaceHref(owner,'Notifications'))
 await b.check('!!document.querySelector("[data-testid=e11-inbox][data-loaded=true]")&&'+values+'.length===3')
 await b.js('document.querySelector("[data-testid=e11-inbox] details").open=true')
 return b.js(values)
}
async function change(b,expected){
 for(let j=0;j<expected.length;j++){
  const box='document.querySelectorAll('+JSON.stringify(notice)+')['+j+']'
  await b.check('!!'+box+'&&!'+box+'.disabled')
  if(await b.js(box+'.checked')!==expected[j]){
   await b.js(box+'.click()')
   await b.check('!!'+box+'&&!'+box+'.disabled&&'+box+'.checked==='+expected[j])
  }
 }
 await b.check(equal(values,expected))
}
async function clear(b){
 const active=await state()
 if(active.length)assert.deepEqual(active,[...metricIds].sort())
 await sharing(b,active)
 if(active.length){
  const withdraw=async accept=>{
   const dialog=b.send('Page.handleJavaScriptDialog',{accept})
   await dialog
  }
  const button='[...document.querySelectorAll(".consent-card button")].find(x=>x.innerText.includes("Withdraw all"))'
  const confirm=async accept=>{
   await b.js('setTimeout(()=>'+button+'.click(),60);true')
   await delay(350)
   await withdraw(accept)
  }
  await confirm(false)
  await b.check(equal(selection,active))
  await confirm(true)
  await b.check(b.has('Disclosure preferences saved.')+'&&'+equal(selection,[]))
  await sharing(b,[])
 }
}
async function logout(b){
 await b.js('document.querySelector(".account-menu summary").click()')
 await b.click('.account-menu button','Sign out')
 await b.check('location.pathname==="/login"&&!!document.querySelector("[name=email]")')
 await b.go(workspaceHref(owner,'Sharing'))
 await b.check('document.readyState==="complete"&&!document.querySelector(".app-shell,.consent-card")')
}
try{
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[account.id])
 assert.deepEqual(await state(),[])
 await run(async b=>{
  stage='preference defaults'
  await sharing(b,[])
  await b.width(320);await b.noOverflow()
  await b.field('input[name=headline]','Unsaved local edit')
  const ids=[]
  for(let j=0;j<4;j++){
   await b.js('document.querySelectorAll(".vi-category button")['+j+'].click()')
   await b.check('!!document.querySelector(".vi-checks input")')
   ids.push(...await b.js('[...document.querySelectorAll(".vi-checks input")].map(x=>x.value)'))
   await b.js('document.querySelector(".vi-dialog header button").click()')
   await b.check('!document.querySelector(".vi-dialog")')
  }
  ids.sort()
  assert.deepEqual(ids,[...metricIds].sort())
  await b.js('document.querySelectorAll(".consent-card [role=switch]").forEach(x=>x.click())')
  await b.check(equal(selection,ids))
  stage='save all'
  started=true
  await b.click('.consent-card button','Save preferences')
  await b.check(b.has('Disclosure preferences saved.'))
  await b.check('document.querySelector("input[name=headline]").value==="Unsaved local edit"')
  await sharing(b,ids)
  stage='notification preferences'
  initial=await notices(b)
  await change(b,initial.map(x=>!x))
  stage='logout'
  await logout(b)
 })
 await run(async b=>{
  stage='fresh session'
  await sharing(b,[...metricIds].sort())
  stage='bulk withdrawal'
  await clear(b)
  stage='notice restore'
  assert.deepEqual(await notices(b),initial.map(x=>!x))
  await change(b,initial)
  await logout(b)
 })
 await run(async b=>{
  stage='restoration check'
  await sharing(b,[])
  assert.deepEqual(await notices(b),initial)
 })
 started=false
 console.log('Verified 4 categories, metrics',metricIds.length,'logout, login, withdrawal, notification choices and restoration passed')
}catch(e){console.log('Review',stage,e.name,e.code,e.stack?.match(/f02-session-permissions.mjs:\d+/g));process.exitCode=1}
finally{
 try{
  if(started)await run(async b=>{
   if((await state()).length){await sharing(b,[...metricIds].sort());await b.js('document.querySelectorAll(".consent-card [role=switch]:checked").forEach(x=>x.click())')
    await b.click('.consent-card button','Save preferences');await b.check(b.has('Disclosure preferences saved.'))}
   if(initial){await notices(b);await change(b,initial)}
   await sharing(b,[])
   console.log('Restored initial settings')
  })
 }finally{await db.end()}
}