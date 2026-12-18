// Unpublished, unconnected internal Creator only. Do not edit any existing preference.
import {session,workspaceHref,manifest,inventory} from './f01-session.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const i=3
assert.equal(inventory[i].kind,'creator')
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const steps=[]
await session(manifest.accounts[i],async({go,js,click,check,has})=>{
 const selector='.consent-card .vi-checks input[value=followers]'
 const count='document.querySelectorAll(".consent-card input[name=metrics]").length'
 const open=async()=>{
  await go(workspaceHref(inventory[i].id,'Sharing'))
  await check('!!document.querySelector(".portfolio-options")')
  await js('document.querySelector(".portfolio-options").open=true;document.querySelector(".vi-category button").click()')
  await check(has('Unpublished')+'&&!!document.querySelector("'+selector+'")')
 }
 await check('!!document.querySelector(".app-shell")')
 await open()
 await check(count+'===0')
 const toggle=async n=>{
  const revision=await js('document.querySelector(".consent-card input[name=revision]").value')
  await js('document.querySelector("'+selector+'").click()')
  await check(count+'==='+n)
  await js('document.querySelector(".vi-dialog header button").click()')
  await click('.consent-card button','Save preferences')
  await check(has('Disclosure preferences saved.')+'&&document.querySelector(".consent-card input[name=revision]").value!=='+JSON.stringify(revision))
  await open()
  await check(count+'==='+n)
  steps.push(n?'Preference saved and reloaded':'Preference withdrawn and reloaded')
 }
 try{await toggle(1)}
 finally{
  await open()
  if(await js(count+'===1 && document.querySelector("'+selector+'").checked'))await toggle(0)
  await check(count+'===0')
 }
 assert.equal(steps.length,2)
 await writeFile('.tmp/ig-restoration/consent.json',JSON.stringify(steps))
},'creator','F02-product-design')
