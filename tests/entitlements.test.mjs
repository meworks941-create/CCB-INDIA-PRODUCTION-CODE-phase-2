import assert from 'node:assert/strict'
import test from 'node:test'
import {developmentConfiguration as base,definition,features,pageIndex,plans} from '../lib/entitlements/catalog.ts'
import {EntitlementEngine,validateConfiguration,resolveEffectivePlan,historicalAccess} from '../lib/entitlements/engine.ts'
import {initialSubscription} from '../lib/entitlements/local.ts'
import {transition} from '../lib/entitlements/lifecycle.ts'
import {WorkspaceOperations} from '../lib/entitlements/operations.ts'
import {professionalChangeAllowed} from '../lib/entitlements/mutations.ts'
import {profileAccess,hypotheticalProfile,narrowProfile} from '../lib/entitlements/disclosure.ts'
import {canAccessBrandWorkspace} from '../lib/trust-access/policy.ts'
import {fixtureDirectory} from '../lib/trust-access/fixtures.ts'
import {executionFixture,step,submitUnit,reviewUnit} from './fixtures/execution.mjs'
import {campaignExample} from '../lib/campaign-reporting/example.ts'
import {initialProfessionalState as business} from '../lib/professional-data.ts'
import {spawnSync} from 'node:child_process'

function context(workspace='brand',status='active',now=10,id=workspace==='brand'?'brand-demo-finedge-india':'creator-owner'){
  const owner={workspace,id},state=initialSubscription(owner)
  Object.assign(state,{status,plan:workspace+(status==='free'?'-free':'-pro'),start:5,end:20,updatedAt:1})
  return {principal:{owner,actor:workspace+'-user',authorized:true},state,now}
}
const policy=structuredClone(base)
policy.brand['FUN-025'].free=false
policy.brand['FUN-023'].free=false
policy.creator['FUN-017'].free=false
const engine=new EntitlementEngine(policy)

for(const side of ['creator','brand'])for(const [id,row] of Object.entries(base[side])){
  test(side+' '+id+' allocation controls registered entry points, workspace summary and dispatched work',()=>{
    const config=structuredClone(base)
    config[side][id]={...row,free:false}
    // Prerequisite validation requires a dependent recommendation surface to be disabled too.
    if(id==='FUN-024')config.brand['FUN-022'].free=false
    const limited=new EntitlementEngine(config),free=context(side,'free'),paid=context(side)
    let calls=0
    const app=new WorkspaceOperations(limited,()=>free)
    for(const surface of definition(id).pages[side]){
      assert.equal(pageIndex[side].get(surface),id)
      assert.equal(limited.decide(free,pageIndex[side].get(surface)).reason,'plan-denied')
    }
    assert.equal(limited.project(free).find(r=>r.id===id).allowed,false)
    assert.throws(()=>app.execute(id,()=>true,()=>++calls),/plan-denied/)
    assert.equal(calls,0)
    assert.equal(limited.run(()=>paid,id,()=>true,()=>++calls),1)
  })
}
for(const [label,change] of Object.entries({
  missing:c=>delete c.creator['FUN-001'],unknown:c=>c.creator.other={free:true,pro:true},workspace:c=>c.brand['FUN-001']=c.creator['FUN-001'],
  essential:c=>c.creator.E05={free:false,pro:true},boolean:c=>c.brand['FUN-025'].free=1,tier:c=>c.brand['FUN-025'].trial=true,
  dependency:c=>c.brand['FUN-024'].pro=false,side:c=>c.admin={}
})){
  test('invalid policy rejects '+label,()=>{const c=structuredClone(base);change(c);assert.throws(()=>new EntitlementEngine(c))})
}
test('release validation rejects the unapproved allocation; optimized ordinary application denies commercial features',()=>{
  assert.throws(()=>validateConfiguration(base,true),/approval/)
  assert.deepEqual(Object.keys(plans).sort(),['agent-free','agent-pro','brand-free','brand-pro','creator-free','creator-pro'])
  const result=spawnSync(process.execPath,['--input-type=module','-e',
    "import {localDemo,engine} from './lib/entitlements/local.ts';console.log(JSON.stringify([localDemo,engine.decide("+JSON.stringify(context())+",'FUN-025').reason]))"],
    {encoding:'utf8',env:{...process.env,NODE_ENV:'production',NEXT_PUBLIC_CCB_E07_FIXTURE:''}})
  assert.equal(result.status,0,result.stderr);assert.deepEqual(JSON.parse(result.stdout),[false,'policy-unavailable'])
})
for(const [status,now,tier,effective] of [['free',10,'free','free'],['active',4,'free','pending'],['active',5,'pro','active'],['scheduled-cancellation',19,'pro','scheduled-cancellation'],['scheduled-cancellation',20,'free','expired'],['active',20,'free','expired'],['pending',10,'free','pending'],['expired',10,'free','expired'],['suspended',10,'free','suspended'],['revoked',10,'free','revoked'],['unknown',10,null,'unknown']]){
  test(status+' at '+now+' resolves '+effective,()=>assert.deepEqual(resolveEffectivePlan(context('brand',status,now)),{tier,status:effective}))
}
test('unknown provider states, bad periods, invalid plans and cross-owner records fail closed',()=>{
  for(const patch of [{status:'checkout-success'},{plan:'brand-ultra'},{plan:'creator-pro'},{end:5},{start:null},{end:Infinity},{owner:{workspace:'brand',id:'other'}}]){
    const scope=context();Object.assign(scope.state,patch)
    assert.equal(engine.decide(scope,'FUN-025').reason,'subscription-unavailable')
  }
})
test('two employees resolve one organization record only while their own memberships are current',()=>{
  const dir=fixtureDirectory(), baseOrg='brand-demo-finedge-india', altOrg='brand-demo-urbanleaf-studio'
  const accounts=new Set(['employee-a','employee-b']), grants=new Set([baseOrg,altOrg])
  const authority={...dir,user:id=>accounts.has(id)?{...dir.user('demo-finedge'),id}:null,
    membership:(id,org)=>accounts.has(id)&&grants.has(org)?{userId:id,orgId:org,role:'member',active:true}:undefined}
  const states=new Map([[baseOrg,context().state],[altOrg,context('brand','free',10,altOrg).state]])
  const read=(actor,id)=>({state:states.get(id),now:10,principal:{actor,owner:{workspace:'brand',id},authorized:canAccessBrandWorkspace(authority,actor,id).allowed}})
  for(const employee of accounts){assert.ok(engine.decide(read(employee,baseOrg),'FUN-025').allowed);assert.equal(engine.decide(read(employee,altOrg),'FUN-025').reason,'plan-denied')}
  grants.delete(baseOrg);assert.equal(engine.decide(read('employee-a',baseOrg),'FUN-025').reason,'permission-denied')
  assert.equal(engine.decide(read('stranger',altOrg),'E07').allowed,false)
})
test('one B07 allocation changes real draft creation, its page and the projected summary; stale and foreign submissions fail',()=>{
  const c=context('brand','free'),row=executionFixture().campaign
  const input={campaigns:[],campaign:{...row,status:'Draft',revision:undefined},requesterBrand:row.brand,today:'2026-11-01',now:'2026-11-01T00:00:00Z'}
  const changed=structuredClone(policy);changed.brand['FUN-025'].free=true
  for(const [e,allowed] of [[engine,false],[new EntitlementEngine(changed),true]]){
    const app=new WorkspaceOperations(e,()=>c)
    assert.equal(e.decide(c,pageIndex.brand.get('Campaigns')).allowed,allowed)
    assert.equal(e.project(c).find(r=>r.id==='FUN-025').allowed,allowed)
    if(allowed)assert.ok(app.saveCampaign(input).ok);else assert.throws(()=>app.saveCampaign(input),/plan-denied/)
  }
  const paid=context(),ops=new WorkspaceOperations(engine,()=>paid)
  assert.throws(()=>ops.saveCampaign({...input,requesterBrand:'UrbanLeaf Studio'}),/permission-denied/)
  assert.ok(ops.saveCampaign(input).ok);paid.now=20
  assert.throws(()=>ops.saveCampaign(input),/expired/)
})
test('report generation and export refuse expired state and cross-owner requests before reading measurements',()=>{
  const c=context('creator'),ops=new WorkspaceOperations(engine,()=>c)
  const {source}=campaignExample('2026-12-10')
  assert.throws(()=>ops.report({source:{...source,ownerId:'unrelated'}}),/permission-denied/)
  c.now=20
  assert.throws(()=>ops.report({source}),/expired/)
  assert.throws(()=>ops.printableReport({source}),/expired/)
})
test('workspace and preview share restrictive profile projection; C14-revoked data remains absent in Pro',()=>{
  const raw={name:'Fixture',metrics:[{id:'followers',value:2}],sections:['about','analytics'],evaluationDetail:{rows:[1]}}
  for(const tier of ['free','pro']){
    const actual=profileAccess(engine,context('brand',tier==='pro'?'active':'free'))
    assert.deepEqual(actual,hypotheticalProfile(engine,tier))
    const p=narrowProfile(raw,actual)
    assert.equal(p.metrics.length,tier==='pro'?1:0)
    if(tier==='free')assert.equal('evaluationDetail' in p,false)
    assert.deepEqual(narrowProfile({...raw,metrics:[],evaluationDetail:undefined},actual).metrics,[])
  }
  assert.equal(raw.metrics.length,1)
})
test('activation retry, conflicting revision and expiry have stable event identities and no payment event',()=>{
  const c=context(),o=c.principal.owner
  const next={...c.state,updatedAt:8,revision:1},one=transition(null,o,0,next,'fixture',10)
  assert.equal(transition(one,o,0,{...next},'fixture',10),one)
  assert.throws(()=>transition(one,o,0,{...next,end:30},'fixture',10),/Stale/)
  const expired=transition(one,o,1,{...next,status:'expired',updatedAt:20,revision:2},'fixture',20)
  assert.equal(expired.events.filter(e=>e.type==='entitlement.changed').length,2)
  assert.equal(expired.events.filter(e=>e.type==='subscription.expired').length,1)
  assert.equal(new Set(expired.events.map(e=>e.id)).size,expired.events.length)
  assert.ok(expired.events.every(e=>!e.type.includes('payment')))
})
test('commercial locks preserve negotiated work, submission and approval on their existing resource',()=>{
  const c=context('creator','expired'),ops=new WorkspaceOperations(engine,()=>c),agreed=executionFixture({single:true})
  const running=ops.execute('FUN-049',()=>agreed.record.workflow.ownerCreatorId===c.principal.owner.id,()=>step(agreed,{kind:'start'},'after-expiry'))
  const submitted=ops.execute('FUN-049',()=>true,()=>submitUnit(running,0))
  const brandOps=new WorkspaceOperations(engine,()=>context('brand','expired'))
  const approved=brandOps.execute('FUN-038',()=>true,()=>reviewUnit(submitted,0))
  assert.equal(approved.record.workflow.deliverables[0].state,'approved')
  assert.deepEqual(agreed.record.workflow.negotiation.agreement,approved.record.workflow.negotiation.agreement)
  assert.throws(()=>ops.execute('FUN-017',()=>true,()=>1),/expired/)
})
test('protected operations require current authorization even for an unapproved release and unavailable subscription',()=>{
  const e=new EntitlementEngine(null)
  for(const side of ['creator','brand']){
    const c=context(side);c.state=null
    for(const id of features.filter(k=>definition(k).kind==='protected' && definition(k).pages[side])){
      assert.ok(e.decide(c,id).allowed,id)
      assert.equal(e.decide(c,id,false).reason,'permission-denied')
    }
  }
  assert.equal(engine.decide(context(),'B05',true,false).reason,'data-unavailable')
})
test('historical access policy and private mutations preserve consent and canonical data',()=>{
  const c=context('creator','expired'),denied=engine.decide(c,'FUN-017')
  assert.ok(!historicalAccess(denied,true,true,'undecided').allowed)
  assert.ok(historicalAccess(denied,true,true,'retained-owner-copy').allowed)
  assert.ok(!historicalAccess(denied,false,true,'retained-owner-copy').allowed)
  assert.ok(!historicalAccess(engine.decide(c,'FUN-017',false),true,true,'retained-owner-copy').allowed)
  const prior=structuredClone(business)
  assert.ok(!professionalChangeAllowed(prior,{...prior,campaignReports:[]},id=>engine.decide(c,id).allowed))
  assert.deepEqual(prior,business)
})
