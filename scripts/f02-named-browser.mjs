import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {writeFile} from 'node:fs/promises'
import {commercialInstagramDisclosure} from '../lib/release-scope.ts'
import assert from 'node:assert/strict'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
assert.equal(commercialInstagramDisclosure,false)
assert.equal(inventory[4].kind,'brand')
assert.equal(inventory[0].kind,'creator')
const log=[]
let stage='brand session'
const panel='[data-consent]'
const state=text=>'document.querySelector("[data-consent]")?.innerText.includes('+JSON.stringify(text)+')'
async function visit(client,i){
 await client.go(workspaceHref(inventory[i].id,i?'Connections':'Sharing'))
 if(!i){await client.check('!!document.querySelector(".portfolio-options")');await client.js('document.querySelector(".portfolio-options").open=true')}
 await client.check('document.querySelectorAll("[data-consent] article").length===1')
 await client.check('document.querySelector("[data-consent] [role=status]")===null')
}
const timings=[]
let other
async function act(client,action,expected){
 const start=performance.now()
 stage=action
 await client.check('[...document.querySelectorAll("[data-consent] article button")].some(x=>x.innerText.trim()==='+JSON.stringify(action)+'&&!x.disabled)')
 await client.click(panel+' article button',action)
 await client.check(state(expected))
 await client.check(state('Instagram data stays private'))
 if(other){
  await other(client).check(state(expected))
  timings.push(Math.round(performance.now()-start))
  console.log('Observed without manual refresh',action,timings.at(-1))
 }
 log.push(action)
}
const followers='document.querySelector(".consent-card input[name=metrics][value=followers]")'
async function preference(creator,enabled){
 stage='preference '+enabled
 const old=await creator.js('document.querySelector(".consent-card input[name=revision]").value')
 if(await creator.js('!!'+followers)!==enabled){
  await creator.js('document.querySelector(".vi-category button").click()')
  await creator.check('!!document.querySelector(".vi-checks input[value=followers]")')
  await creator.js('document.querySelector(".vi-checks input[value=followers]").click()')
  await creator.js('document.querySelector(".vi-dialog header button").click()')
 }
 await creator.click('.consent-card button','Save preferences')
 await creator.check('document.querySelector(".consent-card input[name=revision]").value!=='+JSON.stringify(old))
 await visit(creator,0)
 await creator.check('!!'+followers+'==='+enabled)
}
try{
 await session(manifest.accounts[4],async brand=>{
  await brand.check('!!document.querySelector(".app-shell")')
  await visit(brand,4)
  await brand.check(state('No request')+'||'+state('Revoked')+'||'+state('Rejected')+'||'+state('Withdrawn'))
  stage='creator session'
  await session(manifest.accounts[0],async creator=>{
   await creator.check('!!document.querySelector(".app-shell")')
   await visit(creator,0)
   await creator.check(creator.has('Unpublished')+'&&!document.querySelector(".consent-card input[name=metrics]")')
   await creator.width(375);await creator.noOverflow()
   await brand.width(375);await brand.noOverflow()
   try{
    other=client=>client===brand?creator:brand
    await act(brand,'Request permission','Awaiting Creator')
    await act(brand,'Withdraw request','Withdrawn')
    await act(brand,'Request permission','Awaiting Creator')
    await creator.check(state('Awaiting Creator'))
    await creator.check('document.querySelector("[data-consent] article button").disabled')
    await act(creator,'Reject','Rejected')
    await brand.check(state('Rejected'))
    await act(brand,'Request permission','Awaiting Creator')
    await preference(creator,true)
    await act(creator,'Approve','Approved preference')
    await brand.check(state('Approved preference'))
    await brand.check('!document.querySelector(".ig-trend,.ig-measure")')
    await act(creator,'Revoke approval','Revoked')
    await brand.check(state('Revoked'))
   }finally{
    other=null
    await visit(creator,0)
    if(await creator.js('!!'+followers))await preference(creator,false)
    await creator.check('!document.querySelector(".consent-card input[name=metrics]")')
    await visit(brand,4)
    if(await brand.js(state('Awaiting Creator'))){const failed=stage;await act(brand,'Withdraw request','Withdrawn');stage=failed}
    await brand.check('!'+state('Approved preference'))
   }
  },'creator','F02-product-design')
 },'brand','F02-product-design')
 assert.equal(timings.length,7)
 await writeFile('.tmp/ig-restoration/named-current.json',JSON.stringify({log,timings}))
 console.log('Named preference cycle completed, unpublished and withdrawn',log.length)
}catch(e){console.log('Review',stage,e.name,e.stack?.match(/f02-named-browser.mjs:\d+/g),log);process.exitCode=1}
