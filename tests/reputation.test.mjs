import test from 'node:test'
import assert from 'node:assert/strict'
import { indexExecution } from '../lib/collaborations/execution-view.ts'
import { reviewCompletion } from '../lib/reputation/eligibility.ts'
import { aggregate, ReviewIndex, reviewPolicy } from '../lib/reputation/model.ts'
import { authorizedReviews, reviewKey } from '../lib/reputation/local.ts'
import { actorKey } from '../lib/trust-access/browser.ts'
import { identityDirectory, mutateRelationship } from '../lib/connections/local.ts'
import { executionFixture, step, submitUnit, reviewUnit } from './fixtures/execution.mjs'

const creator={ side:'creator', user:'demo-creator', participant:'creator-owner' }
const brand={ side:'brand', user:'demo-finedge', participant:'brand-demo-finedge-india' }
const teammate={ ...brand, user:'authorized-teammate' }
const stranger={ side:'brand', user:'demo-urbanleaf', participant:'brand-demo-urbanleaf-studio' }
const identity=(a)=>[creator,brand,teammate,stranger].some(b=>a.side===b.side && a.user===b.user && a.participant===b.participant)
const auth={actor:(user,side,participant)=>identity({user,side,participant}),creator:()=>true,organization:()=>true}
const actorParty = actor => ({ side:actor.side,id:actor.participant })
const review=(rating=5,operation='message',text='Good professional experience.')=>({rating,operation,text})
const completed=(id)=>{
  const work=executionFixture({id,single:true})
  return step(reviewUnit(submitUnit(step(work,{kind:'start'},'start'),0),0),{kind:'finish'},'finish')
}
const resolveSet=(...work)=>{
  const index=indexExecution(work.map(w=>w.campaign),work.map(w=>w.application),work.map(w=>w.record))
  return id=>reviewCompletion(index,id)
}

test('F01–16 · only the actual B11-completed collaboration authorizes its owning parties',()=>{
  const work=completed('verified'), resolve=resolveSet(work)
  const proof=resolve(work.record.id)
  assert.ok(proof); assert.equal(proof.creator,creator.participant); assert.equal(proof.org,brand.participant)
  const journal=new ReviewIndex(), now=proof.completedAt+20
  assert.ok(journal.submit(auth,creator,resolve,proof.collaboration,review(5,'creator-1'),now))
  assert.ok(journal.submit(auth,brand,resolve,proof.collaboration,review(1,'brand-1'),now))
  assert.throws(()=>journal.submit(auth,stranger,resolve,proof.collaboration,review(3,'other-tenant'),now))
  assert.throws(()=>journal.submit(auth,{...creator,participant:'another-creator'},resolve,proof.collaboration,review(3,'other-creator'),now))
  assert.throws(()=>journal.submit({...auth,actor:()=>false},brand,resolve,proof.collaboration,review(4,'revoked'),now))
  assert.throws(()=>journal.submit(auth,{...brand,user:'someone'},resolve,proof.collaboration,review(4,'foreign'),now))
  const unfinished=executionFixture({id:'incomplete',single:true})
  const approved=reviewUnit(submitUnit(step(unfinished,{kind:'start'},'start'),0),0)
  for(const evidence of [approved,unfinished,
    {...work,application:{...work.application,status:'Approved'}},
    {...work,campaign:{...work.campaign,status:'Cancelled'}},
    {...work,record:{...work.record,workflow:{...work.record.workflow,history:[]}}},
    {...work,campaign:{...work.campaign,ownerBrandId:stranger.participant}},
    {...work,record:{...work.record,workflow:{...work.record.workflow,negotiation:undefined}}}]){
    assert.equal(resolveSet(evidence)(evidence.record.id),null)
  }
  const multi=indexExecution([work.campaign], [work.application,{...approved.application,campaignId:work.campaign.id,creatorId:'creator-2'}],
    [work.record,{...approved.record,campaignId:work.campaign.id}])
  assert.ok(reviewCompletion(multi,work.record.id))
  assert.equal(reviewCompletion(multi,approved.record.id),null)
  assert.equal(resolve('forged'),null)
})

test('F17–32 · validated Unicode, duplicate receipts and one submission per organization',()=>{
  const work=completed('valid-feedback'),resolve=resolveSet(work), id=work.record.id
  const now=resolve(id).completedAt
  const journal=new ReviewIndex()
  for(const bad of [0,-1,1.5,NaN,Infinity,6,null,'5',undefined])assert.throws(()=>journal.submit(auth,brand,resolve,id,{...review(),rating:bad},now))
  for(const text of ['', ' \n\t ', '\u200B', 'x'.repeat(reviewPolicy.maxText+1)])assert.throws(()=>journal.submit(auth,brand,resolve,id,review(5,'bad',text),now))
  assert.equal(journal.internalEvents().length,0)
  const text='नमस्ते\nతెలుగు 👋 <script>not executable</script>'
  const first=review(1,'first',text)
  assert.equal(journal.submit(auth,brand,resolve,id,first,now),true)
  assert.equal(journal.submit(auth,brand,resolve,id,first,now),false)
  assert.throws(()=>journal.submit(auth,brand,resolve,id,{...first,rating:5},now))
  assert.throws(()=>journal.submit(auth,teammate,resolve,id,first,now))
  assert.throws(()=>journal.submit(auth,teammate,resolve,id,review(5,'another-member'),now))
  assert.throws(()=>journal.submit(auth,creator,resolve,id,first,now))
  assert.equal(journal.own(auth,brand,resolve(id)).text,text)
  assert.equal(journal.author(actorParty(teammate)).length,1)
  const second=completed('separate-eligible-business')
  assert.equal(journal.submit(auth,teammate,resolveSet(work,second),second.record.id,review(5,'second'),now),true)
  assert.equal(journal.author(actorParty(brand)).length,2)
})

test('F33–45,69 · double-blind release, precise threshold, neutral events and reload',()=>{
  const work=completed('clock'),resolve=resolveSet(work),id=work.record.id
  const proof=resolve(id), now=proof.completedAt, cutoff=now+reviewPolicy.publicationHoldMs
  const journal=new ReviewIndex()
  journal.submit(auth,creator,resolve,id,review(5,'creator-first','private content'),now)
  assert.equal(journal.own(auth,brand,proof),null)
  assert.equal(journal.own(auth,creator,proof).publishedAt,null)
  assert.throws(()=>journal.own(auth,stranger,proof))
  assert.equal(journal.release(resolve,cutoff-1),false)
  const pending=journal.reputation(resolve,cutoff-1)
  assert.equal(pending.summary(actorParty(brand)).average,null)
  assert.deepEqual(pending.summary(actorParty(brand)).distribution,[0,0,0,0,0])
  assert.deepEqual(journal.internalEvents().map(e=>[e.type,e.recipient]),[['review-submitted',null]])
  assert.ok(!JSON.stringify(journal.internalEvents()).includes('private content'))
  const restored=ReviewIndex.decode(journal.encode(),identity)
  assert.equal(restored.release(resolve,cutoff),true)
  assert.equal(restored.release(resolve,cutoff+500),false)
  assert.equal(restored.own(auth,creator,proof).publishedAt,cutoff)
  restored.submit(auth,brand,resolve,id,review(3,'late'),cutoff+100)
  assert.equal(restored.own(auth,brand,proof).publishedAt,cutoff+100)
  journal.submit(auth,brand,resolve,id,review(4,'early'),now+1)
  for(const party of [creator,brand])assert.equal(journal.own(auth,party,proof).publishedAt,now+1)
  const mutual=ReviewIndex.decode(journal.encode(),identity)
  assert.deepEqual(mutual.internalEvents(),journal.internalEvents())
  assert.equal(mutual.internalEvents().filter(e=>e.type==='review-published').length,2)
})

test('F46–57 · numerical fixture, restriction, disjoint parties and stable history pages',()=>{
  assert.deepEqual(aggregate([]),{count:0,sum:0,average:null,distribution:[0,0,0,0,0],percentages:[0,0,0,0,0]})
  assert.equal(aggregate([1,1,1]).average,1)
  assert.equal(aggregate([5,5,5]).average,5)
  assert.equal(aggregate([5]).average,5)
  assert.equal(aggregate(Array(100_000).fill(5)).sum,500_000)
  assert.equal(aggregate([1,2,3,4,5,6,NaN]).average,3)
  assert.equal(aggregate([5,5,3]).average,13/3)
  assert.equal((13/3).toFixed(1),'4.3')
  const fixtures=Array.from({length:6},(_,i)=>completed('sample-'+i))
  const resolve=resolveSet(...fixtures), now=resolve(fixtures[0].record.id).completedAt
  const journal=new ReviewIndex()
  for(const [i,rating] of [5,5,4,3,5,1].entries()){
    const id=fixtures[i].record.id
    journal.submit(auth,brand,resolve,id,review(rating,'brand-'+i),now)
    if(i<5)journal.submit(auth,creator,resolve,id,review(2,'creator-'+i),now)
  }
  const valid=journal.reputation(resolve,now)
  const expected={count:5,sum:22,average:4.4,distribution:[0,0,1,1,3],percentages:[0,0,20,20,60]}
  assert.deepEqual(valid.summary(actorParty(creator)),expected)
  assert.equal(valid.summary(actorParty(brand)).average,2)
  assert.equal(valid.summary(actorParty(stranger)).count,0)
  const cutoff=now+reviewPolicy.publicationHoldMs
  journal.release(resolve,cutoff)
  const final=journal.reputation(resolve,cutoff)
  assert.equal(final.summary(actorParty(creator)).average,23/6)
  assert.equal(final.page(actorParty(creator),()=>true,1).rows.length,5)
  assert.equal(final.page(actorParty(creator),()=>true,2).rows.length,1)
  const secondPage=final.page(actorParty(creator),()=>true,2).rows
  const firstPage=final.page(actorParty(creator),()=>true,1).rows
  assert.equal(new Set([...firstPage,...secondPage].map(row=>row.id)).size,6)
  const ordered=firstPage.slice(1).map(row=>row.id)
  assert.deepEqual(ordered,[...ordered].sort((a,b)=>a.localeCompare(b)))
  const restrictedId=firstPage[0].id
  assert.deepEqual(journal.reputation(resolve,cutoff,id=>id===restrictedId).summary(actorParty(creator)),expected)
  assert.deepEqual(journal.reputation(id=>id===fixtures[5].record.id?null:resolve(id),cutoff).summary(actorParty(creator)),expected)
  const raw=JSON.parse(journal.encode())
  for(const altered of [{...raw,rows:[...raw.rows,raw.rows[0]]},{...raw,rows:[{...raw.rows[0],rating:0}]}]){
    assert.throws(()=>ReviewIndex.decode(JSON.stringify(altered),identity))
  }
})

test('F58–68 · local adapter preserves verified commercial access under block and gates profile details',async()=>{
  const record=completed('browser-local-review')
  const id=record.record.id, clock=()=>Date.parse(record.record.workflow.updatedAt)+1
  const data=new Map(), session=new Map()
  data.set('ccb-india-demo-v1',JSON.stringify({ campaigns:[record.campaign],applications:[record.application],professional:{deals:[record.record]} }))
  const window=new EventTarget()
  const storage=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)})
  window.localStorage=storage(data)
  const previous=Object.getOwnPropertyDescriptors(globalThis)
  Object.entries({window,localStorage:window.localStorage,sessionStorage:storage(session),navigator:{locks:{request:async(_,work)=>work()}}})
    .forEach(([key,value])=>Object.defineProperty(globalThis,key,{configurable:true,value}))
  const c=authorizedReviews(creator,clock), b=authorizedReviews(brand,clock)
  const originalEvidence=identityDirectory.evidence
  try{
    session.set(actorKey,creator.user)
    const pair={creator:creator.participant,org:brand.participant}
    await mutateRelationship(creator,pair,{action:'request',operation:'privacy-connect',revision:0,attempt:null})
    session.set(actorKey,brand.user)
    await mutateRelationship(brand,pair,{action:'accept',operation:'privacy-accept',revision:1,attempt:'privacy-connect'})
    session.set(actorKey,creator.user)
    await assert.rejects(()=>c.submit('unrelated-completed-id',review(5,'no-completion')))
    await c.submit(id,review(5,'privacy-creator'))
    assert.equal(c.read().collaboration(id).own.publishedAt,null)
    await mutateRelationship(creator,pair,{action:'remove',operation:'privacy-remove',revision:2,attempt:'privacy-connect'})
    assert.equal(c.read().collaboration(id).own.rating,5)
    await mutateRelationship(creator,pair,{action:'block',operation:'privacy-block',revision:3,attempt:'privacy-connect'})
    session.set(actorKey,brand.user)
    await assert.rejects(()=>c.submit(id,review(4,'stale')))
    assert.equal(b.read().profile(actorParty(creator),1),null)
    assert.equal(b.read().collaboration(id).own,null)
    await b.submit(id,review(4,'privacy-brand'))
    const own=b.read().profile(actorParty(brand),1)
    assert.equal(own.summary.count,1)
    assert.equal(own.history.rows.length,0)
    assert.equal(b.read().submitted(1).rows.length,1)
    assert.equal(JSON.parse(data.get(reviewKey)).rows.length,2)
    assert.deepEqual(JSON.parse(data.get('ccb-india-demo-v1')).professional.deals[0],JSON.parse(JSON.stringify(record.record)))
    identityDirectory.evidence=(org,domain)=>org===brand.participant?undefined:originalEvidence(org,domain)
    const grantId='controlled-revoked-review'
    data.set('ccb:trust-access:v1',JSON.stringify({version:1,operations:[],entries:[{
      summary:{id:grantId,owner:brand.user,org:brand.participant,business:'FinEdge India',name:'Brand member',status:'revoked',revision:3,updated:new Date(clock()).toISOString()},
      detailKey:'ccb:trust-access:v1:row:'+grantId,
      grant:{requestId:grantId,userId:brand.user,orgId:brand.participant,status:'revoked',revision:3,email:'brand@ccb.demo'}
    }]}))
    await assert.rejects(()=>b.submit(id,review(4,'revoked-local')))
    assert.throws(()=>b.read())
    session.set(actorKey,stranger.user)
    const wrong=authorizedReviews(stranger,clock)
    assert.equal(wrong.read().collaboration(id),null)
    assert.throws(()=>b.read())
  }finally{
    identityDirectory.evidence=originalEvidence
    for(const key of ['window','localStorage','sessionStorage','navigator'])if(previous[key])Object.defineProperty(globalThis,key,previous[key]);else delete globalThis[key]
  }
})
