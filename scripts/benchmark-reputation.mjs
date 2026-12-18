import { performance } from 'node:perf_hooks'
import { cpus, platform, arch } from 'node:os'
import { executionFixture, step, submitUnit, reviewUnit } from '../tests/fixtures/execution.mjs'
import { reviewCompletion } from '../lib/reputation/eligibility.ts'
import { indexExecution } from '../lib/collaborations/execution-view.ts'
import { ReviewIndex, reviewPolicy } from '../lib/reputation/model.ts'

const reference=step(reviewUnit(submitUnit(step(executionFixture({id:'review-benchmark',single:true}),{kind:'start'},'start'),0),0),
  {kind:'finish'},'finish')
const execution=indexExecution([reference.campaign],[reference.application],[reference.record])
const completion=reviewCompletion(execution,reference.record.id)
if(!completion)throw Error('Benchmark completion could not be verified')
const now=completion.completedAt+reviewPolicy.publicationHoldMs
const format=n=>Number(n.toFixed(7))
const authority={actor:()=>true,creator:()=>true,organization:()=>true}
let sink=0
function measure(work,repeats=1,prepare){
  const samples=[]
  for(let i=0;i<9;i++){
    const context=prepare?.()
    const start=performance.now()
    for(let j=0;j<repeats;j++)sink+=Number(work(j,context))||0
    if(i>=2)samples.push((performance.now()-start)/repeats)
  }
  samples.sort((a,b)=>a-b)
  return {median:format(samples[3]),p95:format(samples[6])}
}
const results=[]
for(const count of [100,1000,10000,100000])for(const layout of ['many-profiles','few-profiles']){
  const people=layout==='many-profiles'?Math.ceil(count/4):5
  const proofs=new Map()
  const receipt=Array.from({length:count},(_,i)=>{
    const proof={...completion,collaboration:'collaboration-'+i,creator:'creator-'+(i%people)}
    proofs.set(proof.collaboration,proof)
    return {id:JSON.stringify([proof.collaboration,'brand']),completion:proof,side:'brand',actor:'brand-member',operation:'review-'+i,
      text:'Controlled fixture',rating:1+i%5,submittedAt:completion.completedAt,publishedAt:i%5===0?null:now}
  })
  const resolve=id=>proofs.get(id)??null
  const raw=JSON.stringify({version:1,rows:receipt})
  const hydrate=()=>ReviewIndex.decode(raw,()=>true)
  const index=hydrate()
  const reputation=index.reputation(resolve,now)
  const profile={side:'creator',id:'creator-1'}, actor={side:'brand',user:'brand-member',participant:completion.org}
  const input={rating:2,text:'Controlled fixture',operation:'review-1'}
  const visible=()=>true
  const latency={
    prepare:measure(()=>!!hydrate()),
    eligibility:measure(()=>!!reviewCompletion(execution,reference.record.id),2000),
    duplicate:measure(()=>index.submit(authority,actor,resolve,'collaboration-1',input,now),5000),
    submit:measure((i,target)=>target.submit(authority,actor,resolve,'collaboration-'+i,{...input,operation:'fresh-'+i},now),Math.min(2000,count),()=>new ReviewIndex()),
    aggregate:measure(()=>index.reputation(resolve,now).summary(profile).sum),
    bulk:measure(()=>{let sum=0;for(let i=0;i<people;i++)sum+=reputation.summary({side:'creator',id:'creator-'+i}).count;return sum}),
    page:measure(()=>reputation.page(profile,visible,1).rows.length,150),
    pending:measure((i,target)=>target.release(resolve,now),1,hydrate),
    recalculate:measure(()=>index.reputation(resolve,now,id=>id===receipt[1].id).summary(profile).count),
    parse:measure(()=>JSON.parse(raw).rows.length),
    serialize:measure(()=>index.encode().length),
  }
  results.push({count,layout,people,serializedBytes:Buffer.byteLength(raw),latency})
}
console.log(JSON.stringify({environment:{node:process.version,os:platform(),arch:arch(),cpu:cpus()[0]?.model},unit:'ms',warmup:2,samples:7,results},null,2))
if(!Number.isFinite(sink))throw Error('Invalid benchmark results')
