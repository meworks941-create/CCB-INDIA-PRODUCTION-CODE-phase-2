import { performance } from 'node:perf_hooks'
import os from 'node:os'
import { Conversation, availability, inboxPage } from '../lib/messaging/model.ts'
import { RelationshipIndex } from '../lib/connections/model.ts'

const at='2026-12-10T11:00:00.000Z'
const org='bench-org'
const brand={user:'bench-member',side:'brand',participant:org}
const authority={actor:()=>true,creator:()=>true,organization:()=>true}
const millis=value=>Number(value.toFixed(7))
let sink=0
function sample(operation, repeats=1) {
  const elapsed=[]
  for(let i=0;i<13;i++){
    const start=performance.now()
    for(let j=0;j<repeats;j++)sink+=Number(operation(i*repeats+j))||0
    if(i>=3)elapsed.push((performance.now()-start)/repeats)
  }
  elapsed.sort((a,b)=>a-b)
  return { median:millis((elapsed[4]+elapsed[5])/2), p95:millis(elapsed[9]) }
}
function fixture(count, perPair){
  const relationships=new RelationshipIndex()
  const records=Array.from({length:count},(_,i)=>{
    const creator={user:'member-'+i,side:'creator',participant:'creator-'+i}
    const pair={creator:creator.participant,org}
    relationships.apply(authority,brand,pair,{action:'request',operation:'request-'+i,revision:0,attempt:null},at)
    relationships.apply(authority,creator,pair,{action:'accept',operation:'accept-'+i,revision:1,attempt:'request-'+i},at)
    const record=new Conversation(pair)
    for(let j=0;j<perPair;j++)record.send({actor:j%2?brand:creator,authority,relationships},
      {text:'Bench message '+j,operation:'send-'+j,connectionRevision:2},at)
    return record
  })
  return {relationships, records, context:{actor:brand,authority,relationships}}
}
const results=[]
for(const [count,perPair] of [[100,10],[1000,10],[10000,10],[5,200],[5,2000],[5,20000]]){
  const {relationships,records,context}=fixture(count,perPair)
  const samples=records.map(r=>r.encode())
  const hydrate=()=>new Map(records.map((r,i)=>[r.id,Conversation.decode(r.pair,samples[i],()=>true)]))
  const prepared=hydrate(), pick=i=>records[i%count], first=records[0]
  const inbox=()=>records.flatMap(r=>availability(context,r.pair,true)==='unavailable'?[]:[{...r.summary(context),name:r.pair.creator,target:r.pair.creator}])
  const rows=inbox()
  const latency={
    prepare:sample(()=>hydrate().size),
    pairLookup:sample(i=>prepared.has(pick(i).id),5000),
    authorizedInbox:sample(()=>inbox().length),
    inboxPage:sample(()=>inboxPage(rows,'creator',false,2).rows.length),
    preview:sample(i=>pick(i).summary(context).preview.length,3000),
    history:sample(i=>pick(i).history(context,perPair).messages.length,1000),
    unread:sample(i=>pick(i).summary(context).unread,3000),
    authorizeSend:sample(i=>availability(context,pick(i).pair,true)==='active',5000),
    retry:sample(()=>first.send(context,{text:'Bench message 1',operation:'send-1',connectionRevision:2},at).changed,2500),
    serializePair:sample(()=>first.encode().length),
    hydratePair:sample(()=>Conversation.decode(first.pair,samples[0],()=>true).exists),
  }
  const insertion=new Conversation(first.pair)
  latency.insert=sample(i=>insertion.send(context,{text:'Insert',operation:'new-'+i,connectionRevision:2},at).changed,1000)
  latency.readUpdate=sample(i=>insertion.markRead(context,i+1),1000)
  relationships.apply(authority,brand,first.pair,{action:'block',operation:'block-first',revision:2,attempt:'request-0'},at)
  latency.blockedInbox=sample(()=>inbox().length)
  latency.blockCheck=sample(()=>availability(context,first.pair,true)==='unavailable',5000)
  results.push({ conversations:count, messages:count*perPair, messagesPerPair:perPair, pairBytes:Buffer.byteLength(samples[0]), latency })
}
console.log(JSON.stringify({ environment:{node:process.version,os:os.platform(),arch:os.arch(),cpu:os.cpus()[0]?.model},
  units:'milliseconds per operation or candidate batch', measuredSamples:10, warmupSamples:3, results },null,2))
if(!Number.isFinite(sink))throw Error('Invalid benchmark result')
