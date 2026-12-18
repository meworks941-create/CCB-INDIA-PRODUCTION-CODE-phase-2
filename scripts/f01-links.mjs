import assert from 'node:assert/strict'
import {resolve,join} from 'node:path'
import {mkdtemp,readFile,unlink,rmdir} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
for(const i of process.argv.slice(2).map(Number)){
 const p=inventory[i]
 const prefix=process.env.F01_CLOSURE==='1'?'closure-':'acceptance-'
 await session(manifest.accounts[i],async({go,js,click,check,has,field,snap,send})=>{
  const view=page=>go(workspaceHref(p.id,page))
  const ready=page=>check('document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page))
  await check('!!document.querySelector(".app-shell")')
  await view('Campaigns')
  await check(has('Campaign report'))
  await click('[data-workspace-page] a','Campaign report')
  await ready('Campaign reporting')
  await check(has('Export saved report'))
  await click('summary','Creator contributions and period comparison')
  await check(has('Counts reflect current delivery status'))
  await check(has('Save a deadline range')+'||'+has('Preceding period')+'||'+has('No eligible previous period'))
  const folder=await mkdtemp(resolve('.tmp','delivery-'))
  const file=join(folder,'campaign-delivery.txt')
  try{
   await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:folder})
   await click('button','Export saved report')
   await check(has('Download requested'))
   let data
   for(let n=0;n<45&&!data;n++){await delay(160);data=await readFile(file,'utf8').catch(()=>null)}
   assert.ok(data&&data.split('\n').length===8&&data.includes('No revenue or Instagram analytics included.')&&data.includes('Contributing creators: ')&&data.includes('Publication references: '))
   assert.ok(!/([a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}|@|https?:|[₹$])/i.test(data))
   console.log(p.kind,'report export structure and exclusions passed')
  }finally{await unlink(file).catch(()=>{});await rmdir(folder).catch(()=>{})}
  await field('input[name=from]','2026-12-01')
  await click('button','Save report settings')
  await check(has('Enter both dates in order'))
  await snap(prefix+p.kind+'-report-detail')
  await view('Campaigns')
  await check(has('Plan budget'))
  await click('[data-workspace-page] a','Plan budget')
  await ready('Budget optimizer')
  await check(has('Plan a creator allocation'))
  await check('[...document.querySelectorAll("select")].some(x=>x.value===new URL(location.href).searchParams.get("campaign"))')
  console.log(p.kind,'linked planning passed')
  await view('Discover Creators')
  await ready('Discover Creators')
  await check(has('Evaluate creator'))
  await click('[data-workspace-page] a','Evaluate creator')
  await ready('Creator Evaluation')
  await check('document.querySelector("[aria-label=\\"Creator to evaluate\\"]")?.value===new URL(location.href).searchParams.get("evaluate")')
  const id=await js('new URL(location.href).searchParams.get("evaluate")')
  await view('Saved Creators')
  await ready('Saved Creators')
  await check('!!document.querySelector(".setting-row input[type=checkbox]")||'+has('No visible creators'))
  await delay(150)
  if(await js('!!document.querySelector(".setting-row input[type=checkbox]")')){
   await js('document.querySelector(".setting-row input[type=checkbox]").click()')
   await click('a','Compare selected')
   console.log('Saved creator selection followed')
  }else await go(workspaceHref(p.id,'Creator Comparison')+'&compare='+id+','+id)
  await ready('Creator Comparison')
  await check(has('1 of 4 selected'))
  await snap(prefix+p.kind+'-linked-comparison')
  await go(workspaceHref(p.id,'Creator Comparison')+'&compare='+p.id)
  await ready('Creator Comparison')
  await check(has('0 of 4 selected')+'&&document.querySelector("select option:nth-child(2)")!=null')
  await js('[...document.querySelectorAll("label")].find(x=>x.innerText.includes("Find by name, category or location")).querySelector("input").id="fixture-search"')
  await field('#fixture-search','f01-no-match')
  await check(has('No matching creators.'))
  await click('button','Reset brief and selection')
  await check('!'+has('No matching creators.')+'&&!'+has('Loading current profiles'))
  console.log(p.kind,'evaluation, comparison and exclusion passed')
 },p.kind)
}
