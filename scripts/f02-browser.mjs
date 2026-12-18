import {session,workspaceHref,manifest,inventory} from './f01-session.mjs'
import {authenticatedPages} from '../lib/foundation/workspace-navigation.ts'
import {setTimeout as delay} from 'node:timers/promises'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const folder='F02-product-design',base='docs/ccb-engineering/'+folder+'/'
const shots=['Overview','Settings','Messages','Discover Creators','Discover Brands','Campaigns','Campaign Payments','Earnings','Sharing','Growth Analytics','Content Studio','Creator Comparison','Notifications','Collaborations','Applications','My Applications','Campaign reporting','Content Approvals','Subscription','Budget optimizer','Safety reports']
const sample=process.argv.includes('--sample'),redo=process.argv.includes('--redo')
const ids=process.argv.slice(2).filter(x=>!x.startsWith('--')).map(Number)
const desktop='!!document.querySelector(".app-shell")'
const layout=`(()=>{
const root=document.querySelector('main'),w=document.documentElement.clientWidth
const visible=n=>n.getClientRects().length&&!n.closest('[inert]')&&n.checkVisibility()
const controls=[...root.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,summary')].filter(visible)
const unnamed=controls.filter(n=>!(n.getAttribute('aria-label')||n.getAttribute('aria-labelledby')||n.textContent?.trim()||n.title||n.labels?.length||n.closest('label')||n.querySelector('img[alt]')))
const small=controls.filter(n=>Math.max(n.getBoundingClientRect().height,n.closest('label')?.getBoundingClientRect().height||0)<24)
return {overflow:document.documentElement.scrollWidth-w,controls:controls.length,small:small.length,unnamed:unnamed.length,heading:!!root.querySelector('h1'),height:document.documentElement.scrollHeight,
audit:[...new Set([...unnamed,...small].map(n=>[n.tagName,n.type,n.className,Math.round(n.getBoundingClientRect().height),n.parentNode.tagName].join(':')))]}
})()`
for(const i of ids){
 const p=inventory[i],primary=[0,4,7].includes(i)
 const path=base+'signed-'+i+'.json'
 const previous=sample?[]:JSON.parse(await readFile(path,'utf8').catch(()=>'[]'))
 const focus=process.argv.includes('--focus')
 const targeted=process.argv.includes('--tables')
 const pages=targeted?(p.kind==='creator'?['My Applications']:['Applications','Discover Creators']):focus?[...new Set(previous.filter(x=>Object.values(x.screens).some(v=>v.unnamed||v.small)||['Overview','Campaigns','Settings'].includes(x.page)).map(x=>x.page))]:sample?['Overview','Settings',...(i===0?['Sharing','Earnings']:['Discover Creators','Campaigns'])]:primary?authenticatedPages(p.kind):['Overview','Settings','Messages','Notifications']
 const results=previous.filter(x=>!redo||!pages.includes(x.page))
 await session(manifest.accounts[i],async({check,go,js,width,send,field,has,capture,noOverflow})=>{
  await check(desktop)
  await send('Emulation.setFocusEmulationEnabled',{enabled:true})
  const theme=async dark=>send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:dark?'dark':'light'},{name:'prefers-reduced-motion',value:'reduce'}]})
  for(const page of pages){
   if(results.some(x=>x.page===page&&!x.errors.length))continue
   const t=Date.now()
   const label=p.kind+'-'+page.toLowerCase().replace(/[^a-z0-9]+/g,'-')
   const photo=primary&&shots.includes(page)
   await width(1440);await theme(false)
   const open=desktop+'&&new URL(location.href).searchParams.get("page")==='+JSON.stringify(page)
   await go(workspaceHref(p.id,page))
   try{await check(open)}catch{await go(workspaceHref(p.id,page));await check(open)}
   if(page!=='Overview')await check('document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page))
   if(page==='Overview')await check(has(p.kind==='creator'?'Creator business pulse':'Instagram sharing paused for provider review'))
   if(page==='Settings')await check(has('Password recovery'))
   if(page==='Notifications')await check('!!document.querySelector("[data-testid=e11-inbox][data-loaded=true]")')
   if(page==='Messages')await check(has('Search by participant'))
   if(['Earnings','Campaign Payments'].includes(page))await check(has('Agreement obligations'))
   if(['Discover Creators','Discover Brands'].includes(page))await check(has('Professional profile')+'||'+has('No accounts in this view'))
   if(page==='Sharing')await check(has('Save preferences'))
   if(page==='Campaigns'&&i!==0)await check(has('Campaign report'))
   if(page==='Content Studio'&&i===0)await check(has('Save draft'))
   if(page==='Overview'&&i===0||page==='Settings'&&p.kind==='creator')await check(has('Connect Instagram')+'||'+has('Connected ·'))
   await delay(photo?700:350)
   if(photo){
    for(let j=0;j<20&&await js('/loading[ .…]/i.test(document.querySelector("main").innerText)');j++)await delay(250)
   }
   await check('!'+has('Fictional worked example')+'&&!'+has('Switch scenario')+'&&!'+has('awaiting integration'))
   const record={page,errors:[],screens:{}}
   for(const size of (photo?[1440,320,360,390,430,768,1024,375]:[1440,375])){
    await width(size)
    await delay(50)
    if(targeted&&page==='Discover Creators'&&[1440,375].includes(size))await check('!'+has('Loading professionals')+'&&'+has('Invite to campaign'))
    if(targeted&&size<=760)await check('[...document.querySelectorAll(".application-rows")].every(t=>t.parentElement.scrollWidth<=t.parentElement.clientWidth)')
    const details=await js(layout)
    record.screens[size]=details
    if(details.overflow>1)record.errors.push([size,details.overflow])
    else await noOverflow()
    if(primary&&[1440,375].includes(size)&&photo){
     await capture('live-'+label+'-'+size+'.png')
     await theme(true);await check('document.documentElement.classList.contains("dark")')
     await delay(90);await capture('live-'+label+'-dark-'+size+'.png')
     await theme(false)
    }
   }
   record.ms=Date.now()-t
   const at=results.findIndex(x=>x.page===page)
   if(at<0)results.push(record);else results[at]=record
   if(!sample)await writeFile(path,JSON.stringify(results,null,2)+'\n')
   if(record.screens[1440].unnamed)console.log(page,record.screens[1440].audit)
   if(record.errors.length||results.length%8===0||sample)console.log(i,page,results.length,record.errors)
  }
  assert.equal(results.length,focus||targeted?previous.length:pages.length)
 },p.kind,folder)
}
