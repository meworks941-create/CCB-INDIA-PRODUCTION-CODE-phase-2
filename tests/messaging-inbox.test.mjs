import {test} from 'node:test'
import assert from 'node:assert/strict'
import {insertEmoji,messageDate,sendAttempt} from '../lib/messaging/inbox.ts'
import {mergeMessagePages} from '../lib/foundation/social-model.ts'
import {messageBody} from '../lib/foundation/social-input.ts'

test('Message retry retains the operation for the same normalized draft only',()=>{
 const draft={text:' test '}
 const first=sendAttempt(draft,messageBody(draft.text))
 const failed={...draft,operation:first,error:'timeout'}
 assert.equal(sendAttempt(failed,'test').id,first.id)
 assert.notEqual(sendAttempt(failed,'another').id,first.id)
 assert.notEqual(sendAttempt({text:'test'},'test').id,first.id)
})
test('Emoji selection respects the same UTF-16 limit as the textarea',()=>{
 assert.deepEqual(insertEmoji('a selection b',2,11,'😀',6),{text:'a 😀 b',caret:4})
 assert.equal(insertEmoji('abcd',2,2,'😀',5),null)
 assert.deepEqual(insertEmoji('a\nb',2,3,'💜',4),{text:'a\n💜',caret:4})
})
test('Calendar separators use local midnight across year boundaries',()=>{
 const now=new Date(2026,0,1,0,1)
 assert.equal(messageDate(now,now,true),'Today')
 assert.equal(messageDate(new Date(2025,11,31,23,59),now),'Yesterday')
 assert.match(messageDate(new Date(2025,11,10),now),/2025/)
 assert.equal(messageDate('invalid',now),'')
})
test('Overlapping history and reconnect pages preserve exact sequence order',()=>{
 const messages=[1,2,3,4].map(i=>({id:String(i),sequence:String(BigInt(Number.MAX_SAFE_INTEGER)+BigInt(i))}))
 assert.deepEqual(mergeMessagePages(messages.slice(0,3),messages.slice(1).reverse()),messages)
})

// Exercise the actual server action dispatch with isolated reader responses.
// Authorization itself is still enforced by the installed P03/P04 functions.
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
const require=createRequire(import.meta.url)
const actor='11111111-1111-4111-8111-111111111111'
const pair='22222222-2222-4222-8222-222222222222'
const chat='33333333-3333-4333-8333-333333333333'
const target='44444444-4444-4444-8444-444444444444'
function actions(query){
 const modules={
  '@/lib/release-scope':{agenciesVisible:false},
  '@/lib/foundation/auth.server':{verifiedSubject:async()=>({subject:actor})},
  '@/lib/foundation/reader':{workspacePool:()=>null,withWorkspaceReader:(_,subject,read)=>read({query})},
  '@/lib/foundation/social-input':require('../lib/foundation/social-input.ts'),
 }
 const api={}
 const code=ts.transpileModule(readFileSync('app/social/actions.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 new Function('require','exports',code)(id=>modules[id]??{},api)
 return api
}
test('Disconnected links resolve only via readable inbox history and retain read-only status',async()=>{
 const calls=[]
 const api=actions(async(sql,args)=>{
  calls.push(args)
  const rows=sql.includes('p04_recipient')?[]:sql.includes('recursive batches')?[{id:chat}]:
   sql.includes('p04_inbox')?[{id:chat,relationship_id:pair,can_send:false}]:
   sql.includes('list_messages')?[{sequence:'2'},{sequence:'1'}]:[{prefs:{muted:false}}]
  return {rows}
 })
 const result=await api.getThread(actor,{relationship:pair})
 assert.equal(result.value.summary.can_send,false)
 assert.deepEqual(result.value.messages.map(m=>m.sequence),['1','2'])
 assert.equal(calls[1].at(-1),pair)
 assert.ok(calls.every(args=>args[0]===actor))
 assert.equal((await actions(async()=>({rows:[]})).getThread(actor,{relationship:pair})).value,null)
})
test('No conversation is created by selecting an eligible recipient and hidden roles cannot start one',async()=>{
 for(const kind of ['creator','brand','agent']){
  const result=await actions(async sql=>({rows:sql.includes('p04_recipient')?
   [{participant_id:target,relationship_id:pair,conversation_id:null}]:[{kind}]})).getThread(actor,{relationship:pair})
  if(kind==='agent')assert.equal(result.value,null)
  else{assert.equal(result.value.recipient.kind,kind);assert.deepEqual(result.value.messages,[])}
 }
})
test('Temporary transport failures are distinct from explicit permission refusal',async()=>{
 for(const code of ['42501','ETIMEDOUT','ECONNRESET']){
  const result=await actions(async()=>{throw {code}}).getThread(actor,{conversation:chat})
  assert.equal(result.ok,false)
  assert.equal(result.denied,code==='42501')
 }
})
