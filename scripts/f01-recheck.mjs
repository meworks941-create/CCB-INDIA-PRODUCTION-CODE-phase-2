import {manifest,inventory,session,workspaceHref,directory} from './f01-session.mjs'
import {writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'

for(const i of process.argv.slice(2).map(Number)){
 const p=inventory[i]
 const pages=i===0?['Overview','Copilot','Portfolio activity','Brand Opportunities','Campaigns','Opportunities','Settings','Sharing','Messages','Notifications']:['Overview','Copilot','Discover Creators','Creator Comparison','Campaign reporting','Affiliate & Attribution','Settings','Messages','Notifications']
 const results=[]
 await session(manifest.accounts[i],async({check,go,js,field,click,has,snap,width,capture,noOverflow,send})=>{
  await check('!!document.querySelector(".app-shell")')
  for(const page of pages){
   const start=Date.now()
   await go(workspaceHref(p.id,page))
   await check('new URL(location.href).searchParams.get("page")==='+JSON.stringify(page)+'&&!!document.querySelector(".app-shell")')
   if(page!=='Overview')await check('document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page))
   if(page==='Overview')await check(has(p.kind==='creator'?'Creator business pulse':'Instagram sharing paused for provider review'))
   if(page==='Copilot'){
    await field('[data-workspace-page] input[type=search]','change deadline')
    await check(has('mutual agreement'))
    await field('[data-workspace-page] input[type=search]','nonexistentkeyword')
    await check(has('No matching topics'))
    await field('[data-workspace-page] input[type=search]','')
   }
   if(page==='Portfolio activity'){
    await check(has('Edit portfolio')+'&&!'+has('Loading history')+'&&!'+has('history unavailable'))
    await click('button','Refresh history')
    await check(has('Edit portfolio')+'&&!'+has('Loading history')+'&&!'+has('history unavailable'))
   }
   if(page==='Sharing')await check(has('Commercial Instagram disclosure is paused'))
   if(['Brand Opportunities','Campaigns','Opportunities'].includes(page)){
    await check(has('Search opportunities'))
    await field('[data-workspace-page] input[type=search]','unmatched-f01')
    await check(has('No open opportunities match'))
    await click('button','Reset filters')
    await check('document.querySelector("[data-workspace-page] input[type=search]").value===""')
   }
   if(page==='Campaign reporting'||page==='Affiliate & Attribution'){
    await check('[...document.querySelectorAll("select")].some(x=>x.textContent.includes("Select a campaign")&&x.options.length>1)')
    await js('(()=>{const target=[...document.querySelectorAll("select")].find(el=>el.textContent.includes("Select a campaign"));target.selectedIndex=1;target.dispatchEvent(new Event("change",{bubbles:true}))})()')
    await check(has('Export saved report')+'&&'+has('Save report settings'))
    await field('input[name=from]','2026-12-31')
    await click('button','Save report settings')
    await check(has('Enter both dates'))
    await click('button','Reload saved settings')
    await check(has('Export saved report')+'&&document.querySelector("input[name=from]")?.value===""')
   }
   if(page==='Settings')await check(has('Password recovery'))
   if(page==='Messages')await check(has('Search by participant'))
   if(page==='Notifications')await check('!!document.querySelector("[data-testid=e11-inbox][data-loaded=true]")')
   await delay(650)
   await check('!'+has('awaiting integration'))
   const label=p.kind+'-'+page.toLowerCase().replaceAll(/[^a-z0-9]+/g,'-')
   const elapsed=Date.now()-start
   for(const size of [1440,375]){
    await width(size);await delay(180)
    const extra=await js('document.documentElement.scrollWidth-document.documentElement.clientWidth')
    if(extra>0)console.log(page,extra,await js('[...document.querySelectorAll("main *")].filter(n=>n.getBoundingClientRect().right>innerWidth+2&&n.clientWidth).map(x=>x.tagName+"."+x.className).slice(-8)'))
    await capture(label+'-'+size+'.png')
    await noOverflow()
   }
   await width(1440)
   results.push({page,ms:elapsed,controls:await js('document.querySelectorAll("button:enabled,input,select,textarea").length'),unavailable:false,issues:[]})
   await writeFile(directory+'/recheck-'+i+'.json',JSON.stringify(results,null,2))
   console.log(p.kind,page,'passed')
  }
 },p.kind)
}

