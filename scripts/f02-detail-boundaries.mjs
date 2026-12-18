// No saved preference changes, link publication, credential revocation or external delivery.
import {session,workspaceHref,inventory,manifest} from './f01-session.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
for(const i of [3,4,7]){
 const p=inventory[i]
 let stage='sign in'
 try{
  await session(manifest.accounts[i],async({js,check,go,click,width,send,noOverflow,has})=>{
   const clear='!document.querySelector(".ig-signals,.ig-heat,#forecast-chart,.ig-trend,.ig-measure")'
   const open=async page=>{
    stage=page
    await go(workspaceHref(p.id,page))
    await check('document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page))
   }
   await check('!!document.querySelector(".app-shell")')
   await open('Settings')
   await check(has('Password recovery'))
   if(i===3){
    await check(has('configuration required')+'&&'+clear)
    await open('Sharing')
    await check('!!document.querySelector(".consent-card [role=switch]")&&'+clear)
    await open('Growth Forecast')
    await check(has('configuration required')+'&&'+clear)
   }else{
    await open('Discover Creators')
    await check('!!document.querySelector(".e02-row")&&[...document.querySelectorAll(".e02-row")].every(el=>/Followers.*Unavailable/.test(el.innerText))')
    await click('button','Professional profile')
    await check('!!document.querySelector(".e02-row [aria-expanded=true]")&&'+clear)
    await width(375)
    await click('button','Invite to campaign')
    await check('!!history.state?.ccbDialog&&document.querySelector("[role=dialog]")?.contains(document.activeElement)')
    await noOverflow()
    await js('history.back()')
    await check('!document.querySelector("[role=dialog]")&&'+clear)
    await width(1440)
    if(i===7){
     await open('Discover Brands')
     await check(has('Professional profile'))
     await click('.e02-row button','Professional profile')
     await check('!!document.querySelector(".e02-row button[aria-expanded=true]")&&'+clear)
    }
   }
   stage='cross-owner deep link'
   await go(workspaceHref(inventory[1].id,'Content Analytics'))
   await delay(2300)
   await check('document.readyState==="complete"&&'+clear)
   console.log(p.kind,'privacy boundaries passed')
  },p.kind,'F02-product-design')
 }catch(e){console.error('Boundary check',i,stage,e.name);process.exitCode=1}
}
