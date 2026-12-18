import assert from 'node:assert/strict'
import test from 'node:test'
import {registerHooks} from 'node:module'
import {Instagram,ProviderError,retrieve,scopes} from '../lib/instagram/provider.ts'
import {processPage} from '../lib/instagram/worker.ts'
import {prepare} from '../lib/instagram/prepare.ts'
import {dashboardInsights} from '../lib/instagram/recommendations.ts'
import {ownerReport} from '../lib/instagram/report.ts'
import {fixture,asOf} from './p09-fixture.mjs'
const hook=registerHooks({resolve(id,ctx,next){return next(id,id==='server-only'?{...ctx,conditions:[...ctx.conditions,'react-server']}:ctx)}})
const {slotFor,acquireInternal,syncFailure,syncMessages}=await import('../lib/instagram/internal.server.ts')
hook.deregister()
const env={CCB_NEW_PROJECT_REF:'xwywyiinrwjelzcwwgyb'}
const slot=i=>({['INSTAGRAM_TEST_0'+i+'_ACCOUNT_ID']:String(400+i),['INSTAGRAM_TEST_0'+i+'_ACCESS_TOKEN']:'controlled-'+i})
const resolve=async(sql,[labels,id])=>labels.find(x=>x==='ccb-demo-creator0'+id)
const api=(id,changes={})=>new Instagram(async url=>Response.json(url.includes('debug_access_token')?
 {data:{user_id:id,is_valid:true,expires_at:Math.floor(Date.now()/1000)+86400,app_id:'44',scopes,...changes}}:
 {user_id:id,account_type:'BUSINESS',username:'fixture'}))
for(let n=0;n<=4;n++)test('Internal fixed mappings with '+n+' configured pairs and no OAuth inputs',async()=>{
 const settings=Object.assign({},env,...Array.from({length:n},(_,i)=>slot(i+1)))
 for(let id=1;id<=4;id++){
  const credential=await acquireInternal(id,settings,resolve,api(String(400+id)))
  if(id<=n){
   assert.equal(credential.token,'controlled-'+id)
   assert.equal(credential.id,String(400+id))
   assert.equal(credential.app,'44')
  }else assert.equal(credential,null)
 }
})
test('Public environments never resolve a slot or read a token',async()=>{
 for(const denied of [{CCB_NEW_PROJECT_REF:'other'},{CCB_ENVIRONMENT:'production'},{VERCEL_ENV:'production'},{CCB_OLD_PROJECT_REF:env.CCB_NEW_PROJECT_REF}]){
  assert.equal(await slotFor(1,{...env,...slot(1),...denied},()=>assert.fail('unexpected lookup')),null)
 }
})
test('A peer cannot select another slot. Duplicate bindings fail closed. An unrelated partial configuration is isolated',async()=>{
 const own={...env,...slot(2)}
 assert.equal(await slotFor(1,own,resolve),null)
 assert.equal(await slotFor(2,{...own,INSTAGRAM_TEST_01_ACCOUNT_ID:'401'},resolve),'02')
 for(const bad of [{INSTAGRAM_TEST_01_ACCOUNT_ID:'402'},{INSTAGRAM_TEST_01_ACCESS_TOKEN:'controlled-2'}])assert.equal(await slotFor(2,{...own,...bad},resolve),null)
})
test('Provider identity, issuing app, exact grants and expiry precede any vault write',async()=>{
 const own={...env,...slot(1),INSTAGRAM_APP_ID:'44'}
 for(const [provider,kind] of [[api('402'),'invalid'],[api('401',{app_id:'45'}),'invalid'],[api('401',{scopes:[scopes[0]]}),'permission-denied'],[api('401',{expires_at:1}),'expired']]){
  await assert.rejects(acquireInternal(1,own,resolve,provider),{kind})
 }
 assert.equal(syncFailure(new Error('controlled-1')),syncMessages.temporary)
 assert.equal(syncFailure(new ProviderError('expired')),syncMessages.expired)
 assert.ok(!JSON.stringify(syncMessages).includes('controlled-1'))
})
test('Scoped jobs reject mismatched claims before secret or provider access',async()=>{
 for(const claim of [{job:'peer',account:'401'},{job:'own',account:'402'}])
  await assert.rejects(processPage({scope:{job:'own',account:'401'},env,query:async()=>({...claim,ref:'ref'}),
   api:{},vault:{readToken:()=>assert.fail('unrelated credential')}}),/Unexpected claim/)
})
test('Supported provider windows populate canonical C01 and C03 observations and dashboard measures, preserving zero',async()=>{
 const send=async url=>{
  const names=new URL(url).searchParams.get('metric').split(',')
  const values={views:1000,reach:500,total_interactions:25,profile_views:0}
  return Response.json({data:names.map(name=>({name,period:'day',total_value:{value:values[name]}}))})
 }
 const anchor=Date.parse(asOf+'T02:00:00Z')/1000
 const page=await retrieve(new Instagram(send),'fixture','401',{phase:'daily',anchor,windowIndex:4},60)
 const balances=page.account.map(x=>({...x,ending:x.end,collected:new Date(anchor*1000).toISOString()}))
 const prepared=prepare({...fixture(0),balances})
 assert.equal(prepared.growth.records.length,4)
 const {metrics}=dashboardInsights(prepared,asOf)
 assert.equal(metrics.Views.value,1000)
 assert.equal(metrics.Reach.value,500)
 assert.equal(metrics['Profile visits'].value,0)
 assert.equal(metrics['Engagement rate'].value,5)
 assert.equal(metrics.Interactions.value,25)
})
test('Unsupported period metrics do not suppress returned metrics. Partial history is not inferred',async()=>{
 const anchor=Date.parse(asOf+'T02:00:00Z')/1000
 const provider=new Instagram(async url=>url.includes('profile_views')?Response.json({error:{code:100}},{status:400}):
  Response.json({data:[{name:'views',period:'day',total_value:{value:42}}]}))
 const page=await retrieve(provider,'fixture','401',{phase:'daily',anchor,windowIndex:4},60)
 assert.equal(page.account.length,1)
 assert.equal(page.failures.length,3)
 const skipped=await retrieve(provider,'fixture','401',{phase:'daily',anchor,windowIndex:6},14)
 assert.equal(skipped.calls,0)
})
test('A report selects one observation per reference in the saved UTC window. Cumulative history is never added',()=>{
 const data={...fixture(1),state:'connected',reports:[{collaboration:'a',metrics:['views'],from:'2026-12-11',through:'2026-12-11'}]}
 const post=data.media[0]
 post.history=[{collected:'2026-12-11T21:00:00Z',metrics:{views:155}},{collected:'2026-12-11T14:00:00Z',metrics:{views:120}}]
 const refs=[{media:post.id,association:'ok',collaboration:'a'}]
 assert.equal(ownerReport(data,refs,'a').total,155)
 data.reports[0].through='2026-12-12'
 assert.equal(ownerReport(data,refs,'a').total,200)
 data.reports[0].from='2026-12-13'
 assert.equal(ownerReport(data,refs,'a'),null)
})

