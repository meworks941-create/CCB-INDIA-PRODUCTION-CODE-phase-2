import test from 'node:test'
import assert from 'node:assert/strict'
import { RelationshipIndex, permissions, professionalCard, profileScope, listPage } from '../lib/connections/model.ts'
import { executionFixture, step, submitUnit, reviewUnit } from './fixtures/execution.mjs'
import { routeProfileAllowed, readRelationships, currentActor, mutateRelationship, relationshipKey, commercialAllowed } from '../lib/connections/local.ts'
import { relationshipPortfolio } from '../lib/connections/projection.ts'
import { portfolioOwner } from '../lib/portfolio-consumers.ts'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { initialPortfolioSettings,publishPortfolio } from '../lib/portfolio-projection.ts'
import { analyzeGrowth } from '../lib/growth/engine.ts'
import { dayNumber,isoDay } from '../lib/growth/contracts.ts'
import { discoveryRows } from '../lib/discovery/projection.ts'
import { comparisonDirectory,buildComparison } from '../lib/creator-comparison/model.ts'
import { prepareDirectory } from '../lib/planning/prepare.ts'
import { evaluateCreator,prepareEvaluation } from '../lib/creator-evaluation/model.ts'
import { actorKey } from '../lib/trust-access/browser.ts'

const creator={user:'actor-c',side:'creator',participant:'creator-owner'}
const brand={user:'actor-b',side:'brand',participant:'org'}
const pair={creator:creator.participant,org:brand.participant}
const at='2026-12-10T10:00:00.000Z'
const actors=[creator,brand,{...brand,user:'coworker'}]
const authority={creator:id=>id===pair.creator,organization:id=>id===pair.org,
  actor:(user,side,participant)=>actors.some(a=>a.user===user&&a.side===side&&a.participant===participant)}
function fixture(){
  const index=new RelationshipIndex()
  let seq=0
  const state=()=>index.get(pair)
  const cmd=(action,extra)=>({action,operation:'op-'+(++seq),revision:state().revision,attempt:state().attempt,...extra})
  const act=(actor,action,extra)=>index.apply(authority,actor,pair,cmd(action,extra),at)
  const rights=actor=>permissions(authority,actor,state())
  const connect=()=>{act(creator,'request');act(brand,'accept')}
  return {index,cmd,act,state,rights,connect}
}

for(const [sender,recipient] of [[creator,brand],[brand,creator]]) {
  for(const decision of ['accept','decline','withdraw']){
    test(sender.side+' sends; '+decision+' is scoped to the pending attempt',()=>{
      const f=fixture(), c=f.cmd('request')
      assert.equal(f.index.apply(authority,sender,pair,c,at),true)
      assert.equal(f.index.apply(authority,sender,pair,c,at),false)
      assert.equal(f.index.events.length,1)
      assert.equal(f.rights(recipient).status,'Received')
      assert.equal(f.rights(sender).status,'Sent')
      for(const [who,action] of [[sender,'request'],[recipient,'request'],[sender,'accept'],[sender,'decline'],[recipient,'withdraw']])assert.throws(()=>f.act(who,action))
      assert.equal(f.index.entries.length,1)
      assert.throws(()=>f.act(recipient,'accept',{revision:0}))
      assert.throws(()=>f.act(recipient,'accept',{attempt:'another'}))
      const who=decision==='withdraw'?sender:recipient, d=f.cmd(decision)
      f.index.apply(authority,who,pair,d,at)
      assert.equal(f.index.apply(authority,who,pair,d,at),false)
      assert.equal(f.index.events.filter(e=>e.type===decision).length,1)
      assert.equal(f.rights(sender).message,decision==='accept')
      if(decision!=='accept'){
        f.act(recipient,'request')
        assert.equal(f.index.entries[1].action,decision)
        assert.notEqual(f.state().attempt,c.operation)
      }
    })
  }
  test(sender.side+' removes an accepted connection',()=>{
    const f=fixture();f.connect();f.act(sender,'remove')
    assert.equal(f.state().connectedAt,null)
    assert.equal(f.rights(recipient).message,false)
    assert.equal(f.rights(recipient).profile,'basic')
    assert.equal(f.rights(sender).request,true)
    assert.equal(f.index.events.at(-1).type,'permissions-changed')
  })
  for(const before of ['none','pending','accepted']){
    test(sender.side+' block from '+before+' restricts both participants, including after reload',()=>{
      const f=fixture()
      if(before==='accepted')f.connect()
      if(before==='pending')f.act(recipient,'request')
      const block=f.cmd('block'); f.index.apply(authority,sender,pair,block,at)
      assert.equal(f.index.apply(authority,sender,pair,block,at),false)
      for(const actor of [creator,brand]){
        const r=f.rights(actor)
        assert.equal(r.visible||r.message||r.request||r.initiateCommercial,false)
        assert.equal(r.profile,'unavailable')
        assert.throws(()=>f.act(actor,'request'))
      }
      assert.equal(f.rights(recipient).status,'Unavailable')
      assert.equal(f.rights(recipient).unblock,false)
      assert.throws(()=>f.act(recipient,'unblock'))
      const restored=RelationshipIndex.restore(JSON.stringify({version:1,entries:f.index.entries}))
      assert.deepEqual(restored.get(pair),f.state())
      assert.deepEqual(restored.events,f.index.events)
      assert.ok(f.index.events.filter(e=>['block','permissions-changed'].includes(e.type)).every(e=>e.recipient===null))
      f.act(recipient,'block'); const clear=f.cmd('unblock')
      f.index.apply(authority,sender,pair,clear,at)
      assert.equal(f.index.apply(authority,sender,pair,clear,at),false)
      assert.equal(f.rights(sender).visible,false)
      f.act(recipient,'unblock')
      assert.equal(f.rights(sender).profile,'basic')
      assert.equal(f.rights(sender).message,false)
      assert.equal(f.state().state,'none')
      f.connect()
      assert.equal(f.rights(sender).message,true)
    })
  }
}
test('identity, type, membership, operation collision and persisted corruption fail closed',()=>{
  const f=fixture(),c=f.cmd('request')
  for(const [a,p] of [[{...brand,user:'stranger'},pair],[{...brand,side:'creator'},pair],[creator,{...pair,creator:'missing'}],[creator,{...pair,org:'missing'}],[brand,{...pair,creator:'org'}],[{...creator,participant:'other'},pair]]){
    assert.throws(()=>f.index.apply(authority,a,p,c,at))
  }
  assert.equal(f.index.events.length,0)
  f.index.apply(authority,creator,pair,c,at)
  assert.throws(()=>f.index.apply(authority,creator,pair,{...c,action:'withdraw'},at))
  f.act(actors[2],'accept')
  assert.equal(f.index.entries.at(-1).actor.user,'coworker')
  assert.equal(permissions({...authority,actor:()=>false},brand,f.state()).profile,'unavailable')
  for(const raw of ['{}','invalid',JSON.stringify({version:1,entries:[...f.index.entries,...f.index.entries]})])assert.throws(()=>RelationshipIndex.restore(raw))
})
test('allowlisted profile is bound to the pair, viewer, lifecycle and canonical publication or obligation decision',()=>{
  const f=fixture(), row={id:pair.creator,name:'Creator',description:'Professional bio',email:'private',followers:999,diagnostics:'private'}
  assert.deepEqual(professionalCard(authority,brand,f.state(),row),{id:pair.creator,name:row.name,description:row.description})
  f.connect()
  assert.deepEqual(Object.keys(professionalCard(authority,brand,f.state(),row)).sort(),['connectedSince','description','id','name'])
  assert.equal(professionalCard(authority,brand,f.state(),{...row,id:'other'}),null)
  f.act(creator,'block')
  assert.equal(professionalCard(authority,brand,f.state(),row),null)
  for(const allowed of [true,false]){
    assert.equal(profileScope(authority,{kind:'obligation',authorized:allowed}),allowed?'obligation-only':'unavailable')
    assert.equal(profileScope(authority,{kind:'public',published:allowed}),allowed?'published':'unavailable')
  }
  assert.equal(profileScope(authority,{kind:'owner',owner:pair.creator,actor:creator}),'owner')
  assert.equal(profileScope(authority,{kind:'owner',owner:pair.creator,actor:brand}),'unavailable')
})
test('block and removal preserve agreement identity, compensation and exact-version delivery approval',()=>{
  const f=fixture(),context=executionFixture({single:true})
  const agreement=context.record.workflow.negotiation.agreement
  f.connect();f.act(brand,'remove');f.act(creator,'block')
  const submitted=submitUnit(step(context,{kind:'start'},'start'),0),approved=reviewUnit(submitted,0)
  assert.deepEqual(approved.record.workflow.negotiation.agreement,agreement)
  assert.equal(approved.record.workflow.deliverables.length,1)
  assert.ok(approved.record.workflow.deliverables[0].submissionHistory.length)
  assert.equal(f.rights(creator).initiateCommercial,false)
})
test('filtered participant pagination, page clamping and deterministic equal-name tie-breaker',()=>{
  const f=fixture();f.connect()
  assert.equal(f.index.forParticipant('brand','other').length,0)
  assert.deepEqual(f.index.forParticipant('creator',pair.creator),f.index.forParticipant('brand',pair.org))
  const rows=['z','c','a','b'].map(id=>({id,name:'Example',description:''})).filter(r=>r.id!=='a')
  assert.deepEqual(listPage(rows,'exam',1,2).rows.map(r=>r.id),['b','c'])
  assert.deepEqual(listPage(rows,'exam',99,2).rows.map(r=>r.id),['z'])
  assert.equal(listPage(rows,'missing',NaN,0).pages,1)
})
test('browser adapter rechecks E01 session, canonical storage, commercial actions and public route policy',async()=>{
  const storage=()=>{const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}}
  const sessionStorage=storage(),localStorage=storage(),w=new EventTarget();w.localStorage=localStorage
  const previous=Object.getOwnPropertyDescriptors(globalThis)
  for(const [key,value] of Object.entries({sessionStorage,localStorage,window:w,navigator:{locks:{request:async(k,work)=>work()}}}))Object.defineProperty(globalThis,key,{configurable:true,value})
  try{
    const org='brand-demo-finedge-india',p={creator:'creator-owner',org}
    assert.equal(routeProfileAllowed(p.creator),true)
    sessionStorage.setItem(actorKey,'demo-creator')
    const a=currentActor('creator',org)
    await mutateRelationship(a,p,{action:'request',operation:'first',revision:0,attempt:null})
    sessionStorage.setItem(actorKey,'demo-finedge')
    const b=currentActor('brand',org)
    await assert.rejects(()=>mutateRelationship(a,p,{action:'withdraw',operation:'bad',revision:1,attempt:'first'}))
    await mutateRelationship(b,p,{action:'accept',operation:'accept',revision:1,attempt:'first'})
    assert.equal(commercialAllowed('brand',p.creator,'FinEdge India'),true)
    await mutateRelationship(b,p,{action:'block',operation:'block',revision:2,attempt:'first'})
    assert.equal(routeProfileAllowed(p.creator),false)
    assert.equal(commercialAllowed('brand',p.creator,'FinEdge India'),false)
    sessionStorage.setItem(actorKey,'demo-creator')
    assert.equal(commercialAllowed('creator',p.creator,'FinEdge India'),false)
    assert.equal(routeProfileAllowed(p.creator),true)
    sessionStorage.setItem(actorKey,'demo-urbanleaf')
    assert.equal(routeProfileAllowed(p.creator),true)
    sessionStorage.setItem(actorKey,'demo-nila')
    assert.equal(routeProfileAllowed(p.creator),false)
    const journal=JSON.parse(localStorage.getItem(relationshipKey))
    journal.entries[0].actor.user='demo-finedge'
    localStorage.setItem(relationshipKey,JSON.stringify(journal))
    assert.equal(readRelationships(),null)
    localStorage.setItem(relationshipKey,'malformed')
    assert.equal(readRelationships(),null)
    assert.equal(commercialAllowed('brand',p.creator,'FinEdge India'),false)
    sessionStorage.setItem(actorKey,'')
    assert.equal(routeProfileAllowed(p.creator),true)
  }finally{
    for(const k of ['sessionStorage','localStorage','window','navigator'])if(previous[k])Object.defineProperty(globalThis,k,previous[k]);else delete globalThis[k]
  }
})


test('C14 measured evidence changes across B02-B05 when consent changes during an accepted connection',()=>{
  const f=fixture();f.connect()
  const day='2026-12-10',viewer={auth:authority,actor:brand,index:f.index}
  const owner=portfolioOwner.id,context={account:owner,zone:'UTC',source:'controlled',provenance:'measured'}
  const facts=Array.from({length:8},(_,i)=>{
    const start=isoDay(dayNumber(day)-7+i)
    return {...context,metric:'followers',scope:'account',version:1,unit:'followers',aggregation:'snapshot',availability:'available',start,end:start,observedAt:start+'T00:00:00Z',value:100+i*5}
  })
  const policy={...initialPortfolioSettings(owner),selectedSections:['expertise','analytics'],selectedMetrics:['followers']}
  const published=publishPortfolio(initialPortfolio,policy,portfolioOwner,[])
  assert.ok(published.ok)
  const project=profile=>{
    const release=relationshipPortfolio(viewer,{portfolio:profile,studio:null,collaborations:[],analytics:{growth:{accountId:owner,result:analyzeGrowth(facts,context,day,7)}}},new Date(day+'T12:00:00Z'))
    const rows=discoveryRows('FinEdge India',[],release,portfolioOwner,day)
    const directory=comparisonDirectory(rows,owner,release)
    return {release,rows,directory,comparison:buildComparison(directory,[owner],day),prepared:prepareDirectory(directory,release,day),
      evaluation:evaluateCreator(prepareEvaluation('FinEdge India',directory,day),owner,'FinEdge India',day)}
  }
  const active=project(published.value)
  assert.equal(active.rows[0].values.followers,135)
  assert.equal(active.prepared.byId.get(owner).row.values.followers,135)
  const restricted={...published.value,disclosure:{...policy,selectedMetrics:[]}}
  const hidden=project(restricted)
  assert.equal(hidden.rows[0].values.followers,undefined)
  assert.equal(hidden.prepared.byId.get(owner).row.values.followers,undefined)
  assert.equal(hidden.release.metrics.length,0)
  assert.equal(hidden.evaluation.measurements.length,0)
  assert.deepEqual(project({...restricted,privateC08:{value:4},privateC09:{score:9},privateC17:{city:'secret'},privateC18:'secret'}),hidden)
  assert.notDeepEqual(hidden.comparison,active.comparison)
  f.act(creator,'block')
  const blocked=project(published.value)
  assert.equal(blocked.release,null)
  assert.equal(blocked.prepared.people.length,0)
  assert.equal(blocked.directory.has(owner),false)
  assert.equal(blocked.evaluation,null)
})

test('deterministic conflicting commands serialize at the pair revision',()=>{
  for(const conflict of ['withdraw','block'])for(const acceptsFirst of [false,true]){
    const f=fixture()
    f.act(creator,'request')
    const accept=f.cmd('accept'),other=f.cmd(conflict)
    const commands=acceptsFirst?[[brand,accept],[creator,other]]:[[creator,other],[brand,accept]]
    const [[winner,first],[loser,second]]=commands
    assert.equal(f.index.apply(authority,winner,pair,first,at),true)
    const snapshot=JSON.stringify(f.index.entries),events=f.index.events.length
    assert.throws(()=>f.index.apply(authority,loser,pair,second,at))
    assert.equal(JSON.stringify(f.index.entries),snapshot)
    assert.equal(f.index.events.length,events)
    assert.equal(f.state().revision,2)
    if(acceptsFirst && conflict==='block'){
      f.act(creator,'block')
      assert.equal(f.rights(brand).visible,false)
    }
  }
})
