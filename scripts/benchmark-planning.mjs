import os from 'node:os'
import {performance} from 'node:perf_hooks'
import {prepareDirectory,prepareOffers,planningSpec} from '../lib/planning/prepare.ts'
import {packageCost,verify} from '../lib/planning/model.ts'
import {solve} from '../lib/planning/solver.ts'
import {alternatives,sensitivity} from '../lib/planning/analysis.ts'
const brand='FinEdge India',day='2026-12-09'
const campaign={id:'benchmark',title:'Fictional benchmark',brand,description:'Reel package',category:'Finance',city:'Mumbai',status:'Draft',creators:3,budget:100000,
  startDate:'2026-12-12',endDate:'2026-12-22',deadline:'2026-12-10',timezone:'Asia/Kolkata',requiredFormats:['Reel'],deliverableRequirements:[{id:'r',format:'reel',quantityPerCreator:2}]}
const s=planningSpec(campaign,brand,day,'all')
console.log(JSON.stringify({node:process.version,cpu:os.cpus()[0].model,os:os.platform(),warmups:1,repetitions:5,seed:716}))
for(const size of [8,24,100,1000,10000]){
  const times={},reports=[]
  let seed=716
  const profiles=new Map(Array.from({length:size},(_,i)=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    const id='p'+i
    return [id,{row:{id,name:id,handle:'@'+id,source:'sample',description:'',values:{},audience:{},fields:{location:[],language:[],availability:[],category:['Finance'],service:['Reel'],skill:[]}},
      portfolio:null,commercial:{quote:i%11?{currency:i%13?'INR':'USD',unit:'per-reel',amount:1000+seed%18000}:undefined,capacity:{state:'confirmed',zone:'Asia/Kolkata',start:campaign.startDate,end:campaign.endDate}}}]
  }))
  for(let rep=0;rep<6;rep++){
    const measure=(key,fn)=>{const t=performance.now(),v=fn();if(rep)(times[key]??=[]).push(performance.now()-t);return v}
    const pool=measure('directory',()=>prepareDirectory(profiles,null,day))
    const {offers}=measure('offers',()=>prepareOffers(campaign,s,profiles,pool,null,day))
    const eligible=measure('qualify',()=>offers.filter(p=>packageCost(s,p)!==null))
    let mark=performance.now()
    solve(s,offers,'suitability',0,stage=>{
      const now=performance.now()
      if(rep)(times[stage==='prepared'?'constraints':'greedy']??=[]).push(now-mark)
      mark=now
    })
    const result=measure('solve',()=>solve(s,offers,'suitability'))
    if(!measure('verify',()=>verify(s,offers,'suitability',result.plan)))throw Error('Unverified allocation')
    measure('alternatives',()=>alternatives(s,offers,'suitability',result.plan))
    measure('sensitivity',()=>sensitivity(s,offers,'suitability'))
    measure('warmBudget',()=>solve({...s,budget:s.budget/2},offers,'suitability'))
    if(rep===5)reports.push({eligible:eligible.length,offers:offers.length,slotBounds:[s.min,s.max],formats:s.required,constraints:eligible.length+4,status:result.status,utility:result.plan.utility,cost:result.plan.cost,states:result.explored,pruned:result.pruned})
  }
  const timings=Object.fromEntries(Object.entries(times).map(([k,v])=>{v.sort((a,b)=>a-b);return [k,[v[2],v[4]].map(n=>Number(n.toFixed(2)))]}))
  console.log(JSON.stringify({size,...reports[0],medianAndMaxMs:timings}))
}

// Two legitimate alternative package prices per synthetic creator. The small reference enumerates one option or a skip per group.
for(const [n,slots,ceiling,quantity] of [[6,3,53,1],[22,7,140,2],[64,12,205,3]]){
  const spec={...s,min:slots,max:slots,budget:ceiling,required:{reel:quantity}}
  const rows=Array.from({length:n*2},(_,i)=>({id:'option'+i,creator:'creator'+Math.floor(i/2),price:{currency:'INR',minorUnits:7+(i*37)%23},basis:'package',
    units:{reel:quantity},terms:'hypothetical',eligibility:'pass',capacity:true,suitability:5+(i*17)%41,views:null}))
  function enumerate(group,count,cost,utility){
    if(count===slots)return utility
    if(group===n||count+n-group<slots)return -Infinity
    let best=enumerate(group+1,count,cost,utility)
    for(const row of rows.slice(group*2,group*2+2))if(cost+row.price.minorUnits<=ceiling)best=Math.max(best,enumerate(group+1,count+1,cost+row.price.minorUnits,utility+row.suitability))
    return best
  }
  const reference=n===6?enumerate(0,0,0,0):null
  const times=[]
  let r
  for(let rep=0;rep<6;rep++){
    const start=performance.now();r=solve(spec,rows,'suitability')
    if(rep)times.push(performance.now()-start)
    if(r.plan&&!verify(spec,rows,'suitability',r.plan))throw Error('Multiple-choice verification failed')
  }
  times.sort((a,b)=>a-b)
  if(reference!==null && (r.status!=='OPTIMAL'||reference!==r.plan?.utility))throw Error('Reference mismatch')
  console.log(JSON.stringify({groups:n,packages:rows.length,quantity,slots,ceiling,reference,status:r.status,utility:r.plan?.utility??null,baseline:r.baseline?.utility??null,
    verifiedSeed:solve(spec,rows,'suitability',0).plan?.utility??null,explored:r.explored,pruned:r.pruned,medianMs:+times[2].toFixed(2),maxMs:+times[4].toFixed(2)}))
}
