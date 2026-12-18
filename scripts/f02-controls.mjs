import {session,workspaceHref,manifest,inventory} from './f01-session.mjs'
import {writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
const folder='F02-product-design'
const f03=process.argv.includes('--f03')
const root=f03?'.tmp/ig-restoration/f03/controls':'docs/ccb-engineering/'+folder
if(f03){
 if(process.env.CCB_NEW_PROJECT_REF!=='xwywyiinrwjelzcwwgyb')throw Error('Internal verification only')
 await (await import('node:fs/promises')).mkdir(root,{recursive:true})
}
for(const i of process.argv.slice(2).filter(x=>x!=='--f03').map(Number)){
 const p=inventory[i]
 await session(manifest.accounts[i],async({check,go,js,width,send,field,has,capture:original,noOverflow,click})=>{
  const capture=f03?async name=>{
   const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
   await writeFile(root+'/'+name,Buffer.from(data,'base64'))
  }:original
  await check('!!document.querySelector(".app-shell")')
  await send('Emulation.setFocusEmulationEnabled',{enabled:true})
  const mode=m=>'document.querySelector("main [data-appearance-mode='+m+']")'
  const dark='document.documentElement.classList.contains("dark")'
  const key=(key,code,num,modifiers=0)=>send('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode:num,modifiers})
  const esc=()=>key('Escape','Escape',27)
  const os=value=>send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value},{name:'prefers-reduced-motion',value:'reduce'}]})
  await go(workspaceHref(p.id,'Settings'))
  await check('!!'+mode('system'))
  const times=[]
  for(const value of ['light','dark','light','dark']){
   times.push(await js('new Promise(done=>{const t=performance.now();'+mode(value)+'.click();requestAnimationFrame(()=>requestAnimationFrame(()=>done(Math.round(performance.now()-t))))})'))
   await check((value==='light'?'!':'')+dark)
  }
  await go(workspaceHref(p.id,'Settings'))
  await check(mode('dark')+'?.getAttribute("aria-pressed")==="true"&&'+dark)
  await os('light');await check(dark)
  await js(mode('system')+'.click()');await check('!'+dark)
  await check(mode('system')+'?.getAttribute("aria-pressed")==="true"')
  await delay(250);await os('dark');await delay(250)
  console.log(p.kind,await js('[document.documentElement.dataset.appearance,matchMedia("(prefers-color-scheme: dark)").matches,document.documentElement.classList.contains("dark")]'))
  await check(dark)
  await os('light');await check('!'+dark)
  await check('getComputedStyle(document.body).transitionDuration.split(",").every(t=>parseFloat(t)<0.01)')
  const trigger='document.querySelector(".global-search-trigger")'
  await js(trigger+'.focus()')
  await key('k','KeyK',75,2)
  await check('!!document.querySelector(".studio-search input")')
  await field('.studio-search input','zznomatches')
  await check(has('No matching pages'))
  await esc()
  await check('document.activeElement==='+trigger)
  await width(375);await delay(150)
  const toggle='document.querySelector(".mobile-menu-button")'
  await js(toggle+'.focus();'+toggle+'.click()')
  await check('!!document.querySelector(".sidebar.mobile-open")')
  await noOverflow();await capture('menu-'+p.kind+'.png')
  await esc();await check('document.activeElement==='+toggle+'&&!document.querySelector(".sidebar.mobile-open")')
  await send('Emulation.setTouchEmulationEnabled',{enabled:true})
  const point=await js('(()=>{const r='+trigger+'.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()')
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
  await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await check('!!document.querySelector(".studio-search input")')
  await field('.studio-search input','Messages')
  await check('document.querySelector(".studio-results")?.innerText.trim()==="Messages"')
  await noOverflow();await capture('search-'+p.kind+'.png')
  await click('.studio-results button','Messages')
  await check(has('Search by participant'))
  await check('!document.querySelector(".studio-search")')
  await noOverflow()
  await writeFile(root+'/interaction-'+p.kind+'.json',JSON.stringify({participant:p.kind,appearanceTwoFramesMs:times,persist:true,system:true,reduced:true,keyboard:true,touch:true},null,2)+'\n')
 },p.kind,folder)
}
