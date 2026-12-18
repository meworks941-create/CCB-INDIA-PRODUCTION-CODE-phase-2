import {session,workspaceHref,manifest,inventory} from './f01-session.mjs'
import {authenticatedPages} from '../lib/foundation/workspace-navigation.ts'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
const phase=process.argv.includes('--before')?'before':'after'
const dir='.tmp/ig-restoration/'+phase
await mkdir(dir,{recursive:true})
const layout="(()=>{\nconst root=document.querySelector('main'),w=document.documentElement.clientWidth\nconst visible=n=>n.getClientRects().length&&!n.closest('[inert]')&&n.checkVisibility()\nconst controls=[...root.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,summary')].filter(visible)\nconst unnamed=controls.filter(n=>!(n.getAttribute('aria-label')||n.getAttribute('aria-labelledby')||n.textContent?.trim()||n.title||n.labels?.length||n.closest('label')||n.querySelector('img[alt]')))\nconst small=controls.filter(n=>Math.max(n.getBoundingClientRect().height,n.closest('label')?.getBoundingClientRect().height||0)<24)\nreturn {overflow:document.documentElement.scrollWidth-w,controls:controls.length,small:small.length,unnamed:unnamed.length,heading:!!root.querySelector('h1'),height:document.documentElement.scrollHeight,\naudit:[...new Set([...unnamed,...small].map(n=>[n.tagName,n.type,n.className,Math.round(n.getBoundingClientRect().height),n.parentNode.tagName].join(':')))]}\n})()"
const ids=process.argv.slice(2).filter(x=>/^\d+$/.test(x)).map(Number)
async function exercise(i){
 const p=inventory[i]
 const path=dir+'/'+i+'.json'
 const previous=JSON.parse(await readFile(path,'utf8').catch(()=>'[]'))
 const pages=phase==='before'?['Overview','Settings',p.kind==='creator'?'Sharing':'Discover Creators']:authenticatedPages(p.kind)
 const targets=process.argv.filter(a=>a.startsWith('--page=')).map(a=>a.slice(7))
 const done=previous.filter(row=>!targets.includes(row.page)&&(targets.length||row.pass))
 if(targets.length)pages.splice(0,pages.length,...pages.filter(p=>targets.includes(p)))
 if(pages.every(page=>done.some(d=>d.page===page)))return
 await session(manifest.accounts[i],async({check,go,has,js,width,send,noOverflow})=>{
  await check('!!document.querySelector(".app-shell")')
  for(const page of pages){
   if(done.some(r=>r.page===page))continue
   const row={page,role:p.kind,account:i,pass:false}
   try{
    await width(1440)
    await go(workspaceHref(p.id,page))
    await check('!!document.querySelector(".app-shell") && new URL(location.href).searchParams.get("page")==='+JSON.stringify(page)+(page==='Overview'?'':'&&document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page)))
    const stable='!!document.querySelector("main") && !/loading[ .…]|Checking access|Retrieving…/i.test(document.querySelector("main").innerText)'
    await delay(350)
    for(let n=0;n<62&&!await js(stable);n++)await delay(250)
    if(page==='Overview')await check(has(p.kind==='creator'?'Creator business pulse':'Creator discovery'))
    if(page==='Sharing')await check(has('Save preferences'))
    if(page==='Settings')await check(has('Password recovery'))
    if(page==='Notifications')await check('!!document.querySelector("[data-testid=e11-inbox][data-loaded=true]")')
    if(page==='Messages')await check(has('Search by participant'))
    row.ready=await js(stable)
    if(!row.ready)row.loading=await js('["terms","execution","history","professional","messages","profile","records","portfolio","reports","campaign","review"].filter(k=>document.querySelector("main").innerText.split("\\n").some(l=>/loading/i.test(l)&&l.toLowerCase().includes(k)))')
    row.clean=await js('!/Application error|Switch scenario|Fictional worked example|awaiting integration|Something went wrong|Unable to load Instagram settings/i.test(document.querySelector("main").innerText)')
    for(const size of [1440,375]){
     await width(size);await delay(90)
     const {overflow,controls,small,unnamed,heading}=await js(layout)
     row[size]={overflow,controls,small,unnamed,heading}
     if([1,4,7].includes(i)){
      const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
      await writeFile(dir+'/'+i+'-'+page.replace(/[^a-zA-Z0-9]/g,'-')+'-'+size+'.png',Buffer.from(data,'base64'))
     }
    }
    row.shape=await js('Object.fromEntries(["details","form","select","input[type=checkbox]","[role=switch]","table",".recharts-wrapper","[role=tab]","dialog"].map(s=>[s,document.querySelectorAll("main "+s).length]))')
    row.pass=row.clean&&row.ready&&[1440,375].every(w=>row[w].overflow<=1&&row[w].heading)
   }catch(e){row.error=e.name}
   done.push(row)
   await writeFile(path,JSON.stringify(done,null,2))
   if(!row.pass)console.log(i,page,'review',row.error||'layout/load')
  }
 },p.kind,'F02-product-design')
 console.log(i,done.length,done.filter(r=>r.pass).length)
}
for(const i of ids)try{await exercise(i)}catch(e){console.log('Browser session stopped',i,e.name);process.exitCode=1}
