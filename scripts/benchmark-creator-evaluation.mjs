import os from 'node:os'
import assert from 'node:assert/strict'
import {performance as timer} from 'node:perf_hooks'
import {performance as robust, followerHistory} from '../lib/creator-evaluation/statistics.ts'
import {contentFeatures} from '../lib/creator-evaluation/content.ts'
import {prepareEvaluation,prepareCohorts,qualifyProfile,evaluateCreator,explainEvaluation} from '../lib/creator-evaluation/model.ts'
import {exampleDirectory,exampleBrand as brand,exampleDay as day} from '../lib/creator-evaluation/example.ts'
import {discloseMetrics} from '../lib/portfolio-disclosure.ts'
import {indexDeliveries} from '../lib/creator-evaluation/delivery.ts'
import {dayNumber,isoDay} from '../lib/growth/contracts.ts'

console.log(process.version,process.platform,process.arch,os.cpus()[0].model)
function measure(label,fn,batch=1){
  const run=()=>{let result;const start=timer.now();for(let i=0;i<batch;i++) result=fn();assert.notEqual(result,undefined);return (timer.now()-start)/batch}
  for(let i=0;i<4;i++) run()
  const sample=Array.from({length:21},run).sort((a,b)=>a-b)
  console.log(label, 'median',sample[10].toFixed(4),'p95',sample[19].toFixed(4),'ms')
}
const mixed=Array.from({length:500},(_,i)=>({metric:'followers',accountId:i%5===0?'foreign':'owner',value:100,
  provenance:'measured',observedOn:i%3===0?'2025-01-01':day}))
measure('C14 qualify mixed 500',()=>discloseMetrics({ownerId:'owner',published:true,viewerRole:'brand',surface:'brand-profile',selected:['followers'],evidence:mixed,asOf:day}),10)
for(const n of [10,30,60]){
  const rows=Array.from({length:n},(_,i)=>({date:isoDay(dayNumber(day)-i),followers:10000-i*3+i%5}))
  measure('Dated trend '+n,()=>followerHistory(rows,day),10)
}
for(const n of [20,100,500]){
  const values=Array.from({length:n},(_,i)=>30+i%53)
  const posts=values.map((value,i)=>({id:String(i),creator:'c',account:'a',metric:'views',value,published:'2026-12-01',observed:'2026-12-08',format:'reel',ageHours:168,scope:'organic',zone:'UTC'}))
  measure('Content qualification + features '+n,()=>contentFeatures(posts,'c','a',day),5)
  measure('Robust statistics '+n,()=>robust(values,true),10)
}
const [sample]=exampleDirectory(1).values()
const metric=sample.portfolio.metrics.find(r=>r.id==='engagementPerReach')
for(const n of [100,1000,10000]){
  const directory=new Map()
  for(let i=0;i<n;i++){
    const id='creator-'+i
    directory.set(id,{row:{...sample.row,id,handle:'@bench'+i},portfolio:{metrics:[{...metric,value:2+i%9}],collaborations:[]}})
  }
  if (n===10000) {
    measure('Qualification and feature preparation 10000',()=>Array.from(directory.values(),p=>qualifyProfile(p,day)))
    const prepared=Array.from(directory.values(),p=>qualifyProfile(p,day))
    measure('Compatible cohort grouping and sort 10000',()=>prepareCohorts(prepared))
  }
  measure('Directory features and sorted cohort '+n,()=>prepareEvaluation(brand,directory,day))
  const index=prepareEvaluation(brand,directory,day)
  const m=evaluateCreator(index,'creator-0',brand,day)
  assert.equal(m.measurements[0].benchmark.n,n)
  if (n===10000) {
    measure('Warm index lookup',()=>index.people.get('creator-0'),1000)
    measure('Warm model',()=>evaluateCreator(index,'creator-0',brand,day),100)
    measure('Explanations',()=>explainEvaluation(m),100)
    directory.get('creator-0').portfolio.metrics=[]
    measure('Revocation refresh and model 10000',()=>evaluateCreator(prepareEvaluation(brand,directory,day),'creator-0',brand,day))
  }
}
const deliveries=Array.from({length:100},(_,i)=>({id:String(i),collaborationId:'d',mandatory:true,state:'completed',dueDate:'2026-12-05',
  completedAt:'2026-12-05T01:00:00Z',requiresApproval:false,requiresPublication:false,submissionHistory:[]}))
const records=[{id:'d',brand,workflow:{ownerCreatorId:'c',brandId:brand,scopeConfirmed:true,sourceKind:'internal',provenance:'accepted-application',lifecycle:'completed',deliverables:deliveries}}]
measure('Own linked deliverables 100',()=>indexDeliveries(records,brand,day))

