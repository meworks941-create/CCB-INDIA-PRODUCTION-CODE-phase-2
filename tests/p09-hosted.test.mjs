import assert from 'node:assert/strict'
import test from 'node:test'
import {opportunityView} from '../lib/campaigns/opportunity-view.ts'
test('Opportunity eligibility uses only a fresh measured balance of the same Creator',()=>{
 const listing={id:'campaign',status:'Open',category:'Fashion',timezone:'Asia/Kolkata',deadline:'2027-01-01',opportunityCriteria:{performance:{followers:{minimum:1250,mode:'required'}}}}
 const current={accountId:'creator',metric:'followers',value:1200,observedOn:'2026-12-12',provenance:'measured'}
 const fit=changes=>opportunityView('creator',{listing,profile_category:'Fashion'},'2026-12-13T00:00:00Z',{...current,...changes}).match.eligibility
 assert.equal(fit({}),'ineligible')
 assert.equal(fit({value:1250}),'eligible')
 for(const invalid of [{value:null},{accountId:'peer'},{observedOn:'2026-12-14'},{observedOn:'2025-01-01'},{provenance:'simulated'}])assert.equal(fit(invalid),'unconfirmed')
})
import {prepare} from '../lib/instagram/prepare.ts'
import {compareAssignments,plannerEvidence} from '../lib/instagram/recommendations.ts'
import {asOf,fixture} from './p09-fixture.mjs'

test('Weekly recommendations preserve a declared cadence, never relabel interactions, and exclude lifetime-only comparisons',()=>{
 const source=fixture(24)
 source.preferences={weekly:5,objective:'reach',revision:1}
 const prepared=prepare(source)
 assert.deepEqual(prepared.publishing.preferences,{postsPerWeek:5,objective:'reach'})
 assert.deepEqual(plannerEvidence(prepared,asOf),[])
 for(const weekly of [0,15,-2,1.1]){
  source.preferences={weekly,objective:'interactions',revision:1}
  assert.deepEqual(prepare(source).publishing.preferences,{})
 }
})

const experiment={start:'2026-12-01',ending:asOf,variants:[{id:'a',media:['0','1','2']},{id:'b',media:['3','4','5']}]}
function posts(){
 const m=fixture(1).media[0]
 return new Map([0,0,5,7,10,11].map((reach,i)=>[String(i),{...m,external:'item-'+i,metrics:{reach}}]))
}
test('Experiment cohorts use medians and a minimum sample on both sides without a zero baseline ratio',()=>{
 const media=posts()
 const result=compareAssignments(experiment,media)
 assert.equal(result.absolute,10)
 assert.equal(result.relative,null)
 assert.equal(result.evidence,'early')
 media.get('1').metrics.reach=null
 assert.equal(compareAssignments(experiment,media).absolute,null)
})
test('Experiment comparisons reject missing or duplicate identities, format changes and unequal observation ages',()=>{
 const media=posts()
 media.delete('3')
 assert.equal(compareAssignments(experiment,media),null)
 for(const change of [{product:'STORY'},{format:'image'},{external:'item-0'},{published:'invalid'},{collected:'2026-12-12T12:00:01Z'}]){
  const batch=posts()
  Object.assign(batch.get('4'),change)
  assert.equal(compareAssignments(experiment,batch),null)
 }
 assert.equal(compareAssignments({...experiment,start:'2026-12-12'},posts()),null)
})
import {permits,tools} from '../lib/instagram/access.ts'
import {developmentConfiguration as config} from '../lib/entitlements/catalog.ts'
import {assessReport,ownerReport} from '../lib/instagram/report.ts'
const access={kind:'creator',eligible:true,internal_test_access:true,simulated_paid_coverage:false}
test('All Creator commands resolve to a released, allocated tool',()=>{
 for(const page of Object.values(tools))assert.ok(permits(access,page),page)
 for(const page of ['Published Content','not a page','Creator Comparison'])assert.equal(permits(access,page),false)
})
test('Creator report entitlement checks the current participant, tier and testing access',()=>{
 const policy=structuredClone(config)
 policy.creator['FUN-017']={free:false,pro:true}
 assert.equal(permits(access,'Reports',policy),false)
 const paid={...access,simulated_paid_coverage:true}
 assert.ok(permits(paid,'Reports',policy))
 for(const a of [undefined,{...paid,kind:'agent'},{...paid,eligible:false},{...paid,internal_test_access:false}])assert.equal(permits(a,'Reports',policy),false)
})
test('Both commercial roles require explicit eligibility and cannot open Creator tools',()=>{
 for(const kind of ['brand','agent']){
  assert.ok(permits({...access,kind},'Discover Creators'))
  assert.equal(permits({...access,kind,eligible:false},'Creator Evaluation'),false)
  assert.equal(permits({...access,kind},'Experiment lab'),false)
 }
})
const post=(id,value)=>({id,metrics:{views:value,reach:value},caption:'PRIVATE',collected:'2026-12-12T00:00:00Z'})
const data={state:'connected',media:[post('a',0),post('b',500),post('c',999)],reports:[]}
const rows=['a','b','c'].map(media=>({media,association:'receipt-'+media,collaboration:media==='c'?'other':'selected',title:'PRIVATE',link:'https://example.com',brand:'private'}))
const report=(d=data,r=rows)=>ownerReport(d,r,'selected')
test('Owner print projection excludes other work, account details, links and internal IDs and preserves zero',()=>{
 const result=report()
 assert.deepEqual(result,{metric:'views',references:2,total:500,observations:[{number:1,value:0,day:'2026-12-12'},{number:2,value:500,day:'2026-12-12'}]})
 assert.equal(assessReport(result,400).target.achievementPercent,125)
 assert.equal(assessReport(result,null).target.status,'target-not-defined')
})
test('An incomplete set cannot produce a total, comparison or KPI',()=>{
 for(const missing of [null,undefined,-1,1.2,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){
  const result=report({...data,media:[post('a',0),post('b',missing)]})
  assert.equal(result.observations.length,1)
  assert.equal(result.total,null)
  assert.equal(assessReport(result,1).difference,null)
  assert.equal(assessReport(result,1).target.status,'not-assessable')
 }
})
test('Reach is never summed and invalid metrics fail closed',()=>{
 const metric=key=>report({...data,reports:[{collaboration:'selected',metrics:[key]}]})
 assert.equal(metric('reach').total,null)
 assert.equal(metric('followers'),null)
 assert.equal(metric('total_interactions'),null)
})
test('Revocation, missing associations and duplicate evidence cannot produce an export total',()=>{
 for(const state of ['expired','disconnected'])assert.equal(report({state}),null)
 assert.equal(report(data,[...rows,rows[1]]),null)
 assert.equal(report(data,rows.map(r=>({...r,association:null}))),null)
 assert.equal(report(data,[rows[0],{...rows[1],association:null}]).total,null)
})

