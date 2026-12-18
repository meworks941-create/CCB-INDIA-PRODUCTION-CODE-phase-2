// Loopback component exercise only. No app server, provider, credentials or database.
import {readFileSync,readdirSync} from 'node:fs'
import {createServer} from 'node:http'
import {createRequire} from 'node:module'
import {join,dirname} from 'node:path'
import ts from 'typescript'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {project,parseQuery} from '../lib/trends/query.ts'
import {personalEvidence} from '../lib/trends/evidence.ts'
const require=createRequire(import.meta.url)
const read=p=>readFileSync(p,'utf8')
const modules={}
for(const [key,pkg,file] of [['react','react','react'],['react/jsx-runtime','react','react-jsx-runtime'],['react-dom','react-dom','react-dom'],['react-dom/client','react-dom','react-dom-client'],['scheduler','scheduler','scheduler']]){
 modules[key]=read(join(dirname(require.resolve(pkg,{paths:[require.resolve('react-dom/client')]})),'cjs',file+'.production.js'))
}
modules['lucide-react']=read(require.resolve('lucide-react'))
const compile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText
for(const name of ['trend-explorer','insight-dialog','studio-draft-editor','workspace-editor'])modules['./'+name]=compile(read('components/ccb/'+name+'.tsx'))
for(const name of ['draft','topics'])modules['@/lib/trends/'+name]=compile(read('lib/trends/'+name+'.ts'))
modules['./topics.ts']=modules['@/lib/trends/topics']
modules['./insight-kit']="exports.kolkataToday=()=> '2026-12-18'"
modules['@/app/instagram/trends']="exports.trendExplorer=(_,page,q)=>fetch('/query',{method:'POST',body:JSON.stringify({page,q,scenario:window.scenario})}).then(r=>r.json())"
const workspace=read('components/ccb/instagram-workspace.tsx')
const studio=workspace.slice(workspace.indexOf('function Studio('),workspace.indexOf('function GrowthTools('))
modules.main=compile( `
import {useMemo,useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {Plus} from 'lucide-react'
import {TrendExplorer} from './trend-explorer'
import {StudioDraftEditor} from './studio-draft-editor'
import {kolkataToday} from './insight-kit'
const useInstagram=()=>null,LibraryEmpty=({title,detail})=><p>{title} · {detail}</p>
${studio}
const root=createRoot(document.querySelector('#root'))
const drafts=[]
function Fixture({page}){
 const [items,set]=useState([...drafts])
 const props={page,workspace:'isolated',navigate:p=>window.renderCase('fresh',p)}
 const save=async(cmd,fields,id,revision,operation)=>{
  if(cmd!=='draft')throw Error('Unexpected action')
  const old=drafts.findIndex(d=>d.id===id)
  if((drafts[old]?.revision??0)!==revision)return false
  drafts.splice(old<0?drafts.length:old,old<0?0:1,{...fields,id,revision:revision+1})
  window.saved={...fields,operation};set([...drafts]);return true
 }
 return page==='Overview'?<TrendExplorer {...props}/>:<Studio calendar={page==='Content Calendar'} trends={page==='Content Studio'?props:undefined} drafts={items} save={save} busy={false}/>
}
window.renderCase=(name,page='Content Studio')=>{
 window.scenario=name
 document.querySelector('h1').textContent=page
 root.render(<Fixture key={name+page} page={page}/>)
}
window.renderCase('fresh')`)
const bundle='const modules='+JSON.stringify(modules)+`,cache={}
function require(k){
 if(k.endsWith('.css'))return {}
 if(cache[k])return cache[k].exports
 const m=cache[k]={exports:{}}
 if(!modules[k])throw Error(k)
 new Function('module','exports','require','process',modules[k])(m,m.exports,require,{env:{NODE_ENV:'production'},versions:{}})
 return m.exports
}
require('main')`

const styles=readdirSync('.next/static',{recursive:true}).filter(n=>n.endsWith('.css')).map(n=>read(join('.next/static',n))).sort((a,b)=>b.length-a.length).join('\n').replace(/@font-face\s*\{[^}]*\}/g,'')
if(!styles.includes('.te-history'))throw Error('Build F04 first')
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><style>body .app-shell{display:block!important;max-width:1190px;margin:auto;padding:clamp(12px,3vw,44px);background:var(--background)}body .app-shell h1{font-size:clamp(26px,3vw,36px);font-weight:700;letter-spacing:-.05em;margin:8px 0 22px}#label{color:var(--primary);font-size:13px;font-weight:600}</style><body><main class="app-shell"><div id="label">CCB India · Creator &nbsp; / &nbsp; Isolated test data</div><h1></h1><div id="root"></div></main><script src="/bundle.js"></script></body></html>'
const now=Date.parse('2026-12-18T11:00:00Z'),ago=h=>new Date(now-3600000*h).toISOString()
const sample=['Smartphone photography','AI music tools','Android updates','Winter travel','Cricket fixtures','Startup funding','Film awards','Exam dates','Street food','Nutrition tips','Home decor','Festival calendar','University admissions','Yoga retreat','Stock market','Marketing guide','Fashion week','Tech conference','Skincare basics','Learning resources','Breaking news','Coding workshop','Football scores','Travel photography']
const evidence=personalEvidence({state:'connected',account:'fixture',generation:2,preferences:{objective:'views'},media:Array.from({length:14},(_,i)=>({id:String(i),external:'post'+i,published:ago(240+i),collected:ago(72+i),format:i<7?'reel':'image',metrics:{views:(i<7?4000:1200)+100*i},tags:[],caption:'Smartphone photography',category:'tech'}))},'tech',{content:true,engagement:true,planning:true},'IN',now)
function answer({q,page,scenario}){
 if(['denied','disabled','error'].includes(scenario))return {status:scenario}
 const query=parseQuery(q,page),geo=q.geo??'IN'
 const items=sample.map((title,i)=>({title:geo==='GB'?'UK '+title:title,id:'00000000-0000-4000-8000-'+String(i).padStart(12,'0'),entered:ago(24),published:ago(i+4),traffic:i===12?null:([10000,5000,2000,20000,10000][i]??1000)+'+',left:i===22?ago(1):null,sources:i?[]:[{url:'https://example.org/article',publisher:'Example Journal'}]}))
 const changes=[500,1000,2000,5000,1000,null,2000,10000].map((n,i)=>({event:n?i===6||i===0?'enter':'traffic':'leave',at:ago(20-i*2),traffic:n?n+'+':null}))
 const region={geo,asOf:ago(scenario==='stale'?4:0),state:scenario==='stale'?'stale':'fresh',items:q.view==='history'?changes:scenario==='empty'?[]:items}
 return {status:'ok',view:project(region,query,evidence,'fixture',true),regions:['IN','GB'],objective:true,calendar:true}
}
const server=createServer(async(req,res)=>{
 const send=(mime,data)=>{res.setHeader('Content-Type',mime+'; charset=utf-8');res.end(data)}
 if(req.url==='/')return send('text/html',html)
 if(req.url==='/bundle.js')return send('text/javascript',bundle)
 if(req.url==='/styles.css')return send('text/css',styles)
 if(req.url==='/query'&&req.method==='POST'){
  try{
   let body=''
   for await(const chunk of req){body+=chunk;if(body.length>2048)throw Error()}
   const data=JSON.parse(body)
   if(data.scenario==='slow')await new Promise(r=>setTimeout(r,800))
   return send('application/json',JSON.stringify(answer(data)))
  }catch{return send('application/json','{"status":"error"}')}
 }
 res.writeHead(404).end()
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
process.env.CCB_BRAND_DASHBOARD_URL='http://127.0.0.1:'+server.address().port
try{
 await verifyBrandBrowser('F04-trend-intelligence',async({base,send,width,js,check,click,noOverflow,capture})=>{
  const shot=async name=>{await js('new Promise(r=>setTimeout(r,330))');await noOverflow();await capture('66-'+name+'.png')}
  const run=async expression=>js('void ('+expression+')')
  const press=sel=>run('document.querySelector('+JSON.stringify(sel)+').click()')
  const change=(sel,v)=>js('(()=>{const el=document.querySelector('+JSON.stringify(sel)+');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value").set.call(el,'+JSON.stringify(v)+');el.dispatchEvent(new Event(el.nodeName==="SELECT"?"change":"input",{bubbles:true}))})()')
  const ready='document.querySelectorAll(".te-row").length===5'
  for(const m of ['Runtime','Network','Page'])await send(m+'.enable')
  await width(1440);await send('Page.navigate',{url:base+'/'})
  try{await check(ready)}catch(e){console.log(await js('document.body.innerText.slice(0,180)'));throw e}
  await check('[".te-search input",".te-country select"].every(sel=>parseFloat(getComputedStyle(document.querySelector(sel)).paddingLeft)>=36)')
  const key=async(key,code)=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code,text:type==='keyDown'&&key==='Enter'?'\r':''})}
  await run('document.querySelector(".te-help").focus()')
  await check('document.activeElement.classList.contains("te-help")')
  await key('Enter',13)
  await check('!!document.querySelector("dialog[open] .te-info")')
  await key('Escape',27)
  await check('!document.querySelector("dialog[open]")')
  await press('.te-compare button')
  await check('document.querySelector(".te-comparison")?.innerText.includes("4,300")')
  await check('document.querySelector(".te-news a").rel.includes("noreferrer")')
  await shot('desktop')
  await width(1280);await run("document.documentElement.classList.add('dark')")
  await press('.te-compare button');await press('.te-detail>.te-more')
  await check('document.querySelectorAll(".te-point").length===8')
  await press('.te-point:nth-child(6)');await check('document.querySelector(".te-history output").innerText.includes("Absent")')
  await shot('history')
  await run("document.documentElement.classList.remove('dark')")
  await click('.te-tab','Current');await check('document.querySelectorAll(".te-row").length===20')
  await click('.te-pager button','Next');await check('document.querySelectorAll(".te-row").length===3')
  await click('.te-tab','Retained');await check('document.querySelector(".te-label")?.innerText.includes("24")')
  await change('.te-search input','football');await check('document.querySelector(".te-row")?.innerText.includes("Absent")')
  await change('.te-search input','');await change('.te-filter','tech')
  await check('document.querySelector(".te-row")?.dataset.category==="tech"&&!document.querySelector(".te-row:not([data-category=tech])")')
  await change('.te-country select','GB');await check('document.querySelector(".te-row")?.innerText.includes("UK")')
  await run('renderCase("mobile")');await width(768);await check(ready+'&&!document.querySelector(".te-row").innerText.includes("UK")')
  await shot('tablet')
  await width(360);await shot('mobile')
  await press('.te-row');await check('!!document.querySelector("dialog[open] .te-plan")')
  await shot('detail')
  await press('dialog .te-plan')
  await check('document.querySelector("dialog [name=day]")?.value==="2026-12-18"&&!window.saved')
  await change('dialog [name=day]','2027-01-01')
  await click('dialog button','Save draft')
  await check('window.saved?.day==="2027-01-01"&&saved.status==="planned"&&saved.format==="reel"&&saved.link.endsWith("geo=IN")')
  await run('renderCase("empty","Content Calendar")')
  await check('!!document.querySelector("input[type=month]")&&!document.querySelector(".library-item")')
  await change('input[type=month]','2027-01')
  await check('document.querySelector(".library-item")?.innerText.includes("Smartphone")')
  await width(1280);await run('renderCase("fresh","Overview")')
  await check('document.querySelectorAll(".te-picks>div").length===5')
  await shot('overview')
  await click('.te-mini button','Explore trends');await check(ready)
  await change('.te-news select','https://example.org/article')
  await press('.te-save');await check('document.querySelector("dialog [name=status]")?.value==="idea"')
  await click('dialog button','Save draft');await check('window.saved?.status==="idea"&&!saved.day&&saved.link==="https://example.org/article"')
  await click('.library-item button','Edit')
  await check('document.querySelector("dialog [name=link]")?.value==="https://example.org/article"')
  await change('dialog [name=title]','Revised topic')
  await click('dialog button','Save draft')
  await check('document.querySelector(".library-item h3")?.innerText==="Revised topic"&&saved.link==="https://example.org/article"')
  await width(360);await noOverflow()
  await run('renderCase("fresh","Overview")')
  await check('document.querySelectorAll(".te-picks>div").length===5')
  await noOverflow()
  for(const [name,text] of [['slow','Checking search trends'],['denied','access unavailable'],['disabled','paused'],['stale','Last known searches'],['empty','No matching topics'],['error','Unable to load']]){
   await run('renderCase("'+name+'")')
   await check('document.body.innerText.includes("'+text+'")&&!document.querySelector(".te-row")')
  }
  await run("window.scenario='fresh'");await click('.te-done button','Retry');await check(ready)
  await run("window.scenario='denied'");await run("window.dispatchEvent(new CustomEvent('ccb:permissions-changed',{detail:'isolated'}))")
  await check('document.body.innerText.includes("access unavailable")&&!document.querySelector(".te-row")')
 })
}finally{server.closeAllConnections();server.close()}