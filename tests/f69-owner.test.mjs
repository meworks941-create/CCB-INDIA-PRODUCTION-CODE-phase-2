import test from 'node:test'
import assert from 'node:assert/strict'
import {ownerDirectory} from '../lib/instagram/owner-directory.ts'
import {authenticatedPage} from '../lib/foundation/workspace-navigation.ts'
import {preferenceVersion} from '../lib/portfolio-sharing-controls.ts'
import {fixture} from './p09-fixture.mjs'

const source={owner:'owner',kind:'creator',internal:true,status:'free',start:null,end:null,plan:'creator-free',policy:'e07.1-internal',revision:1,now:'2026-12-22'}
const owner={kind:'creator',eligible:true,source}
const state={revision:'0',draftRevision:'3',notice:preferenceVersion,enabled:false,proposed:{performance:false,audience:false}}
function query(){
 const end=Math.floor((Date.now()+19800000)/86400000)*86400000-19800000
 const collected=new Date().toISOString()
 const balances=[['reach',40],['views',120],['total_interactions',50]].map(([k,value])=>({key:'period_'+k,start:new Date(end-30*86400000).toISOString(),ending:new Date(end).toISOString(),value,collected}))
 const data={...fixture(0),state:'connected',balances}
 data.audience[0].collected=collected
 const sql=[]
 return {sql,query:async(statement,args)=>{
  sql.push(statement)
  assert.deepEqual(args,['owner'])
  if(statement.includes('f69_preferences'))return {rows:[{settings:state}]}
  assert.ok(statement.includes('p10_read'))
  return {rows:[{data}]}
 }}
}
for(const performance of [false,true])for(const audience of [false,true]){
 test('Private display while paused '+performance+'/'+audience+' never creates recipient permission',async()=>{
  const db=query()
  const draft={performance,audience,draftRevision:'3',revision:'0'}
  for(const surface of ['card','profile']){
   const result=await ownerDirectory(db,'owner',owner,surface,draft)
   assert.equal(!!result?.audience.length,audience)
   assert.equal(result?.performance[0]?.metrics.find(m=>m.key==='engagementPerReach')?.value,performance?125:undefined)
   assert.doesNotMatch(JSON.stringify(result??null),/fixture-owner|username|caption|followers_count|permalink/)
  }
  assert.ok(db.sql.every(s=>/^select ccb_private\.(p10_read|f69_preferences)\(/.test(s)))
  assert.equal(db.sql.length,performance||audience?4:2)
 })
}
test('Owner data cannot be reached by commercial workspaces, stale drafts or an unverified scope',async()=>{
 for(const access of [{...owner,kind:'brand'},{...owner,kind:'agent'},{...owner,eligible:false},{...owner,source:{...source,owner:'other'}}]){
  const db=query()
  assert.equal(await ownerDirectory(db,'owner',access,'profile',{...state,performance:true,audience:true}),undefined)
  assert.equal(db.sql.length,0)
 }
 const db=query()
 assert.equal(await ownerDirectory(db,'owner',owner,'profile',{revision:'1',draftRevision:'3',performance:true,audience:true}),undefined)
 assert.equal(db.sql.length,1)
})
test('Brand and Agency profile links resolve to the authorized settings editor',()=>{
 for(const role of ['brand','agent'])for(const page of ['My Profile','Profile','Professional profile',role==='brand'?'Brand profile':'Agency profile']){
  assert.equal(authenticatedPage(role,page),'Settings')
 }
})
