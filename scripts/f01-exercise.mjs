import {session,manifest,workspaceHref} from './f01-session.mjs'
import {withReviewer} from './f01-reviewer.mjs'
import {internal} from './p09-internal.mjs'
import {guard,subject,one,owner} from './p12-internal.mjs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
const title='F01 internal exercise',body='Controlled external feedback sample. No allegation.'
const reason='F01 internal moderation exercise only. No allegation or sanctions. Dismiss after verification.'
const db=await internal(),u=owner(0),sql=(q,...v)=>one(db,q,...v)
const confirmAction=async({send,js},expression)=>{
 await js('setTimeout(()=>{'+expression+'},50);true')
 for(let i=0;i<20;i++){
  await delay(150)
  try{await send('Page.handleJavaScriptDialog',{accept:true});return}catch{}
 }
 throw Error('confirmation unavailable')
}
const find=async()=>sql(`select jsonb_build_object('id',c.id,'ref',c.public_reference,'status',c.status,'rev',c.revision,'note',n.id,'work',n.collaboration_id,'archived',n.archived,
 'attached',exists(select 1 from ccb_private.moderation_case_evidence e where e.case_id=c.id and e.source_ref=n.id and e.selected_excerpt=$4)) result
 from ccb_private.moderation_cases c join ccb_private.professional_notes n on n.owner_id=c.reporter_participant_id
 where c.reporter_participant_id=$1 and c.explanation=$2 and n.title=$3 and n.kind='external-feedback'`,u,reason,title,body)
try{
 const before=await guard(db)
 await db.query("begin;select pg_advisory_xact_lock(hashtext('F01 internal exercise'))")
 await subject(db,0)
 let row=await find()
 if(!row){
  assert.ok(process.argv.includes('--exercise'))
  assert.equal(await sql("select count(*)::int result from ccb_private.collaborations where external_title=$1",title),0)
  const resource=randomUUID(),note=randomUUID()
  await sql("select ccb_private.p07_schedule($1,$2,0,'external',$3,$4) result",u,resource,{title,organization:'Internal exercise',deliverable:'Verification only'},randomUUID())
  await sql("select ccb_private.f01_write($1,'external-feedback',$2,$3,0,'save',$4,$5) result",u,resource,note,{title,body,day:'2026-12-13'},randomUUID())
  const rep=await sql("select ccb_private.p08_report($1,'profile',$2,'{}','other',$3,$4) result",u,owner(4),reason,randomUUID())
  row=await find()
  assert.ok(row&&row.ref===rep&&row.work===resource&&row.note===note)
 }
 await db.query('commit')
 console.log('Internal exercise',row.status,row.attached)
 const open=async({go,check,has,field,click,js},admin)=>{
  await check(admin?'!document.querySelector("[name=email]")&&document.body.innerText.length>10':'!!document.querySelector(".app-shell")')
  await go(admin?'/demo-admin/moderation':workspaceHref(u,'Safety reports'))
  await check(has(admin?'Moderation queue':'Your safety reports'))
  await check(has(row.ref))
  const panel='[data-exercise]'
  await js('[...document.querySelectorAll("section.panel")].find(x=>x.innerText.includes('+JSON.stringify(row.ref)+')&&x.querySelector("input[type=search]")).setAttribute("data-exercise","1")')
  await field(panel+' input[type=search]',row.ref)
  await check('document.querySelectorAll("[data-exercise] article button").length===1')
  await click(panel+' article button','Open case')
  await check('document.querySelector("[data-exercise] h3")?.innerText==='+JSON.stringify(row.ref))
 }
 if(!row.attached){
  await session(manifest.accounts[0],async api=>{
   const {check,has,click,snap}=api
   await open(api,false)
   await click('summary','External feedback evidence')
   await check(has(title))
   await click('summary',title)
   await check(has(body))
   await confirmAction(api,'[...document.querySelectorAll("button")].find(x=>x.textContent.includes("Attach this note")).click()')
   await check(has('Evidence attached.'))
   await check(has('Self-reported external feedback'))
   await snap('internal-exercise-submitted')
  })
  row=await find()
  assert.ok(row.attached)
 }
 if(process.argv.includes('--review')&&row.status==='submitted'){
  await db.query("select pg_advisory_lock(hashtext('f01-one-reviewer'))")
  assert.equal(await sql("select count(*)::int result from auth.users where email like 'ccb-f01-%@example.com'"),4)
  await withReviewer('moderation.review',async user=>{
   try{
    await session(user,async api=>{
     const {check,js,snap,has,click,field}=api
     await open(api,true)
     await check('!!document.querySelector("[data-action=start]")')
     await js('document.querySelector("[data-action=start]").click()')
     await check('!!document.querySelector("[data-action=dismiss]")')
     await click('button','Inspect case evidence')
     await check(has(body))
     await check(has('Self-reported external feedback'))
     await click('summary','Evidence access history')
     await snap('internal-exercise-inspected')
     await field('[data-exercise] textarea','Internal exercise completed without sanctions.')
     await confirmAction(api,'document.querySelector("[data-action=dismiss]").click()')
     await check('!!document.querySelector("[data-action=reopen]")')
     await check('!'+has(body))
    })
   }finally{
    await db.query('begin')
    await subject(db,user.sub)
    const act=async op=>{
     await sql("select ccb_private.p08_case_action(null,$1,$2,$3,$4,'Internal exercise completed without sanctions.','',null) result",row.id,row.rev,randomUUID(),op)
     row=await find()
    }
    row=await find()
    if(row.status==='submitted')await act('start')
    if(row.status==='under-review'){
     console.log('Using audited fallback to dismiss')
     await sql('select ccb_private.p08_case_detail($1,$2) result',row.id,randomUUID())
     await act('dismiss')
    }
    await db.query('commit')
   }
  })
 }
 row=await find()
 if(row.status==='dismissed'){
  await db.query('begin')
  await subject(db,0)
  if(!row.archived){
   await sql("select ccb_private.f01_write($1,'external-feedback',$2,$3,1,'archive','{}',$4) result",u,row.work,row.note,randomUUID())
   const rev=await sql('select revision result from ccb_private.collaborations where id=$1',row.work)
   await sql("select ccb_private.p07_schedule($1,$2,$3,'cancel','{}',$4) result",u,row.work,rev,randomUUID())
  }
  assert.ok((await find()).archived)
  assert.equal(await sql("select count(*)::int result from ccb_private.moderation_restrictions where case_id=$1",row.id),0)
  assert.ok(await sql("select exists(select 1 from ccb_private.moderation_evidence_access_audit a join ccb_private.moderation_case_evidence e on e.id=a.evidence_id where a.case_id=$1 and e.source_ref=$2 and a.result='read') result",row.id,row.note))
  assert.equal(await guard(db),before)
  await db.query('commit')
  console.log('Dismissed, inspected, no sanctions, note archived, manual work cancelled and obligations preserved')
 }
}catch(e){
 await db.query('rollback').catch(()=>{})
 console.error(e.code,e.stack?.match(/f01-exercise.mjs:\d+/g),e.where?.match(/function .*? line \d+/g),e.name)
 process.exitCode=1
}finally{await db.end()}
