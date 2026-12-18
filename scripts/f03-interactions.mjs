import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const dir='.tmp/ig-restoration/f03/controls/'
await mkdir(dir,{recursive:true})
const widths=[1440,1920,1280,1024,768,430,390,320,375]
async function pictures({width,send,noOverflow,js},name){
 for(const w of widths){
  await width(w)
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:w<400?'dark':'light'},{name:'prefers-reduced-motion',value:'reduce'}]})
  await delay(115)
  await noOverflow()
  if(name.endsWith('-matrix')){
   assert.ok(await js('Array.from(document.querySelectorAll(".b04-table")).every(t=>t.scrollWidth<=t.clientWidth+2||innerWidth>740)'))
   assert.ok(await js('document.querySelector(".compare-name").getBoundingClientRect().height>0===(innerWidth<=740)'))
  }
  const clean=await js(`Array.from(document.querySelectorAll('[role=dialog],dialog[open],.account-auth-card')).every(e=>e.scrollWidth<=e.clientWidth+2&&e.getBoundingClientRect().right<=innerWidth+1)`)
  assert.ok(clean,name+' '+w)
  if([320,375,1440].includes(w)){
   const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
   await writeFile(dir+name+'-'+w+'.png',Buffer.from(data,'base64'))
  }
 }
}
for(const arg of process.argv.slice(2)){
 let stage=arg
 try{
 if(arg==='entry'){
  await verifyBrandBrowser('F02-product-design',async b=>{
   await b.send('Page.enable')
   for(const page of ['login','register','brand-access','agent-access','demo-admin']){
    stage=page
    await b.send('Page.navigate',{url:b.base+'/'+page})
    await b.wait('document.readyState==="complete"&&document.body.innerText.length>20')
    await delay(400)
    await pictures(b,page)
   }
  },{commandTimeoutMs:30000})
  continue
 }
 const i=Number(arg),p=inventory[i]
 await session(manifest.accounts[i],async b=>{
  const {go,check,js,send}=b
  await check('!!document.querySelector(".app-shell")')
  await send('Emulation.setFocusEmulationEnabled',{enabled:true})
  stage='draft library'
  await go(workspaceHref(p.id,'Drafts'))
  await check('!!document.querySelector(".library-heading .primary:enabled")')
  await check('!document.querySelector(".workspace-editor")')
  await js('document.querySelector(".library-heading .primary").focus();document.querySelector(".library-heading .primary").click()')
  await check('document.activeElement.name==="title"&&!!document.querySelector("dialog.workspace-editor[open]")')
  await pictures(b,p.kind+'-editor')
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
  await check('!document.querySelector(".workspace-editor")&&document.activeElement.matches(".library-heading .primary")')
  await b.width(1440)
  stage='guide'
  await go(workspaceHref(p.id,'Copilot'))
  await check('!!document.querySelector(".guide-search input")')
  await delay(850)
  await js('document.querySelector(".guide-search input").focus()')
  await send('Input.insertText',{text:'deadline'})
  await delay(300)
  await check('document.querySelector(".guide-topic")?.getAttribute("aria-label")==="Collaborations"')
  await b.field('.guide-search input','zznomatches')
  await check(b.has('No matching topics'))
  if(p.kind==='creator'){
   stage='switch'
   await go(workspaceHref(p.id,'Sharing'))
   const toggle='document.querySelector(".consent-card [role=switch]")'
   await check('document.querySelectorAll(".consent-card [role=switch]").length===17')
   await check('[...document.querySelectorAll(".consent-card [role=switch]")].every(e=>document.getElementById(e.getAttribute("aria-labelledby"))&&document.getElementById(e.getAttribute("aria-describedby")))')
   const original=await js(toggle+'.checked')
   await js(toggle+'.focus()')
   for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32})
   await check(toggle+'.checked!=='+original+'&&!!document.querySelector(".preference-footer .text-action")')
   await check(toggle+'.matches(":focus-visible")')
   await check('(()=>{const previous=window.confirm;try{window.confirm=()=>false;return !window.dispatchEvent(new Event("ccb:leave-draft",{cancelable:true}))}finally{window.confirm=previous}})()')
   await js('document.querySelector(".preference-footer .text-action").click()')
   await check(toggle+'.checked==='+original+'&&document.querySelector(".preference-footer [type=submit]").disabled')
   await js('document.querySelector(".consent-card details summary").click();scrollTo(0,0)')
   await pictures(b,'sharing-help')
  }else{
   stage=p.kind+' campaign editor'
   await go(workspaceHref(p.id,'Campaigns'))
   await check('!!document.querySelector(".campaign-search .primary")')
   await js('document.querySelector(".campaign-search .primary").focus();document.querySelector(".campaign-search .primary").click()')
   await check('!!document.querySelector(".campaign-wizard")')
   await check('!!document.activeElement.closest(".campaign-wizard")')
   await check('document.querySelectorAll(".campaign-wizard-progress li").length===6&&document.querySelector(".campaign-wizard-progress li").offsetTop===document.querySelector(".campaign-wizard-progress li:last-child").offsetTop')
   await pictures(b,p.kind+'-wizard')
   await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
   await check('!document.querySelector(".campaign-wizard")')
   stage=p.kind+' discovery'
   await go(workspaceHref(p.id,'Discover Creators'))
   await check('!!document.querySelector(".profile-trigger")')
   await js('document.querySelector(".profile-trigger").click()')
   await check('document.querySelector(".profile-trigger").getAttribute("aria-expanded")==="true"')
   await js('document.querySelector(".directory-entry").scrollIntoView({block:"start",behavior:"instant"})')
   await check('!!document.querySelector(".profile-trigger[aria-expanded=true]")&&!/Loading professionals/.test(document.querySelector("main").innerText)')
   await js('document.querySelector(".directory-entry").scrollIntoView({block:"center",behavior:"instant"})')
   await pictures(b,p.kind+'-profile')
   stage=p.kind+' compare'
   await go(workspaceHref(p.id,'Creator Comparison'))
   await check('document.querySelectorAll(".match-options button").length>=2')
   await js('document.querySelector(".match-options button").click()')
   await check('document.querySelectorAll(".match-options button[aria-pressed=true]").length===1')
   await js('document.querySelectorAll(".match-options button")[1].click()')
   await check('document.querySelectorAll(".match-options button[aria-pressed=true]").length===2&&!!document.querySelector(".b04-table table")')
   await js('document.querySelector(".b04-table").scrollIntoView({block:"start",behavior:"instant"})')
   await pictures(b,p.kind+'-matrix')
  }
 },p.kind,'F02-product-design')
 }catch(e){console.log('Failed',stage,e.name,e.stack?.match(/f03-interactions.mjs:\d+/g));process.exitCode=1}
}