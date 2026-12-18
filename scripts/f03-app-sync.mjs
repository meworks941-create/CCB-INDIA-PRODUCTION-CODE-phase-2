// Uses only ordinary authenticated UI controls. No database or importer access.
import {inventory,manifest,session,workspaceHref} from './f01-session.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.tmp/ig-restoration/f03/coverage'
await mkdir(dir,{recursive:true})
const i=Number(process.argv[2])-1
assert.ok([0,1,2,3].includes(i)&&inventory[i].kind==='creator')
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const leave=process.argv.includes('--leave')
const trigger=process.argv.includes('--refresh')||leave
let step='login'
try{
 await session(manifest.accounts[i],async({js,go,check,send})=>{
  await check('!!document.querySelector(".app-shell")')
  step='overview'
  const path=workspaceHref(inventory[i].id,'Overview')
  await go(path)
  await check('!!document.querySelector(".ig-kpis")&&!!document.querySelector(".ig-measure")')
  const read=()=>js(`({
   values:[...document.querySelectorAll(".ig-kpis .kpi-value")].map(x=>x.textContent),
   updated:document.querySelector(".connection-strip time")?.dateTime,
   status:document.querySelector(".ig-measure")?.dataset.status,
   phase:document.querySelector(".ig-measure strong")?.textContent,
   counts:document.querySelector(".ig-measure .ig-line:nth-of-type(2)")?.textContent.match(/\\d+/g),
   period:document.querySelector(".metric-context h2")?.textContent,
   measured:document.querySelector(".ig-sub span")?.textContent.match(/\\d+\\/\\d+/)?.[0]
  })`)
  const history=[],start=Date.now()
  const save=async state=>{
   history.push({...state,elapsed:Date.now()-start})
   console.log(i+1,state.status,state.phase,state.counts?.slice(-2),Math.floor((Date.now()-start)/1000))
   await writeFile(dir+'/'+i+'-app-'+(leave?'leave':trigger?'refresh':'watch')+'.json',JSON.stringify(history,null,2))
  }
  const before=await read()
  await save(before)
  if(trigger){
   step='button'
   assert.ok(before.updated&&before.status==='succeeded')
   await js('document.querySelector(".connection-strip summary").click()')
   await check('[...document.querySelectorAll(".studio-sync button")].some(b=>b.textContent==="Refresh insights"&&!b.disabled)')
   await js('[...document.querySelectorAll(".studio-sync button")].find(b=>b.textContent==="Refresh insights").click()')
  }
  step='automatic update'
  let active=false
  for(let j=0;j<240;j++){
   await delay(3000)
   const state=await read()
   if(!state.status)continue
   if(['pending','running','retry-scheduled'].includes(state.status))active=true
   if(state.phase!==history.at(-1).phase||state.status!==history.at(-1).status||state.updated!==history.at(-1).updated)await save(state)
   if(leave&&active)return
   if(state.status==='succeeded'&&state.updated&&(!trigger||state.updated!==before.updated)){
    assert.ok(!trigger||active)
    console.log('Rendered',i+1,state.values,state.period,state.measured)
    step='reload'
    await send('Page.reload',{ignoreCache:true})
    await delay(1400)
    await check('!!document.querySelector(".ig-kpis")&&!!document.querySelector(".connection-strip time")')
    const reopened=await read()
    assert.deepEqual(reopened.values,state.values)
    assert.equal(reopened.updated,state.updated)
    return
   }
   if(!active&&j>18||state.status==='terminal-failure')break
  }
  throw Error()
 })
}catch(e){console.error('Stopped',i+1,step,e.name,e.stack?.match(/f03-app-sync.mjs:\d+/g));process.exitCode=1}
