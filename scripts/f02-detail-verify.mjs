import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {internal} from './p09-internal.mjs'
import {prepare} from '../lib/instagram/prepare.ts'
import {prepareForecast} from '../lib/growth-forecasting/engine.ts'
import {analyzeGrowth} from '../lib/growth/engine.ts'
import {prepareContent,analyzeContent} from '../lib/content-intelligence/engine.ts'
import {periodLabels} from '../lib/instagram/period-display.ts'
import {buildDays,trendNames} from '../lib/instagram/overview.ts'
import {dashboardInsights,reportAsOf} from '../lib/instagram/recommendations.ts'
import {compareFacts,detailAsOf,onlineGrid} from '../lib/instagram/signals.ts'
import {mediaIndex} from '../lib/instagram/measurements.ts'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
const folder='.tmp/ig-restoration/f03/coverage/screens'
await mkdir(folder,{recursive:true})
const today=new Date(Date.now()+19800000).toISOString().slice(0,10)
const fmt=n=>n.toLocaleString('en-IN',{maximumFractionDigits:2})
async function checkCreator(i){
 const db=await internal()
 let d
 try{
  await db.query('begin read only')
  await db.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[i].id])
  d=(await db.query('select ccb_private.p10_read($1) data',[inventory[i].id])).rows[0].data
  assert.equal(d.route,'unified-login')
 }finally{await db.end()}
 const start=performance.now()
 const input=prepare(d),f=prepareForecast(input.forecast.records,input.forecast.context,today)
 const growth=analyzeGrowth(input.forecast.records,input.forecast.context,input.forecast.records.at(-1)?.end,30)
 const forecasts=f.available.map(h=>f.forHorizon(h))
 const content=analyzeContent(prepareContent(input.content,today),{period:60,basis:'lifetime'})
 const dashboard=dashboardInsights(input,today)
 const grid=onlineGrid(d.facts)
 const comparisons=compareFacts(d.facts,30,dashboard.asOf)
 const owned=new Set(d.media.map(m=>m.external))
 const posts=mediaIndex(d.facts,owned),shared=[...posts.values()].filter(x=>x.shared)
 console.log('Creator',i+1,{calculationMs:Math.round(performance.now()-start),records:d.facts.length,days:f.points.length,age:f.age,
  horizons:f.available,forecastPositive:forecasts.every(r=>r&&r.count>=0),growth:growth.status,activityDays:grid.days.length,
  attention:content.attention.coverage,owned:owned.size,shared:shared.length,comparisons:dashboard.comparisons.length,
  account:comparisons.length,period:d.import.state,keys:[...new Set(d.facts.map(x=>x.key))].sort().join(' ')})
 assert.deepEqual(f.available,[7,14,30])
 assert.ok(growth.data?.current.net!=null)
 assert.equal(d.facts.some(x=>x.group==='shared'&&owned.has(x.ref)),false)
 assert.equal(grid.peak!=null,true)
 assert.equal(content.attention.coverage.avgWatchTime,d.facts.filter(x=>x.key==='ig_reels_avg_watch_time').length)
 if(!process.argv.includes('--browser'))return
 await session(manifest.accounts[i],async({check,go,js,field,width,noOverflow,has,send})=>{
  await check('!!document.querySelector(".app-shell")')
  const selector='select[aria-label="Explore Instagram data"]'
  const pages=['Overview','Growth Analytics','Growth Forecast','Content Analytics','Engagement Analytics','Audience Intelligence','Audience Quality','Posting Intelligence','Content Studio','Weekly plan','Potential Market Finder','Areas to Improve','Growth & experiments']
  const target=process.argv.find(k=>k.startsWith('--start='))?.slice(8)
  for(const page of pages.slice(Math.max(0,pages.indexOf(target)))){
   console.log('checking',i+1,page)
   await go(workspaceHref(inventory[i].id,page))
   await check(page==='Overview'?'!!document.querySelector(".ig-trend .recharts-wrapper")':'document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page)+'&&!!document.querySelector(".ig-compact,.ig-signals")')
   if(page==='Overview'){
    const expected=Object.fromEntries(Object.entries(dashboard.metrics).map(([k,m])=>[k,m.value==null?'\u2014':fmt(m.value)+(k==='Engagement rate'?'%':'')]))
    const actual=await js('Object.fromEntries([...document.querySelectorAll(".ig-kpis article")].map(c=>[c.querySelector(".kpi-label").textContent,c.querySelector(".kpi-value").textContent]))')
    assert.deepEqual(actual,expected)
    console.log('Rendered',i+1,actual)
    const range=periodLabels(dashboard.asOf,30)
    assert.ok((await js('document.querySelector(".metric-context").innerText')).includes(range.current))
    await js('document.querySelector(".ig-comparison summary").click()')
    const cells=await js('[...document.querySelectorAll(".ig-comparison tbody tr")].map(r=>[...r.cells].map(c=>c.textContent))')
    assert.equal(cells.length,dashboard.comparisons.length)
    for(const row of dashboard.comparisons){
     const unit=row.unit==='percentage points'?'%':''
     assert.deepEqual(cells.find(x=>x[0]===row.label)?.slice(1,3),[fmt(row.previous)+unit,fmt(row.current)+unit])
    }
    await js('document.querySelector(".ig-comparison summary").click()')
    for(const size of [1440,375]){
     await width(size);await delay(320);await noOverflow()
     if(!process.argv.includes('--checks-only')){
      const {data}=await send('Page.captureScreenshot',{format:'png'})
      await writeFile(folder+'/'+i+'-overview-'+size+'.png',Buffer.from(data,'base64'))
     }
    }
    await width(1440)
    for(const metric of Object.keys(trendNames)){
     await field('select[aria-label="Trend metric"]',metric)
     for(const days of [7,14,30,60]){
      await field('select[aria-label="Trend date range"]',String(days))
      const end=metric.startsWith('follower')||metric==='provider_reach'?today:reportAsOf(input,today,Math.min(days,30))
      const {coverage,previous}=buildDays(d.balances,metric,days,end)
      await check('document.querySelector(".ig-sub").innerText.includes("'+coverage+'/'+days+' days measured")')
      if(previous&&days<=30)await check('document.querySelector(".ig-sub").innerText.includes("'+previous+' measured")')
     }
    }
    await field('select[aria-label="Trend metric"]','views')
    await field('select[aria-label="Trend date range"]','30')
    await js('document.querySelector(".ig-sub input").click()')
    await check('document.querySelector(".ig-sub input").checked&&document.querySelectorAll(".ig-trend .recharts-area").length>=2')
   }
   if(page==='Growth Forecast'){
    await check('!!document.getElementById("forecast-chart")')
    for(const h of f.available){
     await field('#forecast-horizon',String(h))
     await check('document.getElementById("forecast-horizon").value==="'+h+'"')
     await check('document.querySelectorAll(".ix-metrics[aria-label=\\"Forecast summary\\"] strong")[1]?.textContent==='+JSON.stringify(fmt(Math.round(f.forHorizon(h).count))))
    }
    for(const size of [1440,375]){
     await width(size);await delay(320);await noOverflow()
     if(process.argv.includes('--checks-only'))continue
     const {data}=await send('Page.captureScreenshot',{format:'png'})
     await writeFile(folder+'/'+i+'-forecast-'+size+'.png',Buffer.from(data,'base64'))
    }
    await width(1440)
   }else{
    await check('!!document.querySelector(".ig-signals")')
    const choices=await js('[...document.querySelector(".ig-signals select").options].map(o=>o.value)')
    const seen=new Set()
    for(const size of [1440,375]){
     await width(size);await delay(320)
     for(const view of choices){
      await field(selector,view)
      await delay(105)
      await check('document.querySelector(".ig-signals select").value==='+JSON.stringify(view))
      if(size===1440&&['discovery','actions','formats','people','visits','follows'].includes(view)){
       for(const days of [7,14,30]){
        await field('select[aria-label="Comparison window"]',String(days))
        const end=detailAsOf(d.facts,days,today)
        await check('document.querySelector(".ig-signals").innerText.includes('+JSON.stringify(periodLabels(end,days).current)+')||document.querySelector(".ig-signals").innerText.includes("No breakdown")')
        if(view==='discovery'||view==='actions'||view==='people'){
         const rows=compareFacts(d.facts,days,end).filter(x=>view==='discovery'?x.key==='views'&&x.dimension==='follow_type':!x.dimension&&(view==='people'?['accounts_engaged','viewers']:['likes','shares','comments','replies','reposts','saves']).includes(x.key))
         const values=await js('[...document.querySelectorAll(".ig-signals .period-plot li")].map(li=>[...li.querySelectorAll(".period-pair span:last-child")].map(e=>e.textContent))')
         assert.deepEqual(values,rows.map(r=>[fmt(r.value),...(rows.some(x=>x.prior!=null)?[r.prior==null?'Unavailable':fmt(r.prior)]:[])]))
        }
       }
      }
      if(view==='people')await check('document.querySelector(".ig-signals").innerText.includes('+JSON.stringify(fmt(comparisons.find(x=>x.key==='accounts_engaged').value))+')')
      if(view==='hours')await check('document.querySelectorAll(".ig-heat > div").length===24')
      if(view==='shared'&&shared.length)await check('document.querySelector(".ig-signals").innerText.includes("of '+shared.length+' posts")')
      if((view==='owned'||view==='shared')&&page==='Content Analytics'&&size===1440){
       const control='select[aria-label="Post measurement"]'
       const metrics=await js('[...(document.querySelector('+JSON.stringify(control)+')?.options??[])].map(x=>x.value)')
       for(const metric of metrics){
        await field(control,metric)
        const values=[...posts.values()].filter(x=>x.shared===(view==='shared')&&x.values[metric]!=null).map(x=>x.values[metric]).sort((a,b)=>metric==='reels_skip_rate'?a-b:b-a)
        await delay(90)
        const text=await js('[...document.querySelectorAll(".ig-signals details strong")].map(x=>x.textContent)')
        const seconds=metric.startsWith('ig_reels_')
        assert.deepEqual(text,values.map(v=>fmt(seconds?v/1000:v)+(seconds?' s':metric==='reels_skip_rate'?'%':'')))
       }
       console.log(view,'metrics checked',metrics.length)
      }
      if(view==='owned'&&page==='Content Analytics'&&!i){
       await field('select[aria-label="Post measurement"]','reels_skip_rate')
       const lowest=Math.min(...d.facts.filter(x=>x.key==='reels_skip_rate').map(x=>x.value))
       await check('document.querySelector(".ig-signals").innerText.includes('+JSON.stringify(fmt(lowest)+'%')+')')
      }
      if(view==='owned'&&page==='Growth & experiments'){
       const picker='select[aria-label="Filter outcomes"]'
       const format=await js('document.querySelector('+JSON.stringify(picker)+').options[1].value')
       await field(picker,format)
       await check('document.querySelector('+JSON.stringify(picker)+').value==='+JSON.stringify(format))
       await js('document.querySelector(".ig-signals details").open=true')
       await check('!!document.querySelector(".ig-signals details[open] strong")')
      }
      if(view==='discovery'){
       await field('select[aria-label="Comparison window"]','14')
       await js('document.querySelector(".ig-signals details")?.setAttribute("open","")')
      }
      await noOverflow()
      if(!process.argv.includes('--checks-only')&&(view===choices[0]||view==='shared')){
       await js('document.querySelector(".ig-signals").scrollIntoView({block:"center",behavior:"instant"})')
       const {data}=await send('Page.captureScreenshot',{format:'png'})
       await writeFile(folder+'/'+i+'-'+page.replaceAll(' ','-')+'-'+view+'-'+size+'.png',Buffer.from(data,'base64'))
      }
      seen.add(view)
     }
    }
    await width(1440)
   }
   console.log('verified',i+1,page)
  }
 })
}
for(const i of [0,1]){
 if(process.argv.includes('--first')&&i||process.argv.includes('--second')&&!i)continue
 try{await checkCreator(i)}catch(e){console.error('Check failed',i+1,e.code,e.name,e.stack?.split('\n').filter(l=>l.includes('f02-detail-verify.mjs:')).map(l=>l.match(/mjs:\d+/)?.[0]));process.exitCode=1}
}
