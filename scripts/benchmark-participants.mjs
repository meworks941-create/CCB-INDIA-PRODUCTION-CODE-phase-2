import {performance} from 'node:perf_hooks'
import {writeFile} from 'node:fs/promises'
import {canonicalPair,pairKey,pairPolicy,partyOf} from '../lib/connections/participants.ts'
import {RelationshipIndex,permissions} from '../lib/connections/model.ts'
import {professionalProfile} from '../lib/connections/professional.ts'
import {availability,Conversation} from '../lib/messaging/model.ts'
import {developmentConfiguration} from '../lib/entitlements/catalog.ts'
import {EntitlementEngine} from '../lib/entitlements/engine.ts'
import {initialSubscription} from '../lib/entitlements/local.ts'
import {billingKey,readHead} from '../lib/billing/storage.ts'
import {indexExecution} from '../lib/collaborations/execution-view.ts'
import {fixtureDirectory,agentOrg,agentUser} from '../lib/trust-access/fixtures.ts'
const engine=new EntitlementEngine(developmentConfiguration),directory=fixtureDirectory()
const samples=[]
function measure(op,iterations,fn){
 const times=[]
 for(let run=0;run<24;run++){
  const start=performance.now()
  for(let j=0;j<iterations;j++)fn(j)
  if(run>=3)times.push((performance.now()-start)*1000/iterations)
 }
 times.sort((a,b)=>a-b)
 return {op,iterations,medianUs:+times[10].toFixed(3),p95Us:+times[19].toFixed(3)}
}
for(const n of [100,1000,10000]){
 const agent={side:'agent',participant:agentOrg,user:agentUser}
 const actors=Array.from({length:n},(_,i)=>({side:i%3===0?'brand':'creator',participant:'p'+i,user:'u'+i}))
 const identities=new Map([agent,...actors].map(a=>[JSON.stringify([a.side,a.participant]),a.user]))
 const auth={actor:(u,s,p)=>identities.get(JSON.stringify([s,p]))===u,creator:()=>true,agent:()=>true,organization:()=>true}
 const pairs=actors.map(a=>canonicalPair(partyOf(a),partyOf(agent)))
 const prepare=()=>{const idx=new RelationshipIndex();for(let i=0;i<n;i++)idx.apply(auth,actors[i],pairs[i],{action:i%2?'request':'block',operation:'op'+i,revision:0,attempt:null},'2026-12-10T00:00:00.000Z');return idx}
 const index=prepare(),raw=JSON.stringify({version:2,entries:index.entries}),cx={actor:agent,relationships:index,authority:auth}
 const owner={workspace:'agent',id:agentOrg},scope={principal:{authorized:true,actor:agentUser,owner},state:initialSubscription(owner),now:1}
 const heads=new Map([agent,...actors].map(a=>{
  const participantOwner={workspace:a.side,id:a.participant}
  return [billingKey(participantOwner),JSON.stringify({revision:1,state:initialSubscription(participantOwner),offset:0,slot:1})]
 })),store={getItem:k=>heads.get(k)??null}
 const keyed=new Map(pairs.map(p=>[pairKey(p),new Conversation(p)]))
 const work=indexExecution(actors.map((_,i)=>({id:'c'+i})),[],[]),legacy={creator:'p1',org:'brand-1'}
 const rows=[measure('construct and index relationship journal',1,prepare),measure('restore compatible journal',1,()=>RelationshipIndex.restore(raw,auth)),
 measure('indexed participant identity',2048,j=>auth.actor(actors[j%n].user,actors[j%n].side,actors[j%n].participant)),
 measure('current membership',2048,()=>directory.membership(agentUser,agentOrg)),measure('relationship',2048,j=>index.get(pairs[j%n])),
 measure('legacy key',2048,()=>pairKey(legacy)),measure('typed key',2048,j=>pairKey(pairs[j%n])),measure('pair policy',2048,j=>pairPolicy(pairs[j%n])),
 measure('directional block',2048,j=>index.get(pairs[j%n]).creatorBlock),measure('discover visible batch',1,()=>pairs.filter(p=>permissions(auth,agent,index.get(p)).visible)),
 measure('professional card',2048,()=>professionalProfile(agent,{side:'creator',id:'creator-owner'},auth,index)),measure('message authority',2048,j=>availability(cx,pairs[j%n],true)),
 measure('conversation lookup',2048,j=>keyed.get(pairKey(pairs[j%n]))),measure('indexed commercial campaign',2048,j=>work.campaigns.get('c'+j%n)),
 measure('Agent plan decision',2048,()=>engine.decide(scope,'FUN-025')),measure('billing owner head',2048,()=>readHead(store,owner))]
 const brand={side:'brand',participant:'legacy-brand',user:'legacy-owner'}
 const creator=actors.find(a=>a.side==='creator')
 const legacyPair=canonicalPair(partyOf(creator),partyOf(brand))
 const legacyAuth={...auth,actor:(u,s,p)=>u===brand.user&&s===brand.side&&p===brand.participant||auth.actor(u,s,p)}
 index.apply(legacyAuth,creator,legacyPair,{action:'request',operation:'legacy-op',revision:0,attempt:null},'2026-12-10T00:00:00.000Z')
 rows.push(measure('legacy relationship',2048,()=>index.get(legacyPair)),
  measure('legacy messaging authority',2048,()=>availability({actor:brand,authority:legacyAuth,relationships:index},legacyPair,true)))
 samples.push({records:n,rows})
}
await writeFile('docs/ccb-engineering/E12-participants/verification/benchmarks.json',JSON.stringify({units:'microseconds per call or whole batch',warmup:3,measured:21,samples},null,2)+'\n')
console.table(samples.map(s=>({records:s.records,restoreMs:s.rows[1].medianUs/1000,discoveryMs:s.rows.find(r=>r.op==='discover visible batch').medianUs/1000})))
