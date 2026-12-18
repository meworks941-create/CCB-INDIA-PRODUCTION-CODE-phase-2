import test from 'node:test'
import assert from 'node:assert/strict'
import { assign, readExperiments, validateExperiment } from '../lib/content-experiments/contracts.ts'
import { evaluate, summarizeComparison } from '../lib/content-experiments/analysis.ts'
import { buildSource, experimentSource } from '../lib/content-experiments/sources.ts'
import { makeContentScenario, contentDemoAsOf } from '../lib/content-intelligence/scenarios.ts'
import { localParts } from '../lib/publishing-intelligence/timezone.ts'

const posts = experimentSource('posts', '2026-12-07')
const weeks = experimentSource('weeks', '2026-12-07')
const data = posts.dataset(168, 'organic')
const stamp = '2026-12-06T00:00:00Z'
const labels = (a, b) => [{ label:a }, { label:b }]
const ranges = (a, b) => [{label:'First range',lower:a[0],upper:a[1]}, {label:'Second range',lower:b[0],upper:b[1]}]
const experiment = (dimension, variants, account=posts.account) => ({
  id:'comparison', account, name:'Comparison', hypothesis:'', dimension, variants, metric:'views',
  start:'2026-10-07', end:'2026-12-06', age:168, scope:'organic', target:5, assignments:[],
  status:'collecting', revision:1, created:stamp, updated:stamp,
})
const sample = values => values.map(value => ({value}))

test('CR11 median, IQR, signed improvement and evidence fixtures', () => {
  const result = summarizeComparison(sample([80,100,120]), sample([100,125,150]), 'max')
  assert.deepEqual(result.first, {value:100,n:3,iqr:20})
  assert.deepEqual(result.second, {value:125,n:3,iqr:25})
  assert.equal(result.improvement,25)
  assert.equal(result.relative,25)
  assert.equal(result.evidence,'early')
  const lower = summarizeComparison(sample([20,20,20]),sample([15,15,15]),'min')
  assert.deepEqual([lower.absolute,lower.improvement,lower.relative],[-5,5,25])
  const rate = summarizeComparison(sample(Array(10).fill(4)),sample(Array(10).fill(5)),'max')
  assert.deepEqual([rate.absolute,rate.relative,rate.evidence],[1,25,'descriptive'])
  const zero = summarizeComparison(sample([0,0,0,NaN,Infinity,null,-1]),sample([10,10,10]),'max')
  assert.deepEqual([zero.first.n,zero.absolute,zero.relative],[3,10,null])
  assert.equal(summarizeComparison([],sample([1,3]),'max').improvement,null)
  assert.equal(summarizeComparison(sample([1,1,1]),sample([1,1,1]),'max').improvement,0)
})
test('pooled engagement combines denominators and remains distinct from median rates', () => {
  const a = [{value:100,numerator:1,denominator:1},{value:1,numerator:1,denominator:100},{value:2,numerator:2,denominator:100}]
  const b = a.map(x => ({...x,value:x.value*2,numerator:x.numerator*2}))
  assert.equal(summarizeComparison(a,b,'max').first.value,2)
  const pooled = summarizeComparison(a,b,'max',true)
  assert.equal(pooled.first.value,400/201)
  assert.equal(pooled.second.value,800/201)
  assert.equal(pooled.relative,100)
})

const eligible = [...data.posts.values()].filter(post => post.observed)
function compare(e, first, second, manual=false) {
  assert.equal(validateExperiment(e),null)
  const assignments = [first, second].flatMap((rows,i) => rows.slice(0,3).map(post =>
    ({id:post.id,group:i?'B':'A',...(manual?{classification:e.variants[i].label}:{})})))
  const result = evaluate({...e,assignments}, data)
  assert.equal(result.first.n,3)
  assert.equal(result.second.n,3)
  assert.equal(result.evidence,'early')
  return assignments
}

test('canonical category and format cohorts use distinct post assignments', () => {
  compare(experiment('category',labels('Budgeting','Tax planning')),
    eligible.filter(p=>p.category==='Budgeting'),eligible.filter(p=>p.category==='Tax planning'))
  const e = experiment('format',[{label:'Reels',format:'reel'},{label:'Carousels',format:'carousel'}])
  compare(e,eligible.filter(p=>p.format==='reel'),eligible.filter(p=>p.format==='carousel'))
  assert.match(validateExperiment({...e,metric:'skipRate'}),/video/)
  const first = assign(e,{id:eligible[0].id,group:'A'})
  assert.equal(assign(first,{id:eligible[0].id,group:'B'}),first)
})
test('duration intervals and midnight-spanning publishing windows are nonoverlapping', () => {
  compare(experiment('duration',ranges([10,30],[30,90])),
    eligible.filter(p=>p.duration>=10&&p.duration<30),eligible.filter(p=>p.duration>=30))
  const timing = experiment('timing',ranges([1080,60],[60,1080]))
  const fixture = makePublishingTiming()
  const timed = fixture.dataset(168,'organic')
  const e = {...timing,account:fixture.account}
  const partition = [...timed.posts.values()].filter(p=>p.observed).map(post=>{
    const {hour} = localParts(post.published,timed.zone)
    return {id:post.id,group:hour>=18||hour<1?'A':'B'}
  })
  assert.equal(validateExperiment(e),null)
  const result = evaluate({...e,assignments:partition},timed)
  assert.ok(result.first.n>=3 && result.second.n>=3)
  assert.match(validateExperiment(experiment('timing',ranges([1320,120],[60,300]))),/overlap/)
  assert.match(validateExperiment(experiment('duration',ranges([5,20],[19,30]))),/overlap/)
})
const makePublishingTiming = () => weeks

test('sponsorship, purpose and series use declarations, with distribution held constant', () => {
  for (const [dimension,a,b] of [['sponsorship','Sponsored','Not sponsored'],['purpose','Educational','Entertainment'],['series','Series one','Series two']]) {
    const e = experiment(dimension,labels(a,b))
    const assignments = compare(e,eligible.slice(0,3),eligible.slice(3,6),true)
    const unknown = evaluate({...e,assignments:assignments.map(({classification,...row})=>row)},data)
    assert.deepEqual([unknown.first.n,unknown.second.n],[0,0])
    const incompatible = evaluate({...e,scope:'organic-and-paid',assignments},data)
    assert.equal(incompatible.first.n,0)
  }
})
test('frequency joins complete weekly counts to canonical period outcomes', () => {
  const e = experiment('frequency',ranges([0,1],[3,5]),weeks.account)
  const input = weeks.dataset(168,'organic')
  const assignments = [...input.periods.values()].map(p=>({id:p.id,group:p.posts<=1?'A':'B'}))
  const result = evaluate({...e,assignments},input)
  assert.deepEqual([result.first.n,result.first.value,result.second.n,result.second.value],[3,405,5,680])
  const change = new Map(input.periods)
  const p = change.get(assignments[0].id)
  change.set('overlap',{...p,id:'overlap',start:p.start+1,end:p.end+1})
  const a = change.get(assignments[1].id), b = change.get(assignments[2].id)
  change.set(a.id,{...a,complete:false})
  change.set(b.id,{...b,end:b.end-1})
  const invalid = evaluate({...e,assignments:[...assignments,{id:'overlap',group:'B'}]}, {...input,periods:change})
  assert.equal(invalid.excluded.length,4)
  assert.equal(invalid.improvement,null)
  assert.match(validateExperiment(experiment('frequency',ranges([0,3],[3,5]))),/overlap/)
})
test('mixed accounts, unequal ages, unknown timestamps and expired details suppress outcomes', () => {
  const e = experiment('series',labels('One','Two'))
  const assignments = compare(e,eligible.slice(0,3),eligible.slice(3,6),true)
  for (const input of [{...data,account:'other'},posts.dataset(24,'organic'),{...data,asOf:'2027-04-01'}])
    assert.equal(evaluate({...e,assignments},input).first.n,0)
  const first = data.posts.get(assignments[0].id)
  const modified = new Map(data.posts).set(first.id,{...first,published:null})
  assert.equal(evaluate({...e,assignments},{...data,posts:modified}).first.n,2)
  const measured = experimentSource('','2026-12-07')
  assert.ok(measured.legacy.length>0)
  assert.equal(measured.dataset(168,'organic').posts.size,0)
})
test('C04 canonical normalization collapses repeated snapshots and rejects conflicting ones', () => {
  const p = makeContentScenario('Balanced content performance')
  const one = p.observations.find(row=>row.observation==='fixed-age' && row.ageHours===168)
  const same = buildSource({...p,observations:[...p.observations,one]},contentDemoAsOf,null,null)
  assert.equal(same.dataset(168,'organic').posts.get(one.mediaId).values.views,data.posts.get(one.mediaId).values.views)
  const conflict = buildSource({...p,observations:[...p.observations,{...one,metrics:{...one.metrics,views:one.metrics.views+1}}]},contentDemoAsOf,null,null)
  assert.equal(conflict.dataset(168,'organic').posts.get(one.mediaId).observed,false)
})
test('persistence keeps valid revisions and recovers mixed or malformed records', () => {
  const e = experiment('series',labels('One','Two'))
  const saved = {...e,status:'completed',assignments:[{id:'1',group:'A',classification:'One'}]}
  const input = JSON.parse(JSON.stringify({version:1,records:[null,{...e,id:'bad',start:'2026-02-31'},saved,{...saved,revision:9},
    {...e,id:'recover',assignments:[null,{id:'1',group:'A',classification:'One'},{id:'1',group:'B',classification:'Two'}]}]}))
  const restored = readExperiments(input)
  assert.deepEqual(restored[0],saved)
  assert.equal(restored.length,2)
  assert.deepEqual(restored[1].assignments,saved.assignments)
  assert.deepEqual(readExperiments({...input,version:2}),[])
  assert.equal(assign(saved,{id:'2',group:'A'}),saved)
})
