import assert from 'node:assert/strict'
import test from 'node:test'
import {UnifiedInstagram} from '../lib/instagram/unified.ts'
import {countShape} from './f69-schema.mjs'
import {Instagram,dimensions,breakdown,retrieve} from '../lib/instagram/provider.ts'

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
 for(const mutate of [(body)=>body.data.push(body.data[0]),body=>body.paging={next:'test'},body=>body.data[0].paging={next:'test'},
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

for(const route of ['instagram','unified'])for(const dimension of ['age','city','country']){
 test('Count shape and unavailable replacement · '+route+' · '+dimension,async()=>{
  let denied=null,shape
  const transport=async(endpoint,{method})=>{
   const params=new URL(endpoint).searchParams
   assert.equal(method,'GET')
   assert.equal(params.get('metric'),name)
   assert.equal(params.get('breakdown'),dimension)
   assert.equal(params.get('timeframe'),'last_30_days')
   if(denied)return Response.json({error:{code:denied}},{status:denied===10?403:400})
   const body=response(3)
   const group=body.data[0].total_value.breakdowns[0]
   group.dimension_keys=[dimension]
   group.results[0].value=null
   shape=countShape(body)
   if(process.env.CCB_TEST_SCHEMA_SHAPES==='1')console.log(JSON.stringify({route,dimension,shape}))
   return Response.json(body)
  }
  const api=route==='instagram'?new Instagram(transport):new UnifiedInstagram(transport,'12','34','isolated')
  const read=()=>retrieve(api,'fixture','12',{phase:'audience',offset:dimensions.indexOf(dimension),anchor:Date.now()},30)
  const first=await read()
  assert.equal(first.audience[0].rows.length,3)
  assert.deepEqual(shape['cell.value'].types,['null','number'])
  assert.equal(shape['total_value.breakdowns'].type,'array')
  for(const key of Object.keys(shape).filter(k=>/total$|coverage|complete|suppressed|truncated|paging|missing/.test(k)))assert.equal(shape[key].present,false)
  for(const code of [10,100]){
   denied=code
   const page=await read()
   assert.deepEqual(page.failures,[{key:name+'.'+dimension,status:code===10?'permission-denied':'unsupported'}])
   assert.deepEqual(page.audience,[{population:'follower',dimension,timeframe:'last_30_days',rows:[]}])
   assert.equal(page.next.offset,dimensions.indexOf(dimension)+1)
  }
 })
}
test('Shape inspection drops unrecognized keys and all values, including pagination links',()=>{
 const input=response(1)
 input.paging={next:'private-marker'}
 input.data[0].total_value.breakdowns[0].results[0]={privateKey:'private-marker',suppressed:true}
 const shape=countShape(input)
 assert.equal(shape['root.paging.next'].type,'string')
 assert.equal(shape['cell.value'].missing,true)
 assert.equal(shape['cell.suppressed'].present,true)
 assert.doesNotMatch(JSON.stringify(shape),/privateKey|private-marker/)
})
