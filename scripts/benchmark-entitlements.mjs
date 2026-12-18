import {performance} from 'node:perf_hooks'
import {writeFileSync,mkdirSync} from 'node:fs'
import {developmentConfiguration as config,pageIndex} from '../lib/entitlements/catalog.ts'
import {EntitlementEngine,resolveEffectivePlan} from '../lib/entitlements/engine.ts'
import {initialSubscription} from '../lib/entitlements/local.ts'
import {transition} from '../lib/entitlements/lifecycle.ts'

const engine=new EntitlementEngine(config),rows=[]
let checksum=0
function measure(label,owners,operations,fn){
  for(let i=0;i<3;i++)checksum+=fn()
  const samples=[]
  for(let i=0;i<25;i++){
    const start=performance.now();checksum+=fn();samples.push(performance.now()-start)
  }
  samples.sort((a,b)=>a-b)
  rows.push({label,owners,operations,medianMs:samples[12],p95Ms:samples[23],repetitions:samples.length})
}
function prepare(n){
  const index=new Map()
  for(let i=0;i<n;i++){
    const owner={workspace:'brand',id:'org-'+i},state=initialSubscription(owner)
    if(i%2===0)Object.assign(state,{status:'active',plan:'brand-pro',start:0,end:100})
    index.set(owner.id,{state,principal:{actor:'employee-'+i,owner,authorized:true},now:10})
  }
  return index
}
for(const size of [100,1000,10000]){
  measure('prepare owner index',size,size,()=>prepare(size).size)
  measure('initialize and validate policy',size,1,()=>Number(!!new EntitlementEngine(config)))
  const index=prepare(size),scope=index.get('org-0')
  const repeat=(n,fn)=>{let sum=0;for(let i=0;i<n;i++)sum+=fn(i);return sum}
  measure('route feature lookup',size,10000,()=>repeat(10000,()=>pageIndex.brand.has('Campaigns')))
  measure('effective plan',size,10000,()=>repeat(10000,()=>resolveEffectivePlan(scope).tier==='pro'))
  measure('single feature decision',size,10000,()=>repeat(10000,()=>engine.decide(scope,'FUN-025').allowed))
  measure('workspace projection',size,100,()=>repeat(100,()=>engine.project(scope).length))
  measure('repeated guarded operations',size,10000,()=>repeat(10000,()=>engine.run(()=>scope,'FUN-026',()=>true,()=>1)))
  measure('candidate authorization',size,size,()=>repeat(size,i=>engine.decide(index.get('org-'+i),'FUN-025',i%3!==0).allowed))
  measure('committed transition and invalidation events',size,100,()=>repeat(100,()=>transition(null,scope.state.owner,0,{...scope.state,revision:1},'fixture',10).events.length))
}
const dir='docs/ccb-engineering/E07-entitlements/verification'
mkdirSync(dir,{recursive:true})
writeFileSync(dir+'/benchmark.json',JSON.stringify({clock:'performance.now',unit:'milliseconds per batch',node:process.version,warmups:3,checksum,rows},null,2)+'\n')
console.log(rows.filter(row=>row.owners===10000))
