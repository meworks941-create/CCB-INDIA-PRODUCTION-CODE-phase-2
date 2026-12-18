import test from 'node:test'
import assert from 'node:assert/strict'
import { marketplaceCreators, verifiedCreatorProfile } from '../lib/ccb-data.ts'
import { discoveryRows } from '../lib/discovery/projection.ts'
import { buildIndex } from '../lib/discovery/search.ts'
import { discloseMetrics } from '../lib/portfolio-disclosure.ts'
import { normalizeBrief } from '../lib/brand-matching/brief.ts'
import { candidates, engagementCohort } from '../lib/brand-matching/features.ts'
import { assess } from '../lib/brand-matching/scoring.ts'
import { robust, aggregateRates } from '../lib/engagement/statistics.ts'
import { comparisonExample, exampleDate as day } from '../lib/creator-comparison/example.ts'
import { differences, distribution, totalVariation, qualifyReleased } from '../lib/creator-comparison/measurements.ts'
import { availability, buildComparison, comparisonDirectory } from '../lib/creator-comparison/model.ts'
import { comparisonIds, changeComparison } from '../lib/creator-comparison/selection.ts'
import { compareCurrentBrief } from '../lib/creator-comparison/matching.ts'

const eq=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-8)
const inspect=(model,key)=>model.rows.find(row=>row.key===key)
const all=rows=>[...rows.keys()]

test('F01–03 F31 safe selection resolves stable IDs, four limit, replacement and removal',()=>{
  const owner=verifiedCreatorProfile
  const rows=discoveryRows('Brand',marketplaceCreators,null,owner,day)
  const map=comparisonDirectory(rows,owner.id,null)
  const ids=all(map).slice(0,5)
  const stored=[ids[0],ids[0],owner.id,'removed',null,...ids.slice(1)]
  assert.deepEqual(comparisonIds(stored,map),ids.slice(0,4))
  assert.deepEqual(comparisonIds({0:ids[0]},map),[])
  assert.deepEqual(changeComparison(stored,map,ids[4]),ids.slice(0,4))
  assert.deepEqual(changeComparison(stored,map,ids[4],ids[1]),[ids[0],ids[4],ids[2],ids[3]])
  assert.deepEqual(changeComparison(stored,map,ids[0]),ids.slice(1,4))
  assert.deepEqual(comparisonIds(stored,comparisonDirectory([],owner.id,null)),[])
})
test('F04–10 exact signature and temporal gates; differences and reference direction',()=>{
  const model=comparisonExample(), view=buildComparison(model,all(model),day,'example-1')
  const row=inspect(view,'engagementPerReach')
  eq(row.cells[0].delta.absolute,1.8)
  eq(row.cells[0].delta.percentagePoints,1.8)
  eq(row.cells[0].delta.relative,52.9411764705882)
  assert.equal(row.cells[2].delta,null)
  assert.equal(row.cells[2].status,'Incompatible measurement')
  const a=row.cells[0].reading,b=row.cells[1].reading
  for(const change of [{metric:'engagementPerFollower'},{period:'diff'},{unit:'accounts'},{version:'old'},{population:'followers'}]){
    assert.equal(differences(a,{...b,signature:{...b.signature,...change}}),null)
  }
  assert.equal(differences(a,{...b,value:0}).relative,null)
  assert.equal(differences({...a,scale:'signed',value:-5},{...b,scale:'signed',value:-10}).relative,null)
  const reel=inspect(view,'formatViews:Reels').cells[0].reading
  assert.equal(differences(reel,{...reel,signature:{...reel.signature,metric:'views'}}),null)
  eq(inspect(buildComparison(model,all(model),day,'example-0'),'engagementPerReach').cells[1].delta.absolute,-1.8)
})
test('F11–14 canonical robust content and weighted rates preserve valid zeros',()=>{
  const sample=[4000,5000,6000,7000,100000]
  const stats=robust(sample)
  assert.equal(stats.median,6000);assert.equal(stats.iqr,2000)
  const aggregate=aggregateRates([{numerator:8,denominator:100},{numerator:60,denominator:300},{numerator:800,denominator:null}])
  assert.equal(aggregate.count,2);eq(aggregate.weighted,17)
  assert.equal(aggregateRates([{numerator:5,denominator:0}]).weighted,null)
  assert.equal(aggregateRates([{numerator:0,denominator:100}]).weighted,0)
})
test('F15–18 audience alignment uses common canonical support and preserves unknown mass',()=>{
  const row=inspect(buildComparison(comparisonExample(),['example-0','example-1'],day,'example-1'),'audienceCountries')
  eq(row.cells[0].tvd,.1);eq(row.cells[0].segmentPoints.get('india'),10)
  const partial=distribution([{label:'India',share:.6}],false)
  assert.equal(partial.unreported,.4);assert.equal(partial.shares.get('india'),.6)
  assert.equal(totalVariation(partial,row.cells[1].reading.distribution),null)
  assert.equal(distribution([{label:'India',share:.4},{label:' india ',share:.6}],true),null)
  assert.equal(totalVariation(distribution([{label:'Mumbai',share:1}],true),row.cells[0].reading.distribution),null)
})
test('F19–24 coverage, ties, commercial semantics and availability',()=>{
  const map=comparisonExample(), first=map.get('example-0')
  const same=structuredClone(first)
  same.row.id='fourth'; map.set('fourth',same)
  const r=inspect(buildComparison(map,all(map),day,'example-1'),'engagementPerReach')
  eq(r.coverage,.75)
  assert.deepEqual(r.highlighted,['example-0','fourth'])
  assert.deepEqual(inspect(buildComparison(map,['example-0'],day),'engagementPerReach').highlighted,[])
  const price=inspect(buildComparison(map,all(map),day,'example-1'),'price')
  assert.equal(price.direction,'lower')
  assert.equal(price.cells[2].delta,null)
  assert.equal(availability(first,day,day),'Requires confirmation')
  assert.equal(availability({...first,commercial:{capacity:{start:day,end:day,zone:'Asia/Kolkata',state:'blocked'}}},day,day),'Confirmed conflict')
  assert.equal(availability({...first,commercial:{capacity:{start:day,end:day,zone:'Asia/Kolkata',state:'confirmed'}}},day,day),'Confirmed capacity for requested dates')
})
test('F25–26 compare one current B03 brief using the same policy, required states and bounds',()=>{
  const source=discoveryRows('Brand',marketplaceCreators,null,verifiedCreatorProfile,day)
  const prepared=candidates(buildIndex(source),null,day)
  const cohort=engagementCohort(prepared), ids=[prepared[0].row.id,prepared[1].row.id]
  const byId=new Map(prepared.map(c=>[c.row.id,c]))
  const brief=normalizeBrief([{key:'category',mode:'preferred',input:'Finance'},{key:'price',mode:'required',input:'10000'}])
  const actual=compareCurrentBrief(ids,byId,cohort,brief,day)
  assert.deepEqual([...actual.values()],assess(prepared,brief,cohort,day).filter(m=>ids.includes(m.id)))
  assert.ok([...actual.values()].every(m=>m.group==='confirmation'))
  const updated=compareCurrentBrief(ids,byId,cohort,normalizeBrief([{key:'category',mode:'preferred',input:'Travel'}]),day)
  assert.notDeepEqual(updated,actual)
})
test('F27–30 C14 hidden analytics do not affect rows, rationales, coverage or highlights',()=>{
  const maps=comparisonExample(), id='example-0', first=maps.get(id)
  const safe=first.portfolio.metrics.find(m=>m.id==='engagementPerReach')
  const compare=value=>{
    const metrics=discloseMetrics({ownerId:id,viewerRole:'brand',surface:'brand-profile',published:true,selected:[],asOf:day,
      evidence:[{metric:'engagementPerReach',accountId:id,provenance:'measured',value,observedOn:day}]})
    const map=new Map(maps)
    map.set(id,{...first,portfolio:{...first.portfolio,metrics}})
    return buildComparison(map,all(map),day,id)
  }
  assert.deepEqual(compare(10),compare(99))
  const revoked=inspect(compare(10),'engagementPerReach')
  assert.equal(revoked.cells[0].reading,null)
  assert.equal(revoked.cells[1].delta,null);assert.deepEqual(revoked.highlighted,[])
  assert.equal(qualifyReleased(safe,'2027-04-01').status,'expired')
  assert.equal(qualifyReleased({...safe,window:{...safe.window,zone:undefined}},day).status,'incompatible')
  const reel=first.portfolio.metrics.find(m=>m.id==='formatViews')
  assert.equal(qualifyReleased({...reel,evidenceCount:2},day).status,'insufficient')
  assert.equal(qualifyReleased({...reel,id:'contentViews'},day).status,'not-applicable')
  assert.ok(!buildComparison(maps,all(maps),'2027-04-01').rows.some(row=>row.group==='Analytics'))
  assert.deepEqual(buildComparison(new Map([...maps].reverse()),all(maps),day,id),buildComparison(maps,all(maps),day,id))
})

