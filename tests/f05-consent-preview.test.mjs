import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,asOf} from './p09-fixture.mjs'
import {sharingPreview} from '../lib/instagram/sharing-preview.ts'
import {primarySharing,previewGrants,switchSharing} from '../lib/portfolio-sharing-controls.ts'

function source(){
 const data={...fixture(0),state:'connected',route:'unified-login',balances:[],facts:[]}
 const at=n=>new Date(Date.parse(asOf)-19800000-n*86400000).toISOString()
 for(const n of [0,30]){
  const collected=at(n),start=at(n+30)
  for(const key of ['reach','views'])data.balances.push({key:'period_'+key,start,ending:collected,collected,value:n?100:130})
  for(const key of ['likes','comments','shares','saves'])data.facts.push({group:'account',key,start,end:collected,collected,value:key==='saves'?0:n?10:12})
 }
 data.balances.push({key:'period_reach',start:at(1),ending:at(0),collected:at(0),value:12})
 for(const [dimension,label] of [['city','Testville'],['age','25-34'],['gender','F']]){
  data.audience.push({...data.audience[0],dimension,categories:[{label,value:25}]})
 }
 return data
}
for(const performance of [false,true])for(const audience of [false,true]){
 test('Owner preview respects saved performance '+performance+' and audience '+audience,()=>{
  const keys=primarySharing.flatMap((g,i)=>[performance,audience][i]?g.ids:[])
  const result=sharingPreview(source(),new Set(keys),asOf)
  assert.deepEqual(result.performance[0]?.metrics.map(m=>m.key)??[],performance?primarySharing[0].ids:[])
  assert.deepEqual(result.audience.map(d=>d.dimension),audience?['age','city','country']:[])
  assert.doesNotMatch(JSON.stringify(result),/gender|fixture-owner|username|caption|interactions|total_interactions|impressions/)
 })
}
test('Period and daily data stay separate, previous zero and missing days are not invented',()=>{
 const {performance}=sharingPreview(source(),new Set(['reach','saves','likes']),asOf)
 const [reach,likes,saves]=performance[0].metrics
 assert.equal(reach.value,130)
 assert.equal(reach.delta,30)
 assert.equal(reach.points.at(-1).value,12)
 assert.equal(reach.points.at(-2).value,null)
 assert.equal(likes.delta,20)
 assert.equal(saves.value,0)
 assert.equal(saves.delta,null)
 assert.equal(likes.points.length,0)
})
test('Partial permissions release only allowed dimensions and measurements to the owner',()=>{
 const preview=sharingPreview(source(),new Set(['likes','audienceCities','followers']),asOf)
 assert.equal(preview.performance[0].metrics.length,1)
 assert.equal(preview.performance[0].metrics[0].key,'likes')
 assert.equal(preview.audience.length,1)
 assert.equal(preview.audience[0].rows[0].label,'Testville')
 assert.doesNotMatch(JSON.stringify(preview),/25-34|country|reach|views|followers/)
})
test('Missing evidence leaves no empty groups',()=>{
 assert.deepEqual(sharingPreview({...fixture(0),audience:[]},new Set(['reach','audienceCities']),asOf),{performance:[],audience:[]})
})

const performanceGrants=['reach','views','interactions','engagementPerReach']
function withTotals(){
 const data=source()
 const [current,previous,daily]=data.balances.filter(b=>b.key==='period_reach')
 for(const [row,value] of [[current,26],[previous,10],[daily,3]])
  data.balances.push({...row,key:'period_total_interactions',value})
 return data
}
test('C03 engagement uses exact totals, percent units, percentage point deltas and measured daily observations',()=>{
 const preview=sharingPreview(withTotals(),new Set(performanceGrants),asOf)
 const [, ,total,rate]=preview.performance[0].metrics
 assert.equal(total.value,26)
 assert.equal(total.prior,10)
 assert.equal(total.delta,160)
 assert.equal(total.points.at(-1).value,3)
 assert.equal(rate.value,20)
 assert.equal(rate.prior,10)
 assert.equal(rate.delta,10)
 assert.equal(rate.points.at(-1).value,25)
 assert.equal(rate.points.at(-2).value,null)
})
test('Zero reach, missing totals, unapproved inputs and partial component counts cannot supply rates',()=>{
 const zero=withTotals()
 zero.balances.find(r=>r.key==='period_reach').value=0
 for(const [data,grants] of [[zero,performanceGrants],[source(),[...performanceGrants,...primarySharing[0].ids]],
  ...performanceGrants.map(skip=>[withTotals(),performanceGrants.filter(k=>k!==skip)])]){
  const result=sharingPreview(data,new Set(grants),asOf)
  assert.equal(result.performance.some(w=>w.metrics.some(m=>m.key==='engagementPerReach')),false)
 }
})
test('Only explicit Performance changes add or remove engagement and leave unrelated saved choices intact',()=>{
 const [performance,audience]=primarySharing
 const initial=[...performance.ids,'followers','completedCollaborations']
 const granted=previewGrants(new Set(initial),()=>true)
 assert.equal(granted.has('interactions'),false)
 const audienceEdit=switchSharing(new Map(),initial,audience,true)
 assert.deepEqual([...audienceEdit.keys()],audience.ids)
 const enabled=switchSharing(audienceEdit,initial,performance,true)
 assert.equal(enabled.get('interactions'),true)
 assert.equal(enabled.get('engagementPerReach'),true)
 const off=switchSharing(enabled,initial,performance,false)
 assert.equal(off.has('interactions'),false)
 for(const key of ['followers','completedCollaborations'])assert.equal(off.has(key),false)
 assert.equal(previewGrants(new Set(['followers','contentViews','interactions']),()=>true).size,0)
})
test('Proposed analytics respect independent creator module entitlements',()=>{
 const keys=new Set([...performanceGrants,'audienceCities','followers','netGrowth','formatViews'])
 const granted=previewGrants(keys,f=>f==='Audience Intelligence')
 assert.deepEqual([...granted],['audienceCities'])
 assert.deepEqual([...previewGrants(keys,f=>f==='Engagement Analytics')],performanceGrants)
})
test('C04 uses only comparable seven-day observations and authorized, unambiguous references',()=>{
 const data=fixture(3)
 for(const [i,m] of data.media.entries()){
  m.published='2026-12-05T12:00:00Z'
  m.permalink='https://www.instagram.com/reel/'+m.external
  m.metrics.views=[200,400,800][i]
 }
 const references=[{title:'Selected',url:data.media[1].permalink,source:'Creator-provided link'}]
 const preview=(...keys)=>sharingPreview(data,new Set(['views',...keys]),asOf,references)
 assert.deepEqual(preview('formatViews').content,{formats:[{label:'Reels',value:400,count:3}],posts:[]})
 assert.deepEqual(preview('contentViews').content,{formats:[],posts:[{label:'Selected',value:400}]})
 assert.deepEqual(preview('followers').followers,{value:1250,date:'2026-12-12'})
 assert.equal(preview().content,undefined)
 data.media[0].published='2026-12-06T12:00:00Z'
 assert.equal(preview('formatViews').content,undefined)
 data.media[0].permalink=data.media[1].permalink
 assert.equal(preview('contentViews').content,undefined)
})
