import {performance} from 'node:perf_hooks'
import os from 'node:os'
import {prepareDirectory} from '../lib/planning/prepare.ts'
import {reviewIndex,applicantMatches,joinApplicants,filterApplicants,summarizeApplications,reviewRevision,validateDecision,applyReviewedDecision} from '../lib/application-review.ts'

const brand='FinEdge India',day='2026-12-10'
const c={id:'benchmark',brand,title:'Benchmark',category:'Finance',city:'Mumbai',description:'Controlled selection workload',status:'Open',creators:20,budget:1000000,deadline:'2026-12-11',startDate:'2026-12-12',endDate:'2026-12-21',timezone:'Asia/Kolkata',requiredFormats:['Reel'],deliverableRequirements:[{id:'r',format:'reel',quantityPerCreator:2}]}
console.log(JSON.stringify({node:process.version,os:os.platform(),cpu:os.cpus()[0].model,warmups:2,repetitions:7,seed:905}))
for(const count of [100,1000,10000]){
  let seed=905
  const samples={}
  const applications=Array.from({length:count},(_,i)=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return {id:'application-'+i,creatorId:'creator-'+i,creator:'Applicant '+i,campaignId:c.id,brand,campaign:c.title,rate:5000+seed%3000,status:'Shortlisted'}
  })
  const directory=new Map(applications.map(a=>[a.creatorId,{row:{id:a.creatorId,name:a.creator,handle:'@'+a.creatorId,source:'sample',description:'',fields:{category:['Finance'],skill:[],service:['Reel'],language:['Hindi'],availability:[],location:[]},values:{},audience:{}},portfolio:null}]))
  const context={brand,campaigns:[c],applications,day,directory,published:null}
  const revision=reviewRevision(c)
  for(let run=0;run<9;run++){
    function measure(name,fn){
      const start=performance.now(),result=fn()
      if(run>=2)(samples[name]??=[]).push(performance.now()-start)
      return result
    }
    const rows=measure('campaignApplicationIndex',()=>reviewIndex(brand,[c],applications)).byCampaign.get(c.id)
    const pool=measure('directory',()=>prepareDirectory(directory,null,day))
    const matches=measure('matching',()=>applicantMatches(c,rows,directory,pool,day))
    const joined=measure('join',()=>joinApplicants(rows,directory,matches,day))
    const summary=measure('summary',()=>summarizeApplications(rows,c.creators))
    measure('warmFilterSort',()=>filterApplicants(joined,{query:'Applicant 1',sort:'compatibility'}))
    const decision=size=>validateDecision({...context,preparedPool:pool},{campaignId:c.id,revision,targets:applications.slice(0,size),next:'Accepted'})
    const single=measure('selectOne',()=>decision(1))
    const batch=measure('selectTwenty',()=>decision(20))
    if(!single.ok||!batch.ok||summary.received!==count)throw Error('Invalid benchmark workload')
    const after=measure('applyTwenty',()=>applyReviewedDecision(applications,batch,'Accepted',day+'T09:00:00Z'))
    if(after[19].status!=='Accepted'||after[20].status!=='Shortlisted')throw Error('Unexpected batch result')
  }
  const medianMaxMs=Object.fromEntries(Object.entries(samples).map(([key,values])=>{
    values.sort((a,b)=>a-b);return [key,[values[3],values[6]].map(x=>Number(x.toFixed(2)))]
  }))
  console.log(JSON.stringify({applications:count,profiles:directory.size,medianMaxMs}))
}
