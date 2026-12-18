import test from 'node:test'
import assert from 'node:assert/strict'
import {opportunityEvidence} from '../lib/instagram/opportunities.ts'
import {opportunityView} from '../lib/campaigns/opportunity-view.ts'
import {declaredClassifications,marketDemand,marketInterests} from '../lib/instagram/market.ts'
import {commercialDemand} from '../lib/market-finder/demand.ts'
import {discoveryBatch} from '../lib/instagram/discovery.ts'
import {metaTransport} from '../lib/instagram/transport.ts'
import {Instagram,retrieve} from '../lib/instagram/provider.ts'
import {fixture,asOf} from './p09-fixture.mjs'

const now=asOf+'T02:00:00Z'
const criteria={performance:{reach:{minimum:199,windowDays:7,mode:'required'},engagementPerReach:{minimum:10,windowDays:7,mode:'required'}},audience:{country:{mode:'preferred',values:['IN']}}}
const campaign={id:'brief',category:'Fashion',timezone:'Asia/Kolkata',status:'Open',deadline:'2027-01-01'}
const connected={...fixture(0),state:'connected'}
for(const [key,value] of [['period_reach',200],['period_total_interactions',20]])connected.balances.push({
 key,value,start:'2026-12-05T18:30:00Z',ending:'2026-12-12T18:30:00Z',collected:now
})
test('C12 shares only qualified owner measures with matching, preserves scope and checks access',()=>{
 const run=access=>opportunityEvidence('owner',connected,[criteria,criteria],now,access)
 const eligible=run({growth:true,engagement:true,audience:true})
 assert.deepEqual(eligible.performance.map(m=>m.value),[1250,200,10])
 assert.equal(eligible.audience.accountId,'owner')
 assert.equal(eligible.audience.dimensions.country.complete,false)
 assert.equal(eligible.performance[1].scope,'unknown')
 const fit=(evidence,scope)=>opportunityView('owner',{listing:{...campaign,opportunityCriteria:{performance:{reach:{...criteria.performance.reach,scope}}}},profile_category:'Fashion'},now,evidence).match.eligibility
 assert.equal(fit(eligible,'unknown'),'eligible')
 assert.equal(fit(eligible,'organic'),'unconfirmed')
 assert.equal(fit({...eligible,accountId:'peer'},'unknown'),'unconfirmed')
 assert.deepEqual(run({}),{accountId:'owner',performance:[]})
 assert.equal(opportunityEvidence('owner',{state:'disconnected'},[criteria],now,{}),undefined)
})
test('C17 demand uses only visible current open campaigns and deduplicates without a historical claim',()=>{
 const identity={accountId:'account',ownerId:'owner',mode:'account'}
 const demand=marketDemand(identity,asOf,'Fashion',[campaign,campaign,{...campaign,id:'old',deadline:'2020-01-01'}])
 const input={demand,identity,asOf,role:'creator',actorId:'owner'}
 const actual=commercialDemand(input).get('fashion')
 assert.equal(actual.campaigns,1)
 assert.equal(actual.countChange,null)
 assert.equal(commercialDemand({...input,actorId:'other'}).size,0)
 assert.deepEqual(declaredClassifications([{external:'42',tags:['fashion','language=Hindi','city=Mumbai']}]).map(r=>[r.mediaId,r.dimension,r.label]),[['42','language','Hindi'],['42','city','Mumbai']])
 assert.deepEqual(marketInterests(['bad','["topic","topic","travel"]','["commercial","commercial","internal"]'],null),[{family:'topic',dimension:'topic',label:'travel'}])
})
test('Commercial directory filters across P03 lookahead boundaries and never exceeds the P11 limit',async()=>{
 const rows=Array.from({length:501},(_,i)=>({participant_id:String(i+1),kind:'creator'}))
 const read=async after=>rows.slice(Number(after),Number(after)+21)
 const first=await discoveryBatch(null,read)
 assert.deepEqual(first.rows,rows.slice(0,500))
 assert.equal(first.more,true)
 assert.deepEqual(await discoveryBatch('500',read),{rows:rows.slice(500),more:false})
 await assert.rejects(discoveryBatch(null,async()=>[rows[0],rows[0]]))
 await assert.rejects(discoveryBatch(null,async()=>[{...rows[0],own_block:true}]))
})
test('Transport rejects foreign origins and userinfo before any provider request',async()=>{
 for(const url of ['http://graph.instagram.com','https://graph.instagram.com.example.invalid','https://secret@graph.instagram.com']){
  await assert.rejects(metaTransport(url),{kind:'invalid',message:'invalid'})
 }
})
test('An empty provider response leaves partial coverage, never a zero',async()=>{
 for(const phase of ['profile','daily','audience','activity']){
  const api=new Instagram(async()=>Response.json({user_id:'42',account_type:'BUSINESS',username:'fixture',data:[]}))
  const result=await retrieve(api,'fixture','42',{phase,anchor:Math.floor(Date.parse(now)/1000)},60)
  assert.equal(result.failures[0].status,'unavailable')
  assert.ok(result.account.every(row=>row.value===null))
 }
})

