import test from 'node:test'
import assert from 'node:assert/strict'
import {buildDays,rankedMedia,distribution} from '../lib/instagram/overview.ts'
import {Instagram,retrieve} from '../lib/instagram/provider.ts'
import {prepare} from '../lib/instagram/prepare.ts'
import {dashboardInsights,overviewPerformance} from '../lib/instagram/recommendations.ts'
import {detailAsOf} from '../lib/instagram/signals.ts'
import {fixture} from './p09-fixture.mjs'
const at=Date.parse('2026-11-30T18:30:00Z')
const day=86400000
function point(key,value,i=0){
 return {key:'period_'+key,value,start:new Date(at-(i+1)*day).toISOString(),ending:new Date(at-i*day).toISOString(),collected:new Date(at+2000).toISOString()}
}
test('Daily trend aligns prior windows, distinguishes unavailable, measured zero and no denominator',()=>{
 const rows=[point('views',0),point('views',8,7),point('total_interactions',3),point('reach',10),point('reach',0,2),point('total_interactions',0,2)]
 const trend=buildDays(rows,'views',7,'2026-12-01')
 assert.equal(trend.coverage,1)
 assert.equal(trend.points[6].value,0)
 assert.equal(trend.points[6].previous,8)
 assert.equal(trend.points[5].value,null)
 const rates=buildDays(rows,'intensity',7,'2026-12-01')
 assert.equal(rates.points[6].value,30)
 assert.equal(rates.points[4].value,null)
})
test('Incremental account windows refresh cumulative metrics on older retained posts only',async()=>{
 const api=new Instagram(async url=>{
  if(new URL(url).pathname.endsWith('/media'))return Response.json({data:[39,61].map(age=>({
   id:String(age),timestamp:new Date(at-day*age),media_type:'IMAGE'
  }))})
  assert.match(new URL(url).pathname,/\/39\/insights$/)
  return Response.json({data:[{name:'views',period:'lifetime',values:[{value:24}]}]})
 })
 const page=await retrieve(api,'fixture','21',{phase:'media',anchor:at/1000,historyDays:2},2,60)
 assert.deepEqual(page.media.map(row=>row.values.views),[24])
 assert.equal(page.calls,2)
})
test('A period summary, daily follower activity and a single balance cannot create a balance trend',()=>{
 const rows=[{...point('views',90),start:new Date(at-7*day).toISOString()},{...point('views',4),key:'follower_count'},{...point('views',82),key:'followers_count',at:new Date(at).toISOString()}]
 assert.equal(buildDays(rows,'views',30,'2026-12-01').coverage,0)
 assert.equal(buildDays(rows,'followers_count',30,'2026-12-01').coverage,1)
 assert.equal(buildDays(rows,'follower_count',30,'2026-12-01').coverage,1)
})
test('Content ordering keeps missing evidence last without mutating the projection',()=>{
 const media=[null,3,0].map((views,i)=>({metrics:{views},format:i===1?'reel':'image'}))
 assert.deepEqual(rankedMedia(media,'all','views',true).map(x=>x.metrics.views),[0,3,null])
 assert.equal(rankedMedia(media,'image','views')[0].metrics.views,0)
 assert.equal(media[0].metrics.views,null)
})
test('Audience summary keeps distinct populations separate and uses approved normalization',()=>{
 const live=prepare(fixture(1))
 assert.equal(distribution(live,'engaged','country'),null)
 assert.equal(distribution(live,'followers','country')?.reportedTotal,30)
})
test('Unified one-day totals preserve IST boundaries and progress without summing reach',async()=>{
 const api=new Instagram(async url=>{
  const p=new URL(url).searchParams
  assert.equal(Number(p.get('until'))-Number(p.get('since')),86400)
  return Response.json({data:p.get('metric').split(',').map(name=>({name,period:'day',total_value:{value:0}}))})
 })
 const page=await retrieve(api,'fixture','21',{phase:'daily',anchor:at/1000,historyDays:7,singleDay:0},2,60)
 assert.equal(page.calls,5);assert.equal(page.account.length,20);assert.equal(page.next.singleDay,5)
 assert.equal(page.account[0].end,new Date(at).toISOString())
 const end=await retrieve(api,'fixture','21',page.next,2,60)
 assert.equal(end.next.phase,'media');assert.equal(end.calls,2)
})
test('The limited follower series cannot suppress a 60-day reach import',async()=>{
 const api=new Instagram(async url=>{
  const q=new URL(url).searchParams
  if(q.get('metric')==='follower_count')return Response.json({error:{code:100}},{status:400})
  return Response.json({data:[{name:'reach',period:'day',values:[{value:0,end_time:new Date(at-86400000)}]}]})
 })
 const page=await retrieve(api,'fixture','21',{phase:'daily',anchor:at/1000,historyDays:60},2,60)
 assert.equal(page.account[0].value,0)
 assert.equal(page.failures[0].key,'follower_count')
 assert.equal(page.next.offset,28)
})
test('C03 account comparisons preserve percentage points, zero baseline and exact dates on Overview',()=>{
 const balances=[0,1].flatMap(i=>Object.entries({views:i?0:10,reach:i?100:200,total_interactions:i?10:40}).map(([key,value])=>({
  ...point(key,value),start:new Date(at-(i+1)*30*day).toISOString(),ending:new Date(at-i*30*day).toISOString()
 })))
 const compare=rows=>dashboardInsights(prepare({...fixture(0),balances:rows}),'2026-12-01').comparisons
 const rows=compare(balances)
 assert.equal(rows.length,4)
 assert.equal(rows.find(r=>r.label==='Views').relative,null)
 assert.equal(rows.find(r=>r.label==='Reach').relative,100)
 assert.equal(rows.find(r=>r.label==='Engagement rate').unit,'percentage points')
 assert.equal(rows.find(r=>r.label==='Engagement rate').absolute,10)
 assert.deepEqual(compare(balances.slice(0,3)),[])
})

test('Overview date range selects exact C03 totals without adding daily reach or borrowing another window',()=>{
 const balances=[7,30].flatMap(days=>Object.entries({reach:days*10,total_interactions:days,views:0}).map(([key,value])=>({
  ...point(key,value),start:new Date(at-days*day).toISOString()
 })))
 const input=prepare({...fixture(0),balances:[...balances,point('reach',42)]})
 const stats=days=>overviewPerformance(input,'2026-12-01',days)
 assert.equal(stats(7).metrics.Reach.value,70)
 assert.equal(stats(7).metrics.Views.value,0)
 assert.equal(stats(7).metrics['Engagement rate'].value,10)
 assert.equal(stats(14).metrics.Reach.value,null)
 assert.deepEqual(stats(30).metrics,dashboardInsights(input,'2026-12-01').metrics)
 assert.equal(stats(30).metrics.Reach.value,300)
 assert.equal(stats(60).metrics.Reach.value,null)
 assert.deepEqual(stats(60).comparisons,[])
})

test('IST midnight keeps one exact account window and its compatible prior, separate from the balance',()=>{
 const balances=[0,1].flatMap(i=>Object.entries({views:i?20:30,reach:i?100:200,total_interactions:i?10:40,profile_views:i?10:0}).map(([key,value])=>({
  ...point(key,value),start:new Date(at-(i+1)*30*day).toISOString(),ending:new Date(at-i*30*day).toISOString()
 })))
 const recent={...point('reach',4),key:'reach'}
 const balance={...recent,key:'followers_count',value:70,at:new Date(at+day).toISOString(),collected:new Date(at+day).toISOString()}
 const project=rows=>dashboardInsights(prepare({...fixture(0),balances:[balance,recent,...rows]}),'2026-12-02')
 const result=project(balances)
 assert.equal(result.asOf,'2026-12-01')
 assert.deepEqual(Object.values(result.metrics).map(m=>m.value),[70,30,200,40,0,20])
 assert.equal(result.comparisons.find(c=>c.label==='Profile visits').relative,-100)
 assert.equal(result.comparisons.length,5)
 for(const rows of [[],balances.slice(4),[point('reach',1)],balances.map(b=>({...b,collected:new Date(at-1).toISOString()}))]){
  const a=project(rows)
  assert.equal(a.asOf,null)
  assert.equal(a.metrics.Reach.value,null)
  assert.equal(a.metrics.Views.value,null)
 }
 const shift=b=>new Date(Date.parse(b)+day).toISOString()
 const newer={...balances[0],start:shift(balances[0].start),ending:shift(balances[0].ending),collected:shift(balances[0].collected),value:99}
 const next=project([...balances,newer])
 assert.equal(next.asOf,'2026-12-02')
 assert.equal(next.metrics.Views.value,99)
 assert.equal(next.metrics.Reach.value,null)
 assert.equal(next.metrics['Engagement rate'].value,null)
 assert.deepEqual(next.comparisons,[])
})

test('Meta day and detail snapshot retain independent clocks during a refresh',()=>{
 const rows=[point('reach',90),{...point('reach',11),key:'reach'}]
 assert.equal(buildDays(rows,'reach',7,'2026-12-01').points.at(-1).value,90)
 assert.equal(buildDays(rows,'provider_reach',7,'2026-12-01').points.at(-1).value,11)
 const detail={group:'account',key:'likes',value:3,start:new Date(at-7*day).toISOString(),end:new Date(at).toISOString(),collected:new Date(at+500).toISOString()}
 assert.equal(detailAsOf([detail],7,'2026-12-02'),'2026-12-01')
 assert.equal(detailAsOf([{...detail,collected:new Date(at+7*day).toISOString()}],7,'2026-12-08'),'2026-12-08')
})
