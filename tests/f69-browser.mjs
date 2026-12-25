import {verifyBrandBrowser} from '../scripts/brand-browser-harness.mjs'
import {createRequire} from 'node:module'
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {pathToFileURL} from 'node:url'
import ts from 'typescript'
import {jointInsights} from '../lib/foundation/internal-insights.ts'
import {mkdirSync} from 'node:fs'
// Offline component harness. Only synthetic SQL envelopes are passed to the real parser.
mkdirSync('.tmp',{recursive:true})
const require=createRequire(import.meta.url)
const get=p=>readFileSync(p,'utf8')
const mods={}
for(const [key,file] of Object.entries({'react':'react','react/jsx-runtime':'react-jsx-runtime','react-dom':'react-dom','react-dom/client':'react-dom-client','scheduler':'scheduler'})){
 const root=key==='scheduler'?createRequire(require.resolve('react-dom/client')).resolve(key):require.resolve(key)
 mods[key]=get(resolve(dirname(root),'cjs',file+'.production.js'))
}
mods['lucide-react']=get(require.resolve('lucide-react'))
mods['./safe-portfolio']='exports.SafePortfolio=()=>null'
for(const key of ['creator-profile','consent-preview','creator-discovery','use-social-refresh','insight-dialog','sharing-preferences']){
 mods['./'+key]=compile('components/ccb/'+key+'.tsx'.replace(key==='use-social-refresh'?/x$/:/^$/,''))
}
function compile(path){return ts.transpileModule(get(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText}
for(const key of ['portfolio-disclosure','portfolio-sharing-controls','foundation/social-model','foundation/display-date'])mods['@/lib/'+key]=compile('lib/'+key+'.ts')
mods['./growth/contracts.ts']=''
mods['@/lib/release-scope']=compile('lib/release-scope.ts')
mods['@/lib/profile-image']=compile('lib/profile-image.ts')
mods['./profile-media']=compile('components/ccb/profile-media.tsx')
mods['./audience-columns']=compile('components/ccb/audience-columns.tsx')
mods['./audience-columns.css']=''
mods['@/lib/instagram/profile-weeks']=compile('lib/instagram/profile-weeks.ts')
mods['./visual-insights.css']=''
mods['@/lib/foundation/social-input']='exports.relationshipLabels={request:"Connect",remove:"Remove",block:"Block"}'
mods['@/lib/foundation/workspace-navigation']='exports.workspaceHref=()=>"#"'
mods['./authenticated-shortlists']='exports.SaveCreator=()=>null'
mods['./authenticated-invitation']='exports.InviteToCampaign=()=>null'
mods['./authenticated-safety']='exports.SafetyReportButton=()=>null'
mods['./authenticated-messaging']=compile('components/ccb/authenticated-messaging.tsx')
mods['./chat.css']=''
mods['./messaging-profile']='exports.MessagingProfile=()=>null'
mods['@/lib/messaging/inbox']=compile('lib/messaging/inbox.ts')
mods['@/lib/messaging/content']=''
mods['@/app/social/actions']='exports.getInbox=()=>new Promise(resolve=>window.finishInbox=resolve)'
mods['@/components/ui/button']='exports.Button="button"'
mods['next/navigation']='exports.useSearchParams=()=>new URLSearchParams(location.search)'
mods['./internal-sharing']=compile('components/ccb/internal-sharing.ts')
mods['@/app/social/analytics-preferences']='exports.analyticsSettings=async()=>window.readPreferences?.()??{ok:false};exports.saveAnalytics=async form=>window.savePreferences(form)'
function fixture(role,surface,mode,second=false){
 const now=Date.parse('2026-12-20T10:00:00Z'),offset=n=>new Date(now-n*86400000).toISOString()
 const day=n=>offset(n).slice(0,10)
 const collectedAt=offset(0),card=surface==='card'
 const data={}
 if(mode!=='audience'){
  const rows=[]
  function add(period,days,end,reach,actions,views){
   for(const [id,unit,value] of [['reach','accounts',reach],['views','views',views],['interactions','actions',actions],['engagementPerReach','%',100*actions/reach]]){
    rows.push({id,unit,value,period,days,scope:'unknown',start:day(end+days),endExclusive:day(end),collectedAt,zone:'Asia/Kolkata'})
   }
  }
  add('current',30,0,second?600:400,second?180:500,second?1420:1830)
  if(!card){
   add('previous',30,30,360,450,1600)
   add('current',7,0,125,115,390)
   add('previous',7,7,115,110,386)
   for(let d=0;d<30;d++)if(d!==11)add('day',1,d,17+d%5,14+d%7,40+d%13)
  }
  data.performance=rows
  data.formats=[{format:'reel',unit:'views',scope:'unknown',count:3,median:second?116:200,basisHours:168,publicationDays:30,zone:'Asia/Kolkata',latestCollection:collectedAt}]
 }
 if(mode!=='performance'){
  data.audience=[['audienceAges','25–34','35–44'],['audienceCities','City A','City B'],['audienceCountries','Country A','Country B']].map(([id,a,b])=>({
   id,unit:'fraction',timeframe:'last_30_days',collectedAt,cells:[{label:a,share:.6},{label:b,share:.4}].slice(0,card?1:2)
  }))
 }
 const projected=jointInsights({version:'b'.repeat(64),validUntil:new Date(now+29000).toISOString(),data},surface,now)
 const connected=second?role==='brand':role==='agent'
 return {participant_id:'10000000-0000-4000-a000-00000000000'+(second?4:3),name:second?'Creator 04':'Creator 03',
  category:second?'Travel':'Music',location:second?'City B':'City A',description:null,revision:'1',state:connected?'accepted':'none',
  sender:null,relationship_id:connected?'fixture':null,kind:'creator',own_block:false,can_message:connected,username:null,
  photo:null,verified:false,languages:['English'],metrics:[],...projected}
}
const sets={}
for(const role of ['brand','agent'])for(const mode of ['all','performance','audience']){
 sets[role+'-'+mode]={card:fixture(role,'card',mode),profile:fixture(role,'profile',mode),
 secondCard:fixture(role,'card',mode,true),secondProfile:fixture(role,'profile',mode,true)}
}
const css=readdirSync('.next/static/chunks').filter(f=>f.endsWith('.css')).map(f=>'<link rel="stylesheet" href="../.next/static/chunks/'+f+'">').join('')
writeFileSync('.tmp/f69-browser.html','<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">'+css+'<div class="app-shell" style="display:block"><section class="page-wrap studio-page" style="margin:0"><p style="font-size:14px;font-weight:650;color:var(--muted-foreground);margin:8px 0" id="role"></p><h1 id="page" style="font-size:30px; font-weight:700; margin:6px 0 14px">Discover Creators</h1><div id="root" class="creator-directory"></div></section></div><script src="./f69-browser.js"></script>')
writeFileSync('.tmp/f69-browser.js',`const process={env:{NODE_ENV:'production'}},mods={},done={}
function require(k){if(done[k])return done[k];const exports=done[k]={};mods[k](exports,require);return exports}
`+Object.entries(mods).map(([k,v])=>'mods['+JSON.stringify(k)+']=function(exports,require){'+v+'\n}\n').join('')+`
const sets=${JSON.stringify(sets)},React=require('react'),root=require('react-dom/client').createRoot(document.getElementById('root'))
const el=React.createElement
window.EventSource=class extends EventTarget{close(){}}
let role='brand',state='all',reset=0,reads=0
const realTimer=window.setTimeout.bind(window)
window.setTimeout=(fn,ms,...args)=>realTimer(fn,window.shorten===ms?80:ms,...args)
window.fetch=async(path,{body})=>{
 if(window.deny){window.deny=false;return {ok:false,status:403}}
 if(path!=='/social/creators')throw Error()
 if(window.failNext){window.failNext=false;throw Error('synthetic offline')}
 if(window.unavailable){window.unavailable--;return {ok:false,status:503}}
 ++reads
 const unit=sets[role+'-'+(window.emptyAudience?'performance':state==='off'?'all':state)]
 const input=JSON.parse(body)
 const strip=r=>({...r,username:null,reported:window.reported,insights:state==='off'?undefined:{...r.insights,followers:undefined,growth:undefined},validUntil:Date.now()+(window.life||29000)+(window.clockOffset||0),validForMs:window.life||29000})
 const second=unit.secondProfile
 if(window.hold){window.hold=false;await new Promise(done=>window.resume=done)}
 return {ok:true,json:async()=>input.preview?{sharing:true,audienceNotice:window.emptyAudience&&state!=='off'?{validForMs:window.noticeLife||29000,canExplore:true,performanceStatus:'Sharing on'}:undefined,row:strip(unit[input.surface]),publication:null}:input.target?
 {state:'profile',row:strip(input.target===unit.profile.participant_id?unit.profile:second),publication:null}:
 {state:'ready',rows:[strip(unit.card),strip(unit.secondCard)],total:2,locations:[],categories:[],more:false}}
}
const native=history.pushState.bind(history)
let isPreview=false
const render=()=>isPreview?root.render(el(require('./creator-discovery').BrandPreview,{workspace:'creator',binding:'test',key:reset})):root.render(el(require('./creator-discovery').CreatorDiscovery,{key:reset,workspace:role,binding:'test'}))
for(const method of ['pushState','replaceState'])history[method]=(...args)=>{native(...args);render()}
window.display=(who,selection='all')=>{
 isPreview=false;role=who;state=selection;reset++;native(null,'',location.pathname)
 document.querySelector('#role').textContent='ISOLATED TEST DATA   /   '+(who==='agent'?'AGENCY':who.toUpperCase())+' WORKSPACE'
 render()
}
window.revoke=()=>{state='off';window.dispatchEvent(new CustomEvent('ccb:permissions-changed',{detail:role}))}
window.restore=()=>{state='all';window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))}
window.preview=()=>{
 isPreview=true;role='brand';state='all';reset++
 document.querySelector('#role').textContent='ISOLATED TEST DATA   /   CREATOR WORKSPACE'
 document.querySelector('#page').textContent='View as Brand'
 root.render(el(require('./creator-discovery').BrandPreview,{workspace:'creator',binding:'test',key:reset}))
}
window.sharing=()=>{
 document.querySelector('#role').textContent='ISOLATED TEST DATA   /   CREATOR WORKSPACE'
 document.querySelector('#page').textContent='Manage Analytics'
 let revision=1,selected={performance:true,audience:false},authorized={performance:false,audience:false}
 window.writes=[]
 window.otherSave=()=>{revision++;selected={performance:true,audience:true};authorized=selected}
 window.readPreferences=()=>({ok:true,settings:{reportedNotice:window.reportedNotice,revision:String(revision),state:'isolated-'+revision,proposed:selected,authorized,effective:authorized,refreshAt:Date.now()+260000,canSave:true,status:'save_required'}})
 window.savePreferences=async form=>{
  writes.push(Object.fromEntries(form))
  if(window.delayWithdrawal){window.delayWithdrawal=false;await new Promise(done=>window.completeWithdrawal=done)}
  if(form.get('state')!=='isolated-'+revision)return {ok:false,message:'Stale revision'}
  const intent=form.get('intent')
  selected=intent==='save'?{performance:form.get('performance')==='on',audience:form.get('audience')==='on'}:intent==='all'?{performance:false,audience:false}:{...selected,[intent]:false}
  authorized=selected
  return {ok:true,revision:String(++revision)}
 }
 function draw(){root.render(el('div',{className:'studio-sharing'},el('div',{className:'vi-sharing'},el('aside',{style:{gridColumn:'1/-1',maxWidth:'680px'}},el(require('./sharing-preferences').SharingPreferences,{workspace:'creator',key:++reset})))) )}
 draw()
}
display('brand')`)
await verifyBrandBrowser('F05-69',async({send,js,check,width,noOverflow,click})=>{
 await send('Page.enable');await send('Runtime.enable');await width(1440)
 await send('Emulation.setFocusEmulationEnabled',{enabled:true})
 await send('Page.navigate',{url:pathToFileURL(resolve('.tmp/f69-browser.html')).href})
 await check('!!document.querySelector(".creator-card")')
 const shot=async name=>{
 for(const [size,dark] of [[1440,false],[1440,true],[820,true],[820,false],[375,false],[375,true]]){
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:dark?'dark':'light'}]})
  await js("document.documentElement.classList.toggle('dark',"+dark+");true")
  await width(size);await new Promise(r=>setTimeout(r,150));await noOverflow()
  const file=name+'-'+size+(dark?'-dark':'')+'.png'
  {
   await js('window.scrollTo(0,0);true')
   const height=await js('document.documentElement.scrollHeight')
   const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:size,height,scale:1}})
   writeFileSync('docs/ccb-engineering/F05-69/verification/'+file,Buffer.from(data,'base64'))
  }
 }
 await width(1440)
 }
 for(const role of ['brand','agent']){
 await js('display("'+role+'");true')
 await check('!!document.querySelector(".creator-grid")&&document.body.innerText.includes("125%")')
 await shot(role+'-card')
 await click('.creator-card button','View Full Profile')
 await check('!!document.querySelector(".creator-profile")&&document.querySelectorAll(".preview-point").length===30')
 await click('.preview-metrics button','Engagement rate')
 await check('document.querySelector(".preview-panel h3").textContent.includes("Engagement rate")')
 await js('document.querySelectorAll(".preview-point")[29].focus();true')
 await check('document.querySelector(".preview-plot output").textContent.includes("82.35%")')
 await shot(role+'-profile')
 for(const [dimension,label] of [['city','City B'],['country','Country B'],['age','35–44']]){
  await js('document.querySelector(".cp-demographics button[data-dimension='+dimension+']").click();true')
  await check('document.querySelector(".cp-demographics").innerText.includes("'+label+'")&&document.querySelectorAll(".cp-demographics .aud-column").length===1')
 }
 await click('.preview-panel button','Compare periods')
 await check('!document.querySelector(".preview-point")&&document.body.innerText.includes("Daily trend")')
 await click('.preview-panel button','Daily trend')
 await js('const pick'+role+'=document.querySelector(".preview-panel-heading select");pick'+role+'.value="7";pick'+role+'.dispatchEvent(new Event("change",{bubbles:true}));true')
 await check('document.querySelectorAll(".preview-point").length===7')
 await check('(()=>{const plot=document.querySelector(".preview-plot").getBoundingClientRect();const pts=document.querySelectorAll(".preview-point");return pts[0].getBoundingClientRect().left>=plot.left-1&&pts[6].getBoundingClientRect().right<=plot.right+1})()')
 await js('window.dispatchEvent(new Event("focus"));true')
 await check('document.querySelectorAll(".preview-point").length===7')
 await js('revoke();true')
 await check('!document.querySelector(".preview-point")&&!!document.querySelector(".creator-detail")')
 await js('restore();true')
 await check('document.querySelectorAll(".preview-point").length===30')
 await js('display("'+role+'","audience");true')
 await check('!!document.querySelector(".creator-grid")&&!document.body.innerText.includes("125%")')
 }
 await js('display("brand");true')
 await check('document.body.innerText.includes("125%")')
 await js('Object.defineProperty(document,"hidden",{configurable:true,value:true});document.dispatchEvent(new Event("visibilitychange"));true')
 await check('!document.body.innerText.includes("125%")')
 await js('delete document.hidden;document.dispatchEvent(new Event("visibilitychange"));true')
 await check('document.body.innerText.includes("125%")')
 await js('state="off";const otherTab=new BroadcastChannel("ccb-directory-change");otherTab.postMessage("invalidate");true')
 await check('!!document.querySelector(".creator-tile")&&!document.body.innerText.includes("125%")')
 await js('window.hold=true;restore();true')
 await check('!!window.resume')
 await js('revoke();true')
 await check('!!document.querySelector(".creator-tile")&&!document.body.innerText.includes("125%")')
 await js('state="all";window.resume();true')
 await new Promise(r=>setTimeout(r,250))
 await check('!document.body.innerText.includes("125%")')
 await js('window.failNext=true;restore();true')
 await check('!document.body.innerText.includes("125%")&&document.body.innerText.includes("Unable to check")')
 await js('window.unavailable=1;restore();true')
 await check('window.unavailable===0&&!document.body.innerText.includes("125%")')
 await check('document.body.innerText.includes("125%")')
 await js('window.clockOffset=-60000;window.life=1300;restore();true')
 await check('document.body.innerText.includes("125%")')
 await js('state="off";window.life=0;window.clockOffset=0;true')
 await new Promise(r=>setTimeout(r,1550))
 await check('!!document.querySelector(".creator-tile")&&!document.body.innerText.includes("125%")')
 await js('restore();true')
 await check('document.body.innerText.includes("125%")')
 // Lose a background refresh, not the mounted identity. Expired insights
 // must stay gone even if the timed-out response completes later.
 await js('window.shorten=30000;window.hold=true;window.resume=null;true')
 await new Promise(r=>setTimeout(r,800))
 await js('window.dispatchEvent(new Event("focus"));true')
 await check('!!window.resume&&!document.body.innerText.includes("125%")&&!!document.querySelector(".creator-tile")')
 await js('window.shorten=0;state="off";window.resume();true')
 await new Promise(r=>setTimeout(r,350))
 await check('!document.body.innerText.includes("125%")&&!!document.querySelector(".creator-tile")')
 await js('window.deny=true;window.dispatchEvent(new Event("focus"));true')
 await check('!document.querySelector(".creator-tile")&&document.body.innerText.includes("Unable to check")')
 await js('restore();true')
 await check('document.body.innerText.includes("125%")')
 await js('otherTab.postMessage("logout");true')
 await check('!document.body.innerText.includes("125%")')
 await js('preview();true')
 await check('!!document.querySelector(".preview-tile")&&document.body.innerText.includes("125%")')
 await click('.creator-card button','View Full Profile')
 await check('!!document.querySelector(".creator-profile")&&document.querySelectorAll(".preview-point").length===30')
 await shot('preview-profile')
 await check('new URL(location.href).searchParams.get("surface")==="profile"')
 await js('preview();true')
 await check('!!document.querySelector(".creator-detail")')
 await click('.creator-detail button','Discovery card')
 await check('!!document.querySelector(".creator-tile")&&!new URL(location.href).searchParams.has("surface")')
 // The private note cannot survive expiry, network loss or a workspace switch.
 const notice='document.body.innerText.includes("Audience sharing is on.")'
 await check('!'+notice)
 await js('window.emptyAudience=true;preview();true')
 await check(notice+'&&!!document.querySelector(".owner-preview .sharing-summary a")&&!document.querySelector(".creator-tile").innerText.includes("Audience sharing is on.")')
 await click('.creator-card button','View Full Profile')
 await check(notice+'&&!!document.querySelector(".creator-detail")&&!document.querySelector(".creator-detail").innerText.includes("Audience sharing is on.")')
 await click('.creator-detail button','Discovery card')
 await check(notice+'&&!!document.querySelector(".creator-tile")')
 await js('window.noticeLife=600;preview();true')
 await check(notice)
 await js('window.hold=true;window.resume=null;true')
 await check('!'+notice+'&&!!window.resume')
 await js('window.noticeLife=0;window.resume();true')
 await check(notice)
 await new Promise(r=>setTimeout(r,800))
 await js('window.unavailable=1;window.dispatchEvent(new Event("focus"));true')
 await check('!'+notice+'&&!!document.querySelector(".creator-tile")')
 await js('restore();true')
 await check(notice)
 await js('window.hold=true;window.resume=null;restore();true')
 await check('!!window.resume&&!'+notice)
 await js('display("agent","performance");true')
 await check('!!document.querySelector(".creator-tile")')
 await js('window.resume();window.emptyAudience=false;true')
 await check('!'+notice+'&&!document.querySelector(".owner-preview")')
 // 70A labels are independent of full distributions, and can appear alone.
 const group='document.querySelector(".reported-groups")'
 for(const who of ['creator','brand','agent']){
  for(const labels of [{age:'25-34',country:'GB'},{age:'65+'},{country:'IN'}]){
   const expected=[labels.age?.replace('-','–'),labels.country==='GB'?'United Kingdom':labels.country==='IN'?'India':undefined].filter(Boolean)
   const values='JSON.stringify(Array.from('+group+'?.querySelectorAll("dd")??[],e=>e.textContent))==='+JSON.stringify(JSON.stringify(expected))
   await js('window.reported='+JSON.stringify({...labels,validForMs:20000})+';window.emptyAudience=true;history.replaceState(null,"",location.pathname);'+
    (who==='creator'?'preview()':'display("'+who+'","performance")')+';true')
   await check('!!document.querySelector(".creator-tile")&&'+values)
   await check(group+'.innerText.includes("Instagram may omit groups.")&&!'+group+'.innerText.includes("%")')
   await check('document.body.innerText.includes("Audience highlights are shared. Full distributions are unavailable.")==='+String(who==='creator'))
   await check('!'+notice)
   await click('.creator-card button','View Full Profile')
   await check('!!document.querySelector(".creator-detail")&&'+values+'&&document.body.innerText.includes("125%")')
   await check('document.querySelectorAll(".creator-detail .cp-demographics").length===1&&document.querySelectorAll(".creator-detail .aud-column").length===4&&!document.querySelector(".creator-detail .aud-value")')
   await width(390);await noOverflow();await width(1440)
  }
 }
 await js('window.reported={age:"25-34",validForMs:700};display("brand","performance");true')
 await check('!!'+group)
 await check('!'+group+'&&document.body.innerText.includes("125%")')
 await js('window.reported={country:"IN",validForMs:20000};display("agent","off");true')
 await check('!!'+group+'&&!document.body.innerText.includes("125%")')
 await click('.creator-card button','View Full Profile')
 await check('!!document.querySelector(".creator-detail")&&!!'+group+'&&!document.body.innerText.includes("No eligible shared measurements")')
 await js('window.reported=undefined;revoke();true')
 await check('!'+group+'&&!!document.querySelector(".creator-detail")')
 await js('window.emptyAudience=false;window.reportedNotice="reported-leader-pilot-1";sharing();true')
 await check('document.querySelectorAll("[role=switch]").length===2&&document.body.innerText.includes("largest reported adult age group")')
 await js('document.querySelectorAll("[role=switch]")[1].click();true')
 await check('document.querySelectorAll("[aria-checked=true]").length===2&&writes.length===0')
 await click('.consent-card button','Save Preferences')
 await check('writes.length===1&&writes[0].notice==="reported-leader-pilot-1"&&writes[0].audience==="on"')
 await js('window.reportedNotice=undefined;sharing();true')
 await check('document.querySelectorAll("[role=switch]").length===2&&document.querySelectorAll(".consent-card button").length===3')
 const toggle=async i=>js('document.querySelectorAll("[role=switch]")['+i+'].click();true')
 await check('!!document.querySelector("[aria-checked=true]")')
 await click('.consent-card button','Save Preferences')
 await check('writes.length===1&&writes[0].intent==="save"&&writes[0].performance==="on"&&writes[0].audience==="off"')
 await js('writes.length=0;true')
 await toggle(1)
 await check('document.querySelectorAll("[aria-checked=true]").length===2&&writes.length===0')
 await shot('creator')
 await toggle(0)
 await check('writes.length===1&&writes[0].intent==="performance"&&!writes[0].audience&&document.querySelectorAll("[role=switch]")[1].ariaChecked==="true"')
 await click('.consent-card button','Save Preferences')
 await check('writes[1]?.intent==="save"&&writes[1].performance==="off"&&writes[1].audience==="on"')
 await toggle(1)
 await check('writes[2]?.intent==="audience"&&document.querySelectorAll("[aria-checked=true]").length===0')
 await toggle(0)
 await click('.consent-card button','Save Preferences')
 await check('writes[3]?.performance==="on"&&writes[3].audience==="off"&&!document.querySelector("dialog,select,input[type=checkbox]")')
 await toggle(1)
 await click('.consent-card button','Save Preferences')
 await check('writes[4]?.performance==="on"&&writes[4].audience==="on"')
 await toggle(0)
 await check('writes[5]?.intent==="performance"&&!writes[5].audience&&document.querySelectorAll("[aria-checked=true]").length===1')
 const pair=(p,a)=>check('Array.from(document.querySelectorAll("[role=switch]"),b=>b.ariaChecked).join(",")==="'+p+','+a+'"')
 const settled=()=>check('document.querySelector(".consent-card form").ariaBusy==="false"')
 await settled()
 await pair(false,true)
 // A slow withdrawal must not lock or overwrite a new draft on the other switch.
 await js('window.delayWithdrawal=true;true')
 await toggle(1)
 await check('writes[6]?.intent==="audience"&&!document.querySelectorAll("[role=switch]")[0].disabled')
 await toggle(0)
 await pair(true,false)
 await js('window.completeWithdrawal();true')
 await settled()
 await pair(true,false)
 await check('writes.length===7&&!readPreferences().settings.authorized.performance')
 await toggle(1)
 await click('.consent-card button','Save Preferences')
 await check('writes[7]?.performance==="on"&&writes[7].audience==="on"')
 await settled()
 await toggle(1)
 await settled()
 await pair(true,false)
 await check('writes[8]?.intent==="audience"&&readPreferences().settings.authorized.performance')
 await toggle(1)
 await click('.consent-card button','Save Preferences')
 await check('writes[9]?.audience==="on"')
 await settled()
 // Two quick opt-outs must use separate, consecutive verified revisions.
 await js('window.delayWithdrawal=true;true')
 await toggle(0)
 await check('writes[10]?.intent==="performance"&&!document.querySelectorAll("[role=switch]")[1].disabled')
 await toggle(1)
 await pair(false,false)
 await js('window.completeWithdrawal();true')
 await settled()
 await check('writes[11]?.intent==="audience"&&writes[11].state!==writes[10].state&&!writes.some(w=>w.intent==="all")')
 await pair(false,false)
 await click('.consent-card button','Save Preferences')
 await check('writes.length===12')
 // Clicking twice on an unsaved addition cancels the draft locally.
 await toggle(0);await toggle(0);await pair(false,false)
 await check('writes.length===12')
 await js('sharing();true')
 await pair(true,false)
 await js('window.delayWithdrawal=true;const save=document.querySelector(".consent-card button[type=submit]");save.click();save.click();true')
 await check('writes.length===1&&writes[0].intent==="save"')
 await js('window.otherSave();window.completeWithdrawal();true')
 await settled();await pair(true,true)
 await check('writes.length===1&&document.body.innerText.includes("Stale revision")')
 // Simulate a write whose acknowledgment arrives after our local deadline.
 await js('window.shorten=25000;window.delayWithdrawal=true;window.completeWithdrawal=null;true')
 await toggle(1)
 await check('writes.length===2&&!!window.completeWithdrawal')
 await settled()
 await pair(true,true)
 await js('window.shorten=0;window.completeWithdrawal();document.dispatchEvent(new Event("visibilitychange"));true')
 await pair(true,false)
 await check('writes.length===2&&writes[1].intent==="audience"')
 for(const event of ['hidden','logout']){
  await js('sharing();true')
  await pair(true,false)
  await toggle(1);await click('.consent-card button','Save Preferences')
  await settled();await pair(true,true)
  await js('window.delayWithdrawal=true;window.completeWithdrawal=null;true')
  await toggle(1);await toggle(1);await toggle(0)
  await check('writes.length===2&&writes[1].intent==="audience"&&!!window.completeWithdrawal')
  await js(event==='hidden'?'Object.defineProperty(document,"hidden",{configurable:true,value:true});document.dispatchEvent(new Event("visibilitychange"));true':'window.dispatchEvent(new Event("ccb:directory-logout"));true')
  await js('window.completeWithdrawal();true')
  await new Promise(r=>setTimeout(r,300))
  await js('delete document.hidden;document.dispatchEvent(new Event("visibilitychange"));true')
  await new Promise(r=>setTimeout(r,450))
  await check('writes.length===2&&readPreferences().settings.authorized.performance')
  if(event==='logout')await check('document.body.innerText.includes("Sign in again")')
  else await pair(true,false)
 }
 for(const kind of ['brand','agent']){
  await js('window.finishInbox=null;root.render(el(require("./authenticated-messaging").AuthenticatedMessaging,{workspace:"'+kind+'",key:++reset}));true')
  await check('!!window.finishInbox&&document.body.innerText.includes("Loading messages")&&!document.body.innerText.includes("No conversations")')
  await js('window.finishInbox({ok:true,value:{rows:[],more:false}});true')
  await check('document.body.innerText.includes("No conversations in this view.")')
  await js('window.finishInbox=null;window.dispatchEvent(new Event("online"));true')
  await check('!!window.finishInbox')
  await js('window.finishInbox({ok:false});true')
  await check('document.body.innerText.includes("Messages unavailable")&&!document.body.innerText.includes("No conversations")')
  await click('aside button','Retry')
  await new Promise(r=>setTimeout(r,350))
  await js('window.finishInbox({ok:true,value:{rows:[{id:"fixture",participant_id:"fixture",name:"Fixture",latest_at:new Date().toISOString()}],more:false}});true')
  await check('document.body.innerText.includes("Fixture")')
  await js('window.finishInbox=null;window.dispatchEvent(new Event("online"));true')
  await check('!!window.finishInbox&&document.body.innerText.includes("Fixture")&&!document.body.innerText.includes("No conversations")')
 }
})
