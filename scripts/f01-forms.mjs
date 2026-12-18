import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {setTimeout as delay} from 'node:timers/promises'
for(const i of process.argv.slice(2).map(Number)){
 const p=inventory[i]
 await session(manifest.accounts[i],async({go,js,check,click,has,field,snap,width,noOverflow})=>{
  await check('!!document.querySelector(".app-shell")')
  const view=async page=>{
   await go(workspaceHref(p.id,page))
   await check('document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page))
  }
  if(i===0){
   for(const page of ['Opportunities','Brand Opportunities','Campaigns']){
    await view(page)
    await check('!!document.querySelector(".opportunity-discovery-grid > *,.opportunity-discovery-grid + .empty-state")')
    await snap('acceptance-form-creator-'+page.toLowerCase().replaceAll(' ','-'))
   }
   await view('Portfolio Builder')
   await check(has('Private portfolio draft'))
   await click('button','Preview not connected')
   await check('!'+has('Private portfolio draft'))
   await click('button','Portfolio editor')
   await check(has('Private portfolio draft'))
  }else{
   await view('Campaigns')
   await check(has('Create campaign'))
   await click('[data-workspace-page] button','Create campaign')
   await check('!!document.querySelector("#campaign-dialog-title")')
   await width(375);await noOverflow();await width(1440)
   await js('document.querySelector("[aria-label=\\"Close campaign editor\\"]").click()')
   await check('!document.querySelector("#campaign-dialog-title")')
   for(const page of i===7?['Discover Brands','Discover Creators']:['Discover Creators']){
    await view(page)
    await check(has('Search professionals'))
    await field('[data-workspace-page] label input','no-f01-results-legacy')
    await delay(800)
    await check(has('No accounts in this view.'))
    await check('!document.querySelector("[data-workspace-page] article")')
    if(page==='Discover Creators')await check(has('0 matching profiles'))
    await field('[data-workspace-page] label input','')
    await check('!!document.querySelector("[data-workspace-page] article")')
    await snap('acceptance-form-'+p.kind+'-'+page.toLowerCase().replaceAll(' ','-'))
   }
  }
  await view(i===0?'Earnings':'Campaign Payments')
  await check(has('Payment history'))
  await check(has('Search history')+'||'+has('No recent entries'))
  if(await js(has('Search history'))){
   await click('button','Previous month')
   await click('button','Oldest first')
   await check(has('Newest first'))
   await click('button','Reset history filters')
   await check(has('Oldest first'))
  }else await check(has('No recent entries'))
  await snap('acceptance-form-'+p.kind+(i===0?'-earnings':'-campaign-payments'))
  console.log(p.kind,'forms and settled layouts passed')
 },p.kind)
}

