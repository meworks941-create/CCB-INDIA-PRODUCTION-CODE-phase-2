import test from 'node:test'
import assert from 'node:assert/strict'
import {solve} from '../lib/planning/solver.ts'
import {verify,packageCost} from '../lib/planning/model.ts'
import {metrics,analyze,pareto,workedExample} from '../lib/planning/analysis.ts'
import {planningSpec,scopeIds,prepareDirectory,prepareOffers} from '../lib/planning/prepare.ts'
import {demoBrandId} from '../lib/campaigns/identity.ts'
const base=workedExample().spec
function offer(id,cost,utility,extra={}) {
  return {id,creator:id,price:{currency:'INR',minorUnits:cost},basis:'package',units:{reel:2},terms:'confirmed',
    eligibility:'pass',capacity:true,suitability:utility,views:null,...extra}
}
const spec=(budget,min,max=min)=>({...base,budget,min,max})
test('F01–09 exact package basis, caps, accounting and exclusivity',()=>{
  const p=offer('R',1000000,1,{basis:'per-unit',unitFormat:'reel'})
  assert.equal(packageCost(base,p),2000000)
  for(const patch of [{price:null},{unitFormat:'story'},{price:{currency:'USD',minorUnits:4}},{price:{currency:'INR',minorUnits:-1}}])assert.equal(packageCost(base,{...p,...patch}),null)
  assert.equal(packageCost({...base,cap:1999999},p),null)
  assert.equal(packageCost({...base,unitCap:999999},p),null)
  const rows=[2500000,3000000,4000000].map((v,i)=>offer(String(i),v,10))
  const s=spec(10000000,3),plan=solve(s,rows,'suitability').plan
  assert.equal(plan.cost,9500000);assert.equal(metrics(s,rows,plan).remaining,500000);assert.equal(metrics(s,rows,plan).utilization,0.95)
  assert.equal(solve(s,rows.map(p=>({...p,creator:'same'})),'suitability').status,'INFEASIBLE')
})
test('F10–19,24–30 greedy trap, constraints, resource limits, deterministic ties',()=>{
  const s=spec(10000000,1,2),rows=[offer('A',6000000,90),offer('B',5000000,70),offer('C',5000000,70)]
  const r=solve(s,rows,'suitability')
  assert.equal(r.baseline.utility,90);assert.deepEqual(r.plan.ids,['B','C']);assert.equal(r.plan.utility,140);assert.equal(r.plan.cost,s.budget)
  assert.equal(solve({...s,min:2,budget:9999999},rows,'suitability').status,'INFEASIBLE')
  assert.equal(solve({...s,locked:['A'],excluded:['A']},rows,'suitability').status,'INVALID')
  assert.deepEqual(solve({...s,locked:['B'],excluded:['C']},rows,'suitability').plan.ids,['B'])
  assert.equal(solve(s,rows,'suitability',0).status,'FEASIBLE')
  assert.equal(solve(spec(80,2),[offer('x',60,10),offer('y',50,10)],'suitability',0).status,'UNKNOWN')
  for(const patch of [{capacity:false},{eligibility:'unknown'},{eligibility:'fail'},{units:{story:2}}])assert.equal(packageCost(s,{...rows[0],...patch}),null)
  const ties=[offer('b',40,4),offer('a',40,4),offer('c',50,4)]
  assert.deepEqual(solve(spec(50,1),ties,'suitability').plan.ids,['a'])
  assert.deepEqual(solve(s,rows,'suitability',1),solve(s,[...rows].reverse(),'suitability',1))
})
test('F20–23 exhaustive subset oracle over 160 seeded multiple-choice instances, including locks and ties',()=>{
  let seed=481
  const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n}
  for(let run=0;run<160;run++){
    const rows=Array.from({length:8},(_,i)=>offer('p'+i,1+rand(17),rand(12),{creator:'c'+Math.floor(i/2)}))
    const s={...spec(5+rand(40),1+rand(2),3),locked:run%3===0?['c0']:[],excluded:run%5===0?['c3']:[]}
    let best=null
    for(let mask=0;mask<256;mask++){
      const picks=rows.filter((_,i)=>mask&(1<<i)),people=new Set(picks.map(p=>p.creator))
      const cost=picks.reduce((n,p)=>n+p.price.minorUnits,0),v=picks.reduce((n,p)=>n+p.suitability,0)
      if(people.size!==picks.length||people.size<s.min||people.size>s.max||cost>s.budget||s.locked.some(id=>!people.has(id))||s.excluded.some(id=>people.has(id)))continue
      const ids=picks.map(p=>p.id)
      if(!best||v>best.v||v===best.v&&(cost<best.cost||cost===best.cost&&ids.join()<best.ids.join()))best={cost,v,ids}
    }
    const r=solve(s,rows,'suitability')
    assert.equal(r.status,best?'OPTIMAL':'INFEASIBLE');assert.deepEqual(r.plan?.ids??null,best?.ids??null)
  }
})
test('F31–44 descriptive gross scenarios, efficiency, Pareto dominance and sensitivity',()=>{
  const s=spec(1000000,1),rows=[offer('a',1000000,5,{views:[25000,50000,75000],upper:1200000})]
  const m=metrics(s,rows,solve(s,rows,'typical').plan)
  assert.equal(m.perView,.2);assert.equal(m.perThousand,200);assert.equal(m.stressWithinBudget,false)
  for(const views of [null,[0,0,0]]){const r=[{...rows[0],views}];assert.equal(metrics(s,r,solve(s,r,'economy').plan).perView,null)}
  const mix=[70,20,10].map((x,i)=>offer('p'+i,x,1)),t=spec(100,3)
  const composition=metrics(t,mix,solve(t,mix,'suitability').plan)
  assert.ok(Math.abs(composition.concentration-.54)<1e-12);assert.ok(Math.abs(composition.effective-1.851852)<1e-6)
  assert.deepEqual(pareto([{cost:60,utility:100},{cost:70,utility:95},{cost:80,utility:140}]),[{cost:60,utility:100},{cost:80,utility:140}])
  const e=workedExample(),before=structuredClone(e)
  const robust=analyze(e.spec,e.offers,'conservative')
  assert.deepEqual(robust.result.plan.ids,['Aster','Dahlia']);assert.deepEqual(e,before)
  assert.ok(robust.sensitivity[1].result.plan.utility>=robust.result.plan.utility)
})
test('F45–58 current campaign, permissions, history, corrupted allocations and scope',()=>{
  const brand='FinEdge India',day='2026-12-09'
  const c={id:'c1',brand,ownerBrandId:demoBrandId(brand),title:'December campaign',status:'Draft',city:'Mumbai',category:'Finance',description:'Two Reels',
    budget:100000,creators:1,deadline:'2026-12-10',startDate:'2026-12-11',endDate:'2026-12-22',timezone:'Asia/Kolkata',requiredFormats:['Reel'],
    deliverableRequirements:[{id:'r',format:'reel',quantityPerCreator:2}],requirementsRevision:2,revision:3}
  const s=planningSpec(c,brand,day,'all')
  assert.equal(s.owner,c.ownerBrandId);assert.equal(typeof planningSpec(c,'UrbanLeaf Studio',day,'all'),'string')
  const fields={category:['Finance'],skill:[],language:[],availability:[],location:[],service:['Reel']}
  const row={id:'owner',name:'Test',handle:'@test',source:'published',description:'',values:{},audience:{},fields}
  const published={handle:'@test',metrics:[],categories:['Finance']}
  const dates=['2026-11-01','2026-11-02','2026-11-03','2026-11-04']
  const posts=[100,110,120,10000].map((value,i)=>({value,id:'p'+i,creator:'owner',account:'owner',published:dates[i],observed:'2026-11-'+String(8+i).padStart(2,'0'),format:'Reel',metric:'views',ageHours:168,scope:'organic',zone:'Asia/Kolkata'}))
  const profile={row,portfolio:{metrics:[],evaluationDetail:{owner:'owner',day,posts}},commercial:{quote:{unit:'per-reel',amount:10000,currency:'INR'},capacity:{state:'confirmed',start:c.startDate,end:c.endDate,zone:c.timezone}}}
  const run=(profile,pub=published,date=day)=>{
    const dir=new Map([['owner',profile]])
    return prepareOffers(c,s,dir,prepareDirectory(dir,pub,date),null,date)
  }
  const data=run(profile),r=solve(s,data.offers,'typical')
  assert.deepEqual(r.plan.ids,['owner']);assert.equal(r.plan.utility,230);assert.equal(r.plan.cost,2000000)
  const campaignQuote={...profile,commercial:{...profile.commercial,quote:{unit:'per-campaign',amount:12500,currency:'INR'},
    packageReference:{owner:s.owner,campaign:c.id,requirementsRevision:c.requirementsRevision}}}
  const packageOffer=run(campaignQuote).offers[0]
  assert.equal(packageOffer.basis,'package');assert.equal(packageCost(s,packageOffer),1250000)
  assert.equal(packageCost({...s,unitCap:1000000},packageOffer),null)
  assert.equal(run({...campaignQuote,commercial:{...campaignQuote.commercial,packageReference:{...campaignQuote.commercial.packageReference,owner:'other'}}}).offers[0].price,null)
  const usingCriteria=criteria=>{
    const map=new Map([['owner',profile]])
    return prepareOffers({...c,opportunityCriteria:criteria},s,map,prepareDirectory(map,published,day),null,day).offers
  }
  assert.equal(solve(s,usingCriteria({categories:{required:['Finance','Food'],requiredMode:'any'}}),'economy').status,'OPTIMAL')
  assert.equal(solve(s,usingCriteria({categories:{required:['Finance','Food'],requiredMode:'all'}}),'economy').status,'INFEASIBLE')
  assert.equal(solve(s,usingCriteria({performance:{reach:{mode:'preferred',windowDays:7,minimum:100}}}),'economy').status,'OPTIMAL')
  assert.equal(solve(s,usingCriteria({performance:{reach:{mode:'required',windowDays:7,minimum:100}}}),'economy').status,'UNKNOWN')
  assert.equal(solve(s,usingCriteria({compensation:{mode:'required',currency:'INR',basis:'per-creator',maximum:19000}}),'economy').status,'INFEASIBLE')
  assert.deepEqual(run({...profile,privateC18:123,unsharedViews:8000}),data)
  assert.equal(run(profile,null).count,0)
  assert.equal(run(profile,published,'2027-03-01').offers[0].views,null)
  const revoked=run({...profile,portfolio:{metrics:[]}}).offers
  assert.equal(verify(s,revoked,'typical',r.plan),false)
  for(const corrupted of [{cost:r.plan.cost-1},{utility:999},{ids:['owner','owner']}])assert.equal(verify(s,data.offers,'typical',{...r.plan,...corrupted}),false)
  for(const patch of [{owner:'another'},{revision:4},{requirementsRevision:3},{budget:1999999},{required:{story:1}}])assert.equal(verify({...s,...patch},data.offers,'typical',r.plan),false)
  assert.deepEqual([...scopeIds(brand,'c1',[{brandId:brand,campaignId:'c1',creatorIds:['owner']},{brandId:'other',campaignId:'c1',creatorIds:['foreign']}],'shortlist',[])],['owner'])
  assert.equal(solve({...s,scope:'selected'},data.offers,'typical').plan.context.includes('selected'),true)
})
test('F59–60 bounded large directory returns verified incumbent',()=>{
  const rows=Array.from({length:10000},(_,i)=>offer('p'+i,1+i%10,i%50)),s=spec(100,5)
  const r=solve(s,rows,'suitability')
  assert.equal(r.status,'FEASIBLE');assert.equal(verify(s,rows,'suitability',r.plan),true)
})

import {restorePreferences} from '../lib/planning/preferences.ts'
test('saved choices require the current owner, revisions and discoverable locks',()=>{
  const prefs={owner:'b',id:'c',revision:3,requirementsRevision:2,scope:'explicit',objective:'economy',explicit:['a','withdrawn'],locked:['a'],excluded:[]}
  const restore=(value,owner='b',rev=2)=>restorePreferences(JSON.stringify(value),owner,'c',3,rev,new Set(['a']))
  assert.deepEqual(restore(prefs).explicit,['a'])
  assert.equal(restore(prefs,'other'),null)
  assert.equal(restore(prefs,'b',3),null)
  assert.equal(restore({...prefs,locked:['withdrawn']}),null)
  assert.equal(restore({...prefs,objective:'revenue'}),null)
})
test('every published alternative independently verifies for the displayed objective',()=>{
  const {spec,offers}=workedExample()
  for(const objective of ['conservative','suitability','typical','economy']){
    const report=analyze(spec,offers,objective)
    assert.ok(report.alternatives.length)
    for(const plan of report.alternatives)assert.ok(verify(spec,offers,objective,plan))
    for(const variation of report.sensitivity)if(variation.result.plan)assert.ok(verify(variation.spec,offers,objective,variation.result.plan))
  }
  const rows=[offer('a',51,10),offer('b',50,20)]
  assert.match(solve({...spec,budget:100},rows,'suitability').reason,/0\.01/)
  assert.equal(solve({...spec,budget:100},[...rows,offer('missing',1,3,{price:null})],'suitability').status,'UNKNOWN')
  assert.equal(solve(spec,[...offers,offers[0]],'economy').status,'INVALID')
})
