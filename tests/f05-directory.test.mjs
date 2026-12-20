import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {creatorProfile,directoryReady,planningReady} from '../lib/foundation/creator-directory.ts'
import {metricIds} from '../lib/portfolio-disclosure.ts'
import {commercialInstagramDisclosure} from '../lib/release-scope.ts'
import {primarySharing} from '../lib/portfolio-sharing-controls.ts'
import {relationshipActions} from '../lib/foundation/social-model.ts'

const require=createRequire(import.meta.url)
function isolated(file,mocks){
 const source=readFileSync(file,'utf8')
 const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText
 const exports={}
 new Function('require','exports',code)(id=>mocks[id]??require(id),exports)
 return exports
}
const day='2026-12-20'
const row={participant_id:'test-owner',kind:'creator',name:'Test account',instagramActive:true,revision:'8',state:'none',can_message:true,own_block:false,
 privateKey:'never-render',username:'private-handle',relationship_id:'test-link'}
const item={accountId:row.participant_id,provenance:'measured',observedOn:'2026-12-19',windowDays:7,windowStart:'2026-12-13',windowEndExclusive:day,scope:'organic'}
const evidence=[{...item,metric:'reach',value:170},{...item,metric:'audienceCities',complete:true,distribution:[{label:'test-market',share:1}]},
 {...item,metric:'engagementPerReach',value:12,denominator:170},{...item,metric:'followers',value:912345}]
const source=permissions=>({...row,disclosure:{permissions,published:true,evidence}})
test('No page, totals or filter facets are eligible on a legacy or mixed directory',()=>{
 assert.equal(directoryReady({rows:[row]}),false)
 assert.equal(directoryReady({activeOnly:true,rows:[row]}),true)
 for(const changes of [{instagramActive:false},{instagramActive:null},{instagramActive:undefined},{kind:'brand'},{own_block:true}]){
  const invalid={...row,...changes}
  assert.equal(directoryReady({activeOnly:true,rows:[row,invalid]}),false)
  assert.equal(creatorProfile(invalid,'brand',day),null)
 }
})
test('Directory rates require the approved C03 value and denominator from compatible allowed evidence',()=>{
 const input=source(['reach','views','interactions','engagementPerReach'])
 const valid=[evidence[0],{...item,metric:'views',value:300},{...item,metric:'interactions',value:34},
  {...item,metric:'engagementPerReach',denominator:170,value:20}]
 const read=rows=>{
  input.disclosure.evidence=rows
  return permitted.creatorProfile(input,'brand',day).metrics.find(m=>m.id==='engagementPerReach')
 }
 assert.equal(read(valid).value,20)
 for(const changes of [{value:2000},{denominator:171},{scope:'organic-and-paid'},{zone:'UTC'}]){
  assert.equal(read([...valid.slice(0,3),{...valid[3],...changes}]),undefined)
 }
 assert.equal(read([valid[3]]),undefined)
 assert.equal(read(valid.slice(1)),undefined)
 assert.equal(read([valid[0],valid[3]]),undefined)
})
test('Cards show eligible 30-day reach, CCB photos, usernames, Reel medians and percentages only',()=>{
 const {CreatorCard}=isolated('components/ccb/creator-profile.tsx',{'./safe-portfolio':{}})
 const input={...source(['reach','views','interactions','engagementPerReach','formatViews','followers']),publicPhoto:'/creator-photos/allowed.webp',publicUsername:'authorized'}
 const window={...item,windowStart:'2026-11-20',windowDays:30}
 input.disclosure.evidence=[{...window,metric:'reach',value:170},{...window,metric:'interactions',value:34},
  {...window,metric:'engagementPerReach',value:20,denominator:170},{...window,metric:'formatViews',format:'Reels',value:300,evidenceCount:4},evidence[3]]
 const render=()=>renderToStaticMarkup(createElement(CreatorCard,{row:permitted.creatorProfile(input,'brand',day)}))
 const card=render()
 for(const expected of ['allowed.webp','authorized','Accounts reached','30d','Median Reel views','Engagement rate','20%','Followers'])assert.ok(card.includes(expected),expected)
 input.disclosure.evidence=[evidence[0]]
 assert.doesNotMatch(render(),/Accounts reached|Engagement rate|Median Reel views/)
})
test('Discovery supports both roles before a relationship. Only accepted, permitted pairs can message',()=>{
 for(const viewer of ['brand','agent']){
  for(const state of ['none','pending','accepted']){
   for(const can_message of [true,false]){
    const result=creatorProfile({...row,state,can_message},viewer,day)
    assert.equal(result.can_message,state==='accepted'&&can_message)
    assert.equal(relationshipActions(result,'viewer').includes('request'),state==='none')
    assert.equal(result.username,null)
    assert.equal(result.verified,false)
    assert.equal(result.photo,null)
   }
  }
  assert.equal(creatorProfile({...row,state:'accepted',relationship_id:null},viewer,day).can_message,false)
 }
 assert.equal(creatorProfile(row,'creator',day),null)
})
test('Release hold strips evidence and derived inputs before serialization for every relationship',()=>{
 assert.equal(commercialInstagramDisclosure,false)
 for(const viewer of ['brand','agent'])for(const state of ['none','accepted']){
  const value=creatorProfile({...source(metricIds),state,publicPhoto:'https://untrusted.test/image.jpg'},viewer,day)
  assert.deepEqual(value.metrics,[])
  assert.doesNotMatch(JSON.stringify(value),/never-render|untrusted|test-market|private-handle|912345|permissions|evidence|denominator/)
 }
})
// Transpile an isolated policy copy for the permitted-state matrix. The application
// module and release configuration remain unchanged.
const permitted=isolated('lib/foundation/creator-directory.ts',{
 '../portfolio-disclosure.ts':require('../lib/portfolio-disclosure.ts'),
 '../engagement/statistics.ts':require('../lib/engagement/statistics.ts'),
 '../portfolio-sharing-controls.ts':require('../lib/portfolio-sharing-controls.ts'),
 '../release-scope.ts':{commercialInstagramDisclosure:true}
})
for(const performance of [false,true])for(const audience of [false,true]){
 test('Category matrix with authorized evidence, performance '+performance+', audience '+audience,()=>{
  const permissions=primarySharing.flatMap((group,i)=>[performance,audience][i]?group.ids:[])
  const input=source(permissions)
  assert.deepEqual(creatorProfile(input,'brand',day).metrics,[])
  const expected=[...(performance?['reach']:[]),...(audience?['audienceCities']:[])]
  assert.deepEqual(permitted.creatorProfile(input,'brand',day).metrics.map(m=>m.id),expected)
  assert.deepEqual(permitted.creatorProfile(input,'agent',day).metrics,[])
 })
}
test('Partial permissions, missing dependencies and stale evidence cannot supply a derived rate',()=>{
 for(const ids of [['engagementPerReach'],['reach','engagementPerReach'],['interactions','engagementPerReach']]){
  assert.equal(permitted.creatorProfile(source(ids),'brand',day).metrics.some(m=>m.id==='engagementPerReach'),false)
 }
 assert.deepEqual(permitted.creatorProfile(source(metricIds),'brand','2027-08-01').metrics,[])
 assert.deepEqual(permitted.creatorProfile(source(['likes']),'brand',day).metrics,[])
})
test('Shared card and full profile render with no publication and no synthetic analytics',()=>{
 const {CreatorCard,FullCreatorProfile}=isolated('components/ccb/creator-profile.tsx',{'./safe-portfolio':{SafePortfolio:()=>null}})
 const profile=creatorProfile(source(metricIds),'brand',day)
 const html=[CreatorCard,FullCreatorProfile].map(component=>renderToStaticMarkup(createElement(component,{row:profile,publication:null,open:()=>{}}))).join('')
 assert.match(html,/View Full Profile/)
 assert.doesNotMatch(html,/CCB has paused Instagram insights|creator-private|creator-numbers/)
 assert.match(html,/creator-tile/)
 assert.match(html,/creator-detail/)
 assert.match(html,/Instagram analytics/)
 assert.match(html,/No additional authorized measurements are available/)
 assert.doesNotMatch(html,/test-market|912345|Verified creator|Portfolio editor|Media kit|<img/)
 const shared=permitted.creatorProfile(source(['reach','audienceCities']),'brand',day)
 const detail=renderToStaticMarkup(createElement(FullCreatorProfile,{row:shared,publication:null}))
 assert.match(detail,/Accounts reached/)
 assert.match(detail,/test-market/)
 assert.match(detail,/<meter/)
})

const brand='10000000-0000-4000-8000-000000000001'
const creator='10000000-0000-4000-8000-000000000002'
function actions(file,kind,query,allows=()=>true){
 const mocks={
  '@/lib/foundation/auth.server':{verifiedSubject:async()=>({subject:brand})},
  '@/lib/foundation/reader':{workspacePool:()=>null,withWorkspaceReader:(_,sub,read)=>read({query})},
  '@/lib/instagram/access':{requireFeature:async()=>({kind}),accessFor:async()=>({kind}),permits:allows},
  '@/lib/foundation/social-input':require('../lib/foundation/social-input.ts'),
  '@/lib/foundation/social-model':require('../lib/foundation/social-model.ts'),
  '@/lib/foundation/creator-directory':require('../lib/foundation/creator-directory.ts'),
  '@/lib/portfolio-sharing-controls':require('../lib/portfolio-sharing-controls.ts'),
  '@/lib/instagram/sharing-preview':require('../lib/instagram/sharing-preview.ts'),
  '@/lib/portfolio-disclosure':require('../lib/portfolio-disclosure.ts'),
  '@/lib/release-scope':require('../lib/release-scope.ts'),
  '@/lib/foundation/ranked-directory':require('../lib/foundation/ranked-directory.ts')
 }
 return isolated(file,new Proxy(mocks,{get:(o,k)=>o[k]??{}}))
}
test('Direct profile reads are independent of discovery, paging, search and publication',async()=>{
 for(const kind of ['brand','agent']){
  const active={...row,participant_id:creator}
  const page={rows:[active],total:1,locations:['test-location'],categories:[]}
  const calls=[]
  const api=actions('app/commercial/actions.ts',kind,async(sql,args)=>{
   calls.push(sql)
   if(sql.includes('f05_profile')){
    assert.deepEqual(args,[brand,creator,false])
    return {rows:[{profile:active}]}
   }
   return {rows:sql.includes('f01_discovery')?[{page}]:[]}
  })
  const get=target=>api.discoverCreators(brand,'elsewhere',120,'','',false,'name',target)
  assert.equal((await get()).ok,false)
  page.activeOnly=true
  assert.equal((await get()).value.state,'ready')
  calls.length=0
  const profile=await get(creator)
  assert.equal(profile.value.publication,null)
  assert.equal(profile.value.row.participant_id,creator)
  assert.equal(profile.value.row.can_message,false)
  assert.equal(calls.some(s=>s.includes('f01_discovery')),false)
  assert.equal(calls.length,kind==='brand'?2:1)
  active.instagramActive=false
  assert.equal((await get(creator)).value.row,null)
 }
})
test('Missing, blocked, inactive and mismatched profiles have the same unavailable response',async()=>{
 for(const profile of [null,{...row,participant_id:creator,own_block:true},{...row,participant_id:creator,instagramActive:false},row]){
  const api=actions('app/commercial/actions.ts','brand',async()=>({rows:[{profile}]}))
  const res=await api.discoverCreators(brand,'',0,'','',false,'name',creator)
  assert.deepEqual(res.value,{state:'profile',row:null,publication:null})
 }
})
test('Owner preview uses the neutral projection, with only saved category counts',async()=>{
 const record={profile:{...row,participant_id:creator,name:'Preview'},saved:null}
 const api=actions('app/commercial/actions.ts','creator',async(sql,args)=>{
  if(!sql.includes('f05_profile'))return {rows:[]}
  assert.deepEqual(args,[creator,creator,true])
  return {rows:[record]}
 })
 const read=async()=>(await api.previewCreator(creator)).value
 assert.equal((await read()).row.name,'Preview')
 record.saved=['reach','audienceCities','followers']
 const result=await read()
 assert.deepEqual(result.preferences.map(p=>p.selected),[1,1])
 assert.equal(result.row.metrics.length,0)
 assert.doesNotMatch(JSON.stringify(result),/audienceCities|followers/)
 record.saved=metricIds
 const on=await read()
 assert.ok(on.preferences.every(p=>p.selected===p.total))
 assert.deepEqual(on.row.metrics,[])
 record.profile=null
 assert.equal(await read(),null)
})
test('Planning enforces eligibility and withheld settings cannot include a draft',()=>{
 const pool={activeOnly:true,settingsWithheld:true,settings:null,people:[{instagramActive:true}]}
 assert.ok(planningReady(pool))
 assert.ok(planningReady({...pool,settingsWithheld:false,settings:{}}))
 for(const invalid of [{settingsWithheld:undefined},{settings:{}},{activeOnly:false},{people:[{}]}]){
  assert.equal(planningReady({...pool,...invalid}),false)
 }
})
test('Private insights require owner feature access independently of a draft or saved selection',async()=>{
 for(const missing of ['Overview','Sharing',null]){
  let readPreferences
  const api=actions('app/commercial/actions.ts','creator',async(sql,args)=>{
   if(!sql.includes('f05_profile'))return {rows:[]}
   readPreferences=args[2]
   return {rows:[{profile:{...row,participant_id:creator},saved:null}]}
  },(_,feature)=>feature!==missing)
  const result=await api.previewCreator(creator)
  assert.equal(result.value.canViewInsights,missing===null)
  assert.equal(result.value.preferences,null)
  assert.equal(readPreferences,missing!=='Sharing')
  assert.deepEqual(result.value.row.metrics,[])
 }
})
test('A creator cannot use the viewer endpoint and commercial users cannot request owner preferences',async()=>{
 const fail=async()=>{throw Error('unexpected query')}
 const api=actions('app/commercial/actions.ts','creator',fail)
 assert.equal((await api.discoverCreators(creator,'',0,'','',false,'name',creator)).ok,false)
 for(const kind of ['brand','agent']){
  const commercial=actions('app/commercial/actions.ts',kind,fail)
  assert.equal((await commercial.previewCreator(brand)).ok,false)
 }
})
test('Only migration 67 entry points are invoked, including eligibility for pinned creators',()=>{
 const code=readFileSync('app/commercial/actions.ts','utf8')
 assert.doesNotMatch(code,/ccb_private\.f05_active_creator/)
 assert.match(code,/ccb_private\.f05_profile\(\$1,id\) is not null/)
 assert.match(code,/settingsWithheld/)
})
test('Commercial Connections does not offer an unverified discovery route and preserves accepted recipients',async()=>{
 for(const side of ['brand','agent','creator']){
  const api=actions('app/social/actions.ts',side,async(_,args)=>({rows:[{kind:args[2]}]}))
  const list=async(view,kind)=>(await api.getNetwork(brand,view,kind,'',null)).value.rows
  assert.deepEqual(await list('discover','creator'),side==='creator'?[{kind:'creator'}]:[])
  assert.equal((await list('discover','all'))[0].kind,side==='creator'?'all':side==='brand'?'agent':'brand')
  assert.equal((await list('recipient','creator'))[0].kind,'creator')
  assert.equal((await list('connected','creator'))[0].kind,'creator')
 }
})
test('Private directory endpoint denies invalid input and never caches access failures or successes',async()=>{
 for(const ok of [true,false]){
  const api=isolated('app/social/creators/route.ts',{'@/app/commercial/actions':{discoverCreators:async()=>({ok,value:{state:'ready'}})}})
  const response=await api.POST(new Request('https://localhost/social/creators',{method:'POST',headers:{'content-type':'application/json'},body:'{}'}))
  assert.equal(response.status,ok?200:403)
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  assert.equal(response.headers.get('vary'),'Cookie')
  const malformed=await api.POST(new Request('https://localhost/social/creators',{method:'POST',body:'?'}))
  assert.equal(malformed.status,403)
 }
})

test('Preview reads only authorized categories in the same transaction and never accepts client-supplied consent',async()=>{
 const {fixture}=await import('./p09-fixture.mjs')
 for(const denied of [null,'Sharing','Overview','Engagement Analytics','Audience Intelligence']){
  const reads=[]
  const api=actions('app/commercial/actions.ts','creator',async sql=>{
   reads.push(sql)
   if(sql.includes('f05_profile'))return {rows:[{profile:{...row,participant_id:creator},saved:['audienceCountries']}]}
   if(sql.includes('p10_read'))return {rows:[{data:{...fixture(0),state:'connected'}}]}
   return {rows:[]}
  },(_,page)=>page!==denied)
  const result=await api.previewCreator(creator,metricIds)
  const allowed=denied===null||denied==='Engagement Analytics'
  assert.equal(result.ok,true)
  assert.equal(reads.some(sql=>sql.includes('p10_read')),allowed)
  assert.equal(result.value.preview?.audience[0].dimension,allowed?'country':undefined)
  assert.deepEqual(result.value.preview?.performance??[],[])
  assert.doesNotMatch(JSON.stringify(result),/fixture-owner|accountObservations|raw|permission|private-handle/)
 }
})
test('Commercial profiles cannot fetch owner evidence, even for a connected viewer',async()=>{
 for(const role of ['brand','agent']){
  const sqls=[]
  const api=actions('app/commercial/actions.ts',role,async sql=>{
   sqls.push(sql)
   if(sql.includes('f05_profile'))return {rows:[{profile:{...row,participant_id:creator,state:'accepted'},saved:metricIds}]}
   return {rows:[]}
  })
  const result=await api.discoverCreators(brand,'',0,'','',false,'name',creator)
  assert.equal(result.ok,true)
  assert.equal(sqls.some(s=>s.includes('p10_read')),false)
  assert.deepEqual(result.value.row.metrics,[])
  assert.equal('preview' in result.value,false)
 }
})
