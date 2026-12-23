import assert from 'node:assert/strict'
import test from 'node:test'
import {breakdown,retrieve} from '../lib/instagram/provider.ts'

const name='follower_demographics'
const response=n=>({data:[{name,period:'lifetime',total_value:{breakdowns:[{dimension_keys:['city'],
 results:Array.from({length:n},(_,i)=>({dimension_values:['Place '+i],value:i}))}]}}]})
test('Audience importer preserves all supported rows, zeroes and withheld counts without inferring totals',()=>{
 const input=response(300)
 input.data[0].total_value.breakdowns[0].results[2].value=null
 const rows=breakdown(input,name,'city')
 assert.equal(rows.length,300)
 assert.equal(rows[0].value,0)
 assert.equal(rows[2].value,null)
 assert.equal(rows[299].value,299)
})
test('Reject ambiguous, paginated, duplicate and oversized distributions',()=>{
 for(const mutate of [(body)=>body.data.push(body.data[0]),body=>body.paging={next:'test'},
  (_,group)=>group.dimension_keys.push('age'),(_,group)=>group.results[2].dimension_values=[' PLACE 1 '],
  (_,group)=>group.results[1].dimension_values=['  '],(_,group)=>group.paging={next:'test'}]){
  const body=response(5)
  mutate(body,body.data[0].total_value.breakdowns[0])
  assert.throws(()=>breakdown(body,name,'city'))
 }
 assert.throws(()=>breakdown(response(301),name,'city'))
})
test('Malformed audience data cannot end the sync or become a valid population',async()=>{
 const api={calls:0,graph:async(_,path,args)=>{
  assert.equal(args.metric,name)
  assert.equal(args.timeframe,'last_30_days')
  return response(301)
 }}
 const page=await retrieve(api,'fixture','123',{phase:'audience',offset:3,anchor:Date.now()},30)
 assert.deepEqual(page.audience,[{population:'follower',dimension:'city',timeframe:'last_30_days',rows:[]}])
 assert.equal(page.failures[0].status,'unavailable')
 assert.equal(page.next.offset,4)
})
