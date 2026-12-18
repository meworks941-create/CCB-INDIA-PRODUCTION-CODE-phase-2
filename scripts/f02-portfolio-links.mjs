// One-use continuation after a timed-out exercise. Never run against an edited or connected account.
// Publication history is retained. Only the marker is published, then the initial blank draft is restored.
import {session,inventory,manifest,workspaceHref} from './f01-session.mjs'
import {internal} from './p09-internal.mjs'
import {commercialInstagramDisclosure} from '../lib/release-scope.ts'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
const db=await internal()
const owner=inventory[2].id
const label='F02 internal portfolio exercise'
const kit='F02 internal kit exercise'
const run=(i,fn)=>session(manifest.accounts[i],async b=>{
 await b.check('!!document.querySelector(".app-shell")')
 await fn(b)
},inventory[i].kind)
const read=async()=>{
 const {rows:[{d,linked}]}=await db.query(`select ccb_private.p03_portfolio_draft($1) d,exists(select from ccb_private.instagram_accounts where creator_participant_id=$1) linked`,[owner])
 assert.ok(!linked&&!d.metrics.length)
 return d
}
const visit=async(b,allow)=>{
 for(const path of ['portfolio','media-kit']){
  await b.go('/'+path+'/'+owner)
  if(allow){
   await b.check('!!document.querySelector("article.c14-document")&&'+b.has(label))
   await b.check('!document.querySelector(".c14-metrics,.consent-card")&&!'+b.has('private revision'))
   if(path==='media-kit')await b.check(b.has(kit))
   for(const w of [320,768,1440]){await b.width(w);await b.noOverflow()}
  }else await b.check('document.readyState==="complete"&&'+b.has('404')+'&&!'+b.has(label))
 }
}
let stage='guard',initial
async function restore(){
 const d=await read()
 if(d.name!==label)return
 assert.ok([label,'private revision'].includes(d.headline))
 await db.query('begin')
 try{
  if(d.published)await db.query("select ccb_private.p03_update_portfolio($1,$2,'{}','unpublish')",[owner,d.revision])
  await db.query("select ccb_private.p03_update_portfolio($1,$2,$3,'save')",[owner,(await read()).revision,{name:initial.name,headline:'',bio:'',location:'',template:'editorial',details:{}}])
  // The initial template can be outside the modern editor enum. Preserve its exact
  // stored value and nullable fields, while retaining the monotonic revision.
  const reset=await read()
  assert.ok(!reset.published&&reset.name===initial.name)
  const updated=await db.query(`update ccb_private.creator_portfolio_drafts set template_key=$3,headline=$4,bio=$5,location=$6
    where creator_participant_id=$1 and revision=$2 and display_name=$7`,
   [owner,reset.revision,initial.template,initial.headline,initial.bio,initial.location,initial.name])
  assert.equal(updated.rowCount,1)
  const final=await read()
  assert.deepEqual({...final,revision:initial.revision},initial)
  assert.ok(!final.published&&final.name===initial.name&&!final.headline&&!Object.keys(final.details).length)
  await db.query('commit')
  console.log('Unpublished and restored initial empty draft')
 }catch(e){await db.query('rollback');throw e}
}
try{
 assert.ok(!commercialInstagramDisclosure&&inventory[2].kind==='creator'&&inventory[4].kind==='brand'&&inventory[7].kind==='agent')
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[manifest.accounts[2].id])
 initial=await read()
 assert.ok(!initial.published&&!initial.headline&&!initial.location&&!initial.bio&&initial.revision===5&&!Object.keys(initial.details).length)
 const previous=await db.query("select count(*) from ccb_private.portfolio_publications where creator_participant_id=$1 and immutable_profile_snapshot->>'name'=$2",[owner,label])
 assert.equal(previous.rows[0].count,'1')
 await db.query('begin')
 try{
  await db.query("select ccb_private.p03_update_portfolio($1,$2,$3,'save')",[owner,initial.revision,{name:label,headline:label,bio:'',location:'',template:'editorial',details:{}}])
  const simulated=await read()
  assert.equal(simulated.name,label)
  await db.query("update ccb_private.creator_portfolio_drafts set template_key=$2 where creator_participant_id=$1 and revision=$3",[owner,initial.template,simulated.revision])
 }finally{await db.query('rollback')}
 await run(2,async b=>{
  const edit=async()=>{
   await b.go(workspaceHref(owner,'Portfolio Builder'))
   await b.check('!!document.querySelector(".c14-workspace input[name=headline]")')
  }
  await edit()
  await b.check('document.querySelector(".c14-workspace [name=revision]").value==="5"')
  stage='draft'
  for(const [field,value] of Object.entries({name:label,headline:label,kitTitle:kit,kitLayout:'compact'}))await b.field('.c14-workspace [name='+field+']',value)
  await b.click('.c14-workspace button','Save draft')
  await b.check(b.has('Portfolio draft saved.'))
  const draft=await read()
  assert.ok(draft.name===label&&draft.headline===label&&draft.details.kitTitle===kit&&!draft.published)
  stage='internal snapshot'
  await b.click('.c14-workspace button','Publish saved draft')
  await b.check(b.has('Portfolio published.'))
  assert.ok((await read()).published)
  console.log('Test snapshot saved')
  stage='owner links'
  await visit(b,true)
  console.log('Both owner links passed')
  stage='agent restrictions'
  await run(7,a=>visit(a,false))
  await edit()
  {
   await b.click('.toolkit-tabs button','Published portfolio')
   await b.check('!!document.querySelector(".c14-document")&&'+b.has(label))
   await b.noOverflow()
  }
  await b.click('.toolkit-tabs button','Portfolio editor')
  await b.check('!!document.querySelector(".c14-workspace [name=headline]")')
  stage='private draft'
  await b.field('.c14-workspace [name=headline]','private revision')
  {
   await b.check('!!document.querySelector(".c14-workspace button:enabled")')
   await b.click('.c14-workspace button','Save draft')
   await b.check(b.has('Portfolio draft saved.')+'||'+b.has('Check the fields')+'||'+b.has('request could not'))
   assert.equal((await read()).headline,'private revision')
   console.log('Separate draft persisted')
  }
  await run(4,async brand=>{
   stage='brand links'
   await visit(brand,true)
   console.log('Both Brand links passed')
   await edit()
   await b.check('!!document.querySelector(".c14-workspace form [value=unpublish]")')
   stage='unpublish'
   await b.js('setTimeout(()=>[...document.querySelectorAll(".c14-workspace button")].find(x=>x.innerText==="Unpublish").click(),60);true')
   await delay(400)
   await b.send('Page.handleJavaScriptDialog',{accept:true})
   await b.check(b.has('Portfolio unpublished.'))
   assert.ok(!(await read()).published)
   stage='revoked links'
   await visit(brand,false)
  })
 })
 console.log('Both authenticated links, owner previews, private edits, Brand read, Agent denial and revocation passed')
}catch(e){console.error('Review',stage,e.name,e.code,e.stack?.match(/f02-portfolio-links.mjs:\d+/g));process.exitCode=1}
finally{try{if(initial?.revision===5&&stage!=='guard')await restore()}finally{await db.end()}}