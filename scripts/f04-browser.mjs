import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const args=process.argv.slice(2)
const mode=process.env.CCB_F04_BUILT==='1'?'built':'dev'
const dir='.tmp/ig-restoration/f04/'+mode
await mkdir(dir,{recursive:true})
const stamp='F04 internal check '+Date.now()
for(const i of args.filter(x=>/^\d+$/.test(x)).map(Number)){
 let step='login'
 try{await session(manifest.accounts[i],async({js,go,width,check,send,field})=>{
  const visit=async page=>{
   step=page
   await go(workspaceHref(inventory[i].id,page))
   await check('!!document.querySelector("main h1")&&new URL(location.href).searchParams.get("page")==='+JSON.stringify(page))
  }
  const press=async s=>{await js('document.querySelector('+JSON.stringify(s)+').click()');await delay(200)}
  const snap=async(name,w)=>{
   await width(w)
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:w===375?'dark':'light'},{name:'prefers-reduced-motion',value:'reduce'}]})
   await delay(360)
   await check('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1')
   const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
   await writeFile(dir+'/'+i+'-'+name+'-'+w+'.png',Buffer.from(data,'base64'))
  }
  await check('!!document.querySelector(".app-shell")')
  await visit('Content Studio')
  await check('document.querySelectorAll(".te-row").length===5')
  console.log(mode,i,'top 5',await js('({fit:!!document.querySelector(".te-score"), format:!!document.querySelector(".te-idea small"),links:document.querySelectorAll(".te-news a").length,stamp:document.querySelector(".te-source").innerText.split("Updated ").at(-1)})'))
  await snap('studio',1440)
  if(i===0)await snap('tablet',820)
  await width(1440)
  await press('.te-row:nth-of-type(2)')
  await check('document.querySelectorAll(".te-row")[1].getAttribute("aria-pressed")==="true"')
  await press('.te-help')
  await check('!!document.querySelector("dialog[open] .te-info")')
  await press('dialog[open] header button')
  await snap('studio',375)
  if(i===0){
   await js('document.querySelector(".te-shell").scrollIntoView({block:"start"})')
   await js('window.scrollBy(0,-68)')
   await snap('mobile',375)
  }
  await press('.te-row')
  await check('!!document.querySelector("dialog[open] .te-detail")')
  await snap('details',375)
  await press('dialog[open] header button')
  await width(1440)
  step='filter'
  await press('.te-tab:last-child')
  await check('document.querySelectorAll(".te-row").length>5')
  const term=await js('document.querySelector(".te-row span").firstChild.textContent')
  await field('.te-search input',term)
  await check('document.querySelectorAll(".te-row").length>=1&&document.querySelectorAll(".te-row").length<10')
  await field('.te-search input','zzzzzzzzzzzzzzz')
  await check('!!document.querySelector(".te-done")&&!document.querySelector(".te-row")')
  await press('.te-done button')
  await field('.te-filter',await js('document.querySelector(".te-filter option:nth-child(2)").value'))
  await check('[...document.querySelectorAll(".te-row small")].every(s=>s.innerText===document.querySelector(".te-filter").selectedOptions[0].text)')
  await field('.te-country select','GB')
  await check('document.querySelector(".te-source")?.innerText.includes("United Kingdom")&&!!document.querySelector(".te-row")')
  console.log(mode,i,'details, search, category, GB and responsive checks passed')
  if(args.includes('--isolation')&&i===3){
   step='internal isolation'
   await go(workspaceHref(inventory[0].id,'Content Studio'))
   await check('document.body?.innerText.includes("Workspace access unavailable")&&!document.querySelector(".te-shell")')
   console.log(mode,i,'other internal workspace denied')
   await visit('Content Studio')
   await check('!!document.querySelector(".te-row")')
  }
  if(args.includes('--save')&&i===3){
   for(const planned of [false,true]){
    step='plan '+planned
    const label=stamp+(planned?' planned':' idea')
    await press(planned?'.te-plan':'.te-save')
    await check('!!document.querySelector(".te-form")')
    await field('.te-form [name=title]',label+' '+(await js('document.querySelector(".te-form [name=title]").value')).slice(0,70))
    await field('.te-form select','image')
    await press('.te-form button')
    await check('!!document.querySelector(".te-done")&&!document.querySelector(".te-form")')
    await visit(planned?'Content Calendar':'Drafts')
    const target='[...document.querySelectorAll(".library-item")].find(n=>n.querySelector("h3")?.textContent.startsWith('+JSON.stringify(label)+'))'
    await check('!!'+target)
    await check(target+'.querySelector(".status-pill").innerText.toLowerCase()==="'+(planned?'planned':'idea')+'"')
    await js('window.confirm=msg=>msg.startsWith("Archive this draft?")')
    await js('[...'+target+'.querySelectorAll("button")].find(b=>b.innerText==="Archive").click()')
    await check('!'+target)
    console.log(mode,i,planned?'calendar':'idea','persisted and archived')
    await visit('Content Studio')
    await check('!!document.querySelector(".te-row")')
   }
  }
  if(args.includes('--pages')&&i===0){
   for(const page of ['Overview','Posting Intelligence','Potential Market Finder']){
    await visit(page)
    await check('document.querySelectorAll(".te-picks>div").length==='+ (page==='Overview'?5:3))
    await js('document.querySelector(".te-mini").scrollIntoView({block:"center"})')
    await snap(page.replaceAll(' ','-'),1440)
    if(page==='Potential Market Finder'){
     await field('.te-country select','AU')
     await check('document.querySelector(".te-source")?.innerText.includes("Australia")&&!!document.querySelector(".te-picks")')
    }
    console.log(mode,page,'passed')
   }
   await press('.te-mini button.text-action')
   await check('!!document.querySelector(".te-row")&&document.querySelector(".te-source").innerText.includes("Australia")')
  }
 },'creator','F02-product-design')}catch(e){
 console.log('Failed',i,step,e.name,Array.isArray(e.actual)?e.actual.length:0,e.stack?.match(/f04-browser.mjs:\d+/g));process.exitCode=1
 }
}
