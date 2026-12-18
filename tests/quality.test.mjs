import test from 'node:test'
import assert from 'node:assert/strict'
import {concentration,jensenShannon,modifiedZ,persistence,reconcile,reconciliationTolerance,totalVariation} from '../lib/audience-quality/statistics.ts'
import {analyzeQuality,evaluateQuality,prepareQualityInputs,validateEvents} from '../lib/audience-quality/engine.ts'
import {synthesize} from '../lib/audience-quality/synthesis.ts'
import {indicator} from '../lib/audience-quality/indicator.ts'
import {legacyQualityProfile} from '../lib/audience-quality/adapters.ts'
import {makeQualityScenario,qualityDemoAsOf,qualityScenarioNames} from '../lib/audience-quality/scenarios.ts'
import {authenticityStatus,dayNumber} from '../lib/audience-quality/contracts.ts'
import {definitions,isoDay} from '../lib/growth/contracts.ts'
import {legacyProfile} from '../lib/audience/adapters.ts'
import {legacyEngagementProfile} from '../lib/engagement/adapters.ts'
import {legacyContentProfile} from '../lib/content-intelligence/adapters.ts'
import {followerDemographics,reachedDemographics} from '../lib/ccb-data.ts'
const close = (a,e,t=1e-6) => assert.ok(a !== null && a !== undefined && Math.abs(a-e) <= t, `expected ${e}, got ${a}`)
const run = (name, period=30) => analyzeQuality(makeQualityScenario(name), qualityDemoAsOf, period)
const ind = (a,id) => a.indicators.find(i=>i.id===id)
// Expected values are calculated by hand from the definitions.
test('A/B. modified Z-score with raw MAD',()=>{
  const r = modifiedZ(10,[1,2,3,4,5]); assert.equal(r.state,'score'); assert.equal(r.median,3); assert.equal(r.mad,1); close(r.z,4.72142825,1e-8)
  close(modifiedZ(-4,[5,4,3,2,1]).z,-4.72142825,1e-8)
  assert.equal(modifiedZ(10,[1,2,3],10).state,'insufficient','creator-facing minimum baseline')
})
test('C. flat baseline: no numeric score, labelled deviation',()=>{
  const r = modifiedZ(12,[5,5,5,5,5]); assert.equal(r.state,'flat'); assert.equal(r.deviation,7); assert.equal(r.outside,true); assert.equal('z' in r,false)
  const same = modifiedZ(5,[5,5,5,5,5]); assert.equal(same.state,'flat'); assert.equal(same.deviation,0); assert.equal(same.outside,false)
  assert.equal(modifiedZ(1,[0,0,0,0,1,2]).outside,false,'inside the observed baseline range is not flagged')
})
test('D/E. follower-flow reconciliation',()=>{
  assert.deepEqual(reconcile(1000,1050,80,30),{observed:50,reported:50,residual:0})
  assert.equal(reconcile(1000,1055,80,30).residual,5); assert.equal(reconcile(1000,null,80,30),null)
  assert.equal(reconciliationTolerance(80,30),2); assert.ok(Math.abs(5) > reconciliationTolerance(80,30))
})
test('F. distribution comparison reuses C02 and is not an accusation',()=>{
  close(totalVariation([0.8,0.2],[0.2,0.8]),0.6,1e-12); close(jensenShannon([0.8,0.2],[0.2,0.8]).distance,0.527325,1e-6)
  const a = run('Different follower and reached compositions'), c = ind(a,'composition-followers-reached-country')
  assert.equal(c.state,'available'); assert.equal(c.notable,true); assert.equal(c.kind,'descriptive'); assert.notEqual(a.overall,'investigate','a composition difference is never a flag')
})
test('G. concentration reuses C03',()=>{
  const k = concentration([800,100,100]); close(k.top1,0.8); close(k.hhi,0.66); close(k.effective,1.5151515)
})
test('H. persistence over non-overlapping intervals',()=>{
  const p = persistence([true,false,false,true,false,true,false,false,false,false]); assert.equal(p.evaluated,10); assert.equal(p.flagged,3); close(p.fraction,0.3,1e-12)
  const m = persistence([true,null,true,true,null,false]); assert.equal(m.evaluated,4); assert.equal(m.flagged,3); assert.equal(m.longestRun,2,'missing intervals break runs and are not counted as normal')
  assert.equal(persistence([null,null]).fraction,null)
})
test('I. all evidence unavailable gives insufficient evidence, never a healthy result',()=>{
  const p = {account:'acct',provenance:'measured',label:'Empty',growth:null,audience:null,engagement:null,content:null,events:[]}
  const a = analyzeQuality(p,'2026-12-06',30)
  assert.equal(a.overall,'insufficient'); assert.equal(a.findings.some(f=>f.kind==='investigate'),false)
  assert.ok(a.summaries.every(s=>s.investigate===0)); assert.doesNotMatch(JSON.stringify(a),/authentic(?!ity)|genuine audience|healthy|verified real/i)
})
test('J. evidence families: top-post share and HHI count once',()=>{
  const a = run('Concentrated engagement'), top = ind(a,'engagement-top-share'), hhi = ind(a,'engagement-hhi')
  assert.equal(top.family,hhi.family); const s = a.summaries.find(x=>x.dimension==='engagement')
  assert.equal(s.indicators - s.families >= 1,true,'two indicators, one family'); assert.equal(a.findings.filter(f=>f.family==='engagement-concentration').length,1)
  const syn = synthesize([indicator({account:'a',provenance:'p'},{id:'x1',dimension:'engagement',family:'f',kind:'descriptive',metric:'m',definition:'d',algorithm:'a',window:'w',state:'available',interpretation:'i',action:'x'}),
    indicator({account:'a',provenance:'p'},{id:'x2',dimension:'engagement',family:'f',kind:'descriptive',metric:'m',definition:'d',algorithm:'a',window:'w',state:'available',interpretation:'i',action:'x'})],[])
  assert.equal(syn.summaries.find(s=>s.dimension==='engagement').families,1)
  assert.equal(syn.summaries.find(s=>s.dimension==='engagement').screened,0,'descriptive availability is not a screened check')
})
const growthRows = (changes, o={}) => {
  const ctx = {account:'acct',zone:'UTC',source:'fixture',provenance:'measured'}, end = dayNumber('2026-12-06'), start = end-60, rows = []
  const add = (metric,a,b,value) => { const [unit,aggregation] = definitions[metric]; rows.push({...ctx,metric,unit,aggregation,scope:'account',version:1,start:isoDay(a),end:isoDay(b),observedAt:isoDay(b)+'T00:00:00Z',availability:'available',value}) }
  let t = 1000
  for (let i = 0; i <= 60; i++) { if (i) t += changes(i-1); if (!o.skip?.(i)) add('followers',start+i,start+i,t); if (i<60 && o.flows) { add('follows',start+i,start+i+1,changes(i)+5); add('unfollows',start+i,start+i+1,5) } }
  return {context:ctx,records:rows}
}
const quality = (growth, extra={}) => ({account:'acct',provenance:'measured',label:'F',growth,audience:null,engagement:null,content:null,events:[],...extra})
test('baseline self-exclusion and no future leakage',()=>{
  const g = growthRows(i => i===50 ? 200 : 3 + (i%3))
  const a = analyzeQuality(quality(g),'2026-12-06',30), spike = a.days.find(d=>d.change===200)
  assert.ok(spike.flagged); assert.ok(spike.baselineTo < spike.date,'baseline ends before the evaluated day')
  const after = a.days.find(d=>d.date > spike.date); assert.equal(after.result.median <= 5,true,'the spike stays in later baselines but cannot dominate the median')
  // Changing a later day does not change an earlier day's result.
  const g2 = growthRows(i => i===50 ? 200 : i===58 ? 999 : 3 + (i%3)), b = analyzeQuality(quality(g2),'2026-12-06',30)
  assert.deepEqual(b.days.find(d=>d.change===200).result,spike.result)
})
test('insufficient baseline, missing days and sparse history',()=>{
  const sparse = analyzeQuality(quality(growthRows(()=>3,{skip:i=>i%2===1})),'2026-12-06',30)
  assert.equal(ind(sparse,'growth-screening').state,'insufficient'); assert.equal(sparse.days.length,0,'multi-day gaps are never single-day changes')
  const short = analyzeQuality(quality(growthRows(i=>3+(i%2),{skip:i=>i<45})),'2026-12-06',30)
  assert.ok(short.days.length > 0); assert.ok(short.days.filter(d=>d.result.state==='insufficient').length > 0,'early days lack 10 baseline changes')
  const holes = analyzeQuality(quality(growthRows(i=>3+(i%2),{skip:i=>i===40})),'2026-12-06',30)
  assert.equal(holes.days.some(d=>d.date===isoDay(dayNumber('2026-12-06')-60+39)),false,'interval touching a missing snapshot is not evaluated')
  assert.equal(ind(holes,'growth-persistence').values.evaluated,28)
})
test('negative legitimate change, missing gross flows and reconciliation',()=>{
  const g = growthRows(i => i===52 ? -60 : 4 + (i%2))
  const a = analyzeQuality(quality(g),'2026-12-06',30), d = a.days.find(x=>x.change===-60)
  assert.ok(d.flagged); assert.match(ind(a,'growth-screening').interpretation,/lower than your recent baseline/)
  assert.equal(ind(a,'follower-flow').state,'unavailable','net change alone never yields gross flows'); assert.equal(d.context.follows,null)
  const f = analyzeQuality(quality(growthRows(i=>4+(i%2),{flows:true})),'2026-12-06',30); assert.equal(ind(f,'follower-flow').state,'no-unusual'); assert.equal(ind(f,'follower-flow').values.residual,0)
  const r = run('Follower-flow reconciliation discrepancy'); assert.equal(ind(r,'follower-flow').state,'investigate'); assert.ok(ind(r,'follower-flow').values.residual > 2)
  const flow = ind(r,'follower-flow'); assert.doesNotMatch(flow.interpretation + flow.action,/purchased|fraud|fake|bot/i); assert.match(flow.limitations.join(' '),/not evidence of purchased followers/)
})
test('invalid, conflicting, account and provenance mismatches',()=>{
  const g = growthRows(()=>3); g.records.push({...g.records[5],value:9999})
  const conflict = analyzeQuality(quality(g),'2026-12-06',30); assert.equal(ind(conflict,'growth-screening').state,'invalid')
  const other = growthRows(()=>3); other.context = {...other.context,account:'other'}
  const a = analyzeQuality(quality(other),'2026-12-06',30); assert.equal(ind(a,'growth-screening').state,'invalid'); assert.ok(a.indicators.find(i=>i.id==='data-validation').state==='invalid')
  const m = run('Mixed-provenance rejection'); assert.equal(ind(m,'composition').state,'invalid'); assert.equal(ind(m,'growth-screening').state,'incompatible'); assert.equal(m.overall,'insufficient')
  assert.equal(analyzeQuality({...quality(null),provenance:'derived'},'2026-12-06',30),null); assert.equal(analyzeQuality(quality(null),'2026-12-06',45),null)
  assert.deepEqual(validateEvents([{date:'2026-11-20',kind:'sponsored',note:'x',source:'creator-provided'},{date:'2026-11-20',kind:'fraud',note:'x',source:'creator-provided'},{date:'2026-11-20',kind:'promotion',note:'x',source:'brand'},{date:'2026-12-09',kind:'other',note:'',source:'creator-provided'}],dayNumber('2026-12-06')).rejected,
    ['invalid context event','invalid context event','context event outside the retention window'])
})
test('incompatible and overlapping demographic windows; unsupported denominators',()=>{
  const a = run('Incompatible demographic reporting windows')
  assert.equal(ind(a,'composition-followers-reached-country').state,'incompatible'); assert.equal(ind(a,'stability-reached-country').state,'incompatible')
  assert.match(ind(a,'stability-reached-country').interpretation,/overlapping windows/)
  const w = legacyProfile({account:'acct',label:'W',provider:'meta',sources:{followers:followerDemographics,reached:reachedDemographics}})
  const q = analyzeQuality({...quality(null),audience:w},'2026-12-06',30), c = ind(q,'composition-followers-reached-country')
  assert.equal(c.state,'incompatible'); assert.equal(c.values.totalVariation,null,'no comparison without compatible timing or denominators')
})
test('known paid context and a genuine viral spike are context, not accusations',()=>{
  const a = run('Growth spike with a high-performing post'), d = a.days.find(x=>x.flagged && x.change===150)
  assert.equal(d.context.events[0].kind,'sponsored'); assert.equal(d.context.events[0].source,'creator-provided'); assert.ok(d.context.posts.some(p=>p.percentile >= 75))
  const f = a.findings.find(x=>x.kind==='investigate'); assert.match(f.interpretation,/creator context|percentile/); assert.match(f.limitations.join(' '),/not independent verification/)
  for (const x of a.findings) assert.doesNotMatch(x.title + x.interpretation + x.investigation,/fraud|fake|bot|purchased followers|suspicious|manipulat/i)
})
test('low engagement and geographic differences carry no authenticity penalty',()=>{
  const low = run('Low engagement with stable observations'); assert.equal(low.overall,'no-unusual'); assert.ok(low.indicators.filter(i=>i.dimension==='engagement' && i.kind!=='check').every(i=>i.state!=='investigate'))
  const geo = run('Different follower and reached compositions'); assert.ok(geo.indicators.filter(i=>i.dimension==='composition').every(i=>i.state!=='investigate'))
  assert.match(geo.findings.find(f=>f.kind==='context').investigation,/growth opportunity/)
})
test('zero-MAD constant growth: labelled flat-baseline deviation',()=>{
  const a = run('Constant growth with zero MAD'), d = a.days.find(x=>x.flagged)
  assert.equal(d.result.state,'flat'); assert.equal(d.result.deviation,4); assert.equal(a.days.filter(x=>x.result.state==='score').length,0,'no z-score from a zero MAD')
})
test('repeated versus isolated observations',()=>{
  assert.equal(ind(run('Repeated unusual growth observations'),'growth-persistence').state,'investigate')
  const one = run('One isolated growth spike'); assert.equal(ind(one,'growth-persistence').state,'no-unusual'); assert.equal(ind(one,'growth-persistence').values.flagged,1)
  assert.equal(run('Stable organic growth').overall,'no-unusual')
})
test('Wealthcrafter: insufficient evidence, no authenticity figure, no fabricated growth',()=>{
  const p = legacyQualityProfile({account:'creator-owner',label:'W',audience:legacyProfile({account:'creator-owner',label:'W',provider:'meta',sources:{followers:followerDemographics,reached:reachedDemographics}}),
    engagement:legacyEngagementProfile({account:'creator-owner',label:'W',snapshot:{reach:489,views:5374,totalInteractions:75,followers:1794},interactionTypes:{likes:68},content:[]}),
    content:legacyContentProfile({account:'creator-owner',label:'W',legacy:[],reported:[]}),notes:[]})
  const a = analyzeQuality(p,'2026-12-06',30)
  assert.equal(a.overall,'insufficient'); assert.equal(ind(a,'growth-screening').state,'unavailable'); assert.equal(a.days.length,0)
  assert.equal(ind(a,'composition-followers-reached-country').state,'incompatible','Bangladesh/India difference is not compared without timing')
  for (const d of ['growth','composition']) assert.equal(a.summaries.find(s=>s.dimension===d).screened,0,d+': no screening check evaluated')
  assert.doesNotMatch(JSON.stringify(a),/\d+(\.\d+)?% (fake|real|genuine|authentic)|bot probability|trust score/i)
  assert.equal(authenticityStatus,'Not independently assessable from available aggregate data.')
})
test('deterministic output, stable after reordering, contract fields complete',()=>{
  for (const name of qualityScenarioNames) {
    const p = makeQualityScenario(name), rev = {...p, growth: p.growth && {...p.growth,records:[...p.growth.records].reverse()}, audience: p.audience && {...p.audience,datasets:[...p.audience.datasets].reverse()},
      engagement: p.engagement && {...p.engagement,accountObservations:[...p.engagement.accountObservations].reverse(),media:[...p.engagement.media].reverse()}}
    const a = analyzeQuality(p,qualityDemoAsOf,30), b = analyzeQuality(rev,qualityDemoAsOf,30)
    assert.equal(JSON.stringify({i:a.indicators,f:a.findings,o:a.overall,s:a.summaries}),JSON.stringify({i:b.indicators,f:b.findings,o:b.overall,s:b.summaries}),name)
    assert.ok(a.findings.length <= 4)
    for (const i of a.indicators) for (const k of ['id','version','dimension','family','kind','account','metric','definition','algorithm','window','provenance','state','interpretation','action']) assert.ok(typeof i[k]==='string' && i[k].length, name+' '+i.id+' '+k)
    for (const f of a.findings) { for (const k of ['id','family','title','period','coverage','interpretation','investigation','provenance']) assert.ok(typeof f[k]==='string' && f[k].length,name+' '+k); assert.ok(f.limitations.length) }
    assert.doesNotMatch(JSON.stringify(a.findings)+a.overallLabel,/fraud|fake follower|bot|high risk|safe creator|verified authentic|trust score/i, name)
  }
})
test('prepared inputs are reused by incremental evaluation',()=>{
  const x = prepareQualityInputs(makeQualityScenario('Stable organic growth'),qualityDemoAsOf,30)
  assert.deepEqual(JSON.stringify(evaluateQuality(x).indicators),JSON.stringify(evaluateQuality(x).indicators))
})
