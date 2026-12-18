import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import {writeFile} from 'node:fs/promises'
const pages=['Growth Analytics','Audience Intelligence','Engagement Analytics','Content Analytics','Posting Intelligence','Audience Quality','Growth Forecast','Potential Market Finder','Areas to Improve','Reports','Goal planner','Weekly plan','Experiment lab']
for(const i of [1,0]){
 const rows=[]
 await session(manifest.accounts[i],async({go,check,js,field,noOverflow,width,has,click})=>{
  await check('!!document.querySelector(".app-shell")')
  for(const page of pages){
   const row={page,filters:0}
   rows.push(row)
   try{
    await go(workspaceHref(inventory[i].id,page))
    await check('!!document.querySelector(".ig-compact")&&document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page))
    await delay(300)
    const ids=await js('[...document.querySelectorAll("main select.ix-select")].filter(el=>el.id && el.options.length>1 && !el.disabled && !el.closest("form")).map(el=>el.id)')
    for(const id of ids){
     if(!/^[a-zA-Z0-9-]+$/.test(id))continue
     const el='document.getElementById('+JSON.stringify(id)+')'
     const values=await js('(()=>{const s='+el+';return s?[s.value,[...s.options].find(o=>!o.disabled&&o.value!==s.value)?.value]:[]})()')
     if(values[1]==null)continue
     await field('#'+id,values[1]);await delay(140)
     if(await js(el+'?.value==='+JSON.stringify(values[1])))row.filters++
     else (row.review??=[]).push(id)
     if(await js('!!'+el))await field('#'+id,values[0])
    }
    if(page==='Potential Market Finder'){
     await field('input[name=interest]','India')
     await click('main button','Check evidence')
     if(await js(has('Saved only'))){
      await js('document.querySelector("main .module-toolbar input[type=checkbox]").click()')
      await click('main button','Clear filters')
      await check('!document.querySelector("main .module-toolbar input[type=checkbox]").checked')
      row.filters+=2
     }
    }
    await width(375);await delay(400);await noOverflow()
    await width(1440);await delay(300);await noOverflow()
    await check('!'+has('Application error')+'&&!'+has('Switch scenario'))
    row.ok=true
   }catch(e){row.failure=e.name;process.exitCode=1}
   console.log(i,page,row.filters,row.ok??row.failure,row.review??'')
   await writeFile('.tmp/ig-restoration/analytics-'+i+'.json',JSON.stringify(rows))
  }
 },'creator','F02-product-design')
}
