import test from 'node:test'
import assert from 'node:assert/strict'
import {analyzeActivity,findWindows,relativeIndex,smooth,validateActivity} from '../lib/publishing-intelligence/activity.ts'
import {isValidZone,localParts,zonedToUtc,offsetMinutes} from '../lib/publishing-intelligence/timezone.ts'
import {holdout,normalizePosts,shrink,slotFrontier} from '../lib/publishing-intelligence/slots.ts'
import {gaps,frequency} from '../lib/publishing-intelligence/frequency.ts'
import {buildPlan,verifyPlan} from '../lib/publishing-intelligence/plan.ts'
import {analyzePublishing,normalizePreferences,preparePublishing} from '../lib/publishing-intelligence/engine.ts'
import {publishingInsights} from '../lib/publishing-intelligence/insights.ts'
import {legacyPublishingProfile} from '../lib/publishing-intelligence/adapters.ts'
import {makePublishingScenario,publishingDemoAsOf,publishingScenarioNames} from '../lib/publishing-intelligence/scenarios.ts'
import {defaultPreferences,dayNumber,isoDay} from '../lib/publishing-intelligence/contracts.ts'
import {pareto} from '../lib/content-intelligence/statistics.ts'
const close = (actual,expected,tol=1e-6) => assert.ok(actual !== null && actual !== undefined && Math.abs(actual-expected) <= tol, `expected ${expected}, got ${actual}`)
const V = 'cr06-publishing-v1', end = dayNumber('2026-12-06')
const rec = (over={}) => ({version:V,scope:'activity',account:'acct',metricId:'online_followers',aggregation:'date-hour',date:'2026-12-01',weekday:null,hour:0,value:10,availability:'available',
  sourceZone:'Asia/Kolkata',periodStart:null,periodEnd:null,collectedAt:null,provider:'fixture',apiVersion:null,completeness:'complete',provenance:'measured',...over})
const prof = (activity=[]) => ({account:'acct',provenance:'measured',label:'F',activity,content:{account:'acct',provenance:'measured',label:'F',zone:'Asia/Kolkata',componentSemantics:'exhaustive',metadata:[],observations:[]},publishingCoverage:null,preferences:null})
const day = (values, date='2026-12-01', over={}) => values.map((v,h)=>v===undefined?null:rec({date,hour:h,value:v,availability:v===null?'not-collected':'available',...over})).filter(Boolean)
const activityOf = (records, period=7, zone='Asia/Kolkata') => analyzeActivity(validateActivity(records,prof(records),end).selected,zone,end,period)
// Expected values are calculated by hand from the definitions.
test('A. relative activity index',()=>{
  assert.deepEqual(relativeIndex([20,40,80,60]),[25,50,100,75])
  assert.deepEqual(relativeIndex([0,0,0]),[null,null,null],'unavailable when the maximum is zero')
  assert.deepEqual(relativeIndex([10,null,20]),[50,null,100])
})
test('B. circular smoothing across midnight',()=>{
  const v = Array(24).fill(30); v[23]=20; v[0]=40; v[1]=60
  close(smooth(v)[0],40,1e-12); close(smooth(v)[23],0.25*30+0.5*20+0.25*40,1e-12)
  const m = Array(24).fill(10); m[5]=null; m[7]=null
  const s = smooth(m); assert.equal(s[5],null,'missing centre stays missing'); assert.equal(s[6],null,'both neighbours missing: insufficient support'); close(s[4],10,1e-12,'renormalized over available weights'); assert.equal(smooth([5,null,null,null].concat(Array(20).fill(null)))[0],null,'both neighbours missing')
  const r = Array(24).fill(null); r[3]=8; r[4]=20; assert.equal(smooth(r)[3],(0.5*8+0.25*20)/0.75)
})
test('C. missing activity stays distinct from zero',()=>{
  const vals = Array.from({length:24},(_,h)=>h===4?null:h===5?0:10)
  const a = activityOf(day(vals))
  assert.equal(a.rows[4].median,null); assert.equal(a.rows[4].n,0); assert.equal(a.rows[5].median,0); assert.equal(a.rows[5].n,1)
  assert.equal(a.relative[4],null); assert.equal(a.relative[5],0); assert.equal(a.partial,true); assert.equal(a.rows[4].missing,7)
})
test('D/E. historical normalization ratio and shrinkage',()=>{
  close(3000/2000,1.5); const s2 = shrink(2,2,5); close(s2.weight,2/7,1e-12); close(s2.adjusted,1.285714286,1e-9)
  close(shrink(10,1.4,5).adjusted,1.266666667,1e-9); close(shrink(3,5,5,0).adjusted,15/8,1e-12,'difference objectives shrink toward 0')
})
test('F. publishing intervals',()=>{
  const d = 86400000, g = gaps([0,9*d,2*d,5*d])
  assert.deepEqual(g,[2,3,4])
  const pub = [0,2,5,9].map((x,i)=>({id:'p'+i,at:Date.UTC(2026,10,1+x,6),format:'reel'}))
  const f = frequency({published:pub,coverage:{start:dayNumber('2026-10-25'),end},zone:'Asia/Kolkata',end,period:60,target:3,normalized:[]})
  assert.deepEqual(f.intervals,[2,3,4]); assert.equal(f.medianGap,3); assert.equal(f.longestGap,4)
  const none = frequency({published:pub,coverage:null,zone:'Asia/Kolkata',end,period:60,target:3,normalized:[]})
  assert.equal(none.state,'insufficient data'); assert.deepEqual(none.intervals,[],'no gaps without publishing coverage')
})
test('G. timezone conversion across midnight',()=>{
  const l = localParts(Date.parse('2026-12-06T20:00:00Z'),'Asia/Kolkata')
  assert.equal(l.date,'2026-12-07'); assert.equal(l.hour,1); assert.equal(l.minute,30); assert.equal(l.weekday,0,'Monday'); assert.equal(l.offset,330)
  const k = localParts(Date.parse('2026-12-06T20:00:00Z'),'Asia/Kathmandu'); assert.equal(k.hour,1); assert.equal(k.minute,45)
})
test('H. daylight saving: same local time, distinct instants and offsets',()=>{
  const a = localParts(Date.parse('2026-11-01T05:30:00Z'),'America/New_York'), b = localParts(Date.parse('2026-11-01T06:30:00Z'),'America/New_York')
  assert.equal(a.hour,1); assert.equal(b.hour,1); assert.equal(a.minute,30); assert.equal(b.minute,30); assert.equal(a.offset,-240); assert.equal(b.offset,-300); assert.notEqual(a.ms,b.ms)
  assert.deepEqual(zonedToUtc('2026-11-01',1,30,'America/New_York'),[Date.parse('2026-11-01T05:30:00Z'),Date.parse('2026-11-01T06:30:00Z')],'ambiguous')
  assert.deepEqual(zonedToUtc('2026-03-08',2,30,'America/New_York'),[],'nonexistent')
  assert.deepEqual(zonedToUtc('2026-12-07',1,30,'Asia/Kolkata'),[Date.parse('2026-12-06T20:00:00Z')])
  const ny = validateActivity([rec({sourceZone:'America/New_York',date:'2026-11-01',hour:1}),rec({sourceZone:'America/New_York',date:'2026-11-01',hour:3})],prof(),end)
  const placed = analyzeActivity(ny.selected,'America/New_York',end,60); assert.deepEqual(placed.rejectedPlacements,['ambiguous source hour during a daylight-saving overlap'])
})
const prefs = over => ({...defaultPreferences,...over})
const cand = (weekday,hour,primary=1) => ({weekday,startMinutes:hour*60,durationMinutes:120,evidence:'supported-both',rank:0,primary,secondary:50,weekdayScore:null})
test('I. schedule constraints',()=>{
  const p = prefs({postsPerWeek:3,maxPerDay:1,minGapHours:24,startHour:0,endHour:0})
  const plan = buildPlan([cand(0,9),cand(0,18,1.2),cand(2,9),cand(4,9)],p)
  assert.equal(plan.posts.length,3); assert.equal(new Set(plan.posts.map(x=>x.weekday)).size,3); assert.ok(verifyPlan(plan.posts,p).ok)
  assert.deepEqual(plan.posts.map(x=>[x.weekday,x.startMinutes]),[[0,1080],[2,540],[4,540]],'best candidate first, deterministic')
  const short = buildPlan([cand(0,9),cand(1,9)],prefs({postsPerWeek:3,minGapHours:48,startHour:0,endHour:0}))
  assert.equal(short.posts.length,1); assert.equal(short.shortfall,2); assert.ok(short.reasons.some(r=>r.includes('48 hours')))
  assert.equal(buildPlan([],p).state,'insufficient data')
  const wrap = buildPlan([cand(6,22),cand(0,8)],prefs({postsPerWeek:2,minGapHours:12,startHour:0,endHour:0})); assert.equal(wrap.posts.length,1,'Sunday 22:00 and Monday 08:00 are 10 h apart across the week boundary')
  assert.deepEqual(verifyPlan([{weekday:0,startMinutes:540},{weekday:0,startMinutes:600}],prefs({maxPerDay:1,minGapHours:24})).violations,['too many posts on one day','minimum gap violated'])
  const night = buildPlan([cand(1,23),cand(1,9)],prefs({postsPerWeek:2,startHour:22,endHour:2,minGapHours:0,maxPerDay:2})); assert.deepEqual(night.posts.map(x=>x.startMinutes),[1380],'hours crossing midnight are honoured')
})
test('J. Pareto across activity and performance',()=>{
  assert.deepEqual(pareto([{id:'A',values:[90,1.1]},{id:'B',values:[70,1.4]},{id:'C',values:[60,0.9]}],['max','max']).frontier,['A','B'])
  const f = slotFrontier([{slot:1,activity:90,adjusted:1.1,tier:'eligible'},{slot:2,activity:70,adjusted:1.4,tier:'eligible'},{slot:3,activity:60,adjusted:0.9,tier:'eligible'},{slot:4,activity:99,adjusted:9,tier:'insufficient'}])
  assert.deepEqual(f.frontier,['slot-1','slot-2']); assert.deepEqual(f.dominated,[{id:'slot-3',dominatedBy:2}]); assert.equal(f.excluded[0].id,'slot-4','insufficient performance is excluded, not scored')
})
test('activity validation: invalid values, hours, dates, zones, duplicates, accounts and provenance',()=>{
  const r = validateActivity([rec({value:-1}),rec({value:NaN}),rec({value:1.5}),rec({hour:24}),rec({hour:1.5}),rec({date:'2026-02-30'}),rec({date:'2026-12-06'}),rec({date:'2026-09-01'}),
    rec({sourceZone:'Mars/Base'}),rec({sourceZone:'+05:30'}),rec({account:'other'}),rec({provenance:'simulated'}),rec({metricId:'reach'}),rec({aggregation:'aggregate-hour'}),rec({value:5,availability:'not-collected'})],prof(),end)
  assert.deepEqual(r.rejected.map(x=>x.reason),['activity count must be a finite nonnegative integer','activity count must be a finite nonnegative integer','activity count must be a finite nonnegative integer',
    'invalid source hour','invalid source hour','invalid date','dated on or after the analysis date','outside the rolling 60-day retention window','invalid timezone','invalid timezone','account mismatch',
    'provenance mismatch: simulated and measured records cannot be combined','unsupported metric definition','invalid date','unavailable record carries a value'])
  const d = validateActivity([rec(),rec(),rec({hour:1,value:3}),rec({hour:1,value:4})],prof(),end); assert.equal(d.duplicates,1); assert.equal(d.conflicts,1); assert.equal(d.selected.length,1)
  assert.equal(isValidZone('Asia/Kolkata'),true); assert.equal(isValidZone('UTC'),true); assert.equal(isValidZone('IST'),false)
})
test('incompatible definitions are not combined; aggregates need a window',()=>{
  const r = validateActivity([...day(Array(24).fill(5)),rec({aggregation:'aggregate-hour',date:null,hour:3,periodStart:'2026-11-06',periodEnd:'2026-12-06'}),rec({provider:'other',hour:2})],prof(),end)
  assert.equal(r.selected.every(x=>x.aggregation==='date-hour' && x.provider==='fixture'),true); assert.equal(r.others.length,2)
  assert.equal(validateActivity([rec({aggregation:'aggregate-hour',date:null})],prof(),end).rejected[0].reason,'aggregate without a valid reporting window')
  assert.equal(validateActivity([rec({aggregation:'aggregate-hour',date:null,periodStart:'2026-11-06',periodEnd:'2026-12-08'})],prof(),end).rejected[0].reason,'reporting window ends after the analysis date')
})
test('unknown timezone: raw source hours, no conversion, no local recommendation',()=>{
  const recs = Array.from({length:7},(_,i)=>day(Array.from({length:24},(_,h)=>h===7?55:20),isoDay(end-1-i),{sourceZone:null})).flat()
  const a = activityOf(recs)
  assert.equal(a.frame.kind,'source'); assert.equal(a.frame.verified,false); assert.equal(a.frame.zone,null); assert.equal(a.relative[7],100)
  const p = preparePublishing({...prof(recs)},'2026-12-06'), r = analyzePublishing(p,{period:7,basis:168,objective:'views'})
  assert.ok(r.slots.every(s=>s.activity===null && s.evidence==='insufficient')); assert.equal(r.plan.posts.length,0)
  assert.ok(publishingInsights(r).some(i=>i.id==='timezone-unverified'))
})
test('UTC source in an Asia/Kolkata display: half-hour buckets, never split',()=>{
  const recs = day(Array.from({length:24},(_,h)=>h===18?80:20),'2026-12-01',{sourceZone:'UTC'})
  const a = activityOf(recs)
  assert.equal(a.frame.kind,'local'); assert.equal(a.frame.phase,30); assert.equal(a.rows[23].median,80,'UTC 18:00 is the 23:30 IST bucket'); assert.equal(a.rows.reduce((s,r)=>s+r.n,0),24)
})
test('windows: flat, all-zero, sparse, ties, two peaks and midnight crossing',()=>{
  const flat = findWindows(smooth(Array(24).fill(50)),Array(24).fill(50)); assert.equal(flat.flat,true); assert.equal(flat.windows.length,0)
  const zero = findWindows(Array(24).fill(0),Array(24).fill(0)); assert.equal(zero.windows.length,0); assert.match(zero.reason,/zero/)
  const sparse = findWindows(Array(24).fill(null).map((v,h)=>h<10?5:null),Array(24).fill(null)); assert.equal(sparse.state,'insufficient data')
  const two = Array.from({length:24},(_,h)=>[8,9,20,21].includes(h)?100:10), w = findWindows(smooth(two),two)
  assert.equal(w.windows.length,2); assert.ok(w.windows.some(x=>x.positions.includes(8)&&x.positions.includes(9)) && w.windows.some(x=>x.positions.includes(20)&&x.positions.includes(21)))
  assert.ok(w.windows.every(x=>x.length < 12),'no window spans the whole day')
  const mid = Array.from({length:24},(_,h)=>[23,0,1].includes(h)?100:10), m = findWindows(smooth(mid),mid)
  // Smoothed shoulders (32.5) at hours 22 and 2 exceed the upper quartile (13.875), so the window is 22–02 across midnight.
  assert.equal(m.windows[0].crossesMidnight,true); assert.equal(m.windows[0].start,22); assert.deepEqual(m.windows[0].positions,[22,23,0,1,2])
  const gap = Array.from({length:24},(_,h)=>h===20?null:[19,20,21].includes(h)?100:10), g = findWindows(smooth(gap),gap)
  assert.ok(g.windows.every(x=>!x.positions.includes(20)),'missing hours are never part of a window')
})
test('weekly matrix only from genuine weekday data; aggregate profile has no weekdays',()=>{
  const recs = Array.from({length:14},(_,i)=>day(Array(24).fill(10),isoDay(end-1-i))).flat()
  const a = activityOf(recs,14); assert.equal(a.weekly.state,'available'); assert.equal(a.weekly.cells[0][5].n,2); assert.equal(a.weekly.cells[0][5].expected,2)
  const agg = validateActivity(Array.from({length:24},(_,h)=>rec({aggregation:'aggregate-hour',date:null,hour:h,periodStart:'2026-11-06',periodEnd:'2026-12-06'})),prof(),end)
  const b = analyzeActivity(agg.selected,'Asia/Kolkata',end,30)
  assert.equal(b.weekly.state,'unsupported'); assert.deepEqual(b.weekly.cells,[]); assert.equal(b.rows[0].n,1); assert.equal(b.rows[0].mad,null,'no variability from one aggregate')
  assert.equal(b.comparison,null,'no consecutive comparison for aggregates')
})
test('consecutive period comparison requires complete profiles',()=>{
  const recs = Array.from({length:14},(_,i)=>day(Array.from({length:24},(_,h)=>i<7?(h===20?50:10):(h===8?50:10)),isoDay(end-1-i))).flat()
  const a = activityOf(recs,7); assert.equal(a.comparison.state,'available'); assert.ok(a.comparison.tv > 0)
  const partial = activityOf(recs.filter(r=>!(r.hour===3 && r.date===isoDay(end-9))),7); assert.equal(partial.comparison.state,'available')
  const missing = activityOf(recs.filter(r=>!(r.hour===3 && dayNumber(r.date) < end-7)),7); assert.equal(missing.comparison.state,'insufficient data')
})
const run = (name,o={}) => analyzePublishing(preparePublishing(makePublishingScenario(name),publishingDemoAsOf),{period:30,basis:168,objective:'views',...o})
test('historical normalization: self-exclusion, earlier-only baseline, zero baseline and minimum sample',()=>{
  const a = run('Strong historical performance slot'), p = a.posts.find(x=>x.norm!==null)
  assert.ok(p.baselineN >= 5); close(p.norm,p.value/p.baseline,1e-12)
  const pool = [{id:'x',format:'reel',published:1,collected:2,observed:true,values:{views:100},reasons:{}},...Array.from({length:5},(_,i)=>({id:'b'+i,format:'reel',published:0,collected:1,observed:true,values:{views:0},reasons:{}}))]
  const z = normalizePosts(pool,[pool[0]],'views','UTC',0); assert.match(z[0].reason,/zero baseline/); assert.equal(z[0].norm,null)
  const few = normalizePosts(pool.slice(0,4),[pool[0]],'views','UTC',0); assert.match(few[0].reason,/needs 5/)
  const self = normalizePosts([{...pool[0]},...Array.from({length:5},(_,i)=>({...pool[1],id:'c'+i,values:{views:50}}))],[pool[0]],'views','UTC',0)
  assert.equal(self[0].baselineN,5,'the post is excluded from its own baseline'); assert.equal(self[0].norm,2)
  const late = normalizePosts([{...pool[0]},...Array.from({length:5},(_,i)=>({...pool[1],id:'d'+i,collected:9,values:{views:50}}))],[pool[0]],'views','UTC',0)
  assert.equal(late[0].baselineN,0,'observations collected after the target are not used')
})
test('slot tiers, shrinkage of one lucky post and evidence classes',()=>{
  const a = run('One high-performing post with limited support'), lucky = a.slots.find(s=>s.n===1)
  assert.equal(lucky.tier,'insufficient'); assert.ok(lucky.median > 5 && lucky.adjusted < 2.1); assert.equal(lucky.evidence,'insufficient')
  assert.ok(publishingInsights(a).some(i=>i.id==='limited-sample'))
  const s = run('Strong historical performance slot'); assert.equal(s.recommendation.primary.startMinutes,18*60); assert.equal(s.recommendation.primary.evidence,'supported-both')
  for (const slot of s.slots) assert.equal(slot.tier, slot.n < 3 ? 'insufficient' : slot.n < 5 || slot.dates < 3 ? 'exploratory' : 'eligible')
  const c = run('Conflicting activity and performance signals')
  assert.equal(c.slots.find(x=>x.startMinutes===480).conflict,'activity-high-performance-low'); assert.equal(c.slots.find(x=>x.startMinutes===1200).conflict,'performance-high-activity-low')
  assert.equal(c.recommendation.primary,null,'no joint recommendation when signals disagree'); assert.ok(publishingInsights(c).some(i=>i.id==='trade-off'))
})
test('lower-is-better objective uses a difference, not a ratio',()=>{
  const a = run('Strong historical performance slot',{objective:'skipRate'}), p = a.posts.find(x=>x.norm!==null)
  assert.equal(p.kind,'difference'); close(p.norm,p.baseline-p.value,1e-12); assert.ok(a.slots.find(x=>x.startMinutes===1080).median > 0,'the strong slot has lower skip rates')
})
test('paid and organic scopes and unequal ages are not mixed',()=>{
  const p = makePublishingScenario('Strong historical performance slot')
  const obs = p.content.observations.map((o,i)=>i%7===0?{...o,paidScope:'organic-and-paid'}:o)
  const a = analyzePublishing(preparePublishing({...p,content:{...p.content,observations:obs}},publishingDemoAsOf),{period:30,basis:168,objective:'views'})
  assert.equal(a.options.scope,'organic'); assert.ok(a.posts.length < run('Strong historical performance slot').posts.length,'posts observed only in the other scope are excluded')
  const l = run('Strong historical performance slot',{basis:'lifetime'}), f = run('Strong historical performance slot')
  assert.notEqual(l.posts.find(x=>x.norm!==null).value,f.posts.find(x=>x.norm!==null).value,'lifetime and 7-day bases are separate cohorts')
})
test('holdout is chronological and descriptive',()=>{
  const a = run('Strong historical performance slot',{period:60})
  assert.equal(a.holdout.state,'available'); assert.ok(a.holdout.range.trainEnd <= a.holdout.range.testStart); assert.ok(a.holdout.train >= 10 && a.holdout.evaluation >= 5)
  assert.ok(a.holdout.methods.every(m=>m.coverage >= 0 && m.coverage <= 1)); assert.ok(!('accuracy' in a.holdout))
  assert.equal(holdout([],null).state,'insufficient data')
})
test('frequency vs goal, previous period and relationship need coverage and weeks',()=>{
  const a = run('Irregular publishing frequency',{period:30}); assert.ok(a.frequency.perWeek < 5); assert.ok(publishingInsights(a).some(i=>i.id==='below-frequency')); assert.ok(publishingInsights(a).some(i=>i.id==='irregular-gaps'))
  assert.equal(a.frequency.previous.current + a.frequency.previous.posts <= 24, true)
  const sixty = run('Clear evening activity peak',{period:60}); assert.equal(sixty.frequency.previous,null,'no previous 60-day period'); assert.equal(sixty.frequency.relationship.state,'available')
})
test('restrictive constraints produce a reported shortfall and a valid plan',()=>{
  const a = run('Restrictive scheduling constraints')
  assert.ok(a.plan.shortfall > 0); assert.ok(verifyPlan(a.plan.posts,a.prefs).ok); assert.ok(a.plan.posts.every(p=>[5,6].includes(p.weekday)))
  assert.ok(publishingInsights(a).some(i=>i.id==='plan-shortfall'))
  for (const n of publishingScenarioNames) { const r = run(n); assert.ok(verifyPlan(r.plan.posts,r.prefs).ok,n) }
})
test('preferences validation',()=>{
  const {prefs,issues} = normalizePreferences({zone:'Nowhere/City',postsPerWeek:0,availableDays:[1,1],maxPerDay:9,startHour:10})
  assert.equal(prefs.zone,'Asia/Kolkata'); assert.equal(prefs.postsPerWeek,3); assert.equal(prefs.startHour,10); assert.equal(issues.length,4)
})
test('no recommendations from fabricated history: measured Wealthcrafter sample',()=>{
  const p = legacyPublishingProfile({account:'creator-owner',label:'W',content:{account:'creator-owner',provenance:'measured',label:'W',zone:'Asia/Kolkata',componentSemantics:'partial',metadata:[],observations:[]},notes:['n']})
  const a = analyzePublishing(preparePublishing(p,'2026-12-06'),{period:30,basis:168,objective:'views'})
  assert.equal(a.activity.state,'not collected'); assert.equal(a.posts.length,0); assert.equal(a.plan.posts.length,0); assert.equal(a.frequency.state,'insufficient data')
  assert.deepEqual(publishingInsights(a).map(i=>i.id),['no-recommendation'])
  assert.equal(preparePublishing({...p,content:{...p.content,account:'other'}},'2026-12-06'),null,'content from another account is refused')
  assert.equal(preparePublishing({...p,content:{...p.content,provenance:'simulated'}},'2026-12-06'),null,'mixed provenance is refused')
})
const snap = a => JSON.stringify({act:a.activity,slots:a.slots,wd:a.weekdays,f:a.frontier,h:a.holdout,fr:a.frequency,plan:a.plan})
test('deterministic, order-independent output and insights across scenarios',()=>{
  for (const name of publishingScenarioNames) {
    const p = makePublishingScenario(name), rev = {...p,activity:[...p.activity].reverse(),content:{...p.content,metadata:[...p.content.metadata].reverse(),observations:[...p.content.observations].reverse()}}
    for (const objective of ['views','skipRate']) {
      const o = {period:30,basis:168,objective}, a = analyzePublishing(preparePublishing(p,publishingDemoAsOf),o), b = analyzePublishing(preparePublishing(rev,publishingDemoAsOf),o)
      assert.equal(snap(a),snap(b),name); const ins = publishingInsights(a); assert.deepEqual(ins,publishingInsights(b),name)
      assert.ok(ins.length >= 1 && ins.length <= 6, name)
      for (const i of ins) {
        for (const k of ['id','category','title','period','objective','timezone','sample','explanation','action','provenance']) assert.ok(typeof i[k]==='string' && i[k].length,name+' '+k)
        assert.ok(i.evidence.length && i.limitations.length); assert.equal(i.provenance,'Simulated example data')
        assert.doesNotMatch(i.title+i.explanation+i.action,/guarantee|optimal|best time|significan|will increase|caused|fraud/i)
      }
    }
  }
})
test('scenario expectations',()=>{
  const ids = (n,o) => publishingInsights(run(n,o)).map(i=>i.id)
  assert.ok(ids('Clear morning activity peak').includes('activity-window')); assert.equal(run('Clear morning activity peak').activity.windows.windows[0].start,5)
  assert.ok(ids('Weekday and weekend differences').includes('weekday-weekend'))
  assert.ok(ids('Flat activity profile').includes('flat-activity')); assert.equal(run('Flat activity profile').plan.posts.length,0)
  assert.ok(run('Midnight-crossing peak').activity.windows.windows[0].crossesMidnight)
  assert.ok(run('Missing hourly activity').activity.partial); assert.equal(run('Missing hourly activity').activity.rows[3].n,0)
  assert.equal(run('Insufficient historical evidence').recommendation.primary,null)
  assert.equal(run('Two activity peaks').activity.windows.windows.length,2)
})
