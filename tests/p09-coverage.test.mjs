import test from 'node:test'
import assert from 'node:assert/strict'
import {Instagram,retrieve,metrics} from '../lib/instagram/provider.ts'

const day=86400,anchor=Math.floor(Date.now()/1000)-60
const stamp=seconds=>new Date(seconds*1000).toISOString()

test('Incremental views do not bound the eligible follow series or turn it into a balance',async()=>{
 for(const retention of [60,9]){
  const span=Math.min(retention,30)
  const api=new Instagram(async url=>{
   const q=new URL(url).searchParams,name=q.get('metric')
   const n=name==='reach'?2:span
   assert.equal(q.get('since'),String(anchor-n*day))
   assert.equal(q.get('until'),String(anchor))
   const values=Array.from({length:n},(_,i)=>({end_time:stamp(anchor-1-i*day),value:i}))
   values.push({end_time:stamp(anchor-n*day-1),value:999},{end_time:stamp(anchor+1),value:999})
   return Response.json({data:[{name,period:'day',values}]})
  })
  const page=await retrieve(api,'fixture','21',{phase:'daily',anchor,historyDays:2},2,retention)
  assert.equal(page.calls,2)
  assert.equal(page.account.length,span+2)
  assert.deepEqual(page.account.filter(v=>v.key==='follower_count').map(v=>v.value),Array.from({length:span},(_,i)=>i))
  assert.deepEqual(page.failures,[])
 }
})

test('Unified media keeps one retention range across empty pages, ignores next URLs and checks returned timestamps',async()=>{
 const seen=[]
 const api=new Instagram(async url=>{
  const {pathname,searchParams:q}=new URL(url)
  if(pathname.endsWith('/media')){
   seen.push(q.get('after'))
   assert.equal(q.get('since'),String(anchor-60*day))
   assert.equal(q.get('until'),String(anchor))
   if(!q.has('after'))return Response.json({data:[],paging:{next:'https://invalid.test/private',cursors:{after:'next1'}}})
   const times=[anchor-60*day,anchor-60*day-1,anchor+1,anchor-59*day]
   return Response.json({data:times.map((s,i)=>({id:String(30+i),media_type:'IMAGE',timestamp:stamp(s)}))})
  }
  assert.match(pathname,/\/(30|33)\/insights$/)
  return Response.json({data:metrics.map(name=>({name,period:'lifetime',values:[{value:0}]}))})
 })
 const first=await retrieve(api,'fixture','21',{phase:'media',anchor,historyDays:2},2,60)
 const second=await retrieve(api,'fixture','21',first.next,2,60)
 assert.deepEqual(seen,[null,'next1'])
 assert.deepEqual(second.media.map(m=>m.id),['30','33'])
 assert.equal(second.next.phase,'audience')
 assert.deepEqual(second.failures,[])
})

test('Instagram account request limit 80002 preserves retry classification and delay',async()=>{
 const api=new Instagram(async()=>Response.json({error:{code:80002}},{status:400,headers:{'retry-after':'90'}}))
 await assert.rejects(api.graph('fixture','21/media'),{kind:'rate-limited',providerCode:80002,retryAfter:90})
})
