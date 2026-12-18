import assert from 'node:assert/strict'
import test from 'node:test'
import {Instagram,retrieve} from '../lib/instagram/provider.ts'
import {UnifiedInstagram} from '../lib/instagram/unified.ts'
import {measure} from '../lib/instagram/progress.ts'

const token='controlled-secret'
const info={app_id:'44',type:'SYSTEM_USER',is_valid:true,expires_at:0,data_access_expires_at:0,scopes:['instagram_basic','instagram_manage_insights','ads_read']}
function client(overrides={},id='99',events=[]){
 return new UnifiedInstagram(async (url,init)=>{
  const {origin,pathname,searchParams}=new URL(url)
  assert.equal(origin,'https://graph.facebook.com')
  assert.equal(init.method,'GET')
  if(pathname.endsWith('/debug_token')){
   assert.equal(init.headers.Authorization,'Bearer 44|app')
   return Response.json({data:{...info,...overrides}})
  }
  assert.ok(!url.includes(token))
  assert.equal(init.headers.Authorization,'Bearer '+token)
  if(pathname.endsWith('/me'))return Response.json({client_business_id:'51'})
  if(pathname.endsWith('/assigned_instagram_accounts'))return Response.json({data:[{id}]})
  assert.equal(pathname,'/v27.0/99')
  assert.ok(!searchParams.get('fields').includes('account_type'))
  return Response.json({id,username:'controlled',followers_count:0,media_count:1})
 },'99','44','app',e=>events.push(e))
}
test('Unified system user must match app, expiration, grants and assigned asset',async()=>{
 for(const change of [{app_id:'42'},{type:'USER'},{expires_at:1},{data_access_expires_at:1},{expires_at:undefined},{is_valid:false},{scopes:['instagram_basic']}])
  await assert.rejects(client(change).verify(token))
 await assert.rejects(client({},'88').identity(token),{reason:'account'})
})
test('v27 reads monthly reach, classifies low-population suppression and skips redundant calls',async()=>{
 const anchor=Math.floor(Date.now()/1000)
 const api=new Instagram(async url=>{
  const params=new URL(url).searchParams
  assert.equal(params.get('timeframe'),'this_month')
  assert.equal(params.get('metric_type'),'total_value')
  if(params.get('metric').startsWith('engaged'))return Response.json({error:{code:3006,error_subcode:2874010}},{status:400})
  return Response.json({data:[{name:'reached_audience_demographics',total_value:{breakdowns:[{dimension_keys:['age'],results:[{dimension_values:['25-34'],value:12}]}]}}]})
 })
 const reached=await retrieve(api,token,'99',{phase:'audience',offset:4,anchor},60)
 assert.equal(reached.audience[0].timeframe,'this_month')
 assert.equal(reached.audience[0].rows[0].value,12)
 const limited=await retrieve(api,token,'99',{phase:'audience',offset:8,anchor},60)
 assert.equal(limited.limited,true)
 assert.equal(limited.next.phase,'activity')
 assert.equal(limited.failures[0].status,'unavailable')
 const window=await retrieve(api,token,'99',{phase:'daily',windowIndex:6,anchor},60)
 assert.equal(window.calls,0)
 assert.equal(window.account.length,0)
})
test('Hourly snapshots select one dated nonempty observation and retain measured zero',async()=>{
 const anchor=Math.floor(Date.now()/1000)
 const values=[{value:{'2':3},end_time:'2026-01-01'},{value:{'2':0},end_time:'2026-01-02'},{value:{},end_time:'2026-01-03'}]
 const api=new Instagram(async()=>Response.json({data:[{name:'online_followers',values}]}))
 const row=await retrieve(api,token,'99',{phase:'activity',anchor},60)
 assert.deepEqual(row.activity,[{hour:2,value:0}])
})
test('Unified permanent token gets bounded local authorization, verified profile and no Instagram refresh',async()=>{
 const events=[],api=client({},'99',events)
 const evidence=await api.verify(token)
 assert.equal(evidence.permanent,true)
 assert.ok(evidence.expiresAt<=Date.now()+60*86400000)
 const profile=await api.identity(token)
 assert.equal(profile.followers,0)
 assert.equal(profile.kind,'PROFESSIONAL')
 await assert.rejects(api.refresh(token))
 await assert.rejects(api.graph(token,'98/insights'))
 await assert.rejects(api.graph(token,'99/media_publish'))
 assert.ok(!JSON.stringify(events).includes(token))
 assert.equal(events.length,4)
})
test('Meta 190 without subcode is not classified as expiry. Details are sanitized',async()=>{
 for(const [code,sub,kind,reason] of [[190,undefined,'invalid','unparseable'],[190,463,'expired'],[190,458,'invalid','revoked'],[190,467,'invalid'],[200,undefined,'permission-denied'],[613,undefined,'rate-limited']]){
  const api=new Instagram(async()=>Response.json({error:{code,error_subcode:sub,message:(sub?'':'Cannot parse access token ')+token}},{status:400}))
  await assert.rejects(api.identity(token),e=>e.kind===kind&&e.reason===reason&&e.providerCode===code&&e.providerSubcode===sub&&!JSON.stringify(e).includes(token))
 }
})
test('An empty filtered media page with a next cursor still advances',async()=>{
 const api=new Instagram(async()=>Response.json({data:[],paging:{next:'opaque',cursors:{after:'next'}}}))
 const page=await retrieve(api,token,'99',{phase:'media',anchor:Math.floor(Date.now()/1000)},60)
 assert.equal(page.next.after,'next')
})
test('Progress follows durable stages, never clock ticks or an unknown page total',()=>{
 const job={state:'pending',started:new Date(0).toISOString(),updated:new Date(12000).toISOString(),totals:{batches:12},calls:24,offset:3}
 const m=changes=>measure({...job,...changes},14500)
 assert.equal(m({phase:'profile'}).percent,0)
 assert.equal(m({phase:'media'}).percent,null)
 assert.deepEqual(m({phase:'audience'}).eta,[5,11])
 assert.equal(m({phase:'audience',state:'retry-scheduled'}).eta,null)
 assert.equal(m({phase:'activity',state:'terminal-failure'}).complete,false)
 const end={state:'succeeded',finished:job.updated}
 assert.ok(m(end).percent<100)
 assert.equal(m({...end,computed:true}).percent,100)
 assert.equal(m({...end,computed:true}).elapsed,12000)
})
