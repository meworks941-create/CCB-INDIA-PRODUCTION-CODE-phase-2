import test from 'node:test'
import assert from 'node:assert/strict'
import { marketplaceCreators, verifiedCreatorProfile as owner } from '../lib/ccb-data.ts'
import { discloseMetrics } from '../lib/portfolio-disclosure.ts'
import { discoveryRows } from '../lib/discovery/projection.ts'
import { buildIndex } from '../lib/discovery/search.ts'
import { campaignStartingBrief, groups, normalizeBrief } from '../lib/brand-matching/brief.ts'
import { workedExample } from '../lib/brand-matching/examples.ts'
import { candidates, engagementCohort, measure, midrank, intersectionBounds } from '../lib/brand-matching/features.ts'
import { summarize, assess, rank, explain, policy } from '../lib/brand-matching/scoring.ts'
import { compareRanks, sensitivity, rankingQuality } from '../lib/brand-matching/evaluation.ts'
import { median } from '../lib/content-intelligence/statistics.ts'
const day='2026-12-09'
const pref=(key,input,mode='preferred',threshold)=>({key,input,mode,threshold})
const req=(key,input,threshold)=>pref(key,input,'required',threshold)
const rule=(...r)=>normalizeBrief(r)
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' expected '+b)
const profile={name:'Released profile',handle:owner.handle,headline:'Storyteller',categories:['Finance'],languages:['Hindi'],skills:['editing','audio','travel'],services:['Reels'],metrics:[]}
const window={accountId:owner.id,provenance:'measured',windowStart:'2026-11-09',windowEndExclusive:day,observedOn:'2026-12-08',windowDays:30,scope:'organic'}
const rate={...window,metric:'engagementPerReach',value:0,denominator:80}
const makeProfile=(evidence,selected=evidence.map(r=>r.metric))=>({...profile,metrics:discloseMetrics({ownerId:owner.id,viewerRole:'brand',surface:'brand-profile',published:true,selected,evidence,asOf:day})})
const prepare=(p=profile,samples=[])=>candidates(buildIndex(discoveryRows('Brand',samples,p,owner,day)),p,day)
const results=(rows,brief)=>rank(assess(rows,brief,engagementCohort(rows),day))
const single=(c,r)=>measure(c,rule(r)[0],[])
test('campaign defaults and repeated normalized requests preserve units, date order and audience target',()=>{
  const input=campaignStartingBrief({category:'Finance',requiredFormats:['Reels'],requiredLanguages:['Hindi'],targetCountry:'India',startDate:'2026-12-10',endDate:'2026-12-15',budget:90000})
  const brief=normalizeBrief([...input.filter(r=>r.key!=='country'),req('followers','9000, 150000'),req('country','India','45')])
  assert.deepEqual(normalizeBrief(brief),brief)
  assert.ok(!brief.some(r=>r.key==='price'))
  assert.equal(brief.find(r=>r.key==='service').terms[0],'reel')
  close(workedExample().score.observed,.7025)
})
test('F01 F07–08 F46 canonical requests and directed coverage',()=>{
  assert.deepEqual(rule(pref('category','Tech, technology')),rule(pref('category','Technology')))
  const c=prepare()[0];close(single(c,pref('skill','editing, audio, coding')).value,2/3)
  assert.equal(single(c,pref('skill','editing, audio')).value,1)
  for (const d of [[],[req('followers','4, 2')],[req('price','-2')],[req('price','INR 200 / post')],[req('availability','2026-02-30, 2026-03-01')],[req('country','India','120')],[pref('country','India'),pref('city','Mumbai')],[pref('distribution','India=90')]]) assert.throws(()=>normalizeBrief(d))
})
test('F02–06 F28 F37 gates override compatibility, typed quotes and capacity',()=>{
  const c=prepare()[0], brief=rule(req('price','10000'),pref('skill','editing'))
  const withPrice=(amount,patch={})=>({...c,quote:{amount,currency:'INR',unit:'per-reel',...patch}})
  const group=x=>results([x],brief)[0].group
  assert.equal(group(c),'confirmation');assert.equal(group(withPrice(10000)),'recommended');assert.equal(group(withPrice(10001)),'excluded')
  for(const p of [{currency:'USD'},{unit:'campaign'},{negotiable:true}]) assert.equal(group(withPrice(10000,p)),'confirmation')
  const r=req('availability','2026-12-10, 2026-12-11')
  assert.equal(single(c,r).value,null)
  for(const [state,want] of [['blocked',0],['confirmed',1]]) assert.equal(single({...c,capacity:{start:'2026-12-09',end:'2026-12-12',state,zone:'Asia/Kolkata'}},r).value,want)
})
test('F09–13 audience mass, common support, unreported segments and independent marginals',()=>{
  const c=prepare()[0]
  c.row.audience={audienceCountries:[{label:'India',share:.6},{label:'United States',share:.15},{label:'Unknown',share:.25}],audienceAges:[{label:'18–24',share:.4},{label:'Other',share:.6}]}
  close(single(c,pref('country','India, United States')).value,.75)
  assert.equal(single(c,pref('country','India, Mumbai')).value,null)
  close(single(c,pref('age','18–24')).value,.4)
  assert.deepEqual(intersectionBounds(.6,.4),[0,.4])
  c.row.audience.audienceCountries=[{label:'India',share:.6},{label:'UK',share:.4}]
  close(single(c,pref('distribution','India=50, UK=50')).value,.9)
  assert.equal(single(c,pref('distribution','India=50, Japan=50')).value,null)
})
test('F14–23 canonical evidence, distinct identities, median, percentile and signed growth',()=>{
  const brief=rule(pref('engagement','10'),pref('reel','10000'))
  const reel={...window,metric:'formatViews',format:'Reels',value:8000,evidenceCount:3}
  const c=prepare(makeProfile([rate,reel,rate,reel]))[0]
  assert.deepEqual(results([c],brief)[0].items.map(i=>i.value),[0,.8])
  assert.equal(single(c,pref('reel','1000')).value,1)
  assert.equal(median([4000,5000,6000,7000,100000]),6000)
  assert.equal(midrank([2,4,4,8],4,1),.5);assert.equal(midrank([2,4,4,8],4),null)
  for(const patch of [{metric:'growthPercent'},{metric:'engagementPerFollower'},{denominator:0},{windowDays:7,windowStart:'2026-12-02'},{observedOn:'2026-08-01'},{value:Infinity},{accountId:'another'}]){
    assert.equal(single(prepare(makeProfile([{...rate,...patch}]))[0],pref('engagement','5')).value,null)
  }
  assert.equal(single(prepare(makeProfile([{...reel,evidenceCount:2}]))[0],pref('reel','200')).value,null)
  const growth={...window,metric:'netGrowth',value:-4,observedOn:day}
  assert.equal(single(prepare(makeProfile([growth]))[0],pref('growth','-5')).value,1)
  assert.equal(single(prepare(makeProfile([growth]))[0],pref('growth','5')).value,0)
})
test('F24–27 exact weighted compatibility, missingness bounds, applicability',()=>{
  const items=[.8,.6,.5,.75,.7,.4,.9].map((value,i)=>({group:groups[i],value}))
  const full=summarize(items);close(full.observed,.6725);close(full.lower,full.upper);close(full.coverage,1)
  const partial=summarize(items.map((v,i)=>i===2?{...v,value:null}:v))
  close(partial.coverage,.85);close(partial.lower,.5975);close(partial.upper,.7475);close(partial.observed,.5975/.85)
  assert.deepEqual(summarize(items.map(v=>({...v,value:null}))),{lower:0,upper:1,observed:null,coverage:0})
  close(summarize(items.slice(0,1)).observed,.8)
})
test('F29–36 F44–47 privacy, eligibility, deterministic ranking and all-page retrieval',()=>{
  const brief=rule(pref('category','Finance'),pref('engagement','5'))
  const rows=prepare(makeProfile([rate]),marketplaceCreators)
  assert.equal(results(rows,brief).length,25)
  assert.deepEqual(results(rows,brief),results([...rows].reverse(),brief))
  const inspect=p=>results(prepare(p),brief)
  const visible=inspect(makeProfile([rate]))[0], hidden=inspect(makeProfile([rate],[]))[0]
  assert.ok(visible.score.coverage>hidden.score.coverage)
  assert.deepEqual(inspect({...makeProfile([{...rate,value:200}],[]),diagnostic:'private',marketPriority:99}),[hidden])
  assert.deepEqual(inspect(null),[]);assert.deepEqual(inspect({...profile,handle:'@foreign'}),[])
  const conflict={...marketplaceCreators[0],name:'Conflict'}
  assert.deepEqual(prepare(null,[marketplaceCreators[0],conflict]),[])
  assert.equal(results(prepare(),rule(pref('reel','1000')))[0].group,'insufficient')
  assert.deepEqual(explain(hidden),explain(inspect(profile)[0]))
  assert.deepEqual(results(rows,brief),results(rows,brief))
})
test('F38–43 policy perturbations, top-K and graded ranking metrics',()=>{
  const rows=prepare(profile,marketplaceCreators)
  const s=sensitivity(rows,rule(pref('category','Finance'),pref('engagement','4')),[],day,3)
  assert.equal(s.perturbations.length,28)
  for(const v of s.perturbations) assert.ok(v.jaccard===null||v.jaccard>=0&&v.jaccard<=1)
  close(compareRanks(['a','b','c'],['b','c','d'],3).jaccard,.5)
  const grades=new Map([['a',3],['b',2],['c',1]])
  close(rankingQuality(['a','b','c'],grades,3).ndcg,1)
  assert.ok(rankingQuality(['c','b','a'],grades,3).ndcg<1)
  close(rankingQuality(['a','x','c'],grades,3).precision,2/3)
  assert.deepEqual(rankingQuality([],new Map(),3),{precision:0,recall:null,ndcg:null})
  assert.throws(()=>summarize([{group:'profile',value:.5}],{...policy.weights,profile:-1}))
})

