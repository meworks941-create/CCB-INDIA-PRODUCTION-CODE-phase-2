import test from 'node:test'
import assert from 'node:assert/strict'
import {analyzeGrowth} from '../lib/growth/engine.ts'
import {definitions,parsePeriod} from '../lib/growth/contracts.ts'
import {growthInsights} from '../lib/growth/insights.ts'
import {distribution,senSlope} from '../lib/growth/statistics.ts'
import {makeScenario,scenarioNames,demoEnd} from '../lib/growth/scenarios.ts'

const ctx = {account:'test',source:'fixture',zone:'UTC',provenance:'measured'}
const date = i => new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10)
function record(metric,a,b,value) {
  const [unit,aggregation] = definitions[metric]
  return {...ctx,metric,unit,aggregation,start:date(a),end:date(b),observedAt:date(b)+'T00:00:00Z',
    scope:'account',version:1,value,availability:value===null?'unavailable':'available'}
}
const counts = values => values.flatMap((v,i)=>v===undefined?[]:[record('followers',i,i,v)])
const run = (rows, span=7) => analyzeGrowth(rows,ctx,date(7),7,span)
const details = values => run(counts(values)).data.current
for (const [name,values,net,pct] of [
  ['gain',[10,11,12,13,14,15,16,17],7,70], ['decline',[10,9,8,7,6,5,4,3],-7,-70],
  ['flat',Array(8).fill(10),0,0], ['zero baseline',[0,1,2,3,4,5,6,7],7,null],
]) test(name,()=>{const w=details(values); assert.equal(w.net,net);assert.equal(w.percent,pct);assert.equal(w.velocity,net/7)})
test('missing boundaries and elapsed time',()=>{
  const w=details([undefined,10,undefined,undefined,19])
  assert.deepEqual(w.observedInterval,{from:date(1),to:date(4),elapsed:3,perDay:3})
  assert.equal(w.net,null);assert.equal(w.daily.n,0);assert.equal(w.quality.missing,6);assert.equal(w.quality.daysSinceLastSnapshot,3)
})
test('order, duplicates and immutability',()=>{
  const rows=counts([10,12,16,17]);const copy=structuredClone(rows)
  assert.deepEqual(run([...rows].reverse()).data,run(rows).data)
  assert.deepEqual(run([...rows,rows[1]]).data,run(rows).data);assert.equal(run([...rows,rows[1]]).issues.duplicates,1)
  assert.deepEqual(rows,copy)
})
test('conflicting values suppress results',()=>assert.equal(run([...counts([10]),...counts([11])]).status,'invalid input'))
for (const [name,patch,status] of [
  ['negative',{value:-1},'invalid input'],['infinite',{value:Infinity},'invalid input'],['NaN',{value:NaN},'invalid input'],
  ['null masquerading as available',{value:null},'invalid input'],['scope',{account:'other'},'incompatible period'],
  ['wrong time zone',{zone:'Asia/Kolkata'},'incompatible period'],['mixed provenance',{provenance:'simulated'},'incompatible period'],
  ['snapshot spanning days',{end:date(1)},'incompatible period'],['invalid date',{start:'2026-02-31'},'incompatible period'],
  ['intraday count',{observedAt:date(0)+'T12:00:00Z'},'invalid input'],
]) test(name,()=>assert.equal(run([...counts([5]),{...record('followers',0,0,5),...patch}]).status,status))
test('robust distribution and positive net concentration',()=>{
  const w=details([20,21,22,23,24,25,35,30])
  assert.equal(w.daily.median,1);assert.equal(w.daily.mean,10/7);assert.equal(w.daily.mad,0)
  assert.equal(w.daily.positive,6);assert.equal(w.daily.negative,1);assert.equal(w.daily.worst,-5)
  assert.ok(Math.abs(w.daily.concentration-100*10/15)<1e-10)
  assert.equal(distribution([1,2,3,4,5]).mad,1);assert.equal(distribution([1,2,3,4,5]).iqr,2)
  assert.equal(distribution([-2,0]).concentration,null)
})
test('EWMA three-observation warmup, recursion and reset',()=>{
  const s=run(counts([100,102,106,114,undefined,115,116,117]),3).data.current.series
  assert.equal(s[1].momentum,null);assert.equal(s[3].momentum,5.5);assert.equal(s[7].momentum,null)
  assert.equal(run(counts([100,102]),1).data.current.series[1].momentum,2)
})
test('pairwise slope uses elapsed days',()=>assert.equal(senSlope([{day:0,followers:10},{day:2,followers:14},{day:7,followers:24}]),2))
for (const size of [7,14,30,60]) test('rolling boundaries '+size,()=>{
  const {records,context}=makeScenario('Steady growth')
  const {current,comparison}=analyzeGrowth(records,context,demoEnd,size).data
  assert.equal(current.net,size*4);assert.equal(current.daily.n,size);assert.equal(current.gross,size*6)
  if(size===60) assert.equal(comparison.previous,null)
  else {assert.equal(current.start,comparison.previous.end);assert.equal(comparison.delta,0)}
})
test('acceleration and recovery',()=>{
  for(const [scenario,label] of [['Accelerating growth','Improving growth'],['Recovery','Recovery from decline to growth'],['Slowing growth','Slowing growth']]){
    const {records,context}=makeScenario(scenario)
    const c=analyzeGrowth(records,context,demoEnd,30).data.comparison
    assert.equal(c.direction,label)
    if(scenario==='Recovery'){assert.equal(c.delta,6);assert.equal(c.relative,null)}
  }
})
test('scope- and period-compatible flows and efficiency',()=>{
  const rows=counts([10,11,12,13,14,15,16,17])
  for(let i=0;i<7;i++)rows.push(record('follows',i,i+1,4),record('unfollows',i,i+1,2),record('dailyReach',i,i+1,10))
  rows.push(record('visits',0,7,0),record('periodReach',0,6,100))
  let w=run(rows).data.current
  assert.equal(w.lossRatio,.5);assert.equal(w.discrepancyDays,7);assert.equal(w.reconciliation,7)
  assert.equal(w.netPerThousandReached,null);assert.equal(w.followsPerThousandVisits,null)
  w=run([...rows,record('periodReach',0,7,100)]).data.current
  assert.equal(w.netPerThousandReached,70);assert.equal(w.followsPerThousandReached,280)
})
test('missing is distinct from zero and sample thresholds apply',()=>{
  assert.equal(run([]).status,'unavailable');const w=details([12,12])
  assert.equal(w.daily.flat,1);assert.equal(w.slope,null);assert.equal(w.daily.iqr,null);assert.equal(w.gross,null)
  assert.equal(run([record('followers',0,0,null)]).data.current.quality.snapshots,0)
})
test('all demonstration insights and quality are deterministic',()=>{
  for(const name of scenarioNames){const {records,context}=makeScenario(name);const r=analyzeGrowth(records,context,demoEnd,30)
    assert.deepEqual(growthInsights(r),growthInsights(analyzeGrowth(records.toReversed(),context,demoEnd,30)))
    assert.ok(growthInsights(r).every(i=>i.action && i.quality && i.evidence && i.limitation))
  }
})
test('legacy reporting period and stale history',()=>{
  assert.equal(parsePeriod('90 days'),60)
  assert.equal(run([record('followers',-60,-60,42)]).issues.outsideRetention,1)
})


test('malformed scopes, metric names, oversized batches and invalid options fail closed',()=>{
  assert.equal(analyzeGrowth([],null,date(7),7).status,'invalid input')
  assert.equal(analyzeGrowth([],{...ctx,account:12},date(7),7).status,'invalid input')
  assert.equal(run([{...record('followers',0,0,1),metric:{}}]).status,'invalid input')
  assert.equal(run(Array(4097).fill(null)).status,'invalid input')
  assert.equal(run([],0).status,'invalid input')
})

function comparisonFixture(period, previousChange, currentChange, previousLosses, currentLosses) {
  const cutoff = 60, start = cutoff - 2*period
  const rows = []
  let followers = 1000
  rows.push(record('followers',start,start,followers))
  for (let day=1; day<=2*period; day++) {
    const delta = day<=period ? previousChange : currentChange
    followers += delta
    rows.push(record('followers',start+day,start+day,followers))
    const loss = day<=period ? previousLosses : currentLosses
    rows.push(record('follows',start+day-1,start+day,Math.max(0,delta)+loss),
      record('unfollows',start+day-1,start+day,loss))
  }
  return {rows, cutoff:date(cutoff)}
}
for (const period of [7,14,30]) test('independent consecutive period arithmetic '+period,()=>{
  const {rows,cutoff}=comparisonFixture(period,2,5,0,0)
  const {current,comparison}=analyzeGrowth(rows,ctx,cutoff,period).data
  const prevStart=60-2*period, boundary=60-period, end=60
  assert.equal(comparison.previous.start,date(prevStart)); assert.equal(comparison.previous.end,date(boundary))
  assert.equal(current.start,date(boundary)); assert.equal(current.end,date(end))
  assert.equal(comparison.previous.net,2*period); assert.equal(comparison.previous.velocity,2)
  assert.equal(current.net,5*period); assert.equal(current.velocity,5)
  assert.equal(comparison.delta,3); assert.equal(comparison.relative,150)
})
test('zero prior velocity and negative-to-positive comparison',()=>{
  for (const [prior,recent,expected,label] of [[0,5, null,'Improving growth'],[-2,5,null,'Recovery from decline to growth']]) {
    const {rows,cutoff}=comparisonFixture(7,prior,recent,0,0)
    const c=analyzeGrowth(rows,ctx,cutoff,7).data.comparison
    assert.equal(c.previous.velocity,prior); assert.equal(c.delta,recent-prior)
    assert.equal(c.relative,expected); assert.equal(c.direction,label)
  }
})
test('incomplete prior period suppresses comparison',()=>{
  const {rows,cutoff}=comparisonFixture(7,2,5,0,0)
  const missing=date(60-7-3)
  const result=analyzeGrowth(rows.filter(r=>!(r.metric==='followers'&&r.start===missing)),ctx,cutoff,7)
  assert.equal(result.data.comparison.delta,null)
  assert.equal(result.data.comparison.direction,'Insufficient evidence')
})
test('60-day range has no unsupported previous period',()=>{
  const {rows,cutoff}=comparisonFixture(30,2,5,0,0)
  const result=analyzeGrowth(rows,ctx,cutoff,60)
  assert.equal(result.data.comparison.previous,null)
  assert.equal(result.data.comparison.delta,null)
})
test('gross follower-loss insight reports daily and relative increases',()=>{
  const {rows,cutoff}=comparisonFixture(7,2,5,2,5)
  const insights=growthInsights(analyzeGrowth(rows,ctx,cutoff,7))
  const loss=insights.find(i=>i.id==='follower-losses')
  assert.ok(loss); assert.match(loss.evidence,/previous 14 losses \(2\/day\) and current 35 \(5\/day\)/)
  assert.match(loss.evidence,/increase 3\/day \(150% relative increase\)/)
  assert.ok(loss.period&&loss.quality&&loss.action&&loss.limitation)
})
test('loss insight requires complete gross flow coverage and handles zero baseline',()=>{
  let {rows,cutoff}=comparisonFixture(7,0,0,0,3)
  let loss=growthInsights(analyzeGrowth(rows,ctx,cutoff,7)).find(i=>i.id==='follower-losses')
  assert.ok(loss); assert.match(loss.evidence,/relative change unavailable because the previous rate was zero/)
  ;({rows,cutoff}=comparisonFixture(7,0,0,0,3))
  const omitted=rows.filter(r=>!(r.metric==='unfollows'&&r.start===date(60-2*7)))
  assert.equal(growthInsights(analyzeGrowth(omitted,ctx,cutoff,7)).some(i=>i.id==='follower-losses'),false)
})
test('consistency insight compares complete periods and describes sparse history',()=>{
  const {rows,cutoff}=comparisonFixture(7,2,5,0,0)
  const r=analyzeGrowth(rows,ctx,cutoff,7)
  const ins=growthInsights(r).find(i=>i.id==='consistency')
  assert.ok(ins); assert.match(ins.evidence,/MAD changed from 0 to 0/)
  const sparse=analyzeGrowth(rows.filter(row=>!(row.metric==='followers'&&row.start===date(60-7-3))),ctx,cutoff,7)
  const descriptive=growthInsights(sparse).find(i=>i.id==='consistency')
  assert.ok(descriptive); assert.match(descriptive.limitation,/not enough compatible complete history/)
})
