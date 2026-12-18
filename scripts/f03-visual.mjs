import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {authenticatedPages} from '../lib/foundation/workspace-navigation.ts'
import {mkdir,writeFile,access} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const phase=process.argv.includes('--before')?'before':'after'
const dir='.tmp/ig-restoration/f03/'+phase
await mkdir(dir,{recursive:true})
const args=process.argv.slice(2),narrow=args.includes('--focus')
const selected=args.filter(x=>x.startsWith('--page=')).map(x=>x.slice(7))
const slug=s=>s.replace(/[^a-zA-Z0-9]/g,'-')
const special=['Drafts','Content Studio','Copilot','Overview','Audience Intelligence','Content Analytics','Sharing','Settings','Campaigns','Discover Creators','Applications','Campaign reporting','Discover Brands','Growth Forecast']
const probe=`(()=>{
 const visible=e=>e.getClientRects().length&&e.getBoundingClientRect().width>0
 const all=s=>Array.from(document.querySelectorAll(s)).filter(visible)
 const controls=all('main button,main input,main select,main textarea,main a,main summary')
 const boxes=all('main th,main td,main button,main summary,main label,main h1,main h2,main strong')
 const bad=boxes.filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+3&&getComputedStyle(x).overflowX==='visible').map(e=>e.tagName+'.'+String(e.className).slice(0,42))
 const tiny=controls.filter(e=>e.getBoundingClientRect().height<24&&!e.closest('label')&&!e.matches('a:not([class])')).length
 return {overflow:document.documentElement.scrollWidth-innerWidth,controls:controls.length,tables:all('main table').length,tiny,bad:[...new Set(bad)],dark:document.documentElement.classList.contains('dark'),error:/Application error|Something went wrong|Unable to load Instagram settings/i.test(document.querySelector('main')?.innerText??'')}
})()`
async function run(i){
 const p=inventory[i],rep=[1,4,7].includes(i)
 const targets=selected.length?selected:phase==='before'?i===0?['Audience Intelligence','Sharing','Overview']:i===4?['Discover Creators','Campaigns']:['Discover Brands']:rep?authenticatedPages(p.kind):i===0?['Audience Intelligence','Content Analytics']:['Settings']
 const remaining=[]
 for(const page of targets){
  const key=i+'-'+slug(page)
  if(narrow||!await access(dir+'/'+key+'.json').then(()=>true,()=>false))remaining.push(page)
 }
 if(!remaining.length)return
 let stage='login'
 try{await session(manifest.accounts[i],async b=>{
  const {go,check,js,field,send,width}=b
  await check('!!document.querySelector(".app-shell")')
  for(const page of remaining){
   stage=page
   const key=i+'-'+slug(page)
   const capture=async name=>{
    const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
    await writeFile(dir+'/'+key+'-'+name+'.png',Buffer.from(data,'base64'))
   }
   try{
    await width(1440)
    await go(workspaceHref(p.id,page))
    await check('!!document.querySelector(".app-shell")&&new URL(location.href).searchParams.get("page")==='+JSON.stringify(page)+(page==='Overview'?'':'&&document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page)))
    const stable='!!document.querySelector("main h1")&&!/loading[ .…]|Checking (?:workspace )?access|Retrieving…/i.test(document.querySelector("main").innerText)'
    await delay(360)
    await check(stable)
    if(page==='Sharing')await check('document.querySelectorAll(".consent-card [role=switch]").length===17')
    if(page==='Audience Intelligence'&&i<2){
     await check('!!document.querySelector(".ig-signals select")')
     await field('.ig-signals select','discovery')
     await check('!!document.querySelector(".ig-signals details")')
     await js('document.querySelector(".ig-signals details").open=true')
    }
    const row={role:p.kind,page,i,sizes:{}}
    for(const w of special.includes(page)?[1440,1920,1280,1024,768,430,390,320,375]:[1440,375]){
     await width(w)
     const dark=w===375||w===1024||w===430||w===1280
     await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:dark?'dark':'light'},{name:'prefers-reduced-motion',value:'reduce'}]})
     await js('window.scrollTo(0,0)')
     await delay(w===1440||w===375?220:75)
     const stats=await js(probe)
     row.sizes[w]=stats
     if(w===375||w===1440)await capture(w)
     if(page==='Audience Intelligence'&&i<2){
      await js('document.querySelector(".ig-signals details").scrollIntoView({block:"center",behavior:"instant"})')
      await delay(110)
      stats.compare=await js('(()=>{const t=document.querySelector(".ig-signals table");return t?[t.offsetWidth,t.parentElement.clientWidth,[...t.querySelectorAll("th,td")].every(e=>e.scrollWidth<=e.clientWidth+1)]:null})()')
      if([320,375,1440].includes(w))await capture('comparison-'+w)
     }
    }
    await writeFile(dir+'/'+key+'.json',JSON.stringify(row))
    const issues=Object.entries(row.sizes).filter(([w,r])=>r.error||r.overflow>1||r.bad.length)
    if(issues.length)console.log('Layout',key,issues.map(([w,x])=>w+':'+x.overflow+'/'+x.bad.length).join(' '))
   }catch(e){console.error('Review',key,e.name,e.stack?.match(/f03-visual.mjs:\d+/g));process.exitCode=1}
  }
 },p.kind,'F02-product-design')
 console.log('Checked',i,remaining.length)
 }catch(e){console.log('Session',i,stage,e.name);process.exitCode=1}
}
for(const i of args.filter(x=>/^\d$/.test(x)))await run(Number(i))