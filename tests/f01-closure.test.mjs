import test from 'node:test'
import assert from 'node:assert/strict'
import {rankDirectory,resultPage,planningDirectory,checkList} from '../lib/foundation/ranked-directory.ts'
import {assessCampaign,prepareDirectory} from '../lib/planning/prepare.ts'
import {rank,policy} from '../lib/brand-matching/scoring.ts'
import {commercialInstagramDisclosure} from '../lib/release-scope.ts'
const people=Array.from({length:2049},(_,n)=>({
 id:String(n).padStart(5,'0'),name:'Person '+n,location:n%2?'Delhi':'Kochi',
 category:n===2048?'Fashion':n%17===0?null:'Travel',fee:n%2===0?25000:null,listed:n>2000
}))
const campaign={id:'test',category:'Fashion',requirementsRevision:2,opportunityCriteria:{categories:{preferred:['Fashion']}}}
const day='2026-12-14'
const all={people,campaign}
const run=(data,term='',offset=0,pins=[],applicants=false)=>rankDirectory(data,'brand',day,term,offset,pins,applicants)
test('global fit beats the first 500 and agrees with the original B03 policy across 103 pages',()=>{
 const {directory}=planningDirectory(all,'brand',campaign.id)
 const full=rank(assessCampaign(campaign,directory,prepareDirectory(directory,null,day),null,day).matches)
 const first=run(all)
 assert.deepEqual(first.page,full.slice(0,20))
 assert.equal(first.page[0].id,'02048')
 assert.equal(first.page[0].score.lower,1)
 assert.equal(first.total,2049)
 const ids=[]
 for(let n=0;n<full.length;n+=20){
  const page=resultPage(full,n,[])
  assert.equal(page.more,n+20<full.length)
  ids.push(...page.page.map(x=>x.id))
 }
 assert.equal(new Set(ids).size,2049)
 assert.deepEqual(ids,full.map(x=>x.id))
 assert.deepEqual(run({...all,people:[...people].reverse()},'',2000).page,full.slice(2000,2020))
 assert.equal(run(all,'',2040).page.length,9)
 assert.equal(policy.threshold,0.6)
})
test('filtered population and authorized pinned rows remain separate, deterministic and bounded',()=>{
 const data=run(all,'  kOcHi ',0,['02048','00003','outsider'])
 assert.equal(data.total,1025)
 assert.equal(data.page[0].id,'02048')
 assert.deepEqual(data.extraMatches.map(x=>x.id),['00003'])
 assert.equal(run(all,'NO RESULTS',0,['00003']).total,0)
 assert.equal(run({...all,people:people.slice(0,-1)},'',0,['02048']).extraMatches.length,0)
 assert.equal(run(all,'',0,[],true).total,1025)
 assert.equal(run(all,'',0,[],true).page[0].id,'02048')
})
test('required alternatives without a preferred score retain pass, unknown and fail without inferred coverage',()=>{
 const data={people:[people[0],people[1],people.at(-1)],campaign:{...campaign,opportunityCriteria:{categories:{required:['Fashion','Arts']}}}}
 const matches=run(data).page
 assert.deepEqual(matches.map(m=>m.group),['insufficient','confirmation','excluded'])
 assert.deepEqual(matches.map(m=>m.checks[0].status),['PASS','UNKNOWN','FAIL'])
 assert.ok(matches.every(m=>m.score.coverage===0&&m.score.observed===null))
 assert.equal(commercialInstagramDisclosure,false)
})
test('full planning population retains the last eligible shortlist member and exact package provenance',()=>{
 const pool=planningDirectory(all,'agency',campaign.id)
 const last=pool.directory.get('02048')
 assert.equal(pool.directory.size,2049)
 assert.equal(pool.listed.length,48)
 assert.equal(last.commercial.quote.amount,250)
 assert.equal(last.commercial.quote.confirmed,false)
 assert.deepEqual(last.commercial.packageReference,{owner:'agency',campaign:'test',requirementsRevision:2})
 assert.equal(last.portfolio,null)
})
test('reject malformed pages, duplicate selections and over-limit preference writes',()=>{
 for(const n of [1,1.5,-20,NaN,Infinity])assert.throws(()=>resultPage(people,n,[]))
 for(const x of [null,{},['x','x'],Array.from({length:501},(_,i)=>String(i)),[1]])assert.throws(()=>checkList(x,500))
 assert.deepEqual(checkList(['x','y'],2),['x','y'])
})
