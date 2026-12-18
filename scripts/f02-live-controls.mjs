import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
const directory='.tmp/ig-restoration/'
let stage='sign-in'
const tested=[]
const test=async i=>session(manifest.accounts[i],async({check,send,js,field,width,noOverflow,go,has})=>{
 const verify=async(label,expression)=>{stage=label;await check(expression);tested.push([i,label])}
 const pick=(label,value)=>field('[aria-label="'+label+'"]',value)
 const snap=async name=>{
  await delay(300)
  const {data}=await send('Page.captureScreenshot',{format:'png'})
  await writeFile(directory+i+'-'+name+'.png',Buffer.from(data,'base64'))
 }
 await check('!!document.querySelector(".app-shell")')
 await go(workspaceHref(inventory[i].id,'Overview'))
 await verify('daily trends','!!document.querySelector(".ig-trend .recharts-wrapper")')
 await js('document.querySelector(".ig-compact summary").click()')
 await verify('job details','!!document.querySelector(".ig-measure[data-status=succeeded]")')
 await js('document.querySelector(".ig-compact summary").click()')
 await pick('Trend metric','intensity')
 await pick('Trend date range','14')
 await verify('rate period','document.querySelector("[data-trend=intensity] input[type=range]")?.max==="13"')
 await js('document.querySelector("[data-trend] input[type=checkbox]").click()')
 await verify('comparison','document.querySelectorAll(".ig-trend .recharts-area").length===2')
 await field('.ig-scrub input','4')
 await verify('slider','document.querySelector(".ig-scrub input").value==="4" && document.querySelector(".ig-scrub output").innerText.includes("vs")')
 const target=async()=>{
  await js('document.querySelector(".ig-trend").scrollIntoView({block:"center",behavior:"instant"})')
  await delay(400)
  return js('(()=>{const r=document.querySelector(".ig-trend").getBoundingClientRect();return {x:r.x+r.width*.6,y:r.y+r.height*.5}})()')
 }
 for(let n=0;n<4&&!await js('!!document.querySelector(".ig-tip")');n++){
  const r=await target()
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',...r,x:r.x+n*4})
  await delay(400)
 }
 await verify('hover','!!document.querySelector(".ig-tip")')
 await snap('compare')
 stage='responsive'
 await width(375);await delay(600);await noOverflow()
 await send('Emulation.setTouchEmulationEnabled',{enabled:true})
 const dest=await target()
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1})
 await delay(250)
 await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...dest,x:dest.x-50}]})
 await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[dest]})
 await verify('touch','!!document.querySelector(".ig-tip")')
 await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 await snap('touch')
 await width(1440)
 await pick('Audience population','reached');await pick('Audience breakdown','gender')
 await verify('population and distribution','!!document.querySelector("[data-panel=audience] .ig-bars")')
 await pick('Rank posts by','likes')
 const format=await js('document.querySelector("select[aria-label*=format]").options[1].value')
 await pick('Post format',format)
 await verify('rank selection','!!document.querySelector("[data-panel=content] .ig-bars")')
 await js('document.querySelector(".ig-hours button:nth-child(6)").click()')
 await verify('hour','document.querySelector(".ig-hours button:nth-child(6)").ariaPressed==="true"')
 await js('document.querySelector("th:nth-child(2)[aria-sort] button").click()')
 await verify('sort','document.querySelector("th:nth-child(2)[aria-sort]").ariaSort==="descending"')
 await js('document.querySelector("th:nth-child(2)[aria-sort] button").click()')
 await verify('reverse','document.querySelector("th:nth-child(2)[aria-sort]").ariaSort==="ascending"')
 await js('document.querySelector("[data-panel=content] button").click()')
 await verify('content detail','!!document.querySelector("#cnt-period")')
 await verify('metadata','!!document.querySelector("td details")')
 await go(workspaceHref(inventory[i].id,'Sharing'))
 await verify('switches','!!document.querySelector(".consent-card [role=switch]")')
 await verify('consent disclosure',has('paused pending provider review'))
 console.log(i,'verified')
},'creator','F02-product-design')
for(const i of [1,0]){
 try{await test(i)}catch(e){console.log('Failed',i,stage,e.name,e.stack?.match(/f02-live-controls.mjs:\d+/g));process.exitCode=1;break}
 finally{await writeFile(directory+'controls.json',JSON.stringify(tested))}
}
