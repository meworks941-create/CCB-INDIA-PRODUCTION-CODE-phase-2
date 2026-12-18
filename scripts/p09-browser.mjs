import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {workspaceHref} from '../lib/foundation/workspace-navigation.ts'
const base=process.env.CCB_BRAND_DASHBOARD_URL??'http://127.0.0.1:3279'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/)
process.env.CCB_BRAND_DASHBOARD_URL=base
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const {writeFile}=await import('node:fs/promises')
const results=[]
const financeRegression=process.argv.includes('--p12-regression')
const evidenceDir=process.argv.includes('--p15-regression')?'P15-notifications-workers':financeRegression?'P14-marketplace-finance':'P09-instagram-sync'
const draftCheck=financeRegression?null:process.env.CCB_P09_DRAFT_CHECK
if(draftCheck)assert.match(draftCheck,/^P09-private-[0-9a-f-]{36}$/)
for(const index of [0,4,7,1,2,3,5,6,8,9]){
 if(process.env.CCB_TEST_INDEX&&index!==Number(process.env.CCB_TEST_INDEX))continue
 const verified=[]
 console.log('Checking workspace',index)
 const side=inventory[index].kind
 await verifyBrandBrowser(evidenceDir,async({send,wait,js,check,click,width,capture,noOverflow})=>{
  await send('Page.enable');await send('Network.enable');await send('Runtime.enable');await width(1440)
  const go=path=>send('Page.navigate',{url:base+path})
  const field=async(selector,value)=>js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`)
  await go(side==='creator'?'/login':'/'+side+'-access')
  await wait('!!document.querySelector("[name=email]")')
  const account=manifest.accounts[index]
  await field('[name=email]',account.email);await field('[name=password]',account.password);await js('document.querySelector("form").requestSubmit()')

  await wait('!!document.querySelector(".app-shell")')
  const has=text=>'document.body?.innerText.includes('+JSON.stringify(text)+')'
  async function view(page,text,label){
    const start=performance.now()
    await go(workspaceHref(inventory[index].id,page))
    if(page==='Overview')await check('location.search.includes("page=Overview") && '+has(text))
    else await check('document.querySelector("[data-workspace-page='+JSON.stringify(JSON.stringify(page)).slice(1,-1)+']") && '+has(text))
    const elapsed=performance.now()-start
    if(label){
     for(const size of [1440,375]){await width(size);await noOverflow();await capture(side+'-'+label+'-'+size+'.png')}
     await width(1440)
    }
    verified.push({page,elapsed,documentBytes:await js('performance.getEntriesByType("navigation")[0].transferSize'),ttfb:await js('performance.getEntriesByType("navigation")[0].responseStart')})
  }
  if(side==='creator'){
    const config='Instagram configuration required.'
    if(draftCheck){
     await view('Drafts','Save draft')
     await check(has('Content library'))
     if(index===0&&process.env.CCB_P09_WRITE==='1'){
      await field('input[name=title]',draftCheck)
      await field('textarea[name=caption]','Private controlled check')
      await click('button','Save draft')
      await check(has('Saved to your workspace.'))
      await send('Page.reload',{ignoreCache:true})
     }
     if(index===0)await check(has(draftCheck))
     else await check('!'+has(draftCheck))
     return
    }
    await view('Overview',config,index===0?'overview':null)
    await check('[...document.querySelectorAll("button")].some(b=>b.getClientRects().length&&!b.disabled&&b.textContent==="Connect Instagram")')
    if(index===0){
     await width(375)
     await check('[...document.querySelectorAll("button")].some(b=>b.getClientRects().length&&!b.disabled&&b.textContent==="Connect Instagram")')
    }
    await click('button','Connect Instagram')
    await check(has('Set the assigned Instagram account ID and access token')+' && '+has('.env.local'))
    await check('!document.body.innerText.includes("INSTAGRAM_TEST_") && !document.body.innerText.includes("ACCESS_TOKEN")')
    await width(1440)
    await view('Growth Analytics',config,index===0?'growth':null)
    await check(has('Connect Instagram'))
    await check('!'+has('Fictional')+' && !'+has('Switch scenario'))
    if(index===0){
     for(const page of ['Weekly plan','Growth & experiments','Content Calendar','Settings','Growth Forecast','Audience Intelligence','Audience Quality','Engagement Analytics','Content Analytics','Posting Intelligence','Areas to Improve','Potential Market Finder','Experiment lab','Goal planner','Drafts','Reports','Notifications','Content Studio']){
      await view(page,config)
      if(page==='Drafts'){
       await check(has('Save draft'))
       for(const size of [1440,375]){await width(size);await noOverflow();await capture('creator-drafts-'+size+'.png')}
       await width(1440)
      }
     }
     await go(workspaceHref(inventory[index].id,'Published Content'))
     await check(has('Creator business pulse')+' && !document.querySelector("[data-workspace-page=\\"Published Content\\"]")')
    }
  }else{
    const primary=[4,7].includes(index)
    await view('Overview','Instagram sharing paused for provider review',primary?'overview':null)
    await view('Recommended Creators','Campaign matching brief')
    await check('!!document.querySelector("tbody button") && '+has('Unavailable'))
    await js('document.querySelector("tbody button").click()')
    await check('!!document.querySelector("[role=dialog]")')
    await click('[role=dialog] button','Close')
    if(primary){
     for(const size of [1440,375]){await width(size);await noOverflow();await capture(side+'-matching-'+size+'.png')}
     await width(1440)
    }
    await view('Creator Comparison','Add to comparison')
    const picker='[...document.querySelectorAll("select")].find(x=>x.options[0].text==="Choose creator")'
    await check(picker+'?.options.length>=3')
    for(let i=1;i<=2;i++){
     await js('(()=>{const x='+picker+';x.selectedIndex=1;x.dispatchEvent(new Event("change",{bubbles:true}))})()')
     await click('button','Add to comparison')
     await check('document.querySelectorAll(".b04-selection li").length==='+i)
    }
    await check('!'+has('Fictional profile'))
    if(primary){
     for(const size of [1440,375]){await width(size);await noOverflow();await capture(side+'-compare-'+size+'.png')}
     await width(1440)
     await view('Creator Evaluation','Choose a discoverable creator')
     await check('document.querySelector("select[aria-label=\\"Creator to evaluate\\"]")?.options.length>1')
     await js('(()=>{const x=document.querySelector("select[aria-label=\\"Creator to evaluate\\"]");x.selectedIndex=1;x.dispatchEvent(new Event("change",{bubbles:true}))})()')
     await check(has('Evaluation highlights')+' && !'+has('Open fictional worked example'))
     for(const size of [1440,375]){await width(size);await noOverflow();await capture(side+'-evaluation-'+size+'.png')}
     await width(1440)
     await view('Discover Creators','Minimum shared followers')
     await check(has('Followers · Unavailable'))
     await field('input[type=number]','1')
     await check(has('No shared counts meet this minimum'))
     await click('button','Clear filters')
     await check(has('Followers · Unavailable')+' && !'+has('Clear filters'))
     await view('Budget optimizer','Plan a creator allocation')
     await check(has('creators in scope'))
    }
  }
  await check('fetch("/instagram/callback?state=wrong&code=wrong").then(r=>r.status===400&&r.headers.get("cache-control")==="no-store")')
 },{commandTimeoutMs:30000})
 results.push({index,verified})
}
if(results.length===10)await writeFile('docs/ccb-engineering/'+evidenceDir+'/hosted-browser.json',JSON.stringify(results,null,2)+'\n')

