import test from 'node:test'
import assert from 'node:assert/strict'
import {aggregateRates,change,concentration,midrankPercentile,rate,robust} from '../lib/engagement/statistics.ts'
import {composition} from '../lib/engagement/composition.ts'
import {rateDefinitions} from '../lib/engagement/contracts.ts'
import {analyzeEngagement} from '../lib/engagement/engine.ts'
import {personalPercentile} from '../lib/engagement/media.ts'
import {engagementInsights} from '../lib/engagement/insights.ts'
import {legacyEngagementProfile} from '../lib/engagement/adapters.ts'
import {engagementDemoAsOf,engagementScenarioNames,makeEngagementScenario} from '../lib/engagement/scenarios.ts'
const close = (actual,expected,tol=1e-6) => assert.ok(actual !== null && actual !== undefined && Math.abs(actual-expected) <= tol, `expected ${expected}, got ${actual}`)
const V = 'cr04-engagement-v1'
const W30 = ['2026-11-06','2026-12-06'], P30 = ['2026-10-07','2026-11-06']
const profile = (accountObservations=[], media=[], over={}) => ({account:'acct',provenance:'measured',label:'Fixture',zone:'UTC',
  componentSemantics:{account:'exhaustive',media:'exhaustive'},accountObservations,media,...over})
const acct = (metric,[start,stop],value,over={}) => ({version:V,account:'acct',scope:'account',metric,metricId:metric,value,availability:value===null?'not-collected':'available',
  periodStart:start,periodEnd:stop,batch:null,zone:'UTC',collectedAt:'2026-12-06T00:00:00Z',provider:'fixture',apiVersion:null,provenance:'measured',paidScope:'organic',...over})
const window = (w, values, over) => Object.entries(values).map(([m,v]) => acct(m,w,v,over))
const post = (id,publishedAt,metrics,over={}) => ({version:V,account:'acct',scope:'media',mediaId:id,format:'reel',publishedAt,collectedAt:'2026-12-05T20:00:00Z',
  observation:'lifetime',ageHours:null,paidScope:'organic',provider:'fixture',apiVersion:null,provenance:'measured',metrics,followers:null,followersBasis:null,...over})
const day = n => `2026-11-${String(n).padStart(2,'0')}T12:00:00Z`
const run = (p,o={}) => analyzeEngagement(p,{asOf:'2026-12-06',period:30,definition:'reach',basis:'lifetime',...o})
// Expected values are calculated by hand from the definitions.
test('A. account-level rates from one compatible window',()=>{
  const w = run(profile(window(W30,{reach:1000,accountsEngaged:250,totalInteractions:400,views:2000}))).periodComparison.current
  close(w.engagedShare.value,25); close(w.intensity.value,40); close(w.per100Views.value,20); close(w.perThousandViews,200)
})
test('B. interactions above reach are not clamped',()=>{
  const a = run(profile(window(W30,{reach:100,totalInteractions:180})))
  close(a.periodComparison.current.intensity.value,180)
  assert.ok(engagementInsights(a).some(i=>i.id==='intensity-above-100'))
  const e = run(profile(window(W30,{reach:100,accountsEngaged:120}))).periodComparison.current.engagedShare
  close(e.value,120); assert.equal(e.exceedsReach,true); assert.match(e.reason,/subset/)
})
test('C. mean, median and exposure-weighted aggregation',()=>{
  const g = aggregateRates([{numerator:100,denominator:1000},{numerator:200,denominator:10000}])
  assert.deepEqual(g.rates,[10,2]); close(g.mean,6); close(g.median,6); close(g.weighted,2.727272727,1e-9); assert.equal(g.denominator,11000)
  const c = run(profile([],[post('a',day(10),{reach:1000,totalInteractions:100}),post('b',day(12),{reach:10000,totalInteractions:200})])).current
  close(c.aggregate.mean,6); close(c.aggregate.weighted,2.727272727,1e-9); assert.match(rateDefinitions.reach.summed,/not unique accounts/)
})
test('D. robust baseline with type-7 quantiles',()=>{
  const s = robust([34,4,2,6,4])
  assert.equal(s.mean,10); assert.equal(s.median,4); assert.equal(s.mad,2); assert.equal(s.q1,4); assert.equal(s.q3,6); assert.equal(s.iqr,2)
  assert.equal(s.min,2); assert.equal(s.max,34); assert.equal(s.p10,null,'percentiles need at least 10 values')
})
test('E. contribution concentration',()=>{
  const c = concentration([800,100,100])
  close(c.top1,0.8); close(c.hhi,0.66); close(c.effective,1.5151515); close(c.top3,1)
  assert.equal(concentration([0,0,0]),null); assert.equal(concentration([]),null)
})
test('F. midrank personal percentile',()=>{
  assert.equal(midrankPercentile([2,4,4,8],4),50); assert.equal(midrankPercentile([2,4,4,8],1),0); assert.equal(midrankPercentile([2,4,4,8],9),100)
  assert.equal(midrankPercentile([],4),null)
})
test('G. period comparison: percentage points versus relative change',()=>{
  const g = change(4,6,'rate'); assert.equal(g.absolute,2); assert.equal(g.relative,50); assert.equal(g.unit,'percentage points')
  const a = run(profile([...window(P30,{reach:1000,totalInteractions:40}),...window(W30,{reach:1000,totalInteractions:60})]))
  assert.equal(a.periodComparison.state,'available'); close(a.periodComparison.changes.intensity.absolute,2); close(a.periodComparison.changes.intensity.relative,50)
})
test('H. composition from a compatible complete total',()=>{
  const c = composition([{total:100,comps:{likes:60,comments:10,saves:20,shares:10,replies:'unsupported',reposts:'unsupported'}}],'exhaustive')
  assert.equal(c.basis,'provider total'); assert.equal(c.base,100); assert.equal(c.remainder,null)
  assert.deepEqual(Object.fromEntries(c.items.filter(i=>i.share!==null).map(i=>[i.component,i.share])),{likes:0.6,comments:0.1,shares:0.1,saves:0.2})
  assert.equal(c.items.find(i=>i.component==='replies').status,'unsupported')
})
test('component totals: discrepancy, unclassified remainder, derived total and incomplete subtotal',()=>{
  const comps = {likes:60,comments:10,saves:10,shares:10,replies:'unsupported',reposts:'unsupported'}
  const ex = composition([{total:100,comps}],'exhaustive'); assert.deepEqual(ex.remainder,{value:10,kind:'discrepancy'}); assert.equal(ex.items[0].share,0.6)
  assert.equal(composition([{total:100,comps}],'partial').remainder.kind,'unclassified')
  assert.equal(composition([{total:80,comps}],'exhaustive').remainder.value,-10)
  const derived = composition([{total:null,comps}],'exhaustive'); assert.equal(derived.basis,'derived total'); assert.equal(derived.base,90)
  const partial = composition([{total:null,comps:{likes:60,comments:10,saves:null,shares:null,replies:null,reposts:null}}],'exhaustive')
  assert.equal(partial.basis,'classified subtotal'); assert.equal(partial.base,70); assert.match(partial.reason,/classified/)
  const w = run(profile(window(W30,{reach:1000,likes:60,comments:10}))).periodComparison.current
  assert.equal(w.interactions.value,null,'an incomplete subtotal is never the interaction total'); assert.equal(w.interactions.classifiedSubtotal,70)
  assert.equal(w.intensity.value,null); assert.match(w.intensity.reason,/classified subtotal/); close(w.perThousandReach.likes,60)
})
test('empty observations, missing values and zero denominators',()=>{
  const empty = run(profile())
  assert.equal(empty.status,'not collected'); assert.equal(empty.current,null); assert.equal(empty.periodComparison.state,'not collected')
  assert.equal(rate(5,0),null); assert.equal(rate(null,10),null); assert.equal(rate(5,-1),null)
  const a = run(profile(window(W30,{reach:0,totalInteractions:0,views:0}),[post('z',day(10),{reach:0,totalInteractions:0}),post('m',day(11),{reach:500,totalInteractions:null})]))
  assert.equal(a.periodComparison.current.intensity.value,null); assert.match(a.periodComparison.current.intensity.reason,/zero/)
  const items = a.current.items
  assert.match(items.find(i=>i.id==='z').reason,/zero/); assert.equal(items.find(i=>i.id==='m').interactions,null); assert.match(items.find(i=>i.id==='m').reason,/not collected/)
  assert.equal(a.current.state,'insufficient data'); assert.doesNotMatch(JSON.stringify(a),/NaN|Infinity/)
})
test('invalid values and timestamps are rejected',()=>{
  for (const bad of [-1,1.5,NaN,Infinity,'5']) assert.equal(run(profile([acct('reach',W30,bad)])).rejected.length,1,String(bad))
  const r = run(profile([],[post('n',day(10),{reach:-5}),post('t','2026-11-10',{reach:5}),post('b',day(10),{reach:5},{collectedAt:'2026-11-09T00:00:00Z'}),
    post('f',day(10),{reach:5},{collectedAt:'2026-12-07T00:00:00Z'}),post('x',day(10),{reach:5,impressions:3})]))
  assert.deepEqual(r.rejected.map(x=>x.reason),['metric values must be nonnegative integers, null, unsupported or withheld','invalid timestamp','collected before publication','collected after the analysis date','metric values must be nonnegative integers, null, unsupported or withheld'])
  assert.equal(run(profile([acct('reach',W30,null,{availability:'available'})])).rejected[0].reason,'value must be a nonnegative integer count')
  assert.equal(run(profile([acct('reach',W30,4,{availability:'provider-withheld'})])).rejected[0].reason,'unavailable record carries a value')
})
test('conflicting duplicates are removed, identical duplicates collapsed',()=>{
  const a = run(profile([acct('reach',W30,1000),acct('reach',W30,1200),acct('totalInteractions',W30,50),acct('totalInteractions',W30,50)]))
  assert.equal(a.issues.accountConflicts,1); assert.equal(a.issues.duplicates,1)
  const w = a.periodComparison.current; assert.equal(w.values.reach,undefined); assert.equal(w.intensity.value,null)
  const m = run(profile([],[post('a',day(10),{reach:100,totalInteractions:5}),post('a',day(10),{reach:100,totalInteractions:6})]))
  assert.equal(m.issues.mediaConflicts,1); assert.equal(m.pool.length,0)
})
test('unique account reach is never replaced by summed post reach',()=>{
  const a = run(profile(window(W30,{reach:1500,totalInteractions:150}),[post('a',day(10),{reach:1000,totalInteractions:50}),post('b',day(11),{reach:1000,totalInteractions:50})]))
  close(a.periodComparison.current.intensity.value,10); assert.equal(a.current.aggregate.denominator,2000); close(a.current.aggregate.weighted,5)
})
test('cumulative lifetime snapshots are not double counted',()=>{
  const a = run(profile([],[post('a',day(10),{reach:800,totalInteractions:50},{collectedAt:'2026-11-20T00:00:00Z'}),post('a',day(10),{reach:1000,totalInteractions:80})]))
  assert.equal(a.issues.superseded,1); assert.equal(a.current.eligible.length,1); assert.equal(a.current.aggregate.numerator,80)
})
test('account and provenance mismatches are rejected; simulated data never mixes in',()=>{
  const a = run(profile([acct('reach',W30,5,{account:'other'}),acct('reach',W30,5,{provenance:'simulated'}),acct('reach',W30,5,{zone:'Asia/Kolkata'})],[post('a',day(10),{reach:5},{provenance:'simulated'})]))
  assert.deepEqual(a.rejected.map(r=>r.reason),['account mismatch','provenance mismatch: simulated and measured records cannot be combined','reporting timezone differs from the profile','provenance mismatch: simulated and measured records cannot be combined'])
  assert.equal(a.status,'invalid data')
})
test('incompatible and unsupported periods',()=>{
  const misaligned = run(profile([...window(W30,{reach:1000,totalInteractions:50}),...window(['2026-10-08','2026-11-07'],{reach:1000,totalInteractions:40})]))
  assert.equal(misaligned.periodComparison.state,'not collected','an overlapping window is not a previous period')
  const sixty = run(profile(window(['2026-10-07','2026-12-06'],{reach:1000,totalInteractions:50})),{period:60})
  assert.equal(sixty.periodComparison.state,'unsupported'); assert.equal(sixty.periodAvailable[60],true); assert.equal(sixty.periodAvailable[7],false)
  const defs = run(profile([...window(P30,{reach:1000,totalInteractions:40}),...window(W30,{reach:1000}),acct('totalInteractions',W30,60,{metricId:'total_interactions_v2'})]))
  assert.equal(defs.periodComparison.changes.intensity,null); assert.ok(defs.periodComparison.notes.length)
  assert.equal(run(profile([acct('reach',['2026-09-01','2026-10-01'],5)])).rejected[0].reason,'outside the rolling 60-day retention window')
})
test('paid and organic scopes are never combined',()=>{
  const a = run(profile([...window(P30,{reach:1000,totalInteractions:40},{paidScope:'organic-and-paid'}),...window(W30,{reach:1000,totalInteractions:60})]))
  assert.equal(a.periodComparison.state,'incompatible comparison')
  const m = run(profile([],[post('a',day(10),{reach:100,totalInteractions:5}),post('b',day(11),{reach:100,totalInteractions:9},{paidScope:'organic-and-paid'})]))
  assert.equal(m.current.eligible.length,1); assert.match(m.current.items.find(i=>i.id==='b').reason,/scope/)
})
test('zero previous-period value and zero MAD',()=>{
  const z = change(0,5,'count'); assert.equal(z.absolute,5); assert.equal(z.relative,null)
  const s = robust([3,3,3,3,3]); assert.equal(s.mad,0); assert.equal(s.iqr,0)
  const a = run(profile([...window(P30,{reach:1000,totalInteractions:0}),...window(W30,{reach:1000,totalInteractions:30})]))
  assert.equal(a.periodComparison.changes.totalInteractions.relative,null); close(a.periodComparison.changes.intensity.absolute,3)
})
const series = (n, rateFor, over = {}) => Array.from({length:n},(_,k)=>post('p'+k,day(7+2*k),{reach:1000,totalInteractions:rateFor(k)*10},{collectedAt:'2026-12-05T20:00:00Z',...over}))
test('personal percentile: minimum baseline, leave-one-out and no future leakage',()=>{
  const four = run(profile([],series(4,k=>k+1)))
  const few = personalPercentile(four.pool,'p3','organic'); assert.equal(few.state,'insufficient data'); assert.equal(few.baseline,3)
  const six = run(profile([],series(6,k=>k<5?k+1:6)))
  const p = personalPercentile(six.pool,'p5','organic'); assert.equal(p.baseline,5); assert.equal(p.percentile,100,'self excluded; 91.67 if included')
  const middle = personalPercentile(run(profile([],[...series(6,k=>k+1),post('late',day(25),{reach:1000,totalInteractions:999})])).pool,'p5','organic')
  assert.equal(middle.baseline,5,'posts published later are not in the baseline')
  const leak = run(profile([],[...series(5,k=>k+1,{collectedAt:'2026-12-05T23:00:00Z'}),post('sel',day(20),{reach:1000,totalInteractions:30},{collectedAt:'2026-12-05T10:00:00Z'})]))
  const l = personalPercentile(leak.pool,'sel','organic'); assert.equal(l.state,'insufficient data'); assert.equal(l.baseline,0,'observations collected after the selected item are excluded')
})
test('content ages: equal, unequal and fixed-age snapshots',()=>{
  const near = run(profile([],[post('a',day(10),{reach:100,totalInteractions:5}),post('b','2026-11-11T12:00:00Z',{reach:100,totalInteractions:5})]))
  assert.equal(near.current.ages.spread,24); assert.equal(near.current.ages.compatible,true)
  const far = run(profile([],[post('a',day(10),{reach:100,totalInteractions:5}),post('b',day(20),{reach:100,totalInteractions:5})]))
  assert.equal(far.current.ages.compatible,false); assert.ok(engagementInsights(far).every(i=>i.id!=='format-reel'))
  const fixed = post('a',day(10),{reach:100,totalInteractions:5},{observation:'fixed-age',ageHours:24,collectedAt:'2026-11-11T12:30:00Z'})
  const f = run(profile([],[fixed,post('b',day(20),{reach:100,totalInteractions:9},{observation:'fixed-age',ageHours:24,collectedAt:'2026-11-21T12:00:00Z'})]),{basis:24})
  assert.equal(f.current.eligible.length,2); assert.equal(f.current.ages.compatible,true); assert.deepEqual(f.fixedAge,[{hours:24,items:2}])
  assert.equal(run(profile([],[{...fixed,collectedAt:'2026-11-11T18:00:00Z'}]),{basis:24}).rejected[0].reason,'incorrect observation age for a fixed-age snapshot')
  const none = run(profile([],[post('a',day(10),{reach:100,totalInteractions:5})]),{basis:168})
  assert.equal(none.current,null); assert.match(engagementInsights(none).find(i=>i.id==='data-limitations').explanation,/fixed-age/)
})
test('unsupported media metrics and follower denominators',()=>{
  const story = post('s',day(10),{reach:100,views:'unsupported',totalInteractions:10,saves:'unsupported',shares:'unsupported'},{format:'story'})
  const v = run(profile([],[story]),{definition:'views'}); assert.equal(v.current.items[0].reason,'Views is unsupported for stories')
  const r = run(profile([],[story])); assert.equal(r.current.items[0].savesStatus,'unsupported'); assert.equal(r.current.items[0].saves1000,null); assert.equal(r.current.saveMedian,null)
  const fol = run(profile([],[post('a',day(10),{reach:100,totalInteractions:10},{followers:500,followersBasis:'at-observation'}),post('b',day(11),{reach:100,totalInteractions:10},{followers:500,followersBasis:'current-snapshot'})]),{definition:'followers'})
  close(fol.current.items.find(i=>i.id==='a').rate,2); assert.match(fol.current.items.find(i=>i.id==='b').reason,/current snapshot/)
  assert.equal(run(profile([],[post('a',day(10),{reach:5},{followers:500})])).rejected[0].reason,'invalid follower denominator')
})
test('Wealthcrafter sample: raw values, within-batch rates and no fabricated windows',()=>{
  const p = legacyEngagementProfile({account:'creator-owner',label:'W',snapshot:{reach:489,views:5374,totalInteractions:75,profileVisits:74,followers:1794},
    interactionTypes:{likes:68,comments:1,shares:2,saves:1,reposts:1,replies:0},content:[]})
  const a = analyzeEngagement(p,{asOf:'2026-12-06',period:30,definition:'reach',basis:'lifetime'})
  assert.deepEqual(a.periodAvailable,{7:false,14:false,30:false,60:false}); assert.equal(a.current,null); assert.equal(a.followers.value,1794); assert.equal(a.followers.dated,false)
  const snap = a.undated.find(w=>w.key.startsWith('batch:account-snapshot')), types = a.undated.find(w=>w.key.startsWith('batch:interaction-types'))
  close(snap.intensity.value,75/489*100); close(snap.per100Views.value,75/5374*100); assert.equal(snap.engagedShare.value,null); assert.match(snap.engagedShare.reason,/not collected/)
  assert.equal(types.composition.basis,'classified subtotal'); assert.equal(types.composition.base,73); assert.equal(types.intensity.value,null)
  assert.ok(p.accountObservations.every(r=>r.periodStart===null && r.collectedAt===null))
})
const snapshot = a => JSON.stringify({w:a.windows,u:a.undated,pc:a.periodComparison,c:a.current,pv:a.previous,cc:a.cohortComparison,r:a.rejected.length})
test('deterministic, order-independent insights across all scenarios',()=>{
  for (const name of engagementScenarioNames) for (const period of [7,30,60]) {
    const p = makeEngagementScenario(name), o = {asOf:engagementDemoAsOf,period,definition:'reach',basis:'lifetime'}
    const a = analyzeEngagement(p,o), b = analyzeEngagement({...p,accountObservations:[...p.accountObservations].reverse(),media:[...p.media].reverse()},o)
    assert.equal(snapshot(a),snapshot(b),name); assert.deepEqual(engagementInsights(a),engagementInsights(b),name)
    const ins = engagementInsights(a)
    assert.ok(ins.length >= 1 && ins.length <= 6, name)
    for (const i of ins) {
      for (const k of ['id','category','title','definition','period','sample','explanation','action','provenance']) assert.ok(typeof i[k]==='string' && i[k].length, name+' '+k)
      assert.ok(i.evidence.length && i.limitations.length); assert.equal(i.provenance,'Simulated example data')
      assert.doesNotMatch(i.title+i.explanation+i.action,/fake|fraud|significan|guarantee|viral|purchase intent|caused/i)
    }
    assert.equal(new Set(ins.map(i=>i.id)).size,ins.length)
  }
})
test('scenario insights match their intended evidence',()=>{
  const ids = (name,o={}) => engagementInsights(analyzeEngagement(makeEngagementScenario(name),{asOf:engagementDemoAsOf,period:30,definition:'reach',basis:'lifetime',...o})).map(i=>i.id)
  assert.ok(ids('Highly concentrated interactions').includes('concentration'))
  assert.ok(ids('Improving engagement').includes('rate-up-reach-down'))
  assert.ok(ids('Declining engagement').includes('interactions-up-rate-down'))
  assert.ok(ids('Strong save and share intensity').includes('action-intensity'))
  assert.ok(ids('Different content formats').includes('format-carousel'))
  assert.ok(ids('Interactions exceeding reach').includes('intensity-above-100'))
  assert.ok(ids('Missing and incompatible observations').includes('data-limitations'))
  assert.ok(!ids('Stable engagement').includes('concentration'))
  const zero = analyzeEngagement(makeEngagementScenario('Zero denominators'),{asOf:engagementDemoAsOf,period:7,definition:'reach',basis:'lifetime'})
  assert.equal(zero.periodComparison.current.intensity.value,null); assert.match(zero.periodComparison.current.intensity.reason,/zero/)
})
