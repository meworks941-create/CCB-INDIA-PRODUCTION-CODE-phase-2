import test from 'node:test'
import assert from 'node:assert/strict'
import {canonicalPair,pairPolicy,pairKey,decodePair,partyOf,other} from '../lib/connections/participants.ts'
import {permissions,RelationshipIndex} from '../lib/connections/model.ts'
import {Conversation} from '../lib/messaging/model.ts'
import {professionalProfile} from '../lib/connections/professional.ts'
import {brandCreatorProfile} from '../lib/connections/projection.ts'
import {fixtureDirectory,agentUser,agentOrg,agentName,accounts} from '../lib/trust-access/fixtures.ts'
import {enterAgentFixture,agentEmail,agentPassword,registeredAgent} from '../lib/trust-access/agent.ts'
import {canAccessAgentWorkspace,canAccessBrandWorkspace} from '../lib/trust-access/policy.ts'
import {pageIndex,developmentConfiguration as config} from '../lib/entitlements/catalog.ts'
import {managementAuthority,authorize} from '../lib/billing/ledger.ts'
import {initialSimulation,execute} from '../lib/billing/simulator.ts'
import {EntitlementEngine,resolveEffectivePlan} from '../lib/entitlements/engine.ts'
import {initialSubscription} from '../lib/entitlements/local.ts'
import {executionFixture,step,submitUnit,reviewUnit} from './fixtures/execution.mjs'
import {indexExecution,executionContext,projectExecution} from '../lib/collaborations/execution-view.ts'
import {reviewCompletion} from '../lib/reputation/eligibility.ts'
import {ReviewIndex} from '../lib/reputation/model.ts'
import {ModerationIndex} from '../lib/moderation/model.ts'
import {projectBrandDashboard} from '../lib/brand-dashboard.ts'
const dir=fixtureDirectory()
const actor=(side,participant,user)=>({side,participant,user})
const agent=actor('agent',agentOrg,agentUser),creator=actor('creator','creator-owner',accounts[0].id)
const brand=actor('brand',accounts[1].org,accounts[1].id),peer=actor('creator','creator-1','demo-creator-peer')
const auth={creator:()=>true,agent:()=>true,organization:()=>true,actor:(u,s,p)=>[agent,brand,creator,peer].some(a=>a.user===u&&a.side===s&&a.participant===p)}
const pair=(a,b)=>canonicalPair(partyOf(a),partyOf(b)),at='2026-12-10T10:00:00.000Z'
test('Agent onboarding requires its own verified account, current membership and fictional registration',()=>{
 const data=new Map(),store={setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)}
 assert.throws(()=>enterAgentFixture(dir,store,agentEmail,agentPassword,false))
 for(const [email,pw] of [[accounts[1].email,agentPassword],[agentEmail,'incorrect']])assert.throws(()=>enterAgentFixture(dir,store,email,pw,true))
 assert.equal(registeredAgent(store),false)
 assert.equal(enterAgentFixture(dir,store,agentEmail,agentPassword,true),agentUser)
 assert.equal(enterAgentFixture(dir,store,agentEmail,agentPassword,false),agentUser)
 assert.equal(canAccessBrandWorkspace(dir,agentUser,agentOrg).allowed,false)
 for(const [u,o] of [[agentUser,brand.participant],[brand.user,agentOrg]])assert.equal(canAccessAgentWorkspace(dir,u,o).allowed,false)
 assert.throws(()=>enterAgentFixture({...dir,membership:()=>undefined},store,agentEmail,agentPassword,false))
})
for(const [left,right] of [[creator,brand],[creator,peer],[agent,creator],[agent,brand]])test(left.side+' to '+right.side+' lifecycle, journal replay, blocks, messages and participant isolation',()=>{
 const p=pair(left,right),index=new RelationshipIndex(),thread=new Conversation(p)
 assert.deepEqual(p,pair(right,left));assert.deepEqual(decodePair(pairKey(p)),p)
 let serial=0
 const change=(actor,action)=>{const {revision,attempt}=index.get(p),cmd={action,revision,attempt,operation:'c'+ ++serial}
 assert.equal(index.apply(auth,actor,p,cmd,at),true);assert.equal(index.apply(auth,actor,p,cmd,at),false)}
 const cx=actor=>({actor,relationships:index,authority:auth})
 const send=(actor,text)=>thread.send(cx(actor),{connectionRevision:index.get(p).revision,operation:'m'+ ++serial,text},at)
 assert.throws(()=>send(left,'before acceptance'))
 change(left,'request');assert.throws(()=>change(right,'request'));change(left,'withdraw')
 change(right,'request');change(left,'decline');change(left,'request');change(right,'accept')
 assert.equal(other(left,p).id,right.participant)
 const canMessage=left.side!==right.side
 assert.equal(permissions(auth,left,index.get(p)).message,canMessage)
 if(canMessage){send(left,'hello');assert.equal(thread.summary(cx(right)).unread,1);send(right,'reply')
 const restored=Conversation.decode(p,thread.encode(),a=>auth.actor(a.user,a.side,a.participant))
 assert.equal(restored.history(cx(left)).messages.length,2)
 assert.throws(()=>restored.history(cx({...right,participant:'foreign'})))
 }else assert.throws(()=>send(left,'provisional denial'))
 change(right,'remove');change(right,'block');change(left,'block');change(right,'unblock')
 assert.equal(permissions(auth,right,index.get(p)).visible,false);assert.throws(()=>send(right,'blocked'))
 change(left,'unblock');assert.equal(permissions(auth,left,index.get(p)).message,false)
 const restored=RelationshipIndex.restore(JSON.stringify({version:p.kinds?2:1,entries:index.entries}),auth)
 assert.deepEqual(restored.get(p),index.get(p));assert.equal(restored.forParticipant(left.side,left.participant).length,1)
 assert.equal(restored.events.find(e=>e.type==='request').recipient,right.participant)
})
test('Typed identities disambiguate matching local IDs, deny same-organization classes, self and malformed keys',()=>{
 for(const a of [agent,brand,peer])assert.equal(pairPolicy(pair(a,a)).connect,false)
 for(const a of [agent,brand])assert.equal(pairPolicy(pair(a,{...a,participant:'elsewhere'})).message,false)
 const same=actor('agent','shared','a'),b=actor('brand','shared','b'),c=actor('creator','shared','c')
 assert.notEqual(pairKey(pair(same,c)),pairKey(pair(b,c)));assert.deepEqual(decodePair(pairKey(pair(b,c))),pair(b,c))
 for(const key of ['["a","a"]','[2,"agent","brand","a","b"]','[3,"brand","agent","a","b"]'])assert.equal(decodePair(key),null)
})
test('Agent and peer social cards have an allowlist, blocks and moderation hide cards, C14 refuses new viewers',()=>{
 for(const viewer of [agent,peer]){const index=new RelationshipIndex(),p=pair(viewer,creator)
 assert.deepEqual(Object.keys(professionalProfile(viewer,partyOf(creator),auth,index)).sort(),['description','id','location','name','side'])
 assert.equal(brandCreatorProfile({actor:viewer,auth,index},{},new Date()),null)
 assert.equal(professionalProfile(viewer,partyOf(creator),{...auth,social:()=>false},index),null)
 index.apply(auth,creator,p,{action:'block',revision:0,attempt:null,operation:'deny'},at)
 assert.equal(professionalProfile(viewer,partyOf(creator),auth,index),null)}
 assert.equal(professionalProfile(brand,{side:'brand',id:accounts[2].org},auth,new RelationshipIndex()),null)
})
test('Equivalent owned Brand and Agent records produce identical B01 statistics in a mixed organization workspace',()=>{
 const rows=['FinEdge India',agentName].map((name,i)=>executionFixture({id:'parity-'+i,commercialActor:{role:'brand',id:name},single:true}))
 const shared={asOfDate:'2026-12-10',campaigns:rows.map(r=>r.campaign),applications:rows.map(r=>r.application),
  collaborations:rows.map(r=>r.record),savedCreatorIds:[],knownCreatorIds:[creator.participant]}
 const [business,agency]=rows.map(r=>projectBrandDashboard({...shared,brandId:r.campaign.brand}))
 assert.equal(agency.campaigns.length,1)
 assert.equal(agency.summary.activeCampaigns.value,1)
 assert.deepEqual(agency.summary,business.summary)
 assert.deepEqual(agency.specifiedCampaignBudgets,business.specifiedCampaignBudgets)
})
test('Agent-owned agreement through exact-version approval and completion qualifies both real participants',()=>{
 const w=executionFixture({id:'e12-own',commercialActor:{role:'brand',id:agentName},single:true})
 const complete=step(reviewUnit(submitUnit(step(w,{kind:'start'},'begin'),0),0),{kind:'finish'},'done')
 const idx=indexExecution([complete.campaign],[complete.application],[complete.record]), resolve=id=>reviewCompletion(idx,id),id=complete.record.id, proof=resolve(id)
 assert.deepEqual(proof.kinds,['creator','agent']);assert.equal(proof.org,agentOrg)
 assert.equal(projectExecution(executionContext(idx,id,{role:'brand',id:'FinEdge India'}),at),null)
 const reviews=new ReviewIndex(), feedback={operation:'my-review',rating:4,text:'Delivered according to the brief.'}
 assert.throws(()=>reviews.submit(auth,brand,resolve,id,feedback,proof.completedAt))
 assert.throws(()=>reviews.submit(auth,agent,()=>null,id,feedback,proof.completedAt))
 reviews.submit(auth,agent,resolve,id,feedback,proof.completedAt)
 reviews.submit(auth,creator,resolve,id,{...feedback,operation:'their-review'},proof.completedAt)
 assert.equal(reviews.own(auth,agent,proof).publishedAt,proof.completedAt)
 const history=ReviewIndex.decode(reviews.encode(),a=>auth.actor(a.user,a.side,a.participant))
 assert.equal(history.author(partyOf(agent)).length,1)
})
test('Report restrictions and case privacy follow the typed participant, including a Creator peer',()=>{
 for(const [reporter,subject] of [[agent,brand],[brand,agent],[creator,peer]]){
  const cases=new ModerationIndex(),party=partyOf(subject),id='R-E12',time=Date.parse(at)
  cases.submit({kind:'submit',id,reporter,target:{kind:'profile',party},category:'harassment',explanation:'Case-scoped fictional report.',operation:'report',at:time,
   proof:{party,evidence:[{kind:'profile',reference:party.id,fact:'Professional profile.'}]}})
  assert.throws(()=>cases.reporterCase(subject,id))
  for(const [expected,kind] of [[1,'start'],[2,'restrict-social']]){
   cases.change({reviewer:'fixture-reviewer'},{id,kind,expected,actor:'fixture-reviewer',operation:kind,at:time+expected,reason:'Controlled finding.',notice:'A social restriction applies.'})
  }
  assert.equal(cases.socialRestricted(party),true)
  assert.equal(cases.socialRestricted(partyOf(reporter)),false)
  assert.ok(!JSON.stringify(cases.notices(subject)).includes(reporter.user))
 }
})
test('Agent mirrors every retained commercial surface while maintaining separate allocations and billing authority',()=>{
 assert.deepEqual([...pageIndex.agent],[...pageIndex.brand]);assert.deepEqual(config.agent,config.brand)
 for(const k of Object.keys(config.brand))assert.notEqual(config.agent[k],config.brand[k])
 const controlled=structuredClone(config)
 controlled.agent['FUN-025'].free=false
 const engine=new EntitlementEngine(controlled)
 function freeScope(person){
  const owner={workspace:person.side,id:person.participant}
  return {principal:{owner,actor:person.user,authorized:true},state:initialSubscription(owner),now:1}
 }
 assert.equal(engine.decide(freeScope(agent),'FUN-025').reason,'plan-denied')
 assert.equal(engine.decide(freeScope(brand),'FUN-025').allowed,true)
 assert.equal(engine.decide(freeScope(agent),'E02').allowed,true)
 const owner={workspace:'agent',id:agentOrg},principal={owner,authorized:true,actor:agentUser}
 const authority=managementAuthority(principal,dir.membership(agentUser,agentOrg)),s=initialSimulation(owner),now=Date.parse(at)
 assert.throws(()=>authorize(owner,managementAuthority({...principal,actor:brand.user},dir.membership(brand.user,brand.participant))))
 const run=(kind,extra={})=>execute(s,authority,{kind,id:'s1',...extra},now)
 const tier=()=>resolveEffectivePlan({principal,state:s.book.access,now:now+s.offset}).tier
 run('checkout',{offer:'demo-agent-month',operation:'5e7387ad-a69a-4e31-b22d-383915a3d0d6'});run('return');assert.equal(tier(),'free')
 run('open');run('authorize');assert.equal(tier(),'free');run('pay');assert.equal(tier(),'pro')
 const end=s.book.access.end;run('duplicate');assert.equal(s.book.access.end,end);run('renew');assert.ok(s.book.access.end>end)
 run('cancel');run('confirm');assert.equal(tier(),'pro');run('expire');assert.equal(tier(),'free')
})
