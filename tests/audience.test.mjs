import test from 'node:test'
import assert from 'node:assert/strict'
import {coverage,hhi,inverseHhi,jensenShannon,normalizedEntropy,proportions,representation,shannonDiversity,shannonEntropy,topShare,totalVariation} from '../lib/audience/statistics.ts'
import {categoryIdentity,definitionVersion} from '../lib/audience/contracts.ts'
import {normalizeDataset} from '../lib/audience/normalization.ts'
import {summarize} from '../lib/audience/distribution.ts'
import {compare} from '../lib/audience/comparison.ts'
import {analyzeAudience,findCell,findComparison,targetMarkets} from '../lib/audience/engine.ts'
import {audienceInsights} from '../lib/audience/insights.ts'
import {legacyProfile} from '../lib/audience/adapters.ts'
import {audienceDemoAsOf,audienceScenarioNames,makeAudienceScenario,scenarioTargets} from '../lib/audience/scenarios.ts'
import {followerDemographics,reachedDemographics} from '../lib/ccb-data.ts'
const close = (actual,expected,tol=1e-6) => assert.ok(actual !== null && Math.abs(actual-expected) <= tol, `expected ${expected}, got ${actual}`)
const owner = {account:'acct',provenance:'measured'}
const window = {periodStart:'2026-11-06',periodEnd:'2026-12-06'}
function ds(categories, over = {}) {
  return {version:definitionVersion,account:'acct',population:'followers',breakdown:['country'],unit:'count',populationTotal:null,reportedTotal:null,
    timeframe:'lifetime',periodStart:null,periodEnd:null,collectedAt:'2026-12-06T06:00:00+05:30',zone:'Asia/Kolkata',provider:'fixture',
    metric:'follower_demographics',apiVersion:null,availability:'available',provenance:'measured',completeness:'exhaustive',truncationLimit:null,
    suppressed:false,categories:Object.entries(categories).map(([label,value])=>value===null?{label,value:null,status:'withheld'}:{label,value}),...over}
}
const reached = (c, over = {}) => ds(c,{population:'reached',metric:'reached_audience_demographics',timeframe:'this_month',...window,...over})
const side = d => { const n = normalizeDataset(d,owner); return {meta:n.meta,summary:summarize(n)} }
const profile = (datasets, provenance='measured') => ({account:'acct',provenance,label:'Fixture',datasets})
// Expected values below were calculated by hand from the definitions, not from the implementation.
test('A. distribution [50,30,20]: proportions, top-k, HHI',()=>{
  const p = proportions([50,30,20])
  ;[0.5,0.3,0.2].forEach((x,i)=>close(p[i],x,1e-12))
  close(topShare(p,1),0.5); close(topShare(p,2),0.8); close(topShare(p,3),1)
  close(hhi(p),0.38); close(inverseHhi(p),2.631579)
})
test('B. equal distribution of four categories',()=>{
  const p = proportions([25,25,25,25])
  close(hhi(p),0.25); close(shannonEntropy(p),1.386294361,1e-9); close(shannonDiversity(p),4,1e-9); close(inverseHhi(p),4); close(normalizedEntropy(p,4),1)
})
test('C. single category',()=>{
  const p = proportions([17])
  assert.equal(hhi(p),1); assert.equal(shannonEntropy(p),0); assert.equal(shannonDiversity(p),1); assert.equal(inverseHhi(p),1)
  assert.equal(normalizedEntropy(p,1),null)
})
test('D/E/F. Jensen-Shannon and total variation reference cases',()=>{
  assert.deepEqual(jensenShannon([0.5,0.5],[0.5,0.5]),{divergence:0,distance:0}); assert.equal(totalVariation([0.5,0.5],[0.5,0.5]),0)
  close(jensenShannon([1,0],[0,1]).distance,1,1e-12); close(totalVariation([1,0],[0,1]),1,1e-12)
  const js = jensenShannon([0.8,0.2],[0.2,0.8])
  close(js.divergence,0.278071905,1e-9); close(js.distance,0.527325,1e-6); close(totalVariation([0.8,0.2],[0.2,0.8]),0.6,1e-12)
})
test('G. representation difference and ratio',()=>{
  const r = representation(0.2,0.5,{minShare:0.02,minCount:20})
  close(r.difference,30,1e-12); close(r.ratio,2.5,1e-12); assert.equal(r.ratioStatus,'available')
})
test('H. partial coverage keeps reported-category and population shares separate',()=>{
  const n = normalizeDataset(ds({IN:40,US:30},{completeness:'top-n',truncationLimit:2,populationTotal:100}),owner)
  const s = summarize(n)
  close(s.coverage,0.7); assert.equal(s.residual,30); close(s.residualShare,0.3); assert.equal(s.basis,'partial')
  assert.equal(s.shareLabel,'share of reported categories')
  close(s.shares[0].reportedShare,0.57142857); close(s.shares[1].reportedShare,0.42857143)
  close(s.shares[0].populationShare,0.4); close(s.shares[1].populationShare,0.3)
  close(s.known.topPopulation[1],0.4); assert.equal(s.known.topPopulation[3],null, 'top-3 cannot be exact with two returned categories')
})
test('statistics reject invalid input instead of returning numbers',()=>{
  for (const v of [[],[0,0],[-1,2],[NaN,1],[Infinity,1]]) assert.equal(proportions(v),null)
  assert.equal(hhi([0.5,0.4]),null); assert.equal(jensenShannon([1],[0.5,0.5]),null); assert.equal(totalVariation([0.6,0.6],[0.5,0.5]),null)
  assert.equal(topShare([0.5,0.5],0),null)
  assert.equal(coverage(70,null,0).state,'unavailable'); assert.equal(coverage(120,100,1).state,'inconsistent')
})
test('representation stability policy',()=>{
  const zero = representation(0,0.1,{minShare:0.02,minCount:20})
  close(zero.difference,10); assert.equal(zero.ratio,null); assert.equal(zero.ratioStatus,'zero baseline')
  const tiny = representation(0.005,0.05,{minShare:0.02,minCount:20})
  close(tiny.difference,4.5); assert.equal(tiny.ratio,null); assert.equal(tiny.ratioStatus,'small baseline')
  assert.equal(representation(0.3,0.4,{minShare:0.02,minCount:20,baselineCount:5}).ratioStatus,'small baseline')
})
test('statistical invariants: symmetry, bounds, normalization and order independence',()=>{
  let seed = 7; const rand = () => (seed = (seed*48271) % 2147483647)/2147483647
  for (let i = 0; i < 200; i++) {
    const k = 2 + i % 9
    const p = proportions(Array.from({length:k},()=>Math.floor(rand()*100)+(i%3?0:1)) .map((x,j)=>j?x:x+1))
    const q = proportions(Array.from({length:k},()=>Math.floor(rand()*100)+1))
    close(p.reduce((a,b)=>a+b,0),1,1e-12)
    const a = jensenShannon(p,q), b = jensenShannon(q,p)
    close(a.distance,b.distance,1e-12); close(totalVariation(p,q),totalVariation(q,p),1e-12)
    for (const v of [a.distance,a.divergence,totalVariation(p,q)]) assert.ok(v >= 0 && v <= 1)
    assert.equal(jensenShannon(p,p).distance,0); assert.equal(totalVariation(p,p),0)
    const order = p.map((_,j)=>j).reverse()
    close(hhi(order.map(j=>p[j])),hhi(p),1e-12); close(shannonEntropy(order.map(j=>p[j])),shannonEntropy(p),1e-12)
    close(jensenShannon(order.map(j=>p[j]),order.map(j=>q[j])).distance,a.distance,1e-12)
  }
})
test('category identity: country codes, aliases, unrecognized labels and cities',()=>{
  for (const label of ['IN','in','India',' india ']) assert.equal(categoryIdentity('country',label).id,'country:IN')
  assert.equal(categoryIdentity('country','UAE').id,'country:AE')
  const unknown = categoryIdentity('country','Atlantis'); assert.equal(unknown.recognized,false); assert.equal(unknown.label,'Atlantis')
  assert.notEqual(categoryIdentity('city','Hyderabad, Telangana').id,categoryIdentity('city','Hyderabad, Sindh').id)
  assert.equal(categoryIdentity('age','13\u201317').id,'age:13-17'); assert.equal(categoryIdentity('gender','U').kind,'unknown')
  assert.equal(categoryIdentity('gender','Unknown').label,'Unspecified'); assert.equal(categoryIdentity('country','  '),null)
})
test('normalization: empty, zero, negative, NaN, infinity and non-integer counts',()=>{
  assert.equal(normalizeDataset(ds({}),owner).state,'insufficient data')
  assert.equal(normalizeDataset(ds({IN:0,US:0}),owner).state,'insufficient data')
  for (const bad of [-1,NaN,Infinity,1.5,'7']) assert.equal(normalizeDataset(ds({IN:bad,US:2}),owner).state,'invalid data',String(bad))
  assert.equal(normalizeDataset(null,owner).state,'invalid data'); assert.equal(normalizeDataset({...ds({IN:1}),version:'x'},owner).state,'invalid data')
})
test('normalization: duplicates, conflicts and totals',()=>{
  const dup = normalizeDataset(ds({},{categories:[{label:'IN',value:5},{label:'India',value:5},{label:'US',value:1}]}),owner)
  assert.equal(dup.state,'available'); assert.equal(dup.issues.duplicates,1); assert.equal(dup.categories.length,2)
  assert.equal(normalizeDataset(ds({},{categories:[{label:'IN',value:5},{label:'India',value:6}]}),owner).state,'invalid data')
  assert.equal(normalizeDataset(ds({IN:50,US:30},{reportedTotal:80}),owner).state,'available')
  assert.equal(normalizeDataset(ds({IN:50,US:30},{reportedTotal:90}),owner).reason,'reported total does not match the categories')
  assert.equal(normalizeDataset(ds({IN:50,US:60},{populationTotal:100}),owner).reason,'categories exceed the population total')
  assert.equal(normalizeDataset(ds({IN:5},{periodStart:'2026-12-06',periodEnd:null}),owner).state,'invalid data')
  assert.equal(normalizeDataset(ds({IN:5},{collectedAt:'2026-12-06'}),owner).state,'invalid data','timestamp needs an offset')
})
test('account and provenance mismatches are rejected',()=>{
  assert.equal(normalizeDataset(ds({IN:5},{account:'other'}),owner).reason,'account mismatch')
  assert.match(normalizeDataset(ds({IN:5},{provenance:'simulated'}),owner).reason,/provenance mismatch/)
  const a = analyzeAudience(profile([ds({IN:5}),ds({US:5},{account:'other'}),ds({US:5},{provenance:'simulated'})]),{asOf:'2026-12-06'})
  assert.equal(a.rejected.length,2); assert.deepEqual(findCell(a,'followers','country').summary.shares.map(s=>s.id),['country:IN'])
})
test('provider-suppressed and withheld categories make the distribution partial',()=>{
  const n = normalizeDataset(ds({IN:60,US:40,AE:null}),owner)
  assert.equal(n.withheld[0].id,'country:AE'); const s = summarize(n)
  assert.equal(s.basis,'partial'); assert.equal(s.shares.every(x=>x.populationShare===null),true); assert.equal(s.known.topPopulation[1],null)
  assert.equal(summarize(normalizeDataset(ds({IN:60,US:40},{suppressed:true}),owner)).basis,'partial')
  assert.equal(normalizeDataset(ds({IN:60,AE:null},{}),owner).state,'available')
  assert.equal(normalizeDataset(ds({},{categories:[{label:'AE',value:5,status:'withheld'}]}),owner).state,'invalid data')
})
test('unknown denominators leave full-population coverage unavailable',()=>{
  const s = summarize(normalizeDataset(ds({IN:60,US:40},{completeness:'unknown'}),owner))
  assert.equal(s.coverageState,'unavailable'); assert.equal(s.coverage,null); assert.equal(s.residual,null)
  assert.equal(s.shares[0].populationShare,null); close(s.known.top[1],0.6)
})
test('percentage inputs keep their denominator semantics',()=>{
  const pop = summarize(normalizeDataset(ds({IN:61.2,US:30.1,AE:6.7},{unit:'percentage',percentBase:'population',completeness:'top-n'}),owner))
  close(pop.coverage,0.98); close(pop.shares[0].populationShare,0.612); assert.equal(pop.residual !== null,true)
  assert.equal(normalizeDataset(ds({IN:61.2,US:30.1},{unit:'percentage',percentBase:'population'}),owner).state,'invalid data','exhaustive percentages must sum to 100')
  assert.equal(normalizeDataset(ds({IN:50.03,US:50.02},{unit:'percentage',percentBase:'population'}),owner).state,'available','rounding tolerance')
  assert.equal(normalizeDataset(ds({IN:61},{unit:'percentage'}),owner).state,'invalid data','percentBase is required')
  const rep = summarize(normalizeDataset(ds({IN:70,US:30},{unit:'percentage',percentBase:'reported-categories',completeness:'top-n',populationTotal:5000}),owner))
  assert.equal(rep.shares[0].populationShare,null,'percentages are never multiplied by an unrelated total')
})
test('mixed units, accounts and provenance cannot be compared',()=>{
  const f = side(ds({IN:50,US:50}))
  const r = side(reached({IN:50,US:50},{unit:'percentage',percentBase:'population',collectedAt:'2026-12-06T06:00:00+05:30'}))
  assert.equal(compare(f,r,'population').reason,'different units or denominators')
  const other = {...side(reached({IN:5})),meta:{...side(reached({IN:5})).meta,account:'other'}}
  assert.equal(compare(f,other,'population').reason,'different accounts')
  const sim = {...side(reached({IN:5})),meta:{...side(reached({IN:5})).meta,provenance:'simulated'}}
  assert.match(compare(f,sim,'population').reason,/simulated/)
  assert.equal(compare(f,side(reached({'18-24':5},{breakdown:['age']})),'population').reason,'different demographic breakdowns')
})
test('population comparison: complete distributions and incompatible periods',()=>{
  const f = side(ds({IN:80,US:20})), r = side(reached({IN:20,US:80}))
  const c = compare(f,r,'population')
  assert.equal(c.state,'available'); assert.equal(c.basis,'complete')
  close(c.distances.totalVariation,0.6); close(c.distances.jsDistance,0.527325); close(c.distances.similarity,0.4)
  close(c.segments.find(s=>s.id==='country:US').difference,60)
  assert.equal(compare(side(ds({IN:5},{collectedAt:'2026-10-01T00:00:00Z'})),r,'population').reason,'the follower snapshot was collected outside the reporting window')
  assert.equal(compare(side(ds({IN:5},{collectedAt:null})),r,'population').reason,'the follower snapshot has no collection date')
  const engaged = side(reached({IN:5},{population:'engaged',metric:'engaged_audience_demographics',timeframe:'this_week',periodStart:'2026-11-29'}))
  assert.equal(compare(r,engaged,'population').reason,'the reporting windows differ')
  const undated = side(reached({IN:5},{periodStart:null,periodEnd:null,timeframe:'unspecified'}))
  assert.equal(compare(f,undated,'population').state,'incompatible comparison')
})
test('categories absent from a complete distribution are zero; absent from a partial one are not reported',()=>{
  const complete = compare(side(ds({IN:100})),side(reached({IN:50,AE:50})),'population')
  const ae = complete.segments.find(s=>s.id==='country:AE')
  assert.equal(ae.baseline,0); close(ae.difference,50); assert.equal(ae.ratio,null); assert.equal(ae.ratioStatus,'zero baseline')
  const limited = compare(side(ds({IN:60,US:20},{completeness:'top-n',populationTotal:100})),side(reached({IN:50,AE:30},{completeness:'top-n',populationTotal:100})),'population')
  assert.equal(limited.basis,'population-shares'); assert.equal(limited.distances,null)
  const us = limited.segments.find(s=>s.id==='country:US'); assert.equal(us.comparison,null); assert.equal(us.difference,null); assert.equal(us.ratioStatus,'not reported')
  close(limited.segments.find(s=>s.id==='country:IN').difference,-10)
  assert.equal(compare(side(ds({IN:60,US:20},{completeness:'top-n'})),side(reached({IN:50},{completeness:'top-n'})),'population').state,'incompatible comparison')
})
test('unspecified gender is preserved and never redistributed',()=>{
  const s = summarize(normalizeDataset(ds({M:110,F:30,U:1562},{breakdown:['gender']}),owner))
  const unknown = s.shares.find(x=>x.id==='gender:unknown')
  assert.equal(unknown.value,1562); close(s.unknownShare,1562/1702); assert.equal(s.known.count,2)
  close(s.known.top[1],110/140,1e-12,'known-gender composition excludes unspecified'); close(s.shares.find(x=>x.id==='gender:male').reportedShare,110/1702)
})
test('joint breakdowns stay separate from marginal breakdowns',()=>{
  const joint = ds({},{breakdown:['age','gender'],categories:[{label:['18-24','F'],value:10},{label:['18-24','M'],value:20},{label:['25-34','U'],value:5}]})
  const n = normalizeDataset(joint,owner); assert.equal(n.state,'available'); assert.equal(n.categories.find(c=>c.id==='age:25-34|gender:unknown').kind,'unknown')
  assert.equal(normalizeDataset({...joint,categories:[{label:'18-24',value:3}]},owner).state,'invalid data')
  const a = analyzeAudience(profile([joint,ds({'18-24':30,'25-34':5},{breakdown:['age']})]),{asOf:'2026-12-06'})
  assert.equal(findCell(a,'followers','age+gender').summary.shares.length,3); assert.equal(findCell(a,'followers','age').summary.shares.length,2)
  assert.equal(findCell(a,'followers','age+gender').summary.known.normalizedEntropy,null)
})
test('history: comparable snapshots, single snapshot and overlapping windows',()=>{
  const early = ds({IN:50,US:50},{collectedAt:'2026-11-06T06:00:00+05:30'}), late = ds({IN:70,US:30})
  const a = analyzeAudience(profile([late,early]),{asOf:'2026-12-06'})
  const h = findCell(a,'followers','country').history
  assert.equal(h.state,'available'); close(h.segments.find(s=>s.id==='country:IN').difference,20); close(h.distances.totalVariation,0.2)
  close(h.changes.hhi,0.58-0.5); close(h.changes.top1,0.2)
  assert.equal(findCell(analyzeAudience(profile([late]),{asOf:'2026-12-06'}),'followers','country').history.state,'insufficient data')
  const overlap = analyzeAudience(profile([reached({IN:5}),reached({IN:7},{periodStart:'2026-10-22',periodEnd:'2026-11-21',collectedAt:'2026-11-21T00:00:00Z'})]),{asOf:'2026-12-06'})
  assert.match(findCell(overlap,'reached','country').history.reason,/overlap/)
  const undated = analyzeAudience(profile([ds({IN:5},{collectedAt:null}),ds({IN:7})]),{asOf:'2026-12-06'})
  assert.equal(findCell(undated,'followers','country').state,'invalid data')
})
test('retention and future dates',()=>{
  const a = analyzeAudience(profile([ds({IN:5},{collectedAt:'2026-09-01T00:00:00Z'}),ds({IN:5},{collectedAt:'2026-12-08T00:00:00Z'})]),{asOf:'2026-12-06'})
  assert.deepEqual(a.rejected.map(r=>r.reason),['outside the rolling 60-day detailed retention window','dated after the analysis date'])
  assert.equal(findCell(a,'followers','country').state,'not collected')
})
test('unavailable demographic comparisons keep their provider state',()=>{
  const a = analyzeAudience(makeAudienceScenario('Missing engaged demographics'),{asOf:audienceDemoAsOf})
  assert.equal(findCell(a,'engaged','country').state,'provider withheld')
  assert.equal(findComparison(a,'followers','engaged','country').result.state,'provider withheld')
  assert.equal(findComparison(a,'followers','reached','country').result.state,'available')
  assert.equal(normalizeDataset(ds({IN:4},{availability:'provider-withheld'}),owner).state,'invalid data','unavailable records cannot carry values')
})
test('invalid observations cannot produce an available result',()=>{
  const a = analyzeAudience(profile([ds({IN:5,US:-3})]),{asOf:'2026-12-06'})
  const cell = findCell(a,'followers','country'); assert.equal(cell.state,'invalid data'); assert.equal(cell.summary,null)
  assert.equal(analyzeAudience(profile([ds({IN:5})]),{asOf:'bad'}).status,'invalid data')
  assert.equal(analyzeAudience({account:'acct',provenance:'derived',datasets:[]},{asOf:'2026-12-06'}).status,'invalid data')
})
test('Wealthcrafter sample: descriptive only, no fabricated windows or denominators',()=>{
  const w = legacyProfile({account:'creator-owner',label:'Wealthcrafter',provider:'meta-instagram',sources:{followers:followerDemographics,reached:reachedDemographics}})
  const a = analyzeAudience(w,{asOf:'2026-12-06'})
  const f = findCell(a,'followers','country').summary
  assert.equal(f.shares[0].label,'Bangladesh'); assert.equal(f.shares[0].value,1361); assert.equal(f.basis,'partial')
  assert.equal(f.coverage,null); assert.equal(f.shares[0].populationShare,null)
  assert.equal(findCell(a,'reached','country').summary.shares[0].value,1460)
  assert.equal(findCell(a,'followers','gender').summary.shares.find(s=>s.kind==='unknown').value,1562)
  assert.equal(findCell(a,'engaged','country').state,'not collected'); assert.equal(findCell(a,'followers','city').state,'not collected')
  assert.equal(findComparison(a,'followers','reached','country').result.state,'incompatible comparison')
  const ids = audienceInsights(a).map(i=>i.id)
  assert.ok(!ids.some(id=>id.startsWith('representation')),'no follower-vs-reached representation claim without compatible timing')
  assert.ok(ids.includes('gender-unspecified') && ids.includes('comparison-incompatible'))
  assert.equal(w.datasets.every(d=>d.collectedAt===null && d.timeframe==='unspecified' && d.populationTotal===null),true)
})
test('deterministic insights with required fields and cautious language',()=>{
  for (const name of audienceScenarioNames) {
    const p = makeAudienceScenario(name), targets = scenarioTargets[name] ?? []
    const first = audienceInsights(analyzeAudience(p,{asOf:audienceDemoAsOf}),{targets})
    const shuffled = audienceInsights(analyzeAudience({...p,datasets:[...p.datasets].reverse()},{asOf:audienceDemoAsOf}),{targets})
    assert.deepEqual(shuffled,first,name)
    assert.ok(first.length >= 1 && first.length <= 6,name)
    for (const i of first) {
      for (const key of ['id','category','title','population','dimension','period','explanation','action','provenance']) assert.ok(typeof i[key]==='string' && i[key].length,name+' '+key)
      assert.ok(i.limitations.length && Array.isArray(i.metrics)); assert.equal(i.provenance,'Simulated example data')
      assert.doesNotMatch(i.title+i.explanation+i.action,/fake|fraud|guarantee|will grow|likely to buy|caused/i)
    }
    assert.equal(new Set(first.map(i=>i.id)).size,first.length)
  }
})
test('scenario insights match their intended evidence',()=>{
  const ids = name => audienceInsights(analyzeAudience(makeAudienceScenario(name),{asOf:audienceDemoAsOf}),{targets:scenarioTargets[name]??[]}).map(i=>i.id)
  assert.ok(ids('Strong geographic concentration').includes('geography-concentration'))
  assert.ok(ids('Broad geographic diversity').includes('geography-spread'))
  assert.ok(ids('Emerging target market').includes('representation-followers-reached-country:AE'))
  assert.ok(ids('Composition change over time').some(id=>id.startsWith('change-')))
  assert.ok(ids('Predominantly unspecified gender').includes('gender-unspecified'))
  assert.ok(ids('Incompatible reporting periods').includes('comparison-incompatible'))
  assert.ok(!ids('Identical follower and reached distributions').some(id=>id.startsWith('representation')))
  const age = audienceInsights(analyzeAudience(makeAudienceScenario('Different follower and reached distributions'),{asOf:audienceDemoAsOf}))
  assert.ok(!age.some(i=>/13.17|gender/i.test(i.id)),'no minor or gender-targeted recommendations')
  const identical = analyzeAudience(makeAudienceScenario('Identical follower and reached distributions'),{asOf:audienceDemoAsOf})
  assert.equal(findComparison(identical,'followers','reached','country').result.distances.totalVariation,0)
})
test('target markets are descriptive and do not treat unreported markets as zero',()=>{
  const a = analyzeAudience(makeAudienceScenario('Unknown population total'),{asOf:audienceDemoAsOf})
  const [gb,bad] = targetMarkets(a,['GB','Narnia'])
  assert.equal(bad.valid,false); assert.equal(gb.populations.find(r=>r.population==='followers').reportedShare,null)
  const b = analyzeAudience(makeAudienceScenario('Emerging target market'),{asOf:audienceDemoAsOf})
  const [ae] = targetMarkets(b,['United Arab Emirates'])
  close(ae.populations.find(r=>r.population==='reached').populationShare,0.14); close(ae.reachedVsFollowers.difference,10)
  close(ae.reachedVsFollowers.ratio,3.5)
})
