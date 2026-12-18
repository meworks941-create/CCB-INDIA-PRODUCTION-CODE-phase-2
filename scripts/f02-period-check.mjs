import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {internal} from './p09-internal.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const day=86400000
const stop=Math.floor((Date.now()+19800000)/day)*day-19800000
const fmt=n=>n.toLocaleString('en-IN',{maximumFractionDigits:2})
async function windows(i){
 const db=await internal()
 try{
  await db.query('begin read only')
  await db.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[i].id])
  const [{data}]=(await db.query('select ccb_private.p10_read($1) data',[inventory[i].id])).rows
  return [1,0].map(index=>{
   const end=stop-index*30*day
   const rows=data.balances.filter(r=>Date.parse(r.start)===end-30*day&&Date.parse(r.ending)===end)
   const get=k=>rows.find(r=>r.key==='period_'+k)?.value
   const reach=get('reach'),interactions=get('total_interactions')
   assert.ok(reach>0&&interactions!=null&&get('views')!=null)
   return [get('views'),reach,interactions,100*interactions/reach]
  })
 }finally{await db.query('rollback');await db.end()}
}
for(const i of [0,1]){
 const [before,after]=await windows(i)
 const expected=before.map((previous,k)=>{
  const current=after[k],rate=k===3
  const delta=rate?current-previous:previous===0?null:100*(current-previous)/previous
  return [fmt(previous)+(rate?'%':''),fmt(current)+(rate?'%':''),delta===null?'No baseline':(delta>0?'+':'')+fmt(delta)+(rate?' pp':'%')]
 })
 await session(manifest.accounts[i],async({go,check,js,click,width,noOverflow,send})=>{
  await check('!!document.querySelector(".app-shell")')
  await go(workspaceHref(inventory[i].id,'Overview'))
  await check('!!document.querySelector(".ig-comparison")')
  await js('document.querySelector(".ig-comparison summary").click()')
  for(const size of [1440,375]){
   await width(size);await delay(400)
   const shown=await js('[...document.querySelectorAll(".ig-comparison tbody tr")].map(r=>[...r.querySelectorAll("td")].map(n=>n.textContent))')
   assert.ok(JSON.stringify(shown)===JSON.stringify(expected),'Period rows differ from account windows')
   await noOverflow()
   await check('document.querySelector(".ig-comparison .table-wrap").scrollWidth<=document.querySelector(".ig-comparison .table-wrap").clientWidth+1')
   await js('document.querySelector(".ig-comparison").scrollIntoView({block:"center",behavior:"instant"})')
   await delay(200)
   const {data}=await send('Page.captureScreenshot',{format:'png'})
   await writeFile('.tmp/ig-restoration/'+i+'-period-'+size+'.png',Buffer.from(data,'base64'))
  }
  await click('.ig-comparison button','Review engagement breakdown')
  await check('!!document.querySelector("#eng-period")')
  console.log(i,'24 period cells, layout and engagement drill-down passed')
 },'creator','F02-product-design')
}
