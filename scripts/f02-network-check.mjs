import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
for(const i of [3,4,7]){
 const p=inventory[i],verified=[]
 let stage='auth'
 try{
 await session(manifest.accounts[i],async({check,has,go,js,click,width,noOverflow})=>{
  const open=async page=>{
   stage=page
   await go(workspaceHref(p.id,page))
   await check('document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page))
  }
  await check('!!document.querySelector(".app-shell")')
  if(i===3){
   await open('Sharing')
   await check('!!document.querySelector(".consent-card [role=switch]") && !document.querySelector(".consent-card input[name=metrics]")')
   await open('Settings')
   await check(has('configuration required')+'&& !document.querySelector(".ig-measure")')
   verified.push('No preferences after restart, no provider configuration')
  }
  if(i===7){
   await open('Discover Brands')
   await check(has('Professional profile'))
   await click('.e02-row button','Professional profile')
   await check('!!document.querySelector(".e02-row button[aria-expanded=true]")')
   verified.push('Agent to Brand professional profile')
  }
  if(i!==3){
   await open('Discover Creators')
   await check('!!document.querySelector(".e02-row")')
   await check('[...document.querySelectorAll(".e02-row")].every(el=>/Followers.*Unavailable/.test(el.innerText))')
   verified.push('No unauthorized follower disclosures')
  }
  await open('Connections')
  await width(375)
  for(const label of ['Received','Sent','Connected','Blocked accounts','Discover']){
   stage=label
   await click('.e02-workspace .audience-tabs button',label)
   await check('document.querySelector(".e02-workspace .audience-tabs button[aria-pressed=true]")?.innerText==='+JSON.stringify(label))
   await delay(350)
   await check('!/Loading|Unable/.test(document.querySelector(".e02-workspace [role=status]")?.innerText)')
   await noOverflow()
   verified.push(label)
  }
  await open('Notifications')
  const box='document.querySelector("[data-testid=e11-inbox] details input[type=checkbox]")'
  const ready=async()=>{
   await check('!!document.querySelector("[data-testid=e11-inbox][data-loaded=true]")')
   await js('document.querySelector("[data-testid=e11-inbox] details").open=true')
   await check('!!'+box+'&&!'+box+'.disabled')
  }
  await ready()
  verified.push('Optional notification controls')
  if(i===3){
   const initial=await js(box+'.checked')
   const change=async value=>{
    await js(box+'.click()')
    await check('!'+box+'.disabled&&'+box+'.checked==='+value)
    await open('Notifications');await ready();await check(box+'.checked==='+value)
   }
   try{await change(!initial)}finally{
    await open('Notifications');await ready()
    if(await js(box+'.checked')!==initial)await change(initial)
    await check(box+'.checked==='+initial)
   }
   verified.push('Notification change, reload and restore')
  }
  stage='other workspace'
  await go(workspaceHref(inventory[1].id,'Overview'))
  await delay(1300)
  await check('document.readyState==="complete"&&!document.querySelector(".ig-measure,.ig-compact,.ig-trend")')
  verified.push('Foreign Creator analytics absent')
 },p.kind,'F02-product-design')
 }catch(e){console.log('Review',i,stage,e.name);process.exitCode=1}
 console.log(i,verified)
 await writeFile('.tmp/ig-restoration/network-'+i+'.json',JSON.stringify(verified))
}
