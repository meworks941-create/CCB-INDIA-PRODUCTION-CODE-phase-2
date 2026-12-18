import {manifest,inventory,session,workspaceHref} from './f01-session.mjs'
import assert from 'node:assert/strict'
import {internal} from './p09-internal.mjs'
const db=await internal()
let pair
try{
 pair=(await db.query(`select t.relationship_id as r,x.participant_id as p,y.participant_id as q
 from ccb_private.conversations t join ccb_private.participant_relationships r on t.relationship_id=r.id
 join ccb_private.conversation_read_positions x on x.conversation_id=t.id and x.participant_id=r.left_participant_id
 join ccb_private.conversation_read_positions y on y.conversation_id=t.id and y.participant_id=r.right_participant_id
 where r.state='accepted' and t.last_sequence>0 and x.through_sequence=t.last_sequence and y.through_sequence=t.last_sequence
 and x.participant_id=any($1) and y.participant_id=any($1) and not x.disclose_reads and not y.disclose_reads limit 1`,[inventory.map(x=>x.id)])).rows[0]
}finally{await db.end()}
assert.ok(pair)
const actor=p=>inventory.findIndex(x=>x.id===p)
const run=(p,fn)=>session(manifest.accounts[actor(p)],async browser=>{
 const {go,check,has,js}=browser
 await check('!!document.querySelector(".app-shell")')
 await go(workspaceHref(p,'Messages')+'&relationship='+pair.r)
 await check(has('Copy message'))
 await check('!document.querySelector("[role=log] details input:nth-of-type(1)")?.disabled')
 await check('![...document.querySelectorAll("[role=log] article small")].some(x=>x.textContent.includes("Seen"))')
 const count=await js('document.querySelectorAll("[role=log] article").length')
 await fn(browser,count)
},inventory[actor(p)].kind)

// An already-read thread with receipts off. Do not enable receipts or send a message.
await run(pair.p,async({go,js,check,click,has,width,noOverflow})=>{
 const box='document.querySelector("[role=log] details input")'
 const share='document.querySelectorAll("[role=log] details input")[1]'
 const ready=async()=>{
  await check('!!'+box+'&&!'+box+'.disabled&&!!'+share+'&&!'+share+'.checked')
  await js('document.querySelector("[role=log] details").open=true')
 }
 const reload=async()=>{
  await go(workspaceHref(pair.p,'Messages')+'&relationship='+pair.r)
  await check(has('Copy message'))
  await ready()
 }
 await ready()
 const original=await js(box+'.checked')
 const set=async flag=>{
  await js(box+'.click()')
  await check(box+'.checked==='+flag+'&&!'+box+'.disabled&&!'+share+'.checked')
  await reload()
  await check(box+'.checked==='+flag)
 }
 try{
  await width(375);await noOverflow()
  await set(!original)
  await click('[role=log] summary','Report conversation')
  await check('!!document.querySelector("[role=log] fieldset")')
  await noOverflow()
 }finally{
  await reload()
  if(await js(box+'.checked')!==original)await set(original)
  await check(box+'.checked==='+original+'&&!'+share+'.checked')
 }
})
console.log('Mute persisted and restored. Read positions stayed private. Report selection opened without submission.')
