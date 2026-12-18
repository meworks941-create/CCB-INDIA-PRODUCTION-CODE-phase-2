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
await run(pair.p,async({field,check,has},n)=>{
 await field('[role=log] input[type=search]','no-match-f01-hidden')
 await check(has('0 matches'))
 await run(pair.q,async({check,has,js},other)=>{
  assert.equal(n,other)
  await check(has('Copy message'))
  await check('document.querySelector("[role=log] input[type=search]").value===""')
 })
 await check(has('0 matches'))
})
console.log('Two independent logged-in participants, same read history, private search and default nondisclosure passed')

