import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
for(const i of [0,4,7]){
 const p=inventory[i]
 await session(manifest.accounts[i],async({go,js,width,capture,noOverflow,check,has,field,click})=>{
  const open=page=>go(workspaceHref(p.id,page))
  await check('!!document.querySelector(".app-shell")')
  await width(390)
  await open('Notifications')
  const panel='[data-testid=e11-inbox]'
  const loaded='!!document.querySelector("[data-testid=e11-inbox][data-loaded=true]")'
  await check(loaded)
  await click(panel+' button','Unread only')
  await check('document.querySelector("[data-testid=e11-inbox] button[aria-pressed=true]")?.innerText==="Unread only"')
  await field(panel+' select','campaign')
  await check(loaded+'&&document.querySelector("[data-testid=e11-inbox] select").value==="campaign"')
  await noOverflow()
  await click(panel+' button','All notifications')
  await open(i?'Campaign Payments':'Earnings')
  await check(has('No recent entries.')+'||'+has('Reset history filters'))
  const filter='select[aria-label="Filter obligations"]'
  await field(filter,'Funded')
  await check(has('No matching obligations on this page.')+'||'+has('No obligations on this page.'))
  await capture('filter-'+p.kind+'.png')
  await field(filter,'Unpaid')
  await check('document.querySelector(\'select[aria-label="Filter obligations"]\').value==="Unpaid"')
  await field(filter,'All')
  await noOverflow()
  if(await js(has('Reset history filters'))){
  await click('main button','Previous month')
  await check('[...document.querySelectorAll("main input[type=date]")].filter(x=>x.value).length>=2')
  await click('main button','Oldest first')
  await check(has('Newest first'))
  await field('main .toolkit-form-grid input[type=search]','f02-unmatched-history')
  await check(has('No matching entries.'))
  await noOverflow()
  await capture('filter-'+p.kind+'.png')
  await click('main button','Reset history filters')
  await check('!document.querySelector("main .toolkit-form-grid input[type=search]").value&&'+has('Oldest first'))
  }else console.log(p.kind,'empty payment history, obligation filters checked')
  if(i===0){
   await open('Sharing')
   await check(has('Save disclosure preferences'))
   await check(has('Commercial Instagram disclosure is paused'))
   const flags='[...document.querySelectorAll(".consent-card input[type=checkbox]")].map(n=>n.checked)'
   const before=await js(flags)
   await check(flags+'.length>0')
   await open('Settings')
   await check(has('Instagram data & privacy'))
   await check(has('Commercial Instagram sharing is paused'))
   await check('!document.querySelector("main [name*=token],main [name*=secret]")')
   await open('Sharing')
   await check(has('Save disclosure preferences'))
   await check('JSON.stringify('+flags+')==='+JSON.stringify(JSON.stringify(before)))
  }
 },p.kind,'F02-product-design')
}
