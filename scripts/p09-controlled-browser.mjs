// Isolated React consumer exercise. No user sessions, provider calls or backend writes.
import packageWebpack from 'next/dist/compiled/webpack/webpack.js'
import {resolve} from 'node:path'
import {readFile,unlink} from 'node:fs/promises'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import assert from 'node:assert/strict'
const {webpack}=packageWebpack
const entry=resolve('scripts/p09-controlled-ui.mjs')
const out=resolve('.tmp/p09-controls.js')
const compiler=webpack({mode:'production',entry,devtool:false,optimization:{minimize:false},output:{path:resolve('.tmp'),filename:'p09-controls.js'},
 resolve:{extensions:['.tsx','.ts','.js','.mjs'],alias:{'@/app/instagram/actions$':entry,'@/app/commercial/actions$':entry,'@/app/professional/actions$':entry,'@':process.cwd()}},
 module:{rules:[{test:/\.(tsx?|css)$/,use:resolve('scripts/p09-controlled-loader.cjs')}]}})
const stats=await new Promise((done,fail)=>compiler.run((error,result)=>error?fail(error):done(result)))
await new Promise(done=>compiler.close(done))
if(stats.hasErrors()){
 const errors=stats.toJson({all:false,errors:true,moduleTrace:true}).errors
 console.log(errors[0].moduleTrace?.map(x=>x.originName))
 throw Error(errors[0].message.slice(0,120))
}
const bundle=await readFile(out,'utf8')
await unlink(out)
await verifyBrandBrowser('P09-instagram-sync',async({js,send,click,check})=>{
 await send('Runtime.enable')
 await send('Page.enable')
 await send('Network.enable')
 await js('document.body.innerHTML="<strong>Controlled evidence only</strong><main id=fixture></main>"')
 await js('window.process={env:{}};crypto.randomUUID??=()=>Array.from(crypto.getRandomValues(new Uint8Array(16))).join(\"-\");'+bundle+'\n;true')
 const has=t=>'document.body.innerText.includes('+JSON.stringify(t)+')'
 await check(has('1,250')+' && '+has('10%')+' && '+has('600'))
 await check(has('Connected')+' && '+has('Connection settings')+' && !'+has('Sync Instagram Data'))
 for(const page of ['Growth Analytics','Growth Forecast','Audience Intelligence','Engagement Analytics','Content Analytics','Posting Intelligence','Audience Quality','Areas to Improve','Potential Market Finder','Weekly plan','Goal planner','Experiment lab','Content Studio','Notifications','Reports']){
  await js('window.show('+JSON.stringify(page)+');new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))')
  await check(has('controlled_fixture')+' && !'+has('Switch scenario'))
  const submit=async(selector,values,command)=>{
   const fields=JSON.stringify(values)
   await js('(()=>{window.saved=null;const form=document.querySelector('+JSON.stringify(selector)+').form;for(const [name,value] of Object.entries('+fields+'))form.elements.namedItem(name).value=value;form.requestSubmit();return true})()')
   await check('window.saved==='+JSON.stringify(command))
  }
  if(page==='Content Analytics')await submit('input[name=category]',{category:'Fashion',tags:'language=Hindi'},'classify')
  if(page==='Areas to Improve')await submit('input[name=country]',{country:'IN',share:'25'},'target')
  if(page==='Goal planner')await submit('input[name=target]',{target:'1350',deadline:'2027-03-01'},'goal')
  if(page==='Content Studio')await submit('input[name=title]',{title:'Controlled draft'},'draft')
  if(page==='Weekly plan')await submit('input[name=weekly]',{weekly:'4',objective:'views'},'preferences')
  if(page==='Experiment lab')await submit('input[name=hypothesis]',{title:'Controlled',hypothesis:'Compare categories',left:'A',right:'B',start:'2026-12-01',ending:'2026-12-12',metric:'views'},'experiment')
  if(page==='Experiment lab')await check('document.querySelector("select[name=metric]")?.options.length===5')
  if(page==='Weekly plan')await check(has('Weekly content target'))
  if(page==='Content Studio')await check(has('Save draft'))
 }
 await check(has('PRIVATE-CAMPAIGN'))
 await js('window.saved=null;document.querySelector("input[name=through]").form.requestSubmit();true')
 await check('window.saved==="report"')
 await click('button','Preview report')
 await check(has('Gross total · 200'))
 await click('button','Print / Save as PDF')
 await check('!!window.printCopy && window.printCopy.textContent.includes("200") && !window.printCopy.textContent.includes("PRIVATE")')
 await js('window.withdrawn=true;window.printCopy && (window.first=window.printCopy);true')
 await click('button','Print / Save as PDF')
 await check(has('No current verified observations')+' && window.printCopy===window.first')
 for(const page of ['brand','agent','withdrawn']){
  await js('window.show('+JSON.stringify(page)+');new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))')
  await check(has('2 of 4 selected')+' && '+(page==='brand'?'':'!')+has('1,250'))
 }
 await js('document.body.replaceChildren(window.first);true')
 const {data}=await send('Page.printToPDF',{printBackground:true})
 assert.equal(Buffer.from(data,'base64').subarray(0,5).toString(),'%PDF-')
 console.log('Controlled sanitized print bytes',Buffer.from(data,'base64').length)
},{commandTimeoutMs:30000})

