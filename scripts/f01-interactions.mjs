import {manifest,inventory,session,workspaceHref,directory} from './f01-session.mjs'
import {writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'

for(const i of process.argv.slice(2).map(Number)){
 const p=inventory[i]
 const pages=i===0?['Overview','Goal planner','Areas to Improve','Audience Intelligence','Reports','Quotations','Capacity','Collaborations','Notifications']:['Campaign reporting','Recommended Creators','Collaborations','Notifications']
 const results=[]
 await session(manifest.accounts[i],async({check,go,js,field,click,has,width,noOverflow,send})=>{
  await check('!!document.querySelector(".app-shell")')
  for(const page of pages){
   const start=Date.now()
   await go(workspaceHref(p.id,page))
   await check('new URL(location.href).searchParams.get("page")==='+JSON.stringify(page)+'&&!!document.querySelector(".app-shell")')
   if(page!=='Overview')await check('document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page))
   if(page==='Campaign reporting'){
    await check('[...document.querySelectorAll("select")].some(x=>x.textContent.includes("Select a campaign")&&x.options.length>1)')
    await js('(()=>{const el=[...document.querySelectorAll("select")].find(x=>x.textContent.includes("Select a campaign"));el.selectedIndex=1;el.dispatchEvent(new Event("change",{bubbles:true}))})()')
    await check(has('Previous report settings'))
    await click('summary','Previous report settings')
    await check(has('No previous versions recorded'))
   }
   if(page==='Recommended Creators'){
    await check('!!document.querySelector("tbody button")')
    await js('document.querySelector("tbody button").click()')
    await check('!!document.querySelector("[role=dialog]")')
    await delay(250)
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
    await check('!document.querySelector("[role=dialog]")')
   }
   if(page==='Collaborations'){
    await check(has('Agreement amendments'))
    await click('summary','Agreement amendments')
    await check(has('Both parties must agree'))
    await check(has('Refresh records'))
   }
   if(page==='Notifications'){
    await check('!!document.querySelector("[data-testid=e11-inbox][data-loaded=true]")')
    await click('[data-testid=e11-inbox] button','Unread only')
    await check(has('Applies to all categories'))
    await click('[data-testid=e11-inbox] button','Reset filters')
    await check('!'+has('Applies to all categories'))
   }
   if(page==='Quotations'){
    await check('!!document.querySelector("[data-tool] form button:enabled")')
    await field('[data-tool] input[name=amount]','2.333')
    await field('[data-tool] input[name=title]','F01 validation')
    await click('[data-tool] button','Save quotation')
    await check(has('Use rupees with up to two decimal places'))
   }
   if(i===0&&['Overview','Goal planner','Areas to Improve','Audience Intelligence','Reports'].includes(page))await check(has('Instagram configuration required'))
   for(const size of [1440,375]){
    await width(size);await delay(160);await noOverflow()
   }
   await width(1440)
   results.push({page,ms:Date.now()-start})
   await writeFile(directory+'/interaction-'+i+'.json',JSON.stringify(results,null,2))
   console.log(p.kind,page,'passed')
  }
  await go(workspaceHref(inventory[i===0?4:0].id,'Settings'))
  await check(has('Workspace access unavailable')+'&&!document.querySelector(".app-shell")')
  console.log(p.kind,'peer workspace denied')
 },p.kind)
}

