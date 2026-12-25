import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './p09-fixture.mjs'
import {prepare} from '../lib/instagram/prepare.ts'
import {distribution} from '../lib/instagram/overview.ts'
import {projectedInsights} from '../lib/foundation/internal-insights.ts'
import {issueSettings,openSettings} from '../lib/foundation/joint-review.ts'
import {distributionVersion,preferenceVersion,preferenceIntent} from '../lib/portfolio-sharing-controls.ts'

const samples=[
 ['audienceAges','age',['13-17','18-24','25-34','65+']],
 ['audienceGender','gender',['F','M','U']],
 ['audienceCities','city',Array.from({length:45},(_,i)=>'City '+(i+1))],
 ['audienceCountries','country',['IN','US','AE','GB','DE']]
]
const at=Date.parse('2026-12-25T03:30:00Z')
function payload(){
 return {policy:distributionVersion,base:null,validUntil:new Date(at+30000).toISOString(),
 groups:samples.map(([id,,labels])=>({id,unit:'reported_count',timeframe:'last_30_days',collectedAt:new Date(at-7200000).toISOString(),
 cells:labels.map((label,i)=>({label,value:i===0?541:i}))}))}
}
const render=(data,surface='profile',active=true)=>projectedInsights(data,surface,new Date(at),Date.now(),active).insights
test('71 matches private Overview for all reported groups including small shares, with no counts in the response',()=>{
 const data=payload()
 const source=fixture()
 source.audience=data.groups.map((g,i)=>({population:'follower',dimension:samples[i][1],timeframe:g.timeframe,collected:g.collectedAt,availability:'available',categories:g.cells}))
 const own=prepare(source)
 const visible=render(data)
 assert.equal(visible.audience.length,4)
 for(const [,dimension] of samples){
  const summary=distribution(own,'followers',dimension)
  const rows=visible.audience.find(group=>group.dimension===dimension).rows
  assert.equal(rows.length,summary.shares.length)
  for(const {label,reportedShare} of summary.shares){
   assert.deepEqual(rows.find(row=>row.label===label),{label,share:reportedShare})
  }
 }
 assert.doesNotMatch(JSON.stringify(visible),/"value"|"count"|reported_count|collectedAt|binding/)
})
test('71 requires a valid fresh profile response and never widens 69 or discovery cards',()=>{
 assert.equal(render(payload(),'card'),undefined)
 assert.equal(render(payload(),'profile',false),undefined)
 for(const mutate of [x=>x.policy='old',x=>x.validUntil=new Date(at).toISOString(),x=>x.groups[1].cells[1].value=null,
  x=>x.groups[2].cells[1].value=-1,x=>x.groups[2].cells[1].value=0.5,x=>x.groups[1].cells[1].label='female',
  x=>x.groups[0].cells[0].value=2,x=>x.groups[0].collectedAt=new Date(at-8*86400000).toISOString(),
  x=>x.groups[2].cells[0].private='hidden',x=>x.groups[2].id=x.groups[0].id]){
  const x=payload();mutate(x);assert.equal(render(x),undefined)
 }
})
test('71 requires a new version-bound Save and the existing audience withdrawal remains usable',()=>{
 const old=process.env.CCB_F05_REVIEW_SECRET
 process.env.CCB_F05_REVIEW_SECRET='isolated-test-only-'.repeat(3)
 try{
  const scope={owner:'owner',subject:'subject',session:'session'}
  const pair={performance:false,audience:true}
  const base={issued:String(Math.floor(Date.now()/1000)),review:'a'.repeat(64),notice:preferenceVersion,revision:'5',draftRevision:'7',enabled:true,formatsAllowed:true,
   proposed:pair,authorized:pair,effective:pair,status:'authorized',performanceConflict:false,audienceConflict:false,expires:new Date(Date.now()+3600000).toISOString()}
  const before=issueSettings(base,scope,true)
  const next=issueSettings(base,scope,true,Date.now(),undefined,true)
  assert.equal(next.distributionNotice,distributionVersion)
  assert.throws(()=>openSettings(before.state,scope,distributionVersion))
  assert.throws(()=>openSettings(next.state,scope,preferenceVersion))
  assert.equal(openSettings(next.state,scope,distributionVersion).revision,'5')
  const form=new FormData()
  for(const [key,value] of Object.entries({workspace:'owner',notice:distributionVersion,state:next.state,intent:'audience'}))form.set(key,value)
  assert.equal(preferenceIntent(form),'audience')
 }finally{if(old===undefined)delete process.env.CCB_F05_REVIEW_SECRET;else process.env.CCB_F05_REVIEW_SECRET=old}
})
