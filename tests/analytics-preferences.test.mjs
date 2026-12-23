import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import {reportedLeaders} from '../lib/foundation/reported-groups.ts'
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
   query:async(sql,args)=>{
    if(sql.includes('f70_preferences')&&options.missing)throw Object.assign(Error(),{code:'42883'})
    if(sql.includes('f69_preview')){
     assert.deepEqual(args,[owner])
     if(options.evidenceError)throw Error('unavailable')
     return {rows:[{insights:options.evidence??null,as_of:new Date(),reported:sql.includes('f70_preview')&&options.reported}]}
    }
    assert.match(sql,/f69_preferences/);assert.deepEqual(args,[owner]);return {rows:[{settings:data,
     pilot_settings:sql.includes('f70_preferences')&&options.pilot?{...data,notice:controls.reportedVersion,review:'a'.repeat(64),...options.pilot}:null}]}}
  })},
  '@/lib/foundation/internal-directory.server':{reportedLeaders,internalRequestIssue:async()=>options.issue??null,internalEnabled:async()=>!options.paused},
  '@/lib/foundation/internal-insights':{projectedInsights:raw=>({insights:raw})},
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
  for(const [key,value] of Object.entries({workspace:owner,state:status.settings.state,notice:status.settings.reportedNotice??controls.preferenceVersion,intent:'save',...fields}))form.set(key,value)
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

test('Foreground and recurring reads never mutate either category, including unavailable evidence',async()=>{
 const data={proposed:choices(false,true),authorized:choices(false,true),effective:choices(false,true),expires:new Date(Date.now()+86400000).toISOString(),status:'authorized'}
 for(const options of [{},{evidenceError:true},{evidence:{performance:[],audience:[{}]}},{denied:'Audience Intelligence',evidence:{performance:[],audience:[{}]}}]){
  const {read,writes}=simulate({data,...options})
  for(let i=0;i<3;i++){
   const {settings}=await read()
   assert.deepEqual(settings.proposed,data.proposed)
   assert.deepEqual(settings.effective,data.effective)
   assert.equal(settings.available?.audience,options.evidenceError?undefined:!!options.evidence&&!options.denied)
  }
  assert.equal(writes.length,0)
 }
})
test('A missing same-origin attestation, another deployment or a signed-out actor cannot submit Off',async()=>{
 for(const options of [{issue:'origin'},{issue:'address'},{issue:'configuration'},{expired:true}]){
  const {submit,writes}=simulate(options)
  assert.equal((await submit({intent:'performance'})).ok,false)
  assert.equal(writes.length,0)
 }
})
test('70A binds an explicit My Audience Save to its SQL proof and keeps all opt-outs on 69',async t=>{
 for(const key of ['CCB_F05_INTERNAL_DIRECTORY_69','CCB_F05_AUDIENCE_70A']){
  const old=process.env[key]
  t.after(()=>{if(old===undefined)delete process.env[key];else process.env[key]=old})
  process.env[key]='1'
 }
 const data={authorized:choices(true,true),proposed:choices(true,true),effective:choices(true,true),
  status:'authorized',expires:new Date(Date.now()+60000).toISOString()}
 const reported={policy:controls.reportedVersion,labels:{age:'25-34'},validUntil:new Date(Date.now()+20000).toISOString()}
 const {read,writes,submit}=simulate({data,pilot:{},reported})
 const {settings}=await read()
 assert.equal(settings.reportedNotice,controls.reportedVersion)
 assert.equal(settings.available.audience,true)
 assert.doesNotMatch(JSON.stringify(settings),/25-34|a{64}|b{64}/)
 assert.equal(writes.length,0)
 assert.throws(()=>review.openSettings(settings.state,scope,controls.preferenceVersion))
 assert.throws(()=>review.openSettings(settings.state,{...scope,session:'other'},controls.reportedVersion))
 assert.equal((await submit({...selection,notice:controls.preferenceVersion})).ok,false)
 assert.equal(writes.length,0)
 for(const performance of ['on','off']){
  assert.ok((await submit({performance,audience:'on'})).ok)
  assert.match(writes.at(-1).sql,/f70_save/)
  assert.equal(writes.at(-1).args[3],controls.reportedVersion)
  assert.deepEqual(writes.at(-1).args.slice(5),['a'.repeat(64),performance==='on',true])
 }
 assert.ok((await submit({performance:'on',audience:'off'})).ok)
 assert.match(writes.at(-1).sql,/f69_save/)
 assert.equal(writes.at(-1).args[5],'b'.repeat(64))
 for(const intent of ['audience','performance','all']){
  assert.ok((await submit({intent})).ok)
  assert.match(writes.at(-1).sql,/f69_withdraw/)
 }
 assert.equal(writes.length,6)
 for(const options of [{},{pilot:{review:'invalid'}},{pilot:{revision:'99'}},{pilot:{},missing:true},{pilot:{},denied:'Audience Intelligence'}]){
  const plain=simulate(options)
  const result=await plain.read()
  assert.equal(result.ok,true)
  assert.equal(result.settings.reportedNotice,undefined)
  assert.equal((await plain.submit({...selection,notice:controls.reportedVersion})).ok,false)
  assert.equal(plain.writes.length,0)
 }
 process.env.CCB_F05_AUDIENCE_70A='0'
 assert.equal((await read()).settings.reportedNotice,undefined)
 assert.equal((await submit({...selection,state:settings.state,notice:controls.reportedVersion})).ok,false)
 assert.equal(writes.length,6)
 assert.ok((await submit({intent:'audience',state:settings.state,notice:controls.reportedVersion})).ok)
 assert.match(writes.at(-1).sql,/f69_withdraw/)
})
