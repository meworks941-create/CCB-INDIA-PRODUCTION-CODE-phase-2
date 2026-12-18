import {verifyBrandBrowser} from '../../../scripts/brand-browser-harness.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const report={views:0,layouts:0,captures:0,exceptions:[],interactions:[]}
const folder='F02-product-design'
const quick=process.argv.includes('--quick')
await verifyBrandBrowser(folder,async({send,js,check,width,capture,noOverflow})=>{
 await send('Page.enable')
 await send('Runtime.enable')
 await send('Network.enable')
 await width(1440)
 await send('Page.navigate',{url:new URL('index.html',import.meta.url).href})
 await check('!!document.querySelector("main .stats")')
 await js('document.fonts.ready.then(()=>true)')
 for(const design of [0,1,2]){
  const letter='ABC'[design]
  const shot=async (name)=>{await delay(110);await capture(letter+'-'+name+'.png');report.captures++}
  const select=async (r,k)=>{await js('design='+design+';role='+r+';navigate("'+k+'")');report.views++}
  for(const [r,k,label] of [[0,'home','creator'],[1,'home','brand'],[2,'home','agent'],[0,'analytics','analytics'],[1,'discovery','directory'],[2,'brands','brands'],[2,'work','campaign'],[0,'messages','messages'],[0,'finance','finance'],[0,'privacy','privacy']]){
   if(quick&&!['creator','brand'].includes(label))continue
   await width(1440)
   await select(r,k)
   await check('!!document.querySelector("main h1")')
   await shot(label)
   await width(390)
   await shot(label+'-mobile')
  }
  if(quick)continue
  for(const size of [320,360,375,390,430,620,640,768,801,900,1024,1200,1440,1680]){
   await width(size)
   for(const r of [0,1,2]){
    const keys=await js('role='+r+';nav()')
    for(const k of keys){
     const dims=await js('navigate("'+k+'");[document.documentElement.scrollWidth,document.documentElement.clientWidth,document.querySelectorAll("main h1").length]')
     if(dims[0]>dims[1]||dims[2]!==1)report.exceptions.push({size,design,r,k,dims})
     report.layouts++
    }
   }
  }
  await width(1440)
  await select(1,'discovery')
  await js('$("#lookup").value="Kochi";filter()')
  await check('$("#total").textContent==="1 profile"')
  await js('$("article:not([hidden]) [data-save]").click();$("#only").click()')
  await check('$("#total").textContent==="1 profile"')
  await js('$("article:not([hidden]) [data-save]").click()')
  await check('!$(".directory .empty").hidden')
  await select(0,'analytics')
  await js('$("[data-action=missing]").click()')
  await check('!$(".graph")&&!!$(".empty")')
  await js('$("[data-action=missing]").click();$("#period").value=0;$("#period").dispatchEvent(new Event("change",{bubbles:true}))')
  await check('dayCount===7&&$(".graph").innerHTML.includes("7 Dec")')
  await js('$("[data-action=data]").click()')
  await check('$("#detail").open&&$$("#detail .row").length===7')
  await js('$("#detail").close();dayCount=14')
  await select(0,'finance')
  await js('$("#status").value=1;$("#status").dispatchEvent(new Event("change",{bubbles:true}))')
  await check('$$(".transaction").length===2')
  await js('scope="All"')
  await select(0,'privacy')
  await js('$("[data-pref]").click();render()')
  await check('$("[data-pref]").checked')
  await js('$("[data-pref]").click()')
  await width(375)
  await select(0,'messages')
  await js('$("[data-thread]").click();$("#compose input").value="Local only";$("#compose").requestSubmit()')
  await check('$("#local").textContent==="Local only"')
  await js('messages["0-0"]=[];chatOpen=false;thread=0')
  await width(1440)
  await select(2,'home')
  await check('document.body.innerText.toLowerCase().includes("discover brands")')
  await js('$(".phone").click()')
  await check('!!$("iframe")&&$("iframe").clientWidth===390')
  await js('$(".phone").click()')
  report.interactions.push(letter)
  console.log(letter,'checked',report.layouts,'overflow or heading errors',report.exceptions.length)
 }
 if(!quick){
  await writeFile(new URL('preview-checks.json',import.meta.url),JSON.stringify(report,null,2)+'\n')
  console.log(JSON.stringify(report).slice(0,600))
  assert.equal(report.exceptions.length,0)
 }
},{commandTimeoutMs:30000})
