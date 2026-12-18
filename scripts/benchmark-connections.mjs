import {performance} from 'node:perf_hooks'
import {RelationshipIndex,permissions,professionalCard,listPage} from '../lib/connections/model.ts'

const auth={actor:()=>true,organization:()=>true,creator:()=>true}
const at='2026-12-10T00:00:00Z'
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]
let sink=0
function measure(action,repetitions=1){
  const samples=[]
  for(let trial=0;trial<9;trial++){
    const start=performance.now()
    for(let i=0;i<repetitions;i++)sink+=Number(action(i))||0
    if(trial>1)samples.push((performance.now()-start)/repetitions)
  }
  return Number(median(samples).toFixed(6))
}
const output=[]
for(const n of [100,1000,10000])for(const density of ['sparse','dense']){
  const entries=Array.from({length:n},(_,i)=>{
    const creator='creator-'+i,org=(density==='dense'?i%5!==0:i%20===0)?'primary':'brand-'+(i%53)
    const side=i%2?'creator':'brand',user=side==='creator'?creator:org
    return {creator,org,action:i%7===0?'block':'request',operation:'operation-'+i,revision:0,attempt:null,actor:{side,user,participant:user},at}
  })
  const serialized=JSON.stringify({version:1,entries}),index=RelationshipIndex.restore(serialized)
  const actor={side:'brand',user:'primary',participant:'primary'}
  const records=index.forParticipant('brand','primary'),row=i=>records[i%records.length]
  const listings=records.map(r=>({id:r.creator,name:r.creator,description:'Professional creator'}))
  const check=(i)=>permissions(auth,actor,index.get(row(i)))
  const result={n,density,participantPairs:records.length,unit:'milliseconds',median:{
    prepare:measure(()=>RelationshipIndex.restore(serialized).entries.length),
    pair:measure(i=>index.get(row(i)).revision,5000),
    ownBlock:measure(i=>index.get(row(i)).brandBlock,5000),
    reverseBlock:measure(i=>index.get(row(i)).creatorBlock,5000),
    receivedPage:measure(()=>listPage(listings.filter((_,i)=>check(i).accept),'',1).rows.length),
    permission:measure(i=>check(i).visible,5000),
    discovery:measure(()=>listings.filter((_,i)=>check(i).visible).length),
    cards:measure(()=>listings.flatMap((l,i)=>professionalCard(auth,actor,index.get(row(i)),l)??[]).length),
    validateAndApply:measure(i=>{
      const isolated=new RelationshipIndex()
      return isolated.apply(auth,actor,{org:'primary',creator:'creator-'+i},{action:'request',attempt:null,revision:0,operation:'bench-'+i},at)
    },1000),
    bulk:measure(()=>records.reduce((count,_,i)=>count+Number(check(i).initiateCommercial),0))
  }}
  output.push(result)
}
console.log(JSON.stringify({trials:7,warmup:2,results:output},null,2))
if(!Number.isFinite(sink))throw Error('Invalid benchmark result')

