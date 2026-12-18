import {performance} from 'node:perf_hooks'
import {mkdirSync,writeFileSync} from 'node:fs'
import {classifyEmail,canAccessBrandWorkspace} from '../lib/trust-access/policy.ts'
import {QueueIndex,summarize,indexKey} from '../lib/trust-access/repository.ts'
import {applicantProjection,validateTransition} from '../lib/trust-access/requests.ts'
import {fixtureDirectory,accounts,demoAdmin,sampleForm} from '../lib/trust-access/fixtures.ts'
const dir=fixtureDirectory(demoAdmin), a=accounts[3], iterations=31
const rows=[]
function measure(fn,batch=1) {
 fn();let sink
 const samples=Array.from({length:iterations},()=>{const start=performance.now();for(let i=0;i<batch;i++)sink=fn(i);return (performance.now()-start)/batch}).sort((a,b)=>a-b)
 if(sink===Number.NEGATIVE_INFINITY)throw Error()
 return Number(samples[Math.floor(samples.length/2)].toFixed(6))
}
for(const n of [100,1000,10000]){
 const sample={id:'req',owner:a.id,org:a.org,business:'Nila Paper Studio',name:'Asha Rao',status:'review',revision:3,updated:'2026-01-01T00:00:00Z',created:'2025-12-30T00:00:00Z',form:sampleForm(a.org,a.email),verifiedEmail:a.email,history:[{to:'pending',at:'2025-12-30',message:''}],events:[]}
 const build=()=>new QueueIndex({version:1,operations:[],entries:Array.from({length:n},(_,i)=>({summary:{...summarize(sample),id:'req'+i,org:'org'+i,business:'Studio '+i,status:i%3===0?'pending':'review',updated:new Date(1700000000000+(i*71%n)*60000).toISOString()},detailKey:indexKey+':row:req'+i}))})
 const prep=measure(build), index=build()
 const members=new Map(index.sorted.map(s=>[s.org,{userId:a.id,orgId:s.org,role:'owner',active:true}]))
 const directory={...dir,organization:id=>members.has(id)?{id,active:true}:undefined,membership:(user,id)=>user===a.id?members.get(id):undefined}
 const at=i=>'org'+(i*71%n)
 rows.push({records:n,preparation:prep,classify:measure(i=>classifyEmail('owner'+i+'@ccb.demo'),100),eligibility:measure(i=>canAccessBrandWorkspace(directory,a.id,at(i),i%2===0?{userId:a.id,orgId:at(i),email:a.email,status:'active',requestId:'req'+i,revision:4}:undefined),100),membership:measure(i=>directory.membership(a.id,at(i)),100),duplicate:measure(i=>index.latest.get(JSON.stringify([a.id,at(i)])),100),filterPage:measure(()=>index.query(dir,demoAdmin,'Studio 1','review',2)),transition:measure(()=>validateTransition(dir,demoAdmin,sample,{expected:3,next:'approved',message:'Verified',note:'',operation:'check'}),100),applicantProjection:measure(()=>applicantProjection(sample),100),summaryProjection:measure(()=>summarize(sample),100)})
}
const out={unit:'milliseconds per operation',repetitions:iterations,rows}
const path='docs/ccb-engineering/E01-trust-access/verification'
mkdirSync(path,{recursive:true});writeFileSync(path+'/benchmark.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out))

