import { performance } from 'node:perf_hooks'
import { cpus, platform, arch } from 'node:os'
import { ModerationIndex } from '../lib/moderation/model.ts'
import { ReviewIndex } from '../lib/reputation/model.ts'
import { permissions, RelationshipIndex } from '../lib/connections/model.ts'

const at=Date.parse('2026-12-10T11:00:00.000Z')
const reviewer={reviewer:'fixture-reviewer'}
const creator={user:'creator-user',side:'creator',participant:'creator-owner'}
const authority={actor:()=>true,organization:()=>true,creator:()=>true}
const relationships=new RelationshipIndex()
let sink=0
function timed(work,repetitions=1,prepare){
  const values=[]
  for(let i=0;i<9;i++){
    const input=prepare?.()
    const start=performance.now()
    for(let j=0;j<repetitions;j++)sink+=Number(work(j,input))||0
    if(i>=2)values.push((performance.now()-start)/repetitions)
  }
  values.sort((a,b)=>a-b)
  return {median:+values[3].toFixed(7),p95:+values[6].toFixed(7)}
}
function caseFixture(n){
  const index=new ModerationIndex(), commands=[]
  for(let i=0;i<n;i++){
    const org=i%4===0?'primary-org':'org-'+i
    const party={side:'brand',id:org}
    const message='selected-'+i
    const count=i%5===0?3:1
    const messages=Array.from({length:count},(_,j)=>message+'-'+j)
    const target=i%5===0?{kind:'conversation',conversation:'thread-'+i,messages}:{kind:'profile',party}
    const evidence=target.kind==='profile'?[{kind:'profile',reference:org,fact:'Canonical Brand profile'}]
      :messages.map(reference=>({kind:'message',reference,fact:'Selected message evidence',excerpt:'Controlled evidence'}))
    const command={kind:'submit',id:'R-'+i,operation:'submit-'+i,reporter:creator,target,category:'harassment',
      explanation:'Incident '+i,proof:{party,evidence},at:at+i}
    index.submit(command)
    commands.push(command)
    const change=(kind,revision,extra={})=>index.change(reviewer,{kind,id:command.id,expected:revision,operation:kind+'-'+i,
      actor:reviewer.reviewer,at:at+n+i,reason:'Controlled finding',notice:'Controlled enforcement',...extra})
    if(i%3===0)change('start',1)
    if(i%4===0 && i%3===0)change('restrict-social',2)
    if(i%8===0 && i%3===0)change('reverse',3,{restriction:'restrict-social-'+i})
    if(i%7===0 && i%3===0 && i%4!==0)change('request-information',2)
  }
  return {index,commands}
}
function reputationFixture(n){
  const proofs=new Map()
  const journal=new ReviewIndex()
  for(let i=0;i<n;i++){
    const proof={creator:creator.participant,org:'primary-org',collaboration:'complete-'+i,evidence:'event-'+i,completedAt:at}
    proofs.set(proof.collaboration,proof)
    journal.submit(authority,{side:'brand',user:'brand-user',participant:proof.org},id=>proofs.get(id)??null,proof.collaboration,
      {rating:1+i%5,text:'Controlled benchmark rating',operation:'review-'+i},at+14*86400000)
  }
  return {journal,resolve:id=>proofs.get(id)??null}
}
const results=[]
for(const n of [100,1000,10000,100000]){
  const {index,commands}=caseFixture(n)
  const raw=index.encode(), load=()=>ModerationIndex.decode(raw,()=>true,()=>true)
  const rep=reputationFixture(n)
  const social=(side,id)=>!index.socialRestricted({side,id})
  const id='R-0', org='primary-org', pair={creator:creator.participant,org}
  const subject={side:'creator',id:creator.participant}
  const source=commands[0], detail=index.detail(reviewer,id)
  const latency={
    prepare:timed(()=>!!load()),
    direct:timed(i=>index.detail(reviewer,commands[i%n].id).revision,2000),
    participant:timed(i=>index.reporterCase(creator,commands[i%n].id).revision,2000),
    filteredQueue:timed(()=>index.queue(reviewer,{state:'submitted',kind:'profile'},2).rows.length),
    summaryAndFirstPage:timed(()=>index.queue(reviewer,{},1).counts.submitted),
    inspect:timed((_,journal)=>journal.inspect(reviewer,{kind:'inspect',id,operation:'bench-inspection',actor:reviewer.reviewer,expected:detail.revision,at:at+n*3}).length,1,load),
    active:timed(()=>index.socialRestricted({side:'brand',id:org}),5000),
    authorization:timed(()=>permissions({...authority,social},creator,relationships.get(pair)).visible,5000),
    transitionValidation:timed(()=>{try{index.change(reviewer,{kind:'note',id,operation:'stale-attempt',actor:reviewer.reviewer,expected:-1,at:at+n*4,reason:'Current case required'})}catch{return 1}},500),
    duplicate:timed(()=>index.submit(source).changed,1000),
    reviewRecalculation:timed(()=>rep.journal.reputation(rep.resolve,at+14*86400000,id=>id==='["complete-0","brand"]').summary(subject).count),
    auditPage:timed(()=>index.detail(reviewer,id,1).audit.rows.length,1000),
    parseOnly:timed(()=>JSON.parse(raw).entries.length),
    serialize:timed(()=>index.encode().length)
  }
  results.push({reports:n,journalBytes:Buffer.byteLength(raw),events:index.events().length,latency})
}
console.log(JSON.stringify({environment:{node:process.version,os:platform(),arch:arch(),cpu:cpus()[0]?.model},unit:'ms',warmup:2,samples:7,results},null,2))
if(!Number.isFinite(sink))throw Error('Benchmark result unavailable')
