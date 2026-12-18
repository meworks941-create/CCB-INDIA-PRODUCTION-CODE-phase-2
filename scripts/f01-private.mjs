import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {internal} from './p09-internal.mjs'
import {subject,guard} from './p12-internal.mjs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
const db=await internal()
try{
 const before=await guard(db)
 for(const i of process.argv.slice(2).map(Number)){
  assert.ok([0,4,7].includes(i))
  const p=inventory[i]
  const tools=i===0?[['Quotations','quotation'],['Templates','template'],['Profitability','expense']]:[['Drafts','brief']]
  await session(manifest.accounts[i],async({go,js,click,check,field,snap,send,width})=>{
   await check('!!document.querySelector(".app-shell")')
   await send('Page.addScriptToEvaluateOnNewDocument',{source:'Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{window.exerciseCopy=text}}})'})
   for(const [page,kind] of tools){
    const label='F01 closure sample '+i+' '+kind
    const lookup=async()=>{
     const r=await db.query("select id,archived,revision,body from ccb_private.professional_notes where owner_id=$1 and kind=$2 and title=$3",[p.id,kind,label])
     assert.ok(r.rowCount<=1)
     if(r.rowCount)assert.match(r.rows[0].body,/^Internal exercise only[.!]$/)
     return r.rows[0]
    }
    const old=await lookup()
    const root='[data-tool='+kind+']'
    const text=t=>'document.querySelector("'+root+'")?.innerText.includes('+JSON.stringify(t)+')'
    const row='[...document.querySelectorAll("'+root+' article")].find(x=>x.querySelector("h3").textContent==="'+label+'")'
    const mark=async()=>{await check('!!'+row);await js(row+'.id="sample"')}
    const active='!!document.querySelector("'+root+' form button.primary:enabled")'
    const visit=async()=>{await go(workspaceHref(p.id,page));await check(active)}
    const confirm=async(label,accept,selector='#sample')=>{
     await js('setTimeout(()=>[...document.querySelectorAll("'+selector+' button")].find(x=>x.innerText==="'+label+'").click(),60);true')
     await delay(400);await send('Page.handleJavaScriptDialog',{accept})
    }
    const restore=async()=>{
     await click(root+' button','View archive')
     await mark()
     await click('#sample button','Restore')
     await check('!'+row+'&&'+text('Saved.'))
     await click(root+' button','View active')
     await check(active)
     await mark()
    }
    const archive=async()=>{
     await confirm('Archive',true)
     await check(active+'&&!'+row+'&&'+text('Saved.'))
    }
    try{
     await visit()
     if(!old){
      await field(root+' [name=title]',label)
      await field(root+' [name=body]','Internal exercise only.')
      if(await js('!!document.querySelector("'+root+' [name=amount]")'))await field(root+' [name=amount]','0.00')
      await js('document.querySelector("'+root+' form").requestSubmit()')
     }else if(old.archived)await restore()
     await mark()
     await click('#sample button','Edit')
     await check(text('Cancel edit'))
     await field(root+' [name=body]','Unsaved.')
     await confirm('Cancel edit',false,root)
     await check(text('Cancel edit'))
     await confirm('Cancel edit',true,root)
     await check('!'+text('Cancel edit'))
     await click('#sample button','Edit')
     await check(text('Save changes'))
     const body=old?.body==='Internal exercise only!'?'Internal exercise only.':'Internal exercise only!'
     await field(root+' [name=body]',body)
     await click(root+' button','Save changes')
     await check(text(body)+'&&'+active)
     await visit()
     await field(root+' input[type=search]',label)
     await delay(400)
     await mark()
     await check(text(body))
     await click('#sample button','Copy details')
     await check('window.exerciseCopy?.includes("'+label+'")&&window.exerciseCopy.includes("'+body+'")')
     await js('document.querySelector("#sample").scrollIntoView({block:"center"})')
     await snap('closure-'+p.kind+'-'+kind)
     await width(375)
     await archive()
     await restore()
     await archive()
     await width(1440)
     assert.equal((await lookup()).archived,true)
     console.log(p.kind,kind,'persisted, edited, copied, restored and archived')
    }finally{
     const leftover=await lookup()
     if(leftover&&!leftover.archived){
      await db.query('begin')
      await subject(db,i)
      await db.query("select ccb_private.f01_write($1,$2,null,$3,$4,'archive','{}',$5)",[p.id,kind,leftover.id,leftover.revision,randomUUID()])
      await db.query('commit')
     }
    }
   }
  },p.kind)
 }
 assert.equal(await guard(db),before)
}finally{await db.end()}
