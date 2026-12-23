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
test('70A accepts only reviewed labels and charges elapsed query time',()=>{
 const {reportedLeaders}=require('../lib/foundation/reported-groups.ts')
 const time=new Date('2026-12-23T13:00:00Z')
 const raw={labels:{age:'25-34',country:'GB'},policy:'reported-leader-pilot-1',validUntil:new Date(+time+30000).toISOString()}
 const parse=(change,now=600)=>reportedLeaders({...raw,...change},time,100,now)
 assert.deepEqual(parse({}),{...raw.labels,validForMs:29500})
 for(const labels of [{age:'65+'},{country:'IN'}])assert.deepEqual(parse({labels}),{...labels,validForMs:29500})
 for(const labels of [null,[],{},{age:'13-17'},{age:'25–34'},{country:'XX'},{country:'gb'},{country:'GB',city:'Leeds'},
   {country:'GB',share:.7},{age:123},{age:'18-24',count:101},{gender:'female'}])assert.equal(parse({labels}),undefined)
 for(const bad of [{count:4},{policy:'old'},{validUntil:'bad'},{validUntil:new Date(+time+30001).toISOString()}])
  assert.equal(parse(bad),undefined)
 for(const now of [99,30100,Infinity])assert.equal(parse({},now),undefined)
 assert.equal(reportedLeaders(raw,null,100,600),undefined)
 assert.equal(metricIds.length,17)
 assert.equal(primarySharing.length,2)
})

for(const role of ['creator','brand','agent'])test('70A '+role+' shares scoped labels on both surfaces in one projection query',async t=>{
 gated(t,{CCB_F05_AUDIENCE_70A:'1'})
 const owner=role==='creator'
 let grant=true,allowed=true,labels,connected=false,perf=true,failed=false
 const reads=[]
 const query=async(sql,args)=>{
  reads.push(sql)
  if(sql.includes('has_function_privilege'))return {rows:[{enabled:true,reported:grant}]}
  const identity={...row,participant_id:creator,state:connected?'accepted':'none'}
  if(sql.includes('f01_discovery'))return {rows:[{page:{activeOnly:true,rows:[identity],categories:[],locations:[],total:1}}]}
  if(sql.includes('p03_portfolio_projection'))return {rows:[]}
  if(sql.includes('f05_profile')&&!sql.includes('f69_insights'))return {rows:[{profile:identity}]}
  const surface=owner?args[1]:sql.includes('unnest')?'card':'profile'
  const projection=projectedRow(surface,perf,false)
  if(failed&&sql.includes('f70_'))throw Object.assign(Error(),{code:'42883'})
  return {rows:[{profile:identity,id:creator,...projection,reported:labels?{
   labels,policy:'reported-leader-pilot-1',validUntil:new Date(+projection.as_of+28000).toISOString()}:null}]}
 }
 const api=actions('app/commercial/actions.ts',role,query,(_,feature)=>feature!=='Audience Intelligence'||allowed,
  owner?{...source69,owner:creator}:source69,internal)
 for(const surface of ['card','profile']){
  const get=async()=>{
   reads.length=0
   const res=owner?await api.previewCreator(creator,surface):
    await api.discoverCreators(brand,'',0,'','',false,'name',surface==='profile'?creator:undefined)
   assert.equal(res.ok,true)
   assert.doesNotMatch(JSON.stringify(res.value),/reported-leader-pilot|f70_|private-handle/)
   return res.value.row??res.value.rows[0]
  }
  for(connected of [true,false])for(perf of [false,true])for(labels of [{age:'25-34',country:'GB'},{country:'IN'},{age:'65+'},null,{city:'Test'}]){
   const record=await get()
   assert.equal(!!record.insights?.performance.length,perf)
   assert.equal(record.insights?.audience.length??0,0)
   assert.equal(record.reported?.age,labels?.age)
   assert.equal(record.reported?.country,labels?.country)
   assert.equal(!!record.reported,!!(labels?.age||labels?.country))
   const calls=reads.filter(q=>q.includes(owner?'f70_preview($1,$2)':'f70_insights($1,'))
   assert.equal(calls.length,1)
   assert.match(calls[0],/statement_timestamp/)
   assert.match(calls[0],/f69_(preview|insights)/)
   if(!owner&&surface==='card')assert.match(calls[0],/unnest/)
  }
  perf=true;labels={country:'IN'}
  failed=true
  const fallback=await get()
  assert.ok(fallback.insights.performance.length)
  assert.equal(fallback.reported,undefined)
  failed=false;grant=false
  assert.equal((await get()).reported,undefined)
  grant=true
  if(owner){
   allowed=false
   assert.equal((await get()).reported,undefined)
   allowed=true
  }
  process.env.CCB_F05_AUDIENCE_70A='0'
  assert.equal((await get()).reported,undefined)
  assert.doesNotMatch(reads.join(' '),/f70_/)
  process.env.CCB_F05_AUDIENCE_70A='1'
 }
})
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
 assert.match(html,/No eligible shared measurements for this profile/)
 assert.doesNotMatch(html,/test-market|912345|Verified creator|Portfolio editor|Media kit|<img/)
 const shared=permitted.creatorProfile(source(['reach','audienceCities']),'brand',day)
 const detail=renderToStaticMarkup(createElement(FullCreatorProfile,{row:shared,publication:null}))
 assert.match(detail,/Accounts reached/)
 assert.match(detail,/test-market/)
 assert.match(detail,/<meter/)
})

const brand='10000000-0000-4000-8000-000000000001'
const creator='10000000-0000-4000-8000-000000000002'
function actions(file,kind,query,allows=()=>true,source,internal){
 const mocks={
  '@/lib/foundation/auth.server':{verifiedSubject:async()=>({subject:brand}),workspaceBinding:()=>'a'.repeat(64)},
  '@/lib/foundation/reader':{...require('../lib/foundation/reader.ts'),workspacePool:()=>null,withWorkspaceReader:(_,sub,read)=>read({query})},
  '@/lib/instagram/access':{requireFeature:async()=>({kind,source}),accessFor:async()=>({kind}),permits:allows},
  '@/lib/foundation/social-input':require('../lib/foundation/social-input.ts'),
  '@/lib/foundation/social-model':require('../lib/foundation/social-model.ts'),
  '@/lib/foundation/creator-directory':require('../lib/foundation/creator-directory.ts'),
  '@/lib/foundation/internal-policy':require('../lib/foundation/internal-policy.ts'),
  '@/lib/portfolio-sharing-controls':require('../lib/portfolio-sharing-controls.ts'),
  '@/lib/foundation/internal-directory.server':internal,
  '@/lib/foundation/internal-insights':require('../lib/foundation/internal-insights.ts'),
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
    assert.deepEqual(args,[brand,creator])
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
test('Owner preview uses the neutral projection, without P03 drafts or legacy permissions',async()=>{
 const record={profile:{...row,participant_id:creator,name:'Preview'},saved:null}
 const api=actions('app/commercial/actions.ts','creator',async(sql,args)=>{
  if(!sql.includes('f05_profile'))return {rows:[]}
  assert.deepEqual(args,[creator,creator])
  return {rows:[record]}
 })
 const read=async()=>(await api.previewCreator(creator)).value
 assert.equal((await read()).row.name,'Preview')
 record.saved=['reach','audienceCities','followers']
 const result=await read()
 assert.equal(result.preferences,undefined)
 assert.equal(result.row.metrics.length,0)
 assert.doesNotMatch(JSON.stringify(result),/audienceCities|followers/)
 record.saved=metricIds
 const on=await read()
 assert.equal(on.row.insights,undefined)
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
  let reads=0
  const api=actions('app/commercial/actions.ts','creator',async(sql,args)=>{
   if(!sql.includes('f05_profile'))return {rows:[]}
   reads++
   assert.deepEqual(args,[creator,creator])
   return {rows:[{profile:{...row,participant_id:creator},saved:null}]}
  },(_,feature)=>feature!==missing)
  const result=await api.previewCreator(creator)
  assert.equal(result.value.sharing,missing!=='Sharing')
  assert.equal(result.value.row.insights,undefined)
  assert.equal(reads,1)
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
  const api=isolated('app/social/creators/route.ts',{
   '@/app/commercial/actions':{discoverCreators:async(...args)=>({ok:ok&&args.at(-1)==='a'.repeat(64),value:{state:'ready'}})}})
  const read=binding=>api.POST(new Request('https://localhost/social/creators',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({workspace:brand,binding})}))
  assert.equal((await read('b'.repeat(64))).status,403)
  const response=await read('a'.repeat(64))
  assert.equal(response.status,ok?200:403)
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  assert.equal(response.headers.get('vary'),'Cookie')
  const malformed=await api.POST(new Request('https://localhost/social/creators',{method:'POST',body:'?'}))
  assert.equal(malformed.status,403)
 }
})

test('Preview reads only authorized categories in the same transaction and never accepts client-supplied consent',async()=>{
 for(const denied of [null,'Sharing','Overview','Engagement Analytics','Audience Intelligence']){
  const reads=[]
  const api=actions('app/commercial/actions.ts','creator',async (sql,args)=>{
   reads.push(sql)
   if(sql.includes('f05_profile'))return {rows:[{profile:{...row,participant_id:creator}}]}
   if(sql.includes('f69_preview'))return {rows:[{...projectedRow(args[1],true,true)}]}
   return {rows:[]}
  },(_,page)=>page!==denied,{owner:creator},{previewEnabled:async()=>true})
  assert.equal((await api.previewCreator(creator,metricIds)).ok,false)
  for(const surface of ['card','profile']){
   const result=await api.previewCreator(creator,surface)
   const data=result.value.row.insights
   assert.equal(!!data?.audience.length,!['Sharing','Overview','Audience Intelligence'].includes(denied))
   assert.equal(!!data?.performance.length,!['Sharing','Overview','Engagement Analytics'].includes(denied))
   assert.doesNotMatch(JSON.stringify(result),/fixture-owner|accountObservations|raw|permission|private-handle/)
  }
  assert.doesNotMatch(reads.join(' '),/p10_read|portfolio_draft|f68_/)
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
  assert.equal('audienceNotice' in result.value,false)
  assert.equal(sqls.some(s=>s.includes('f69_preferences')),false)
 }
})
for(const surface of ['card','profile'])test('Owner '+surface+' distinguishes an omitted audience from an unconfirmed preview',async()=>{
 const both={performance:true,audience:true}
 const grant={enabled:true,status:'authorized',effective:both,authorized:both,proposed:both,
  notice:require('../lib/portfolio-sharing-controls.ts').preferenceVersion,
  audienceConflict:false,expires:new Date(Date.now()+60000).toISOString(),review:'never-return'}
 let record,canExplore=true
 const api=actions('app/commercial/actions.ts','creator',async(sql,args)=>{
  if(sql.includes('f05_profile'))return {rows:[{profile:{...row,participant_id:creator}}]}
  if(sql.includes('f69_preview')){
   assert.match(sql,/f69_preferences/)
   assert.deepEqual(args,[creator,surface])
   return {rows:[record]}
  }
  return {rows:[]}
 },(_,page)=>canExplore||page!=='Audience Intelligence',{owner:creator},{previewEnabled:async()=>true})
 const read=async(settings,projection=projectedRow(surface,true,false))=>{
  record={...projection,settings}
  const result=await api.previewCreator(creator,surface)
  assert.equal(result.ok,true)
  assert.doesNotMatch(JSON.stringify(result),/never-return|audienceConflict|effective|authorized/)
  assert.equal('audienceNotice' in result.value.row,false)
  return result.value
 }
 const result=await read(grant)
 assert.deepEqual(result.audienceNotice,{validForMs:29000,canExplore:true,performanceStatus:'Sharing on'})
 assert.ok(result.row.insights.performance.length)
 for(const patch of [{notice:'old'},{proposed:{audience:false}},{enabled:false},{status:'expired'},{effective:{audience:false}},{authorized:{audience:false}},
  {audienceConflict:true},{expires:new Date(0).toISOString()},{expires:'invalid'},{status:'ineligible'}]){
  assert.equal((await read({...grant,...patch})).audienceNotice,undefined)
 }
 assert.equal((await read(null)).audienceNotice,undefined)
 const eligible=projectedRow(surface,true,true)
 assert.equal((await read(grant,eligible)).audienceNotice,undefined)
 eligible.insights.data.audience[0].cells[0].share=2
 assert.equal((await read(grant,eligible)).audienceNotice,undefined)
 for(const bad of [{},{insights:null,as_of:null},{insights:{}},{insights:{...envelope(surface,true,false),validUntil:new Date(0).toISOString()}}]){
  assert.equal((await read(grant,{as_of:new Date(),...bad})).audienceNotice,undefined)
 }
 canExplore=false
 const empty=projectedRow(surface,false,false)
 const audienceOnly={performance:false,audience:true}
 assert.deepEqual((await read({...grant,effective:audienceOnly,authorized:audienceOnly,proposed:audienceOnly,expires:new Date(+empty.as_of+10000).toISOString()},empty)).audienceNotice,
  {validForMs:10000,canExplore:false,performanceStatus:'Off'})
})
function projectedRow(surface,performance,audience){
 const as_of=new Date()
 return {as_of,insights:envelope(surface,performance,audience,+as_of)}
}
function envelope(surface,performance,audience,now=Date.now()){
 if(!performance&&!audience)return null
 const date=n=>new Date(now+19800000-n*86400000).toISOString().slice(0,10)
 const collectedAt=new Date(now-1).toISOString()
 const data={}
 if(performance)data.performance=[['reach','accounts',40],['views','views',100],['interactions','actions',50],['engagementPerReach','%',125]]
  .map(([id,unit,value])=>({id,unit,value,days:30,start:date(30),endExclusive:date(0),period:'current',scope:'unknown',zone:'Asia/Kolkata',collectedAt}))
 if(audience)data.audience=[{id:'audienceCities',unit:'fraction',timeframe:'last_30_days',collectedAt,
  cells:[{label:'Test A',share:.7},{label:'Test B',share:.3}].slice(0,surface==='card'?1:2)}]
 return {data,version:'a'.repeat(64),validUntil:new Date(now+29000).toISOString()}
}
const helpers=require('../lib/foundation/internal-insights.ts')
function server(request=()=>new Headers({host:'localhost:3000',origin:'http://localhost:3000'})){
 return isolated('lib/foundation/internal-directory.server.ts',{
  'server-only':{},'next/headers':{headers:async()=>request()},
  './internal-policy.ts':require('../lib/foundation/internal-policy.ts'),'./internal-insights.ts':helpers,'./reported-groups.ts':require('../lib/foundation/reported-groups.ts')
 })
}
const internal=server()
test('69 validates PostgreSQL float8 rates against C03 before accepting or displaying the canonical calculation',()=>{
 for(const surface of ['card','profile']){
  const e=envelope(surface,true,false)
  const [reach,,total,rate]=e.data.performance
  reach.value=5500
  total.value=1935
  const read=()=>helpers.jointInsights(e,surface).insights.performance[0].metrics.find(m=>m.key==='engagementPerReach')
  rate.value=35.1818181818182
  assert.equal(read().value,100*1935/5500)
  for(const bad of [35.1818181818183,35.18,0]){
   rate.value=bad
   assert.equal(read(),undefined)
  }
  rate.value=100*1935/5500
  rate.scope='organic'
  assert.equal(read(),undefined)
 }
})
test('69 uses the statement clock on skewed hosts and never extends an earlier disclosure deadline',()=>{
 const now=Date.now()
 for(const skew of [-60000,2500,60000]){
  const clock=new Date(now+skew)
  const e=envelope('card',true,false)
  const date=new Date(+clock+19800000)
  for(const row of e.data.performance){
   row.collectedAt=clock.toISOString()
   row.endExclusive=date.toISOString().slice(0,10)
   row.start=new Date(+date-30*86400000).toISOString().slice(0,10)
  }
  const read=(ttl,spent=50)=>{
   e.validUntil=new Date(+clock+ttl).toISOString()
   return helpers.projectedInsights(e,'card',clock,now-spent)
  }
  assert.equal(read(30000).validUntil,now+29950)
  assert.equal(read(5000).validForMs,5000)
  assert.deepEqual(read(1000,1100),{})
  assert.deepEqual(read(60000),{})
  assert.deepEqual(read(0),{})
  assert.deepEqual(helpers.projectedInsights(e,'card',undefined,now),{})
 }
})
function gated(t,overrides={}){
 for(const [key,value] of Object.entries({NODE_ENV:'development',CCB_NEW_PROJECT_REF:'xwywyiinrwjelzcwwgyb',
  NEXT_PUBLIC_SUPABASE_URL:'https://xwywyiinrwjelzcwwgyb.supabase.co',CCB_ENVIRONMENT:'internal_test',
  CCB_F05_BUILD_BRANCH:'internal-preview',CCB_F05_INTERNAL_DIRECTORY_69:'1',VERCEL:'',VERCEL_ENV:'',DEPLOYMENT_ENV:'',...overrides})){
  const old=process.env[key]
  t.after(()=>{if(old===undefined)delete process.env[key];else process.env[key]=old})
  process.env[key]=value
 }
}
const source69={owner:brand,internal:true,policy:'e07.1-internal'}
test('69 protected branch and rotating deployment hosts enforce the same Save, preview and recipient gates',async t=>{
 const alias='ccb-git-internal-preview-fixture.vercel.app'
 const build='ccb-current-fixture.vercel.app'
 gated(t,{NODE_ENV:'production',VERCEL:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'internal-preview',
  CCB_F05_PROTECTED_PREVIEW_HOST:alias,VERCEL_BRANCH_URL:alias,VERCEL_URL:build,CCB_F05_REVIEW_SECRET:'x'.repeat(32)})
 let host=alias
 const gate=server(()=>new Headers({host,origin:'https://'+host,'x-forwarded-host':host,
  'x-forwarded-proto':'https','sec-fetch-site':'same-origin'}))
 const controls=require('../lib/portfolio-sharing-controls.ts')
 const owner={...source69,owner:creator}
 const identity={...row,participant_id:creator,state:'none'}
 const off={performance:false,audience:false}
 let selected=off,writes=0
 // Simulate SQL, authenticated access and headers. Exercise the real action,
 // signed form, request gate and projection on both authorized hosts.
 const query=async(sql,args)=>{
  if(sql.includes('has_function_privilege'))return {rows:[{enabled:true}]}
  if(sql.includes('f69_preferences')&&!sql.includes('f69_preview'))return {rows:[{settings:{
   proposed:selected,authorized:selected,effective:selected,performanceConflict:false,audienceConflict:false,
   formatsAllowed:true,expires:new Date(Date.now()+60000).toISOString(),notice:controls.preferenceVersion,
   review:'b'.repeat(64),enabled:true,issued:String(Math.floor(Date.now()/1000)),
   revision:String(writes),draftRevision:'7',status:'authorized'}}]}
  if(sql.includes('f69_save')||sql.includes('f69_withdraw')){
   assert.equal(args[0],creator)
   assert.equal(args[2],String(writes))
   selected=sql.includes('f69_save')?{performance:args[6],audience:args[7]}:off
   return {rows:[{revision:String(++writes)}]}
  }
  const project=surface=>projectedRow(surface,selected.performance,selected.audience)
  if(sql.includes('p03_portfolio_projection'))return {rows:[]}
  if(sql.includes('f69_preview'))return {rows:[project(args[1])]}
  if(sql.includes('f01_discovery'))return {rows:[{page:{activeOnly:true,rows:[identity],categories:[],locations:[],total:1}}]}
  if(sql.includes('unnest'))return {rows:[{id:creator,...project('card')}]}
  if(sql.includes('f05_profile'))return {rows:[{profile:identity,...(sql.includes('f69_insights')?project('profile'):{})}]}
  throw Error('Unexpected SQL in Preview fixture')
 }
 const settings=isolated('app/social/analytics-preferences.ts',{
  '@/lib/foundation/auth.server':{verifiedSubject:async()=>({subject:creator}),
   serverAuth:async()=>({auth:{getSession:async()=>({data:{session:{access_token:'fixture'}}})}})},
  '@/lib/foundation/reader':{workspacePool:()=>null,withWorkspaceReader:(_,subject,read)=>read({query})},
  '@/lib/foundation/profile.server':{identityTransaction:(subject,write)=>write({query})},
  '@/lib/foundation/social-input':require('../lib/foundation/social-input.ts'),
  '@/lib/instagram/access':{requireFeature:async()=>({kind:'creator',source:owner}),permits:()=>true},
  '@/lib/foundation/internal-directory.server':gate,'@/lib/foundation/internal-insights':helpers,
  '@/lib/foundation/internal-policy':require('../lib/foundation/internal-policy.ts'),
  '@/lib/foundation/joint-review':require('../lib/foundation/joint-review.ts'),'@/lib/portfolio-sharing-controls':controls
 })
 const preview=actions('app/commercial/actions.ts','creator',query,undefined,owner,gate)
 const viewers=['brand','agent'].map(role=>actions('app/commercial/actions.ts',role,query,undefined,source69,gate))
 for(host of [alias,build]){
  for(const [performance,audience] of [[true,false],[true,true],[false,true],[false,false]]){
   const current=await settings.analyticsSettings(creator)
   assert.ok(current.settings?.canSave)
   const form=new FormData()
   for(const [k,v] of Object.entries({workspace:creator,state:current.settings.state,notice:controls.preferenceVersion,
    intent:'save',performance:performance?'on':'off',audience:audience?'on':'off'}))form.set(k,v)
   assert.ok((await settings.saveAnalytics(form)).ok)
   assert.deepEqual((await settings.analyticsSettings(creator)).settings.effective,{performance,audience})
   for(const surface of ['card','profile']){
    const verify=record=>{
     assert.ok(record)
     assert.equal(!!record.insights?.performance.length,performance)
     assert.equal(!!record.insights?.audience.length,audience)
    }
    verify((await preview.previewCreator(creator,surface)).value.row)
    for(const viewer of viewers){
     const result=await viewer.discoverCreators(brand,'',0,'','',false,'name',surface==='profile'?creator:undefined)
     verify(surface==='card'?result.value.rows[0]:result.value.row)
    }
   }
  }
 }
 process.env.VERCEL_URL='ccb-next-fixture.vercel.app'
 host=build
 assert.equal((await settings.analyticsSettings(creator)).ok,false)
 host=process.env.VERCEL_URL
 assert.ok((await settings.analyticsSettings(creator)).settings.canSave)
 assert.equal(writes,8)
})
for(const role of ['brand','agent'])for(const state of ['none','accepted'])
 for(const perf of [false,true])for(const aud of [false,true]){
 test('69 card and direct profile '+[role,state,perf,aud].join(' / '),async t=>{
  gated(t)
  const identity={...row,participant_id:creator,state}
  const api=actions('app/commercial/actions.ts',role,async(sql,args)=>{
   if(sql.includes('has_function_privilege')){
    assert.ok(sql.includes('f69_insights(uuid,uuid,text)'))
    return {rows:[{enabled:true}]}
   }
   assert.equal(args[0],brand)
   if(sql.includes('f01_discovery'))return {rows:[{page:{activeOnly:true,rows:[identity],categories:[],locations:[],total:1}}]}
   if(sql.includes('f05_profile')){
    assert.ok(sql.includes("f69_insights($1,$2,'profile')"))
    return {rows:[{profile:identity,...projectedRow('profile',perf,aud)}]}
   }
   if(sql.includes('unnest')){
    assert.deepEqual(args[1],[creator])
    return {rows:[{id:creator,...projectedRow('card',perf,aud)}]}
   }
   return {rows:[]}
  },undefined,source69,internal)
  for(const target of [undefined,creator]){
   const result=await api.discoverCreators(brand,'',0,'','',false,'name',target)
   assert.equal(result.ok,true)
   const record=target?result.value.row:result.value.rows[0]
   assert.equal(record.can_message,state==='accepted')
   assert.equal(record.insights?.performance[0]?.metrics.find(m=>m.key==='engagementPerReach')?.value,perf?125:undefined)
   assert.equal(record.insights?.audience[0]?.rows.length,aud?(target?2:1):undefined)
   assert.equal(!!record.validUntil,perf||aud)
   assert.doesNotMatch(JSON.stringify(result),/private-handle|never-render|validUntil.*version|raw|f68_/)
  }
 })
}
test('69 inactive switch, expired envelope, unknown scope, unexpected properties and unsafe audience cells fail closed',async t=>{
 gated(t)
 const db={query:async()=>({rows:[{enabled:false}]})}
 const access={kind:'brand',source:source69}
 assert.equal(await internal.viewerEnabled(db,access),false)
 process.env.CCB_F05_INTERNAL_DIRECTORY_69='0'
 assert.equal(await internal.viewerEnabled({query:async()=>{throw Error()}},access),false)
 for(const mutate of [e=>e.version='',e=>e.validUntil=new Date().toISOString(),e=>e.data.followers={},
  e=>e.data.handle='raw',e=>e.data.performance[0].url='url',e=>delete e.data.performance[0].scope,
  e=>e.data.audience[0].cells[0].label='https://example.com',e=>e.data.audience[0].completeness='unknown']){
  const e=envelope('profile',true,true)
  mutate(e)
  assert.equal(helpers.jointInsights(e,'profile').insights?.performance?.length??0,0)
 }
})
test('69 projection fault retries only identity and foreign workspace reads fail before SQL',async t=>{
 gated(t)
 const read=async source=>{
  let projections=0,queries=0
  const api=actions('app/commercial/actions.ts','agent',async sql=>{
   queries++
   if(sql.includes('has_function_privilege'))return {rows:[{enabled:true}]}
   if(sql.includes('f69_insights')){projections++;throw Object.assign(Error(),{code:'57014'})}
   return {rows:[{profile:{...row,participant_id:creator}}]}
  },undefined,source,internal)
  return {result:await api.discoverCreators(brand,'',0,'','',false,'name',creator),projections,queries}
 }
 const fault=await read(source69)
 assert.equal(fault.projections,1)
 assert.equal(fault.result.value.row.insights,undefined)
 const foreign=await read({...source69,owner:creator})
 assert.equal(foreign.queries,0)
 assert.equal(foreign.result.ok,false)
})
test('69 full page batches only the 20 visible IDs in a single projection',async t=>{
 gated(t)
 const rows=Array.from({length:20},(_,i)=>({...row,participant_id:creator.slice(0,-2)+String(i+10)}))
 let calls=0
 const api=actions('app/commercial/actions.ts','agent',async(sql,args)=>{
  calls++
  if(sql.includes('has_function_privilege'))return {rows:[{enabled:true}]}
  if(sql.includes('f01_discovery'))return {rows:[{page:{activeOnly:true,rows,categories:[],locations:[],total:30}}]}
  assert.deepEqual(args[1],rows.map(r=>r.participant_id))
  return {rows:args[1].map(id=>({id,...projectedRow('card',true,true)}))}
 },undefined,source69,internal)
 const start=performance.now()
 const result=await api.discoverCreators(brand,'',0,'','',false,'name')
 assert.equal(result.value.rows.filter(x=>x.insights).length,20)
 assert.equal(calls,3)
 t.diagnostic('Fixture 20 cards, mocked feature scope, '+calls+' queries, '+(performance.now()-start).toFixed(2)+' ms')
})
test('Directory checks a changed subject before SQL and recovers only transient read failures',async()=>{
 const id='a'.repeat(64)
 for(const code of ['ECONNRESET','42501','57014']){
  let calls=0
  const api=actions('app/commercial/actions.ts','agent',async()=>{
   calls++
   if(calls===1||code!=='ECONNRESET')throw Object.assign(Error(),{code})
   return {rows:[{profile:{...row,participant_id:creator}}]}
  })
  const read=binding=>api.discoverCreators(brand,'',0,'','',false,'name',creator,binding)
  assert.equal((await read('b'.repeat(64))).ok,false)
  assert.equal(calls,0)
  const result=await read(id)
  if(code==='ECONNRESET')assert.equal(result.value.row.name,row.name)
  else assert.equal(result.temporary,code==='57014')
 }
})
test('Temporary directory faults have a distinct private 503 response',async()=>{
 const api=isolated('app/social/creators/route.ts',{'@/app/commercial/actions':{discoverCreators:async()=>({ok:false,temporary:true})}})
 const response=await api.POST(new Request('https://localhost/social/creators',{method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({workspace:brand,binding:'a'.repeat(64)})}))
 assert.equal(response.status,503)
 assert.equal(response.headers.get('cache-control'),'private, no-store')
 assert.equal(await response.json(),null)
})

test('One authorization round trip checks both grants for Creator preview and fails closed',async t=>{
 gated(t)
 let calls=0
 const db={query:async(sql,args)=>{
  calls++
  assert.match(sql,/f69_insights\(uuid,uuid,text\)/)
  assert.match(sql,/f69_preview\(uuid,text\)/)
  assert.deepEqual(args,[true])
  return {rows:[{enabled:null}]}
 }}
 assert.equal(await internal.previewEnabled(db,{kind:'creator',source:{...source69,owner:creator}}),false)
 assert.equal(await internal.previewEnabled(db,{kind:'brand',source:source69}),false)
 assert.equal(calls,1)
})

for(const surface of ['card','profile'])for(const [id,dimension] of [['audienceCities','city'],['audienceCountries','country'],['audienceAges','age']]){
 test('69 projects '+dimension+' independently on '+surface+' when another dimension is absent or expired',()=>{
  const e=envelope(surface,true,true)
  const item=e.data.audience[0]
  const other=id==='audienceCities'?'audienceCountries':'audienceCities'
  e.data.audience=[{...item,id},{...item,id:other,collectedAt:new Date(Date.now()-8*86400000).toISOString()}]
  const parsed=helpers.jointInsights(e,surface).insights
  assert.deepEqual(parsed.audience.map(x=>x.dimension),[dimension])
  assert.equal(parsed.performance[0].metrics.find(m=>m.key==='engagementPerReach').value,125)
  delete e.data.audience
  assert.deepEqual(helpers.jointInsights(e,surface).insights.audience,[])
 })
}
