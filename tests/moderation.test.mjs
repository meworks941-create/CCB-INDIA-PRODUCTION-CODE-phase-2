import test from 'node:test'
import assert from 'node:assert/strict'
import { ModerationIndex, explanationLimit, normalizeTarget } from '../lib/moderation/model.ts'
import { participantReports, caseReviewer } from '../lib/moderation/local.ts'
import { moderationKey } from '../lib/moderation/storage.ts'
import { actorKey } from '../lib/trust-access/browser.ts'
import { signInDemoReviewer, signOutDemoReviewer, reviewerPassword } from '../lib/trust-access/admin-browser.ts'
import { currentActor, localAuthority, mutateRelationship, readRelationships } from '../lib/connections/local.ts'
import { permissions } from '../lib/connections/model.ts'
import { LocalMessaging } from '../lib/messaging/local.ts'
import { conversationId } from '../lib/messaging/model.ts'
import { authorizedReviews, reviewKey } from '../lib/reputation/local.ts'
import { executionFixture, step, submitUnit, reviewUnit } from './fixtures/execution.mjs'

const at=Date.parse('2026-12-10T11:00:00.000Z')
const reporter={user:'demo-creator',side:'creator',participant:'creator-owner'}
const brand={user:'demo-finedge',side:'brand',participant:'brand-demo-finedge-india'}
const other={user:'demo-urbanleaf',side:'brand',participant:'brand-demo-urbanleaf-studio'}
const reviewer={reviewer:'fixture-reviewer'}
const target={kind:'profile',party:{side:'brand',id:brand.participant}}
const proof={party:target.party,evidence:[{kind:'profile',reference:brand.participant,fact:'Professional profile'}]}
const pair={creator:reporter.participant,org:brand.participant}
function fixture(){
  const journal=new ModerationIndex()
  let seq=0
  const fresh=(patch={})=>({kind:'submit',id:'R-'+ ++seq,operation:'submitted-'+seq,reporter,target,proof,
    category:'harassment',explanation:'Controlled incident',at,...patch})
  const apply=(id,kind,patch={},context=reviewer)=>{
    const expected=journal.detail(reviewer,id).revision
    return journal.change(context,{kind,id,expected,actor:context.reviewer??context.reporter?.user,operation:'decision-'+ ++seq,
      reason:'Verified reason for the controlled case.',notice:'Applicable restriction.',at,...patch})
  }
  return {journal,fresh,apply}
}

test('F01–26 · typed targets, malicious text remains data, retries, incidents and zero automatic enforcement',()=>{
  const {journal,fresh}=fixture()
  const body='नमस्ते\nతెలుగు <script>example()</script>'
  const cmd=fresh({explanation:body})
  assert.deepEqual(journal.submit(cmd),{id:cmd.id,changed:true,recorded:true})
  assert.deepEqual(journal.submit({...cmd,id:'generated-second-id'}),{id:cmd.id,changed:false,recorded:false})
  assert.throws(()=>journal.submit({...cmd,explanation:'Conflicting incident'}))
  const repeated=fresh({explanation:'  '+body+'  '})
  assert.deepEqual(journal.submit(repeated),{id:cmd.id,changed:false,recorded:true})
  const restored=ModerationIndex.decode(journal.encode(),()=>true,()=>true)
  assert.throws(()=>restored.submit({...repeated,explanation:'Conflicting duplicate receipt'}))
  assert.equal(restored.submit(repeated).recorded,false)
  assert.equal(journal.reporterCase(reporter,cmd.id).explanation,body)
  for(const malformed of [{target:{kind:'unsupported'}},{category:'invalid'},{category:'misconduct'},
    {explanation:' \n '},{explanation:'x'.repeat(explanationLimit+1)},{proof:{...proof,evidence:[]}},{target:{...target,party:{side:'brand',id:'not-canonical'}}}]){
    assert.throws(()=>journal.submit(fresh(malformed)))
  }
  assert.equal(journal.events().length,1)
  assert.equal(journal.submit(fresh({explanation:'A distinct incident'})).changed,true)
  assert.equal(journal.socialRestricted(target.party),false)
  assert.equal(journal.reviewRestricted('uncorrelated-review'),false)
  assert.equal(journal.queue(reviewer,{},1).rows.length,2)
  assert.equal(normalizeTarget({kind:'conversation',conversation:'x',messages:['a','a']}),null)
})

test('F27–52,81–86 · reporter, queue, audited selected evidence, information loop, dismissal and withdrawal',()=>{
  const {journal,fresh,apply}=fixture()
  const message={kind:'message',conversation:'existing-conversation',message:'selected-message'}
  const cmd=fresh({target:message,proof:{party:target.party,evidence:[{kind:'message',reference:'selected-message',fact:'Selected evidence',excerpt:'restricted excerpt'}]}})
  journal.submit(cmd)
  assert.throws(()=>journal.queue({reporter}, {},1))
  assert.throws(()=>journal.detail({reporter:brand},cmd.id))
  assert.throws(()=>journal.reporterCase(brand,cmd.id))
  assert.throws(()=>journal.reporterCase({ ...reporter,participant:'creator-foreign' },cmd.id))
  assert.throws(()=>apply(cmd.id,'resolve'))
  assert.equal(journal.detail(reviewer,cmd.id).evidenceCount,1)
  assert.ok(!JSON.stringify(journal.queue(reviewer,{},1)).includes('restricted excerpt'))
  assert.equal('evidence' in journal.detail(reviewer,cmd.id),false)
  assert.throws(()=>journal.inspect({reporter}, {kind:'inspect',id:cmd.id,expected:1,operation:'inspect-guest',actor:reporter.user,at}))
  const inspect={kind:'inspect',id:cmd.id,expected:1,operation:'inspect-reviewer',actor:reviewer.reviewer,at}
  assert.deepEqual(journal.inspect(reviewer,inspect).map(row=>row.excerpt),['restricted excerpt'])
  journal.inspect(reviewer,inspect)
  assert.equal(journal.events().filter(e=>e.action==='inspect').length,1)
  apply(cmd.id,'start')
  assert.equal(journal.detail(reviewer,cmd.id).reviewer,reviewer.reviewer)
  assert.throws(()=>apply(cmd.id,'dismiss',{expected:1}))
  apply(cmd.id,'note',{reason:'Reviewer private note'})
  assert.ok(!JSON.stringify(journal.reporterCase(reporter,cmd.id)).includes('Reviewer private note'))
  apply(cmd.id,'request-information',{reason:'What was the date?'})
  assert.equal(journal.reporterCase(reporter,cmd.id).request,'What was the date?')
  assert.throws(()=>apply(cmd.id,'respond',{}, {reporter:other}))
  apply(cmd.id,'respond',{reason:'The incident occurred today.'},{reporter})
  apply(cmd.id,'dismiss')
  assert.equal(journal.reporterCase(reporter,cmd.id).state,'dismissed')
  assert.throws(()=>apply(cmd.id,'withdraw',{}, {reporter}))
  apply(cmd.id,'reopen')
  apply(cmd.id,'start')
  apply(cmd.id,'resolve')
  const withdrawal=fresh({explanation:'Withdrawable incident'});journal.submit(withdrawal)
  apply(withdrawal.id,'withdraw',{}, {reporter})
  assert.equal(journal.reporterCase(reporter,withdrawal.id).state,'withdrawn')
  assert.ok(journal.events().every(row=>!JSON.stringify(row).includes('restricted excerpt') && !JSON.stringify(row).includes('Reviewer private note')))
  const restored=ModerationIndex.decode(journal.encode(),()=>true,id=>id===reviewer.reviewer)
  assert.deepEqual(restored.events(),journal.events())
  assert.equal(restored.detail(reviewer,withdrawal.id).evidenceCount,1)
  assert.throws(()=>ModerationIndex.decode(JSON.stringify({version:2,entries:[]}),()=>true,()=>true))
})

test('F51–76 · deterministic queue, warning, independent restrictions and guarded reversals',()=>{
  const {journal,fresh,apply}=fixture()
  const cases=Array.from({length:23},(_,i)=>fresh({explanation:'Independent incident '+i}))
  for(const row of cases)journal.submit(row)
  const first=journal.queue(reviewer,{},1), second=journal.queue(reviewer,{},2)
  assert.equal(first.pages,3)
  assert.equal(new Set([...first.rows,...second.rows].map(row=>row.id)).size,20)
  assert.equal(journal.queue(reviewer,{query:cases[0].id,state:'submitted',kind:'profile',category:'harassment'},1).rows[0].id,cases[0].id)
  const [a,b,c]=cases
  apply(a.id,'start');apply(b.id,'start');apply(c.id,'start')
  assert.equal(journal.queue(reviewer,{assignment:'mine'},1).rows.length,3)
  assert.throws(()=>apply(a.id,'restrict-review'))
  assert.throws(()=>apply(a.id,'restrict-social',{}, {reporter}))
  apply(a.id,'restrict-social',{operation:'scope-a'})
  apply(b.id,'restrict-social',{operation:'scope-b'})
  apply(c.id,'warn',{notice:'Safe warning'})
  assert.equal(journal.socialRestricted(target.party),true)
  assert.equal(journal.notices(brand).length,3)
  const wrong=journal.detail(reviewer,c.id).revision
  assert.throws(()=>apply(c.id,'reverse',{restriction:'scope-a',expected:wrong}))
  apply(a.id,'reverse',{restriction:'scope-a'})
  assert.equal(journal.socialRestricted(target.party),true)
  apply(b.id,'reverse',{restriction:'scope-b',operation:'reverse-b'})
  assert.equal(journal.socialRestricted(target.party),false)
  assert.equal(journal.notices(brand).length,1)
  assert.ok(journal.detail(reviewer,a.id).restrictions[0].released)
  assert.equal(journal.events().filter(e=>e.type==='restriction-reversed').length,2)
  const rev=journal.detail(reviewer,b.id).revision
  assert.equal(apply(b.id,'reverse',{restriction:'scope-b',operation:'reverse-b',expected:rev-1}),false)
  assert.equal(journal.events().filter(e=>e.type==='restriction-reversed').length,2)
})

test('F01–16,35–40,49,53–76,77–80 · local resolver, historical selection and actual E01–E04 enforcement',async()=>{
  const data=new Map(), sessions=new Map()
  const storage=map=>({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)})
  const window=new EventTarget();window.localStorage=storage(data)
  const original=Object.getOwnPropertyDescriptors(globalThis), env=process.env.NODE_ENV
  process.env.NODE_ENV='development'
  for(const [key,value] of Object.entries({window,localStorage:window.localStorage,sessionStorage:storage(sessions),navigator:{locks:{request:async(_,work)=>work()}}})){
    Object.defineProperty(globalThis,key,{configurable:true,value})
  }
  const complete=step(reviewUnit(submitUnit(step(executionFixture({id:'e05-complete',single:true}),{kind:'start'},'start'),0),0),{kind:'finish'},'finish')
  const active=executionFixture({id:'e05-active',single:true})
  const business=JSON.stringify({campaigns:[complete.campaign,active.campaign],applications:[complete.application,active.application],professional:{deals:[complete.record,active.record]}})
  data.set('ccb-india-demo-v1',business)
  const c=participantReports(reporter,()=>at), b=participantReports(brand,()=>at)
  const cm=new LocalMessaging(reporter), bm=new LocalMessaging(brand), conversation=conversationId(pair)
  async function setSession(user){sessions.set(actorKey,user)}
  async function decision(id,kind,patch={}){
    const row=caseReviewer.detail(id)
    await caseReviewer.change(id,{kind,operation:crypto.randomUUID(),expected:row.revision,reason:'Controlled finding',notice:'Applicable restriction',...patch})
    return caseReviewer.detail(id)
  }
  try{
    await setSession(reporter.user)
    const profile=(await c.submit({operation:'creator-profile',target,category:'harassment',explanation:'Creator profile incident'})).id
    assert.throws(()=>caseReviewer.queue({},1))
    await mutateRelationship(reporter,pair,{action:'request',revision:0,attempt:null,operation:'e05-connect'})
    await setSession(brand.user)
    const ownTarget={kind:'profile',party:{side:'creator',id:reporter.participant}}
    await b.submit({operation:'brand-profile',target:ownTarget,category:'privacy',explanation:'Brand profile incident'})
    await mutateRelationship(brand,pair,{action:'accept',revision:1,attempt:'e05-connect',operation:'e05-accept'})
    const selected=await bm.send(conversation,{text:'Selected incident text',operation:'incident-msg',connectionRevision:2})
    await bm.send(conversation,{text:'Unrelated confidentiality fixture',operation:'unrelated-msg',connectionRevision:2})
    await authorizedReviews(brand,()=>at).submit(complete.record.id,{rating:5,text:'Review to preserve verbatim',operation:'e05-review'})
    await setSession(reporter.user)
    await authorizedReviews(reporter,()=>at).submit(complete.record.id,{rating:3,text:'Reciprocal valid review',operation:'e05-review-other'})
    const yourRep=()=>authorizedReviews(reporter,()=>at).read().profile({side:'creator',id:reporter.participant},1)
    assert.equal(yourRep().summary.average,5)
    const reviewTarget={kind:'review',review:yourRep().history.rows[0].id}
    const reviewCase=(await c.submit({operation:'review-report',target:reviewTarget,category:'inappropriate',explanation:'Review report'})).id
    const agreement=await c.submit({operation:'agreement-report',target:{kind:'collaboration',collaboration:active.record.id},category:'misconduct',explanation:'Collaboration incident'})
    assert.ok(agreement.id)
    assert.throws(()=>caseReviewer.queue({},1))
    assert.ok(!String(data.get('ccb:trust-access:v1')).includes('revoked'))
    const before=c.selectedMessages(conversation)
    assert.equal(before.length,2)
    await mutateRelationship(reporter,pair,{action:'block',revision:2,attempt:'e05-connect',operation:'e05-block'})
    assert.throws(()=>cm.history(conversation))
    const messageCase=(await c.submit({operation:'message-report',target:{kind:'message',conversation,message:selected.id},
      category:'harassment',explanation:'Message report after blocking'})).id
    await assert.rejects(()=>c.submit({operation:'foreign-evidence',target:{kind:'conversation',conversation,messages:[selected.id,'foreign']},
      category:'harassment',explanation:'Manipulated evidence'}))
    await setSession(other.user)
    assert.throws(()=>c.detail(messageCase))
    assert.throws(()=>participantReports(other).detail(messageCase))
    await assert.rejects(()=>participantReports(other).submit({operation:'foreign',target:{kind:'message',conversation,message:selected.id},category:'harassment',explanation:'Nonparticipant'}))
    assert.throws(()=>caseReviewer.detail(messageCase))
    assert.equal(signInDemoReviewer(reviewerPassword),true)
    const report=caseReviewer.detail(messageCase)
    const evidence=await caseReviewer.inspect(messageCase,report.revision,'inspect-selected')
    assert.equal(evidence.length,1)
    assert.equal(evidence[0].excerpt,'Selected incident text')
    assert.ok(!JSON.stringify(evidence).includes('Unrelated confidentiality fixture'))
    assert.ok(!JSON.stringify(caseReviewer.queue({},1)).includes('Selected incident text'))
    await decision(reviewCase,'start')
    const originalReview=data.get(reviewKey)
    const restricted=await decision(reviewCase,'restrict-review')
    await setSession(reporter.user)
    assert.equal(yourRep().summary.count,0)
    assert.equal(yourRep().summary.sum,0)
    assert.deepEqual(yourRep().summary.distribution,[0,0,0,0,0])
    assert.equal(data.get(reviewKey),originalReview)
    assert.equal(yourRep().summary.average,null)
    await decision(reviewCase,'reverse',{restriction:restricted.restrictions[0].id})
    assert.equal(yourRep().summary.average,5)
    await decision(profile,'start')
    const scoped=await decision(profile,'restrict-social')
    await mutateRelationship(reporter,pair,{action:'unblock',revision:3,attempt:null,operation:'e05-unblock'})
    const r=()=>permissions(localAuthority(),currentActor('creator',brand.participant),readRelationships().get(pair))
    assert.equal(r().visible,false)
    await assert.rejects(()=>cm.send(conversation,{text:'Stale',operation:'stale-msg',connectionRevision:2}))
    await assert.rejects(()=>mutateRelationship(reporter,pair,{action:'request',revision:4,attempt:null,operation:'stale-request'}))
    assert.equal(data.get('ccb-india-demo-v1'),business)
    const beforeSignout=data.get(moderationKey)
    signOutDemoReviewer()
    await assert.rejects(()=>caseReviewer.change(profile,{kind:'reverse',expected:scoped.revision,operation:'stale-reviewer',reason:'Stale',restriction:scoped.restrictions[0].id}))
    assert.equal(data.get(moderationKey),beforeSignout)
    assert.equal(c.detail(messageCase).state,'submitted')
    signInDemoReviewer(reviewerPassword)
    await decision(profile,'reverse',{restriction:scoped.restrictions[0].id})
    assert.equal(r().visible,true)
    assert.equal(r().message,false)
    assert.equal(data.get('ccb-india-demo-v1'),business)
  }finally{
    if(env===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=env
    for(const key of ['window','localStorage','sessionStorage','navigator'])if(original[key])Object.defineProperty(globalThis,key,original[key]);else delete globalThis[key]
  }
})
