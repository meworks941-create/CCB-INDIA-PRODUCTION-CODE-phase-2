import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './p09-fixture.mjs'
import {UnifiedInstagram} from '../lib/instagram/unified.ts'
import {collect} from '../lib/instagram/collect.ts'
import {prepare} from '../lib/instagram/prepare.ts'
import {compareFacts,onlineGrid} from '../lib/instagram/signals.ts'
import {mediaIndex,scopeFacts,validFact} from '../lib/instagram/measurements.ts'
import {prepareForecast} from '../lib/growth-forecasting/engine.ts'
import {analyzeContent,prepareContent} from '../lib/content-intelligence/engine.ts'
import {normalize} from '../lib/growth/contracts.ts'
const anchor=Date.parse('2026-12-12T13:00:00Z')/1000
const date=i=>new Date((anchor-i*86400)*1000).toISOString()
const api=send=>new UnifiedInstagram(send,'21','41','app')
const client=f=>api(async url=>f(new URL(url)))
const shared={phase:'media',anchor,historyDays:2,shared:true}
test('Shared pages retry a smaller read, preserve zero and never grant owner insight access',async()=>{
 const provider=client(url=>{
  assert.equal(url.pathname,'/v27.0/21/collaborative_media')
  if(url.searchParams.get('limit')==='3')return Response.json({error:{code:1}},{status:500})
  return Response.json({data:[{id:'33',timestamp:date(1),media_type:'IMAGE',comments_count:0,media_url:'secret',caption:'private'}],
   paging:{next:'https://example.invalid',cursors:{after:'opaque'}}})
 })
 const page=await collect(provider,'credential','21',shared,2,60)
 assert.equal(page.calls,2)
 assert.equal(page.next.after,'opaque')
 assert.equal(page.facts.length,1)
 assert.equal(page.facts[0].value,0)
 assert.ok(!JSON.stringify(page).includes('private'))
 assert.deepEqual(page.media,[])
 await assert.rejects(provider.graph('credential','33/insights'),{kind:'invalid'})
 await assert.rejects(provider.graph('credential','22/collaborative_media'),{kind:'invalid'})
})
test('Shared list enforces age and cursor isolation, and never retries a throttled page inline',async()=>{
 const data=[61,1,1].map(age=>({id:String(age),media_type:'VIDEO',timestamp:date(age),saved_count:2}))
 const page=await collect(client(()=>Response.json({data})),'fixture','21',shared,2,60)
 assert.equal(page.facts.length,1)
 assert.equal(mediaIndex(page.facts,new Set(['1'])).size,0)
 const denied=client(()=>Response.json({error:{code:80002}},{status:400}))
 await assert.rejects(collect(denied,'fixture','21',shared,2,60),{kind:'rate-limited'})
 assert.equal(denied.calls,1)
})
test('F02 active history preserves native end times and discontinuities without mixing profile snapshots',()=>{
 const data=fixture(0)
 data.facts=Array.from({length:58},(_,i)=>({group:'native',key:'active_follower_count',value:500-i,
  end:date(i+2).slice(0,10)+(i<38?'T08:00:00Z':'T07:00:00Z'),collected:date(0)}))
 const {forecast}=prepare(data)
 const analyze=rows=>prepareForecast(rows,forecast.context,'2026-12-12')
 assert.deepEqual(analyze(forecast.records).available,[7,14,30])
 assert.equal(analyze(forecast.records.filter((_,i)=>i!==50)).points.length,7)
 assert.equal(analyze([{...forecast.records[0],observedAt:forecast.records[0].start+'T00:00:00Z'}]).status,'invalid')
 const other={...forecast.context,source:'account-snapshot'}
 assert.equal(normalize([{...forecast.records[0],...other}],other,Math.floor(anchor/86400)).issues.invalid,1)
})
test('Same-day Reel lifetime evidence requires matching sample time and a verified sync finish',()=>{
 const d={...fixture(1),route:'unified-login',lastSuccess:date(0)}
 const row=d.media[0]
 d.facts=Object.entries({ig_reels_avg_watch_time:2450,ig_reels_video_view_total_time:45000,reels_skip_rate:12.25,reposts:0})
  .map(([key,value])=>({group:'owned',key,value,ref:row.external,format:'reel',end:row.published,collected:row.collected}))
 const analyze=()=>analyzeContent(prepareContent(prepare(d).content,'2026-12-12'),{period:30,basis:'lifetime'})
 assert.equal(analyze().attention.medians.avgWatchTime,2.45)
 assert.equal(analyze().attention.medians.skipRate,12.25)
 assert.equal(analyze().attention.coverage.watchRatio,0)
 d.lastSuccess=date(1)
 assert.equal(analyze().attention.coverage.avgWatchTime,0)
 d.lastSuccess=date(0)
 d.facts.forEach(f=>f.collected=date(0))
 assert.equal(analyze().attention.coverage.avgWatchTime,0)
})
test('Account components use comparable periods, keep follow buckets apart and preserve a zero baseline',()=>{
 const d=fixture(0)
 const fact=(days,value,bucket)=>({group:'account',key:bucket?'views':'accounts_engaged',start:date(days+7).slice(0,10)+'T18:30:00Z',
  end:date(days).slice(0,10)+'T18:30:00Z',value,bucket,dimension:bucket?'follow_type':undefined,collected:date(0)})
 d.facts=[fact(1,3),fact(8,0),fact(1,7,'FOLLOWER'),fact(8,8,'NON_FOLLOWER')]
 const rows=compareFacts(d.facts,7,'2026-12-12')
 assert.equal(rows[0].change,null)
 assert.equal(rows[0].delta,3)
 assert.equal(rows[1].prior,null)
 assert.deepEqual(prepare(d).engagement.accountObservations.map(r=>r.metric),['accountsEngaged','accountsEngaged'])
})
test('Private facts stay on approved routes, use opaque collaboration aliases and preserve sparse hourly observations',()=>{
 const facts=[0,7].map((value,i)=>({group:'native',key:'online_followers',bucket:'1',dimension:'hour',value,end:date(i)}))
 facts.push({group:'shared',key:'saved_count',ref:'777',value:0})
 assert.deepEqual(scopeFacts(facts,'Reports'),[])
 assert.deepEqual(scopeFacts(facts,'Overview'),[])
 assert.equal(scopeFacts(facts,'Content Analytics')[0].ref,'shared-0')
 const grid=onlineGrid(facts)
 assert.equal(grid.hours[0].average,null)
 assert.equal(grid.hours[1].average,3.5)
 assert.equal(validFact({group:'owned',key:'reels_skip_rate',value:100.01}),false)
 assert.equal(validFact({group:'owned',key:'reposts',value:1.1}),false)
})
test('An unavailable Facebook cross-post does not cancel Instagram watch metrics',async()=>{
 const provider=client(url=>{
  if(url.pathname.endsWith('/media'))return Response.json({data:[{id:'52',media_type:'VIDEO',media_product_type:'REELS',timestamp:date(3)}]})
  const names=url.searchParams.get('metric').split(',')
  if(names.includes('facebook_views'))return Response.json({error:{code:-1,error_subcode:2207086}},{status:500})
  return Response.json({data:names.map(name=>({name,period:'lifetime',values:[{value:1}]}))})
 })
 const page=await collect(provider,'fixture','21',{phase:'media',anchor,historyDays:2},2,60)
 assert.equal(page.media[0].values.views,1)
 assert.equal(page.facts.length,4)
 assert.ok(page.next.shared)
 assert.equal(page.failures[0].status,'unavailable')
})
