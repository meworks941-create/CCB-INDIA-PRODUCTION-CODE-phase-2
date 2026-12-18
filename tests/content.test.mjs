import test from 'node:test'
import assert from 'node:assert/strict'
import {averageRanks,distribution,intervals,pareto,spearman,uplift,watchRatio} from '../lib/content-intelligence/statistics.ts'
import {prepareContent,analyzeContent} from '../lib/content-intelligence/engine.ts'
import {benchmark,rank,tierOf} from '../lib/content-intelligence/performance.ts'
import {categories,successPatterns,tags} from '../lib/content-intelligence/patterns.ts'
import {frontier} from '../lib/content-intelligence/attention.ts'
import {contentInsights} from '../lib/content-intelligence/insights.ts'
import {legacyContentProfile} from '../lib/content-intelligence/adapters.ts'
import {contentDemoAsOf,contentScenarioNames,makeContentScenario} from '../lib/content-intelligence/scenarios.ts'
const close = (actual,expected,tol=1e-6) => assert.ok(actual !== null && actual !== undefined && Math.abs(actual-expected) <= tol, `expected ${expected}, got ${actual}`)
const V = 'cr05-content-v1'
const day = n => `2026-11-${String(n).padStart(2,'0')}T12:00:00Z`
const meta = (id,over={}) => ({version:V,scope:'metadata',account:'acct',mediaId:id,title:id,format:'reel',productType:'REELS',publishedAt:day(10),caption:null,
  durationSeconds:30,durationSource:'provider',permalink:null,category:'Budgeting',tags:[],provenance:'measured',collectedAt:null,...over})
const obs = (id,metrics,over={}) => ({version:V,scope:'observation',account:'acct',mediaId:id,observation:'lifetime',ageHours:null,intervalStart:null,intervalEnd:null,
  collectedAt:'2026-12-05T20:00:00Z',paidScope:'organic',provider:'fixture',apiVersion:null,provenance:'measured',metrics,units:{watchTime:'seconds',skipRate:'percent'},...over})
const profile = (metadata,observations) => ({account:'acct',provenance:'measured',label:'Fixture',zone:'UTC',componentSemantics:'exhaustive',metadata,observations})
const run = (p,o={}) => analyzeContent(prepareContent(p,'2026-12-06'),{period:30,basis:'lifetime',...o})
const item = (a,id) => a.pool.find(i=>i.id===id)
// Expected values are calculated by hand from the definitions.
test('A. relative uplift',()=>{
  const u = uplift(3000,2000); assert.equal(u.absolute,1000); assert.equal(u.relative,50)
  assert.equal(uplift(5,0).relative,null); assert.equal(uplift(null,5),null)
})
test('B/C. watch-time ratio, including above 100% without clamping',()=>{
  close(watchRatio(18,30),0.6,1e-12); close(watchRatio(25,20),1.25,1e-12)
  assert.equal(watchRatio(18,0),null); assert.equal(watchRatio(18,null),null); assert.equal(watchRatio(null,30),null)
  const a = run(profile([meta('r',{durationSeconds:20})],[obs('r',{views:100,avgWatchTime:25})]))
  close(item(a,'r').values.watchRatio,125)
})
test('D. skip-rate comparison in percentage points with lower-is-better direction',()=>{
  const u = uplift(25,40); assert.equal(u.absolute,-15); close(u.relative,-37.5)
  const ids = ['e1','e2','e3','e4','e5','s']
  const a = run(profile(ids.map((id,i)=>meta(id,{publishedAt:day(5+i)})),ids.map(id=>obs(id,{views:100,skipRate:id==='s'?25:40}))))
  const b = benchmark(a.pool,item(a,'s'),'skipRate')
  assert.equal(b.n,5); assert.equal(b.stats.median,40); assert.equal(b.difference,-15); close(b.relative,-37.5); assert.equal(b.improvement,15,'lower skip rate is an improvement')
})
test('E. Pareto frontier: maximize, minimize, equal vectors and missing objectives',()=>{
  const r = pareto([{id:'A',values:[10000,0.40]},{id:'B',values:[7000,0.65]},{id:'C',values:[6000,0.30]}],['max','max'])
  assert.deepEqual(r.frontier,['A','B']); assert.deepEqual(r.dominated,[{id:'C',dominatedBy:2}])
  const low = pareto([{id:'A',values:[10000,50]},{id:'B',values:[7000,30]},{id:'C',values:[6000,60]}],['max','min'])
  assert.deepEqual(low.frontier,['A','B']); assert.deepEqual(low.dominated,[{id:'C',dominatedBy:2}])
  const flipped = pareto([{id:'A',values:[10000,50]},{id:'B',values:[7000,30]}],['max','max']); assert.deepEqual(flipped.frontier,['A'])
  const eq = pareto([{id:'D',values:[5,5]},{id:'E',values:[5,5]},{id:'F',values:[4,5]}],['max','max'])
  assert.deepEqual(eq.frontier,['D','E'],'equal vectors do not dominate each other'); assert.deepEqual(eq.dominated,[{id:'F',dominatedBy:2}])
  const miss = pareto([{id:'A',values:[1,null]},{id:'B',values:[0,0]}],['max','max'])
  assert.deepEqual(miss.frontier,['B']); assert.deepEqual(miss.excluded,[{id:'A',reason:'objective 2 is unavailable'}],'missing values are excluded, not treated as zero')
})
test('F. Spearman correlation with average ranks for ties',()=>{
  close(spearman([1,2,3,4],[10,20,30,40]),1,1e-12); close(spearman([1,2,3,4],[40,30,20,10]),-1,1e-12)
  assert.equal(spearman([1,2,3,4],[5,5,5,5]),null); assert.equal(spearman([1],[1]),null); assert.equal(spearman([1,2],[1]),null)
  assert.deepEqual(averageRanks([1,2,2,4]),[1,2.5,2.5,4])
  close(spearman([1,2,2,4],[1,2,3,4]),0.948683298,1e-9)
  close(spearman([3,1,2],[30,10,20]),1,1e-12)
})
test('G. portfolio concentration',()=>{
  const d = distribution([5,3,2])
  d.shares.forEach((s,i)=>close(s,[0.5,0.3,0.2][i],1e-12)); close(d.hhi,0.38); close(d.effective,2.631579); close(d.top1,0.5)
  assert.equal(distribution([0,0]),null)
})
test('H. longevity interval velocities and negative cumulative changes',()=>{
  const d = 86400000, v = intervals([{at:7*d,value:2400},{at:1*d,value:1000},{at:14*d,value:3100}])
  close(v[0].velocity,233.333333,1e-6); close(v[1].velocity,100,1e-12); assert.deepEqual(v.map(x=>x.delta),[1400,700])
  const neg = intervals([{at:0,value:1000},{at:d,value:900}]); assert.equal(neg[0].correction,true); assert.equal(neg[0].velocity,null); assert.equal(neg[0].delta,-100)
  const a = run(profile([meta('r',{publishedAt:day(7)})],[obs('r',{views:1000},{collectedAt:'2026-11-10T00:00:00Z'}),obs('r',{views:900})]))
  assert.equal(a.longevity.corrections,1); assert.equal(item(a,'r').values.views,900,'latest snapshot is shown as supplied, not corrected')
})
test('invalid durations and duration-dependent intelligence',()=>{
  for (const bad of [-5,0,NaN,99999,'30']) {
    const a = run(profile([meta('r',{durationSeconds:bad})],[obs('r',{views:10,avgWatchTime:9})]))
    assert.equal(item(a,'r').values.watchRatio,null,String(bad)); assert.equal(item(a,'r').reasons.watchRatio,'invalid duration'); assert.equal(a.issues.durationIssues,1)
  }
  const noSource = run(profile([meta('r',{durationSource:null})],[obs('r',{views:10,avgWatchTime:9})])); assert.equal(item(noSource,'r').reasons.watchRatio,'invalid duration')
  const missing = run(profile([meta('r',{durationSeconds:null,durationSource:null})],[obs('r',{views:10,avgWatchTime:9})])); assert.equal(item(missing,'r').reasons.watchRatio,'duration not recorded')
  close(item(missing,'r').values.avgWatchTime,9)
})
test('watch-time and skip-rate units',()=>{
  const ms = run(profile([meta('r')],[obs('r',{views:10,avgWatchTime:18000,totalWatchTime:180000},{units:{watchTime:'milliseconds',skipRate:null}})]))
  close(item(ms,'r').values.avgWatchTime,18); close(item(ms,'r').values.watchRatio,60)
  assert.equal(run(profile([meta('r')],[obs('r',{avgWatchTime:18},{units:{watchTime:null,skipRate:null}})])).rejected[0].reason,'unknown watch-time unit')
  assert.equal(run(profile([meta('r')],[obs('r',{avgWatchTime:18},{units:{watchTime:'minutes',skipRate:null}})])).rejected[0].reason,'unknown watch-time unit')
  close(item(run(profile([meta('r')],[obs('r',{skipRate:0.25},{units:{watchTime:null,skipRate:'fraction'}})])),'r').values.skipRate,25)
  assert.equal(run(profile([meta('r')],[obs('r',{skipRate:120})])).rejected[0].reason,'skip rate outside its unit range')
  assert.equal(run(profile([meta('r')],[obs('r',{skipRate:1.2},{units:{watchTime:null,skipRate:'fraction'}})])).rejected[0].reason,'skip rate outside its unit range')
  assert.equal(run(profile([meta('r')],[obs('r',{skipRate:30},{units:{watchTime:null,skipRate:null}})])).rejected[0].reason,'unknown skip-rate unit')
})
test('zero denominators, missing skip rate and unsupported format metrics',()=>{
  const a = run(profile([meta('z'),meta('m'),meta('w'),meta('i',{format:'image',durationSeconds:null,durationSource:null})],
    [obs('z',{reach:0,totalInteractions:0,shares:0}),obs('m',{views:10}),obs('w',{views:10,skipRate:'withheld'}),obs('i',{views:10,avgWatchTime:'unsupported'})]))
  assert.match(item(a,'z').reasons.engagement,/zero/); assert.match(item(a,'z').reasons.shares,/zero/); assert.equal(item(a,'z').values.engagement,null)
  assert.equal(item(a,'m').reasons.skipRate,'Skip rate was not collected'); assert.equal(item(a,'m').values.skipRate,null)
  assert.equal(item(a,'w').reasons.skipRate,'Skip rate was withheld by the provider')
  assert.equal(item(a,'i').reasons.avgWatchTime,'attention metrics are not available for images')
  assert.equal(run(profile([meta('i',{format:'image',durationSeconds:null,durationSource:null})],[obs('i',{avgWatchTime:5})])).rejected[0].reason,'unsupported format-specific metric: avgWatchTime for image')
  assert.equal(run(profile([meta('i',{format:'image'})],[obs('i',{views:3})])).pool[0].duration,null,'duration on an image is ignored')
  assert.doesNotMatch(JSON.stringify(a),/NaN|Infinity/)
})
test('timestamps, account and provenance validation',()=>{
  const undated = run(profile([meta('u',{publishedAt:null}),meta('d')],[obs('u',{views:5}),obs('d',{views:5})]))
  assert.equal(undated.undated,1); assert.deepEqual(undated.cohort.map(i=>i.id),['d']); assert.equal(benchmark(undated.pool,item(undated,'u'),'views').reason,'publication time not recorded')
  const r = run(profile([meta('a'),meta('b',{publishedAt:'2026-11-10'}),meta('c',{account:'other'}),meta('d',{provenance:'simulated'}),meta('e',{publishedAt:'2026-12-08T00:00:00Z'})],
    [obs('a',{views:1},{collectedAt:'2026-11-01T00:00:00Z'}),obs('a',{views:1},{account:'other'}),obs('a',{views:1},{provenance:'simulated'}),obs('zz',{views:1}),obs('a',{views:-1}),obs('a',{views:1.5}),obs('a',{reach:5},{collectedAt:'2026-12-07T00:00:00Z'})]))
  assert.deepEqual(r.rejected.map(x=>x.reason),['invalid timestamp','account mismatch','provenance mismatch: simulated and measured records cannot be combined','published after the analysis date',
    'collected before publication','account mismatch','provenance mismatch: simulated and measured records cannot be combined','observation without content metadata',
    'count metrics must be nonnegative integers, null, unsupported or withheld','count metrics must be nonnegative integers, null, unsupported or withheld','collected after the analysis date'])
  assert.equal(run(profile([meta('p',{permalink:'https://evil.example.com/p/1'})],[])).rejected[0].reason,'permalink must be an https instagram.com reference')
})
test('conflicting and repeated cumulative snapshots',()=>{
  const conflict = run(profile([meta('r')],[obs('r',{views:500}),obs('r',{views:600})]))
  assert.equal(conflict.issues.observationConflicts,1); assert.equal(item(conflict,'r').observed,false)
  const same = run(profile([meta('r')],[obs('r',{views:500}),obs('r',{views:500})])); assert.equal(same.issues.duplicates,1); assert.equal(item(same,'r').values.views,500)
  const repeated = run(profile([meta('r')],[obs('r',{views:500},{collectedAt:'2026-11-20T00:00:00Z'}),obs('r',{views:800})]))
  assert.equal(item(repeated,'r').values.views,800,'cumulative snapshots are not added'); assert.equal(repeated.longevity.rows[0].views[0].delta,300)
  const metaConflict = run(profile([meta('r'),meta('r',{title:'other'})],[obs('r',{views:5})]))
  assert.equal(metaConflict.issues.metadataConflicts,1); assert.equal(metaConflict.pool.length,0); assert.equal(metaConflict.rejected[0].reason,'content metadata is conflicting')
})
test('paid and organic scopes are never mixed',()=>{
  const p = profile([meta('o'),meta('p')],[obs('o',{views:10}),obs('p',{views:99},{paidScope:'organic-and-paid'})])
  const a = run(p); assert.equal(a.scope,'organic'); assert.equal(item(a,'p').observed,false); assert.match(item(a,'p').observationReason,/different paid or organic scope/)
  const b = run(p,{scope:'organic-and-paid'}); assert.equal(item(b,'p').values.views,99); assert.equal(item(b,'o').observed,false)
})
test('unequal and fixed observation ages',()=>{
  const lifetime = run(profile([meta('a',{publishedAt:day(7)}),meta('b',{publishedAt:day(25)})],[obs('a',{views:5}),obs('b',{views:5})]))
  assert.equal(lifetime.ages.compatible,false)
  const fixed = run(profile([meta('a',{publishedAt:day(7)}),meta('b',{publishedAt:day(25)})],
    [obs('a',{views:5},{observation:'fixed-age',ageHours:24,collectedAt:day(8)}),obs('b',{views:7},{observation:'fixed-age',ageHours:24,collectedAt:day(26)})]),{basis:24})
  assert.equal(fixed.ages.compatible,true); assert.equal(fixed.cohort.length,2); assert.deepEqual(fixed.fixedAge,[{hours:24,items:2}])
  assert.equal(run(profile([meta('a')],[obs('a',{views:5},{observation:'fixed-age',ageHours:24,collectedAt:day(12)})])).rejected[0].reason,'incorrect observation age for a fixed-age snapshot')
  assert.equal(run(profile([meta('a')],[obs('a',{views:5})]),{basis:168}).cohort.length,0,'no fixed-age observation means no same-age cohort')
})
const reelSeries = (values, over = {}) => values.map((v,i)=>[meta('p'+i,{publishedAt:day(2+i)}),obs('p'+i,{views:v},over)])
test('benchmark self-exclusion, future-data leakage and small-sample safeguards',()=>{
  const rows = reelSeries([100,200,300,400,500,600])
  const a = run(profile(rows.map(r=>r[0]),rows.map(r=>r[1])))
  const b = benchmark(a.pool,item(a,'p5'),'views')
  assert.equal(b.n,5); assert.equal(b.percentile,100,'self excluded'); assert.equal(b.stats.median,300); assert.equal(b.difference,300); close(b.relative,100); assert.equal(b.tier,'limited')
  const early = benchmark(a.pool,item(a,'p2'),'views'); assert.equal(early.n,2,'later posts are not in the baseline'); assert.equal(early.tier,'descriptive'); assert.equal(early.relative,null)
  const leak = run(profile([...rows.map(r=>r[0])],[...rows.slice(0,5).map(r=>({...r[1],collectedAt:'2026-12-05T22:00:00Z'})),{...rows[5][1],collectedAt:'2026-12-05T10:00:00Z'}]))
  assert.equal(benchmark(leak.pool,item(leak,'p5'),'views').n,0,'observations collected after the selected item are excluded')
  assert.deepEqual([4,5,9,10].map(tierOf),['descriptive','limited','limited','broad'])
})
test('deterministic ranking with stable tie-breaking',()=>{
  const a = run(profile([meta('b',{publishedAt:day(7)}),meta('a',{publishedAt:day(7)}),meta('c',{publishedAt:day(9)}),meta('d')],[obs('a',{views:50}),obs('b',{views:50}),obs('c',{views:50}),obs('d',{views:null})]))
  const r = rank(a.cohort,'views'); assert.deepEqual(r.ranked.map(i=>i.id),['c','a','b'],'ties: newest first, then id'); assert.deepEqual(r.excluded.map(i=>i.id),['d'])
  assert.deepEqual(rank(a.cohort,'skipRate').ranked,[])
})
test('categories, overlapping tags and unclassified content',()=>{
  const a = run(profile([meta('a',{tags:['beginner','checklist']}),meta('b',{tags:['beginner'],caption:'Plan #Budget #budget'}),meta('c',{tags:['checklist'],category:null}),meta('d',{category:'Tax'})],
    [obs('a',{views:100}),obs('b',{views:200}),obs('c',{views:300}),obs('d',{views:400})]))
  const t = tags(a.cohort,'views')
  assert.equal(t.groups.find(g=>g.key==='tag:beginner').count,2); assert.equal(t.groups.find(g=>g.key==='tag:checklist').count,2)
  assert.equal(t.groups.filter(g=>g.source==='creator tag').reduce((s,g)=>s+g.count,0),4,'overlapping memberships exceed the 3 tagged posts and are never summed as exclusive')
  assert.equal(t.multiLabelPosts,2); assert.deepEqual(item(a,'b').hashtags,['budget'])
  const cats = categories(a.cohort,'views')
  assert.deepEqual(cats.map(c=>[c.label,c.count]),[['Budgeting',2],['Tax',1],['Unclassified',1]]); assert.equal(cats[0].objectiveMedian,150); assert.equal(cats[0].versusRest.absolute,-200)
  assert.equal(a.portfolio.categories.unclassified,1); close(a.portfolio.categories.published.hhi,(2/3)**2+(1/3)**2)
  close(a.portfolio.categories.rows.find(r=>r.label==='Tax').viewsShare,400/700,1e-12,'view share uses classified posts only')
})
test('success patterns are bounded and exploratory below the minimum sample',()=>{
  const p = makeContentScenario('Topic performance differences')
  const a = analyzeContent(prepareContent(p,contentDemoAsOf),{period:30,basis:'lifetime'})
  const s = successPatterns(a.cohort,'shares')
  assert.ok(s.candidates <= 3 + 4 + 4 + 12 + 16); assert.ok(s.patterns.length <= 24)
  for (const pat of s.patterns) assert.equal(pat.actionable,pat.n >= 5 && pat.restN >= 5)
  const tax = s.patterns.find(x=>x.key==='category=Tax planning'); assert.ok(tax.improvement > 0 && tax.relative > 100)
  const small = analyzeContent(prepareContent(makeContentScenario('Insufficient category samples'),contentDemoAsOf),{period:30,basis:'lifetime'})
  assert.ok(successPatterns(small.cohort,'shares').patterns.filter(x=>x.key.startsWith('category=')).every(x=>!x.actionable))
})
test('frontier excludes items missing an objective, with reasons',()=>{
  const a = run(profile([meta('a'),meta('b'),meta('c',{durationSeconds:null,durationSource:null})],[obs('a',{reach:100,avgWatchTime:12}),obs('b',{reach:50,avgWatchTime:24}),obs('c',{reach:500,avgWatchTime:30})]))
  const f = frontier(a.cohort,['reach','watchRatio'])
  assert.deepEqual(f.frontier,['a','b']); assert.deepEqual(f.excluded,[{id:'c',reason:'duration not recorded'}])
})
test('format summary reuses the C03 engagement calculation; correlations need 10 pairs to be interpretable',()=>{
  const a = analyzeContent(prepareContent(makeContentScenario('Duration-band differences'),contentDemoAsOf),{period:30,basis:168})
  const reel = a.formats.find(f=>f.format==='reel'); assert.equal(reel.count,a.cohort.filter(i=>i.values.engagement!==null).length)
  const ratio = a.correlations.find(c=>c.objective==='watchRatio'); assert.ok(ratio.rho < -0.9 && ratio.interpretable && ratio.coupled)
  const few = run(profile([meta('a',{durationSeconds:10}),meta('b',{durationSeconds:20})],[obs('a',{views:5}),obs('b',{views:9})]))
  const v = few.correlations.find(c=>c.objective==='views'); close(v.rho,1); assert.equal(v.n,2); assert.equal(v.interpretable,false)
})
test('Wealthcrafter adapter: supplied rows only, no fabricated history',()=>{
  const p = legacyContentProfile({account:'creator-owner',label:'W',legacy:[{id:'post-1',title:'T',format:'Reel',date:'2025-01-22',caption:null,views:39746,reach:33599,suppliedRate:1.4}],reported:[{label:'Median views',value:'168.5'}]})
  const a = run(p); assert.equal(a.status,'not collected'); assert.equal(a.cohort.length,0); assert.equal(a.legacy[0].views,39746); assert.equal(a.reported.length,1)
  assert.deepEqual(p.metadata,[]); assert.deepEqual(p.observations,[])
})
const snap = a => JSON.stringify({pool:a.pool,cohort:a.cohort.map(i=>i.id),attention:a.attention,durations:a.durations,formats:a.formats,portfolio:a.portfolio,longevity:a.longevity,corr:a.correlations,issues:a.issues,r:a.rejected.length})
test('deterministic, order-independent analysis and insights across scenarios',()=>{
  for (const name of contentScenarioNames) for (const basis of ['lifetime',168]) {
    const p = makeContentScenario(name), o = {period:30,basis}
    const a = analyzeContent(prepareContent(p,contentDemoAsOf),o), b = analyzeContent(prepareContent({...p,metadata:[...p.metadata].reverse(),observations:[...p.observations].reverse()},contentDemoAsOf),o)
    assert.equal(snap(a),snap(b),name)
    for (const objective of ['shares','watchRatio','skipRate']) {
      const ins = contentInsights(a,objective); assert.deepEqual(ins,contentInsights(b,objective),name+' '+objective)
      assert.ok(ins.length >= 1 && ins.length <= 6)
      for (const i of ins) {
        for (const k of ['id','category','title','definition','sample','horizon','explanation','action','provenance']) assert.ok(typeof i[k]==='string' && i[k].length,name+' '+k)
        assert.ok(i.evidence.length && i.limitations.length); assert.equal(i.provenance,'Simulated example data')
        assert.doesNotMatch(i.title+i.explanation+i.action,/fake|fraud|significan|guarantee|viral|purchase intent|caused|will grow|optimal/i)
      }
    }
  }
})
test('scenario insights match their intended evidence',()=>{
  const ids = (name,basis=168,objective='shares') => contentInsights(analyzeContent(prepareContent(makeContentScenario(name),contentDemoAsOf),{period:30,basis}),objective).map(i=>i.id)
  assert.ok(ids('One highly dominant Reel').includes('views-concentration'))
  assert.ok(ids('High discovery, weak attention').includes('objectives-diverge'))
  assert.ok(ids('Strong attention, limited discovery').includes('attention-standout'))
  assert.ok(ids('Duration-band differences').includes('duration-bands'))
  assert.ok(ids('Topic performance differences').includes('pattern-format=Reels & category=Tax planning'))
  assert.ok(ids('Pareto-optimal alternatives').includes('objectives-diverge'))
  assert.ok(ids('Continued view accumulation').includes('continued-accumulation'))
  assert.ok(ids('Rapidly slowing accumulation').includes('front-loaded'))
  assert.ok(ids('Missing duration or watch time').includes('duration-insufficient'))
  assert.deepEqual(ids('Incompatible observation ages'),['data-limitations'])
  const balanced = ids('Balanced content performance'); assert.ok(!balanced.some(i=>i.startsWith('pattern-')||i==='views-concentration'||i==='objectives-diverge'))
  const activity = analyzeContent(prepareContent(makeContentScenario('Continued view accumulation'),contentDemoAsOf),{period:30,basis:'lifetime'}).periodActivity
  assert.ok(activity.items > 0 && activity.views > 0)
})
