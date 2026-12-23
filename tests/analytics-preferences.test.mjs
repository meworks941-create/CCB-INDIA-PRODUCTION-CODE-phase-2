import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import * as controls from '../lib/portfolio-sharing-controls.ts'
import * as input from '../lib/foundation/social-input.ts'
import * as review from '../lib/foundation/joint-review.ts'
import * as policy from '../lib/foundation/internal-policy.ts'

process.env.CCB_F05_REVIEW_SECRET='synthetic-review-key-for-isolated-unit-tests'
const owner='10000000-0000-4000-8000-000000000001'
const scope={owner,subject:'actor',session:'session'}
const choices=(performance=false,audience=false)=>({performance,audience})
const state=()=>({proposed:choices(true),authorized:choices(),effective:choices(),performanceConflict:false,
 audienceConflict:false,formatsAllowed:true,expires:null,notice:controls.preferenceVersion,review:'b'.repeat(64),
 enabled:true,issued:String(Math.floor(Date.now()/1000)),revision:'2',draftRevision:'7',status:'save_required'})
const code=ts.transpileModule(readFileSync('app/social/analytics-preferences.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText
function simulate(options={}){
 const writes=[],data={...state(),...options.data}
 const modules={
  '@/lib/foundation/auth.server':{verifiedSubject:async()=>options.expired?null:{subject:'actor'},
   serverAuth:async()=>({auth:{getSession:async()=>({data:{session:{access_token:'session',user:{id:'actor'}}}})}})},
  '@/lib/foundation/reader':{workspacePool:()=>null,withWorkspaceReader:(_,subject,read)=>read({
   query:async(sql,args)=>{assert.match(sql,/f69_preferences/);assert.deepEqual(args,[owner]);return {rows:[{settings:data}]}}
  })},
  '@/lib/foundation/internal-directory.server':{internalRequestIssue:async()=>options.issue??null,internalEnabled:async()=>!options.paused},
  '@/lib/foundation/joint-review':review,'@/lib/foundation/internal-policy':policy,
  '@/lib/foundation/profile.server':{identityTransaction:(subject,write)=>write({query:async(sql,args)=>{
   if(options.code)throw Object.assign(Error(),{code:options.code})
   writes.push({sql,args})
   return {rows:[{revision:'3'}]}
  }})},
  '@/lib/instagram/access':{requireFeature:async(_,id,page)=>{
   if(page!=='Sharing'||options.denied===page)throw Error()
   return {kind:options.kind??'creator',source:{owner:options.foreign?'foreign':id,internal:true,policy:'e07.1-internal'}}
  },permits:(_,feature)=>feature!==options.denied},
  '@/lib/portfolio-sharing-controls':controls,'@/lib/foundation/social-input':input
 }
 const api={}
 new Function('require','exports',code)(key=>modules[key]??{},api)
 const read=()=>api.analyticsSettings(owner)
 return {data,writes,read,submit:async(fields={},duplicate)=>{
  const form=new FormData()
  const status=await read()
  if(!status.ok)return status
  for(const [key,value] of Object.entries({workspace:owner,state:status.settings.state,notice:controls.preferenceVersion,intent:'save',...fields}))form.set(key,value)
  if(duplicate)form.append(duplicate,'on')
  return api.saveAnalytics(form)
 }}
}
for(const performance of ['on','off'])for(const audience of ['on','off']){
 test('One joint decision, Performance '+performance+', Audience '+audience,async()=>{
  const {data,submit,writes}=simulate()
  assert.deepEqual(await submit({performance,audience}),{ok:true,revision:'3'})
  assert.equal(writes.length,1)
  const [{sql,args}]=writes
  const remove=performance==='off'&&audience==='off'
  assert.ok(sql.includes(remove?'f69_withdraw':'f69_save'))
  assert.deepEqual(args,[owner,'7','2',...(remove?['all']:[data.notice,data.issued,data.review,performance==='on',audience==='on'])])
 })
}
test('Withdrawals omit pending additions even during pause or lost plan eligibility',async()=>{
 for(const intent of [...controls.categories,'all']){
  const {submit,writes}=simulate({denied:'Sharing',paused:true,data:{enabled:false,review:null,status:'paused'}})
  assert.ok((await submit({intent})).ok)
  assert.deepEqual(writes[0].args,[owner,'7','2',intent])
 }
})
const selection={performance:'on',audience:'on'}
test('Historical proposed On is private until a deliberate unchanged Save',async()=>{
 const {submit,writes,read}=simulate()
 const {settings}=await read()
 assert.deepEqual(settings.proposed,choices(true))
 assert.deepEqual(settings.effective,choices())
 assert.equal(writes.length,0)
 assert.ok((await submit({performance:'on',audience:'off'})).ok)
 assert.equal(writes.length,1)
})
test('Reject obsolete, malformed, duplicate, stale, foreign and unauthorized choices',async()=>{
 for(const change of [{notice:'old'},{intent:'other'},{intent:'performance'},{performance:'yes'},
  {metrics:'followers'},{recipient:'brand'},{handle:'true'},{revision:'6'},{ack:'yes'},{keys:'reach'},{state:'bad'}]){
  const {submit,writes}=simulate()
  assert.equal((await submit({...selection,...change})).ok,false)
  assert.equal(writes.length,0)
 }
 for(const key of ['intent','workspace','state','performance','audience','notice'])assert.equal((await simulate().submit(selection,key)).ok,false)
 for(const options of [{expired:true},{foreign:true},{kind:'agent'},{denied:'Overview'},{denied:'Sharing'},
  {denied:'Engagement Analytics'},{denied:'Audience Intelligence'},{denied:'Content Analytics'},{paused:true},
  {issue:'origin'},{data:{enabled:false}},{data:{review:null}}]){
  const {submit,writes}=simulate(options)
  assert.equal((await submit(selection)).ok,false)
  assert.equal(writes.length,0)
 }
})
test('Review cannot be replayed from another session, owner or subject, after expiry or modification',()=>{
 const data=state(),settings=review.issueSettings(data,scope,true)
 assert.ok(!JSON.stringify(settings).includes(data.review))
 assert.deepEqual(review.openSettings(settings.state,scope),data)
 for(const key of Object.keys(scope))assert.throws(()=>review.openSettings(settings.state,{...scope,[key]:'other'}))
 assert.throws(()=>review.openSettings('a0'+settings.state.slice(3),scope))
 const old=review.issueSettings({...data,issued:String(+data.issued-300)},scope,true)
 assert.throws(()=>review.openSettings(old.state,scope),{code:'40001'})
})
test('Review age is bounded locally even when SQL issues a timestamp ahead of the application clock',()=>{
 const data={...state(),issued:String(Math.floor(Date.now()/1000)+3)}
 const current=review.issueSettings(data,scope,true)
 assert.equal(review.openSettings(current.state,scope).issued,data.issued)
 const expired=review.issueSettings(data,scope,true,Date.now()-301000)
 assert.throws(()=>review.openSettings(expired.state,scope),{code:'40001'})
})
test('Conflicting history, stale revision, failed permission and timeout never replay a grant',async()=>{
 for(const [code,feedback] of [['22023',/Earlier/],['40001',/changed/],['42501',/eligibility/],['57014',/confirm/]]){
  const {submit,writes}=simulate({code})
  assert.match((await submit(selection)).message,feedback)
  assert.equal(writes.length,0)
 }
})
