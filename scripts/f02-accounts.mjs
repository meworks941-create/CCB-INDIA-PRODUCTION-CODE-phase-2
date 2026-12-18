import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import {writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const dir='.tmp/ig-restoration/final'
await mkdir(dir,{recursive:true})
async function run(i){
 const p=inventory[i],events=[]
 let stage='login'
 const steps=[]
 await session(manifest.accounts[i],async({go,js,field,click,send,check,width,noOverflow,has})=>{
  await check('!!document.querySelector(".app-shell")')
  const open=async page=>{
   stage=page
   await go(workspaceHref(p.id,page))
   await check('document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page))
   await check('!document.querySelector("main [name*=token],main [name*=secret]")')
   steps.push(page)
  }
  const fit=async w=>{
   await width(w);await delay(170);await noOverflow()
   await check('!!document.querySelector("main h1,#account-auth-title")&&!document.body.innerText.includes("Application error")')
  }
  if(!process.argv.includes('--connections')){
  await open('Settings')
  await check(has('Password recovery'))
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'},{name:'prefers-color-scheme',value:'dark'}]})
  for(const [mode,w] of [['light',768],['dark',320],['system',1024]]){
   await js('document.querySelector("main [data-appearance-mode='+mode+']").click()')
   await check((mode==='light'?'!':'')+'document.documentElement.classList.contains("dark")')
   await fit(w)
  }
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]})
  await check('!document.documentElement.classList.contains("dark")')
  events.push('light-dark-system')
  await open('Access requests')
  if(p.kind==='brand'){
   await click('main a','Open your access requests')
   await check('location.pathname==="/brand-verification"&&!!document.querySelector("#account-auth-title")')
   await check('!document.querySelector("[name=decision]")')
   await fit(375)
   events.push('brand-only verification')
  }else{
   await click('main button','Open connections')
   await check('document.querySelector("[data-workspace-page]")?.dataset.workspacePage==="Connections"')
   await check('!!document.querySelector(".e02-workspace")&&!document.querySelector("[data-consent=brand]")')
   await fit(375)
   events.push('participant invitation route')
  }
  await open('Safety reports')
  const search='main input[type=search].form-control'
  await check(has('No cases in this view.')+'||'+has('Open case'))
  if(await js(has('Open case'))){
   await click('main article button','Open case')
   await check(has('Close case')+'&&!document.querySelector("main [data-action]")')
   await fit(375)
   await click('main button','Close case')
   events.push('case and no reviewer controls')
  }
  await field(search,'no-f02-cases-available')
  await check(has('Clear search')+'&&!'+has('Open case'))
  await click('main button','Clear search')
  await check('document.querySelector("main input[type=search].form-control").value===""')
  await fit(768)
  await open('Reviews')
  await check(has('Completed collaborations'))
  if(await js(has('Report review'))){
   await click('main button','Report review')
   await check('document.querySelector("dialog[open]")?.contains(document.activeElement)&&document.querySelector("dialog[open] button[type=submit]").disabled')
   const id=await js('document.querySelector("dialog[open] select option:nth-child(2)").value')
   await field('dialog[open] select',id)
   await field('dialog[open] textarea','Isolated form validation, no submission.')
   await check('!document.querySelector("dialog[open] button[type=submit]").disabled')
   await fit(375)
   await click('dialog[open] button','Close')
   await check('!document.querySelector("dialog[open]")')
   events.push('review report validation and close')
  }else events.push(await js(has('No completed collaborations'))?'empty reviews':'review visibility')
  await fit(1024)
  if(i===2||i===5||i===8){
   await open('Notifications')
   await check('!!document.querySelector("[data-testid=e11-inbox][data-loaded=true]")')
   await click('[data-testid=e11-inbox] summary','Notification preferences')
   await check('document.querySelectorAll("[data-testid=e11-inbox] details[open] input[type=checkbox]").length===3')
   await fit(320)
   events.push('optional notice settings')
  }
  if(i===3||i===6||i===9){
   for(const kind of ['portfolio','media-kit']){
    stage=kind
    await go('/'+kind+'/'+inventory[3].id)
    await check('document.readyState==="complete"&&document.body.innerText.includes("404")')
    events.push('unpublished '+kind+' denied')
   }
  }
  }
  if(p.kind!=='creator'){
   await open('Connections')
   await check('!!document.querySelector(".e02-workspace")')
   await check((p.kind==='brand'?'!!':'!')+'document.querySelector("[data-consent=brand]")')
   await check('!document.querySelector(".ig-signals,.ig-heat,.ig-measure")')
   await fit(375)
   events.push('permission visibility')
  }
 },p.kind,'F02-product-design').catch(e=>{console.error('Review',i,stage,e.name,e.stack?.match(/f02-accounts.mjs:\d+/g));throw e})
 await writeFile(dir+'/'+i+(process.argv.includes('--connections')?'-connections':'')+'.json',JSON.stringify({role:p.kind,steps,events}))
 console.log('Account',i,'passed',events.join(' / '))
}
for(const n of process.argv.slice(2).filter(s=>/^\d$/.test(s)))try{await run(Number(n))}catch{process.exitCode=1}