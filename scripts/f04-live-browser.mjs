// Live internal browser checks. Only the isolated fourth demo Creator can create the labeled exercise draft.
import {writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {settings} from '../lib/trends/config.ts'
process.env.CCB_BRAND_DASHBOARD_URL='http://127.0.0.1:3000'
const {manifest,inventory,session,workspaceHref}=await import('./f01-session.mjs')
assert.ok(settings(process.env).read&&process.env.NEXT_PUBLIC_SUPABASE_URL===manifest.project)
const current='document.querySelectorAll(".te-row").length===5'
const dir='docs/ccb-engineering/F04-trend-intelligence/verification/'
let stage='login'
const datasets=[]
for(const i of [0,3]){
 if(process.argv.includes('--demo-only')&&i===0)continue
 if(process.argv.includes('--first-only')&&i!==0)continue
 try{
 await session(manifest.accounts[i],async({send,go,width,js,check,noOverflow,field,click})=>{
  const visit=async page=>{
   stage=page
   await go(workspaceHref(inventory[i].id,page))
   await check('new URL(location.href).searchParams.get("page")==='+JSON.stringify(page)+'&&!!document.querySelector("main h1")')
  }
  const press=async s=>{await check('!!document.querySelector('+JSON.stringify(s)+')');await js('document.querySelector('+JSON.stringify(s)+').click()');await delay(220)}
  async function shot(label,selector='.te-shell'){
   stage=label
   await check('!!document.querySelector('+JSON.stringify(selector)+')')
   const display=await js('[innerWidth,innerHeight]')
   if(selector!=='dialog[open]'){
    const height=Math.max(display[1],Math.ceil(await js('document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect().height'))+300)
    await send('Emulation.setDeviceMetricsOverride',{width:display[0],height,deviceScaleFactor:1,mobile:display[0]<768})
    await js('document.querySelector('+JSON.stringify(selector)+').scrollIntoView({block:"center",behavior:"instant"})')
   }
   else await js('document.querySelector("dialog[open]").scrollTop=0')
   await delay(470);await noOverflow()
   const clip=await js('(()=>{const r=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:Math.max(0,r.left+scrollX),y:Math.max(0,r.top+scrollY),width:r.width,height:Math.min(1150,r.height),scale:1}})()')
   const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,clip})
   await writeFile(dir+'live-'+label+'.png',Buffer.from(data,'base64'))
   await width(display[0])
  }
  await check('!!document.querySelector(".app-shell")')
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]})
  await visit('Content Studio')
  await check(current)
  const summary=await js('({personal:document.querySelector(".te-label").innerText.includes("Top picks"),matched:[...document.querySelectorAll(".te-row small")].filter(n=>!n.innerText.includes("Regional")).length,market:document.querySelector(".te-country select")?.value,links:document.querySelectorAll(".te-news a").length})')
  console.log('Creator',i+1,summary)
  assert.equal(summary.market,'IN')
  if(process.argv.includes('--changes')){
   for(const geo of ['IN','GB']){
    stage='retained '+geo
    if(geo==='GB')await field('.te-country select','GB')
    await click('.te-tab','Retained')
    await check('!!document.querySelector(".te-row")&&!!document.querySelector(".te-tab:nth-child(3)[aria-pressed=true]")&&document.querySelector(".te-country select").value==='+JSON.stringify(geo))
    const absent=await js('[...document.querySelectorAll(".te-row")].findIndex(n=>n.innerText.includes("Absent"))')
    if(absent!==-1){
     const title=await js('document.querySelectorAll(".te-row")['+absent+'].querySelector(".te-name").firstChild.textContent')
     await field('.te-search input',title)
     await check('document.querySelector(".te-row")?.innerText.includes("Absent")')
     await shot('retained-'+geo)
     await press('.te-detail>.te-more')
     await check('!!document.querySelector(".te-point")')
     await press('.te-history summary')
     await check('document.querySelectorAll(".te-history tr").length>=2')
     await shot('changes-'+geo)
     console.log('real absence and return to retained search verified',geo)
     await field('.te-search input','')
     await check('document.querySelectorAll(".te-row").length>1')
    }else console.log('no absent topics on first page',geo)
    await click('.te-tab','Current')
    await check('!!document.querySelector(".te-row")&&!document.querySelector(".te-row").innerText.includes("Absent")')
   }
   return
  }
  if(i===0){
   await shot('desktop')
   await press('.te-compare button')
   await check('!!document.querySelector(".te-comparison,.te-compare p")')
   console.log('format evidence',await js('document.querySelectorAll(".te-comparison tbody tr").length'))
   await shot('formats')
   await press('.te-compare button')
   await press('.te-detail>.te-more')
   await check('!!document.querySelector(".te-history output")')
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]})
   await width(1280);await shot('history-dark')
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]})
   await width(768);await shot('tablet')
   await width(360);await shot('mobile')
   await press('.te-row');await shot('detail','dialog[open]')
   await press('dialog .vi-control');await width(1440)
  }
  stage='current'
  await click('.te-tab','Current')
  await check('document.querySelectorAll(".te-row").length>0&&document.querySelector(".te-label").innerText.includes("topics")')
  const titles=await js('[...document.querySelectorAll(".te-row .te-name")].map(n=>n.firstChild.textContent).sort()')
  assert.equal(new Set(titles).size,titles.length)
  datasets.push(titles)
  console.log('current library',titles.length)
  if(i===0){
   if(await js('document.querySelector(".te-country select").options.length>1')){
    await field('.te-country select','GB')
    await check('document.querySelector(".te-source")?.innerText.includes("United Kingdom")&&!!document.querySelector(".te-row")')
    await shot('country')
    await field('.te-country select','IN')
    await check('document.querySelector(".te-source")?.innerText.includes("India")&&!!document.querySelector(".te-row")')
   }
   const [category,term]=await js('(()=>{const row=document.querySelector(".te-row:not([data-category=other])")||document.querySelector(".te-row");return [row.dataset.category,row.querySelector(".te-name").firstChild.textContent]})()')
   await field('.te-filter',category)
   await check('!!document.querySelector(".te-row")&&[...document.querySelectorAll(".te-row")].every(n=>n.dataset.category==='+JSON.stringify(category)+')')
   await shot('category')
   await field('.te-search input',term)
   await check('document.querySelectorAll(".te-row").length===1')
   await shot('search')
   await click('.te-tab','Retained')
   await check('document.querySelectorAll(".te-row").length===1&&!!document.querySelector(".te-tab:nth-child(3)[aria-pressed=true]")')
   await field('.te-search input','zz-unlisted-f04-verification')
   await check('!!document.querySelector(".te-done a[href*=explore]")&&!document.querySelector(".te-row")')
   await shot('empty')
   await visit('Overview');await check('document.querySelectorAll(".te-picks>div").length===5')
   await shot('overview','.te-mini')
   await field('.te-mini .te-country select','GB')
   await check('document.querySelector(".te-mini .te-source")?.innerText.includes("United Kingdom")&&document.querySelectorAll(".te-picks>div").length===5')
   await press('.te-mini button.text-action');await check(current)
   await check('document.querySelector(".te-country select").value==="GB"')
   await visit('Posting Intelligence');await check('document.querySelectorAll(".te-picks>div").length===5')
   await visit('Potential Market Finder');await check('!document.querySelector(".te-mini")')
  }else{
   stage='denied'
   await go(workspaceHref(inventory[0].id,'Content Studio'))
   await check('document.body?.innerText.includes("Workspace access unavailable")&&!document.querySelector(".te-shell")')
   console.log('other workspace denied')
   if(!process.argv.includes('--exercise'))return
   await visit('Content Studio');await check(current)
   await press('.te-save')
   const label='F04 internal exercise '+Date.now()+' '
   const title=label+(await js('document.querySelector("dialog [name=title]").value')).slice(0,68)
   await field('dialog [name=title]',title)
   await field('dialog [name=format]','image')
   await shot('studio','dialog[open]')
   await click('dialog button','Save draft')
   const target='[...document.querySelectorAll(".library-item")].find(n=>n.querySelector("h3")?.textContent.startsWith('+JSON.stringify(label)+'))'
   await check('!!('+target+')&&!document.querySelector("dialog[open]")')
   await visit('Drafts');await check('!!('+target+')')
   await js('[...'+target+'.querySelectorAll("button")].find(b=>b.innerText==="Edit").click()')
   await check('document.querySelector("dialog [name=link]")?.value.endsWith("geo=IN")')
   await field('dialog [name=title]',title+' revised')
   const day=await js('new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"}).format(new Date())')
   await field('dialog [name=day]',day)
   await check('document.querySelector("dialog [name=status]").value==="planned"')
   await click('dialog button','Save draft')
   await check('!document.querySelector("dialog[open]")&&'+target+'?.innerText.includes("revised")')
   await visit('Content Calendar');await check(target+'?.innerText.includes("'+day+'")')
   await js(target+'.setAttribute("data-test-exercise","yes")')
   await shot('calendar','[data-test-exercise]')
   await js('window.confirm=msg=>msg.startsWith("Archive this draft?")')
   await js('[...'+target+'.querySelectorAll("button")].find(b=>b.innerText==="Archive").click()')
   await check('!('+target+')')
   console.log('isolated demo draft persisted, reopened, edited, dated and archived')
  }
 },'creator','F04-trend-intelligence')
 }catch(e){console.log('stopped',i,stage,e.name,e.stack?.match(/f04-live-browser.mjs:\d+/g),e.message.includes('Unexpected external')?'outgoing':e.message.includes('JavaScript errors')?'browser errors':'');process.exitCode=1}
}
if(datasets.length===2){assert.ok(JSON.stringify(datasets[0])===JSON.stringify(datasets[1]));console.log('two independent sessions, same current library')}
