import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const args=process.argv.slice(2)
const mode=process.env.CCB_BRAND_DASHBOARD_URL.endsWith(':3000')?'dev':'built'
const dir='.tmp/ig-restoration/f03/'+(args.includes('--visual')?'visual':args.includes('--coverage')?'coverage/regression':'simplified')+'/'+mode
await mkdir(dir,{recursive:true})
const pages=[['Sharing','Overview','Audience Intelligence','Settings','Content Studio','My Portfolio','Reports','Copilot'],['Discover Creators','Applications','Campaigns','Creator Comparison','Campaign reporting','Connections','Campaign Payments'],['Discover Brands','Drafts','Campaigns','Collaborations','Notifications','Settings']]
for(const i of args.filter(x=>/^\d+$/.test(x)).map(Number)){
 let current='login'
 const side=inventory[i].kind
 try{await session(manifest.accounts[i],async({js,go,width,check,send,field})=>{
  await check('!!document.querySelector(".app-shell")')
  for(const page of (args.some(x=>x.startsWith('--page='))?args.filter(x=>x.startsWith('--page=')).map(x=>x.slice(7)):pages[[1,4,7].indexOf(i)])){
   current=page
   await width(1440)
   await go(workspaceHref(inventory[i].id,page))
   await check('!!document.querySelector("main h1")&&new URL(location.href).searchParams.get("page")==='+JSON.stringify(page))
   await delay(850)
   await check('!/Loading[ .…]|Checking workspace access/.test(document.querySelector("main").innerText)')
   if(page==='Overview'&&side==='creator')await check('!!document.querySelector(".metric-summary")||!!document.querySelector(".studio-lead")')
   if(page==='Settings'){
    await check('!!document.querySelector(".profile-layout")')
    if(side==='creator')await check('!!document.querySelector(".studio-sync")&&document.querySelector(".studio-sync").innerText.includes("Connected")')
   }
   if(page.startsWith('Discover '))await check('!!document.querySelector(".directory-entry")&&!document.querySelector("main").innerText.includes("Loading professionals")')
   if(page==='Connections')await check('!!document.querySelector(".e02-workspace")&&!document.querySelector("main").innerText.includes("Loading professionals")')
   if(page==='Messages')await check('!!document.querySelector(".conversation-heading")')
   if(page==='Campaigns'&&args.includes('--visual'))await check('!!document.querySelector(".vi-pipeline")')
   if(page==='Campaign reporting'&&args.includes('--visual')){
    await check('[...document.querySelectorAll("main button")].some(b=>b.innerText==="View campaign report")')
    await js('[...document.querySelectorAll("main button")].find(b=>b.innerText==="View campaign report").click()')
    await check('!!document.querySelector(".vi-delivery")')
    await js('document.querySelector(".vi-delivery").scrollIntoView({block:"center"})')
   }
   if(page==='Sharing'){
    await check('!!document.querySelector(".portfolio-options")&&!document.querySelector(".portfolio-options").open')
    const q='document.querySelector(".consent-card [role=switch]")'
    await check('document.querySelectorAll(".consent-card [role=switch]").length===4&&!!document.querySelector("[data-consent] button")')
    if(args.includes('--visual')){
     await check('!!document.querySelector(".vi-audience,.vi-empty [role=status]")')
     await delay(500)
     if(i<2){
      await check('!!document.querySelector(".vi-visuals .vi-post")')
      await field('.vi-performance header select','7')
      await check('document.querySelectorAll(".vi-spark button").length===7')
      await field('.vi-metric','1')
      await js('document.querySelector(".vi-spark button").click()')
      await check('!!document.querySelector(".vi-spark button[aria-pressed=true]")')
      await field('.vi-metric','0');await field('.vi-performance header select','30')
      await field('.vi-ranking select','reach')
      await js('document.querySelector(".vi-post").click()')
      await check('document.querySelectorAll(".vi-facts dd").length===7')
      await js('document.querySelector(".vi-dialog header button").click()')
      await field('.vi-ranking select','views')
      await js('document.querySelector(".vi-heading button").click()')
      await check('!!document.querySelector(".vi-dialog .vi-segments button")')
      await js('document.querySelector(".vi-dialog .vi-segments button").click()')
      await check('!!document.querySelector(".vi-dialog output")')
      await js('document.querySelector(".vi-dialog header button").click()')
      await field('.vi-audience select','reached')
      await field('.vi-audience select','followers')
     }
     const ids=[]
     const values=await js('[...new FormData(document.querySelector(".consent-card form")).getAll("metrics")]')
     for(let j=0;j<4;j++){
      await js('document.querySelectorAll(".vi-category button")['+j+'].click()')
      await check('document.querySelectorAll("dialog[open] .vi-checks input").length==='+[3,10,3,1][j])
      ids.push(...await js('[...document.querySelectorAll(".vi-checks input")].map(n=>n.value)'))
      if(j===1){
       await js('document.querySelector("dialog .vi-checks input").click()')
       await check('new FormData(document.querySelector(".consent-card form")).getAll("metrics").length!=='+values.length)
      }
      await js('document.querySelector("dialog[open] header button").click()')
      await check('!document.querySelector("dialog[open]")')
     }
     const {metricIds}=await import('../lib/portfolio-disclosure.ts')
     assert.deepEqual(ids.sort(),[...metricIds].sort())
     await js('document.querySelector(".preference-footer .text-action").click()')
     assert.deepEqual(await js('new FormData(document.querySelector(".consent-card form")).getAll("metrics")'),values)
    }
    const initial=await js(q+'.checked')
    await js('window.probeSwitch='+q+';window.probeSwitch.click()')
    await check(q+'.checked!=='+initial)
    await js('document.querySelector("[data-consent] button").click();window.dispatchEvent(new Event("focus"))')
    await delay(1300)
    await check('window.probeSwitch==='+q+'&&window.probeSwitch.checked!=='+initial+'&&!!document.querySelector(".preference-footer .text-action")')
    await js('document.querySelector(".preference-footer .text-action").click()')
    await check(q+'.checked==='+initial)
    await js('document.querySelector(".portfolio-options summary").click()')
    await check('document.querySelector(".portfolio-options").open&&!!document.querySelector(".portfolio-options [name=headline]")')
    await js('document.querySelector(".portfolio-options summary").click()')
    await check('window.probeSwitch==='+q+'&&document.querySelectorAll(".consent-card [role=switch]").length===4')
   }
   for(const w of [1440,320,375]){
    await width(w)
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:w===375?'dark':'light'},{name:'prefers-reduced-motion',value:'reduce'}]})
    if(page==='Campaign reporting'&&args.includes('--visual'))await js('document.querySelector(".vi-delivery").scrollIntoView({block:"center",behavior:"instant"})')
    else await js('window.scrollTo(0,0)')
    await delay(210)
    if(args.includes('--visual')){
     console.log(w,await js('[document.documentElement.scrollWidth,...[...document.querySelectorAll("main *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,10).map(e=>[e.tagName,String(e.className).slice(0,32),Math.round(e.getBoundingClientRect().right)])]'))
    }
    if(!args.includes('--inspect'))await check('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1')
    if(w!==320){
     const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
     await writeFile(dir+'/'+i+'-'+page.replace(/ /g,'-')+'-'+w+'.png',Buffer.from(data,'base64'))
    }
   }
   if(page==='Sharing'&&args.includes('--visual')){
    await js('document.querySelector(".vi-preview").click()')
    await check('document.querySelector(".portfolio-options").open&&document.querySelector(".portfolio-options .selected").innerText.includes("Preview connected")')
    await check('!document.querySelector(".portfolio-options .vi-visuals,.portfolio-options .vi-spark")')
   }
   console.log(mode,i,page)
  }
 },side,'F02-product-design')}catch(e){
  const diagnostic=(e.actual||[]).toString()
  if(Array.isArray(e.actual))for(const item of e.actual){
   const msg=String(item)
   console.log('React diagnostic',msg.includes('same key')?'duplicate':msg.includes('unique "key"')?'key missing':msg.includes('hydrat')?'hydration':'other',
    msg.match(/at [A-Z][A-Za-z]{2,30}\b/g)?.slice(0,6),msg.match(/(?:\w|-)+\.tsx:\d+/g)?.slice(0,4),msg.match(/render method of \x60([A-Za-z]+)\x60/)?.[1])
  }
  console.log('Failed',i,current,e.name,'duplicate-key',/same key|unique "key"/i.test(diagnostic),'hydration',/hydrat/i.test(diagnostic),'other errors',Array.isArray(e.actual)?e.actual.length:0,e.stack?.match(/f03-simplify.mjs:\d+/g))
  process.exitCode=1
 }
}