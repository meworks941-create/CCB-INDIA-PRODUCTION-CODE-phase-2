import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {canonicalCampaign} from '../lib/campaigns/canonical-input.ts'
import {normalizeOfferTerms} from '../lib/collaborations/negotiation.ts'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const {accounts}=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const ids=inventory.map(r=>r.id),db=new pg.Client(postgresOptions('verification')),checks=[],times={}
const claim=n=>db.query("select set_config('request.jwt.claim.sub',$1,true)",[accounts[n].id])
const timed=async (key,action)=>{
 const start=performance.now(),value=await action()
 ;(times[key]??=[]).push(performance.now()-start)
 return value
}
let phase='target'
async function denied(action,code) {
 await db.query('savepoint expected_denial')
 await assert.rejects(action,code?{code}:undefined)
 await db.query('rollback to expected_denial')
 await db.query('release expected_denial')
}
try{
 await db.connect();await db.query('begin')
 assert.equal((await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or advertising_enabled or instagram_publishing_enabled)")).rowCount,1)
 for(const [owner,creator] of [[4,0],[7,1],[5,0],[8,0]]){
  console.log('Testing inventory slots',owner,creator)
  const id=randomUUID(),op=randomUUID()
  const input={id,title:'Internal P05 rollback verification',description:'Internal test',category:'Technology',objective:'Awareness',city:'Delhi',
   deadline:'2099-01-01',startDate:'2099-01-02',endDate:'2099-01-10',timezone:'Asia/Kolkata',creators:2,
   totalBudget:{currency:'INR',minorUnits:200001},requiredFormats:['Reel'],deliverableRequirements:[{id:'line',format:'reel',quantityPerCreator:2}]}
  const fields=canonicalCampaign(input,'publish',new Date().toISOString())
  const write=(workspace,rev,command,body,operation=randomUUID())=>db.query('select ccb_private.p05_write_campaign($1,$2,$3,$4,$5,$6) rev',[workspace,id,rev,operation,command,body])
  phase='publish'
  await claim(owner)
  assert.equal((await write(ids[owner],0,'publish',fields,op)).rows[0].rev,'1')
  assert.equal((await write(ids[owner],0,'publish',fields,op)).rows[0].rev,'1')
  await denied(()=>write(ids[owner],0,'publish',{...fields,title:'Different'},op),'P0001')
  
  for(let i=0;i<6;i++){
   const res=await timed('ownerCampaigns',()=>db.query("select * from ccb_private.p05_campaign_page($1,'Internal P05 rollback verification',null,null)",[ids[owner]]))
   assert.ok(res.rows.some(r=>r.record.id===id&&r.record.totalBudget.minorUnits===200001))
  }
  
  phase='shortlist and planning'
  const list=randomUUID()
  const edit=(action,revision,members=[],name='Internal test')=>db.query('select ccb_private.p05_list_command($1,$2,$3,$4,$5,$6,$7,$8)',[ids[owner],list,revision,action,name,id,members,randomUUID()])
  await edit('create',0)
  await edit('add',1,[ids[creator],ids[creator]])
  await denied(()=>edit('rename',1,[],'Stale'),'P0001')
  await edit('rename',2,[],'Internal campaign shortlist')
  const preferences={owner:ids[owner],id,revision:1,requirementsRevision:1,scope:'shortlist',objective:'economy',explicit:[],locked:[ids[creator]],excluded:[]}
  await db.query('select ccb_private.p05_save_plan($1,$2,$3,$4)',[ids[owner],id,preferences,randomUUID()])
  for(let n=0;n<5;n++){
   const saved=await timed('shortlist',()=>db.query('select * from ccb_private.p05_saved_creators($1,$2,null)',[ids[owner],list]))
   assert.equal(saved.rowCount,1)
   const {rows:[{inputs}]}=await timed('planning',()=>db.query('select ccb_private.p05_plan_inputs($1,$2) inputs',[ids[owner],id]))
   assert.deepEqual(inputs.settings,preferences)
   assert.ok(inputs.people.some(p=>p.id===ids[creator]&&p.listed))
  }
  await claim(6)
  await denied(()=>db.query('select * from ccb_private.p05_saved_creators($1,$2,null)',[ids[6],list]),'42501')
  await denied(()=>db.query('select ccb_private.p05_plan_inputs($1,$2)',[ids[6],id]),'42501')
  await claim(owner)
  await edit('remove',3,[ids[creator]])
  await edit('delete',4)
  checks.push(inventory[owner].kind+' shortlist revision, membership deduplication, scoped plan save/restore, isolation and removal')
  phase='invitation alternatives'
  const invitation=async(who,target,revision,action,op=randomUUID())=>{
   await claim(who)
   return (await db.query('select ccb_private.p05_invitation($1,$2,$3,1,$4,$5,$6) id',[ids[who],id,target,revision,action,op])).rows[0].id
  }
  await db.query('savepoint invitation_alternatives')
  for(const [candidate,action,by] of [[2,'accept',2],[3,'decline',3],[1,'withdraw',owner]]){
   const inviteOp=randomUUID(),inviteId=await invitation(owner,ids[candidate],0,'invite',inviteOp)
   assert.equal(await invitation(owner,ids[candidate],0,'invite',inviteOp),inviteId)
   await denied(()=>invitation(6,inviteId,1,'accept'),'42501')
   const op=randomUUID()
   assert.equal(await invitation(by,inviteId,1,action,op),inviteId)
   assert.equal(await invitation(by,inviteId,1,action,op),inviteId)
   assert.equal((await db.query('select state from ccb_private.campaign_applications where id=$1',[inviteId])).rows[0].state,action==='accept'?'Accepted':'Withdrawn')
   assert.equal((await db.query('select 1 from ccb_private.accepted_agreements where application_id=$1',[inviteId])).rowCount,0)
  }
  await db.query('rollback to invitation_alternatives')
  checks.push(inventory[owner].kind+' invitation, exact replay, unrelated response denied, accepted without agreement, declined and withdrawn')
  phase='listing'
  await claim(creator)
  let listing
  for(let i=0;i<6;i++){
   listing=(await timed('opportunity',()=>db.query("select * from ccb_private.p05_opportunities($1,$2,'',false,null,null)",[ids[creator],id]))).rows[0]
   assert.ok(listing)
   for(const key of ['totalBudget','budget','maximumPerCreator','perDeliverableRate','ownerBrandId'])assert.ok(!Object.hasOwn(listing.listing,key))
  }
  for(let n=0;n<3;n++)await timed('opportunitySearch',()=>db.query("select * from ccb_private.p05_opportunities($1,null,'Internal',false,null,null)",[ids[creator]]))
  const act=(action,operation,minor)=>db.query('select ccb_private.p05_opportunity_command($1,$2,$3,1,$4,$5,$6) id',[ids[creator],id,action,listing.profile_revision,minor,operation])
  phase='private calendar'
  const calendar=async()=> (await db.query('select ccb_private.p07_calendar($1) data',[ids[creator]])).rows[0].data
  const prior=await calendar()
  const settings={timezone:'Asia/Kolkata',status:'Available',availableDays:['Monday'],unavailableDates:['2099-01-08'],preferredDuration:'Long-term',preferredFormats:['Reel'],
    maxConcurrent:2,maxDailyWorkMinutes:60,bufferBeforeMinutes:15,weeklyIntervals:{Monday:[{start:'09:00',end:'12:00'}]},
    dateExceptions:[{date:'2099-01-01',state:'partially-available',privateReason:'Rollback only',intervals:[{start:'10:00',end:'11:00'}]}],
    unavailableIntervals:[{startAt:'2099-01-04T00:00:00Z',endAt:'2099-01-04T01:00:00Z'}]}
  const save=()=>db.query('select ccb_private.p07_availability($1,$2,$3,$4)',[ids[creator],prior.revision,settings,randomUUID()])
  await save()
  await denied(save,'P0001')
  const external=randomUUID()
  const schedule=(action,revision,value,op=randomUUID())=>db.query('select ccb_private.p07_schedule($1,$2,$3,$4,$5,$6) id',[ids[creator],external,revision,action,value,op])
  await schedule('external',0,{title:'Internal external test',organization:'Internal only',deliverable:'Private work',deadline:'2099-01-05'})
  const snapshotCalendar=await calendar()
  assert.deepEqual(snapshotCalendar.settings.weeklyIntervals,settings.weeklyIntervals)
  assert.deepEqual(snapshotCalendar.settings.dateExceptions,settings.dateExceptions)
  const unit=snapshotCalendar.items.find(x=>x.id===external).deliverables[0].id
  const booking={unit,certainty:'confirmed',startAt:'2099-01-02T01:00:00Z',endAt:'2099-01-02T01:30:00Z'}
  await denied(()=>schedule('schedule',1,{...booking,unit:randomUUID()}),'P0001')
  await db.query('savepoint planning_scope')
  const extra=(await schedule('add-unit',1,{deliverable:'Second private unit',after:unit})).rows[0].id
  const result=async()=> (await calendar()).items.find(item=>item.id===external)
  assert.equal((await result()).deliverables.find(d=>d.id===extra).dependencies[0].deliverableId,unit)
  await denied(()=>schedule('remove-unit',2,{unit,confirmation:'remove'}),'P0001')
  await schedule('remove-unit',2,{unit:extra,confirmation:'remove'})
  const plan=(await schedule('plan',3,booking)).rows[0].id
  assert.equal((await result()).plans[0].id,plan)
  assert.equal((await result()).commitments.length,0)
  await denied(()=>schedule('plan',4,booking),'P0001')
  await schedule('schedule',4,booking)
  assert.equal((await result()).plans.length,0)
  assert.equal((await result()).commitments.length,1)
  await denied(()=>schedule('schedule',5,booking),'P0001')
  await schedule('start',5,{})
  await schedule('finish',6,{})
  assert.equal((await result()).deliverables.find(d=>d.id===extra).state,'cancelled')
  await db.query('rollback to planning_scope')
  checks.push(inventory[owner].kind+' external scope and dependency checks, private interval promotion, no double booking')
  const scheduleOp=randomUUID()
  await schedule('schedule',1,booking,scheduleOp)
  await schedule('schedule',1,booking,scheduleOp)
  for(let i=0;i<5;i++)assert.equal((await timed('creatorCalendar',calendar)).items.find(x=>x.id===external).commitments.length,1)
  await schedule('start',2,{})
  await schedule('finish',3,{})
  await denied(()=>db.query("select ccb_private.p08_review($1,$2,5::smallint,'Internal test',$3)",[ids[creator],external,randomUUID()]),'42501')
  await claim(owner)
  await denied(calendar,'42501')
  await claim(creator)
  checks.push(inventory[owner].kind+' private weekly hours, exceptions, stale save denial, external scheduling replay, external review and foreign calendar denial')
  phase='application'
  await act('save',randomUUID(),null)
  const apply=randomUUID(),app=(await act('apply',apply,2500)).rows[0].id
  assert.equal((await act('apply',apply,2500)).rows[0].id,app)
  await denied(()=>act('apply',randomUUID(),2500),'23505')
  await claim(owner)
  phase='dependency'
  await denied(()=>write(ids[owner],1,'save',{...fields,creators:4}),'P0001')
  await denied(()=>write(ids[owner],1,'cancelled',{}),'P0001')
  assert.equal((await write(ids[owner],1,'save',{...fields,title:'Internal P05 updated title'})).rows[0].rev,'2')
  phase='application decisions'
  const decision=(next,targets,confirm=false)=>db.query('select ccb_private.p05_decide($1,$2,2,$3,$4,$5,$6)',
   [ids[owner],id,next,JSON.stringify(targets),confirm,randomUUID()])
  await denied(()=>decision('Shortlisted',[{id:app,revision:1},{id:randomUUID(),revision:1}]),'42501')
  assert.equal((await db.query('select state from ccb_private.campaign_applications where id=$1',[app])).rows[0].state,'Under review')
  await db.query('savepoint alternatives')
  await claim(creator)
  await db.query("select ccb_private.p05_decide($1,$2,2,'Withdrawn',$3,false,$4)",[ids[creator],id,JSON.stringify([{id:app,revision:1}]),randomUUID()])
  assert.equal((await db.query('select state from ccb_private.campaign_applications where id=$1',[app])).rows[0].state,'Withdrawn')
  await db.query('rollback to alternatives')
  await decision('Shortlisted',[{id:app,revision:1}])
  await db.query('savepoint shortlist')
  await decision('Rejected',[{id:app,revision:2}])
  assert.equal((await db.query('select state from ccb_private.campaign_applications where id=$1',[app])).rows[0].state,'Rejected')
  await db.query('rollback to shortlist')
  await denied(()=>decision('Accepted',[{id:app,revision:1}],true),'P0001')
  await denied(()=>decision('Accepted',[{id:app,revision:2}]),'P0001')
  await decision('Accepted',[{id:app,revision:2}],true)
  assert.equal((await db.query('select count(*) n from ccb_private.accepted_agreements where application_id=$1',[app])).rows[0].n,'0')
  assert.equal((await db.query("select state from ccb_private.p05_applications($1,$2,'',null,null)",[ids[owner],id])).rows[0].state,'Accepted')
  await claim(9)
  await denied(()=>write(ids[owner],2,'active',{}),'42501')
  await denied(()=>write(ids[9],2,'active',{}),'42501')
  
  assert.equal((await db.query('select current_requirements_revision from ccb_private.campaigns where id=$1',[id])).rows[0].current_requirements_revision,'1')
  const count=(await db.query('select count(*) n from ccb_private.domain_events e join ccb_private.event_outbox o on o.event_id=e.id where e.source_ref in ($1,$2)',[id,app])).rows[0].n
  assert.equal(count,'5')
  phase='offers'
  const propose=(price)=>normalizeOfferTerms({currency:'INR',pricingBasis:'package',packageAmount:{currency:'INR',minorUnits:price},
   deliverables:[{format:'reel',quantity:2,requirements:'Internal work',requiresApproval:true,requiresPublication:true}],
   timezone:'Asia/Kolkata',revisionAllowance:1,contentInstructions:'Internal verification',expiresAt:'2099-01-01T12:00:00Z'}).value
  const negotiation=async(who,action,revision,offer,op,terms=null)=>{
   await claim(who)
   return (await db.query('select ccb_private.p06_negotiation($1,$2,$3,$4,$5,$6,$7,$8,$9) id',[ids[who],app,action,revision,offer,op,terms,true,true])).rows[0].id
  }
  await db.query('savepoint expiry')
  const now=(await db.query("select clock_timestamp() + interval '800 milliseconds' as deadline")).rows[0].deadline
  const expiring=await negotiation(owner,'propose',0,null,randomUUID(),{...propose(2500),expiresAt:now.toISOString()})
  await db.query('select pg_sleep(0.85)')
  await denied(()=>negotiation(creator,'accept',2,expiring,randomUUID()),'P0001')
  await db.query('rollback to expiry')
  const initial=await negotiation(owner,'propose',0,null,randomUUID(),propose(2500))
  await db.query('savepoint terminal')
  await denied(()=>negotiation(creator,'withdraw',2,initial,randomUUID()),'42501')
  const withdraw=randomUUID()
  const terminal=await negotiation(owner,'withdraw',2,initial,withdraw)
  assert.equal(await negotiation(owner,'withdraw',2,initial,withdraw),terminal)
  await denied(()=>negotiation(creator,'accept',2,initial,randomUUID()),'P0001')
  assert.equal((await db.query('select state from ccb_private.collaboration_negotiations where id=$1',[terminal])).rows[0].state,'cancelled')
  await db.query('rollback to terminal')
  await negotiation(creator,'decline',2,initial,randomUUID())
  assert.equal((await db.query('select lifecycle from ccb_private.collaborations where application_id=$1',[app])).rows[0].lifecycle,'cancelled')
  await db.query('rollback to terminal')
  checks.push(inventory[owner].kind+' application withdrawal, rejection, real offer expiry, proposer withdrawal, replay and terminal decline')
  const counter=await negotiation(creator,'propose',2,initial,randomUUID(),propose(2600))
  await denied(()=>negotiation(owner,'accept',3,initial,randomUUID()),'P0001')
  await negotiation(owner,'accept',3,counter,randomUUID())
  const acceptance=randomUUID()
  const agreement=await timed('agreementWithClaim',()=>negotiation(creator,'accept',4,counter,acceptance))
  assert.equal(await negotiation(creator,'accept',4,counter,acceptance),agreement)
  const {rows:[snapshot]}=await db.query('select * from ccb_private.accepted_agreements where id=$1',[agreement])
  assert.equal(snapshot.offer_id,counter)
  assert.equal((await db.query('select count(*) n from ccb_private.collaboration_deliverables where collaboration_id=$1',[snapshot.collaboration_id])).rows[0].n,'2')
  assert.equal((await db.query('select agreed_minor,lifecycle from ccb_private.campaign_payment_obligations where accepted_agreement_id=$1',[agreement])).rows[0].lifecycle,'unpaid')
  assert.equal((await db.query('select committed_compensation_minor from ccb_private.campaigns where id=$1',[id])).rows[0].committed_compensation_minor,'2600')
  assert.equal((await db.query('select * from ccb_private.p06_agreements($1,null)',[ids[creator]])).rows.find(r=>r.application.id===app).negotiation.agreement.offerVersion,2)
  checks.push(inventory[owner].kind+' counteroffer, superseded offer denial, both exact acceptances, replay, 2 deliverable units and INR 26.00 unpaid obligation')
  phase='protected execution'
  const coll=snapshot.collaboration_id
  const {rows:units}=await db.query('select id from ccb_private.collaboration_deliverables where collaboration_id=$1 order by unit_ordinal',[coll])
  const work=async(who,action,unit=null,submission=null,ref=null,note=null,op=randomUUID(),revision=null)=>{
   await claim(who)
   const rev=revision??(await db.query('select revision from ccb_private.collaborations where id=$1',[coll])).rows[0].revision
   return (await db.query('select ccb_private.p07_execute($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) id',[ids[who],coll,rev,op,action,unit,submission,ref,note,action==='submit'?'reel':null])).rows[0].id
  }
  phase='dependency integrity'
  await db.query('savepoint graph')
  const link=(child,parent)=>db.query("insert into ccb_private.deliverable_dependencies(collaboration_id,dependent_unit_id,prerequisite_unit_id,requires) values($1,$2,$3,'published')",[coll,child,parent])
  await link(units[1].id,units[0].id)
  await denied(()=>link(units[0].id,units[1].id))
  await db.query('rollback to graph')
  phase='protected cancellation'
  await db.query('savepoint cancellation')
  const priorRev=(await db.query('select revision from ccb_private.collaborations where id=$1',[coll])).rows[0].revision
  await db.query('savepoint private_interval')
  await claim(creator)
  await db.query("select ccb_private.p07_schedule($1,$2,$3,'plan',$4,$5)",[ids[creator],coll,priorRev,{...booking,unit:units[0].id},randomUUID()])
  for(const participant of [creator,owner]){
   await claim(participant)
   const unitsForActor=(await db.query('select * from ccb_private.p07_execution_page($1,null)',[ids[participant]])).rows.find(r=>r.header.id===coll).units
   assert.equal(unitsForActor.flatMap(u=>u.plannedIntervals).length,participant===creator?1:0)
  }
  await db.query('rollback to private_interval')
  const cancelOp=randomUUID()
  const cancel=()=>db.query('select ccb_private.p07_cancel($1,$2,$3,$4)',[ids[creator],coll,priorRev,cancelOp])
  await cancel();await cancel()
  await denied(()=>work(creator,'start'),'P0001')
  assert.equal((await db.query("select 1 from ccb_private.campaign_payment_obligations where accepted_agreement_id=$1 and lifecycle='unpaid'",[agreement])).rowCount,1)
  await db.query('rollback to cancellation')
  checks.push(inventory[owner].kind+' dependency cycle rejected and cancellation preserves unpaid obligation')
  phase='protected execution'
  await work(creator,'start');await denied(()=>work(creator,'finish'),'P0001')
  await denied(()=>work(creator,'submit',unit,null,'https://example.com/wrong','Foreign collaboration'),'42501')
  for(const [i,u] of units.entries()){
   const ref='https://example.com/internal/'+u.id
   let current=await work(creator,'submit',u.id,null,ref,'Internal first submission')
   if(!i){
    const revision=(await db.query('select revision from ccb_private.collaborations where id=$1',[coll])).rows[0].revision
    const operation=randomUUID(),decision=await work(owner,'changes-requested',u.id,current,null,'Internal revision',operation,revision)
    assert.equal(await work(owner,'changes-requested',u.id,current,null,'Internal revision',operation,revision),decision)
    const first=current
    current=await work(creator,'submit',u.id,null,ref+'-v2','Internal revised submission')
    await denied(()=>work(owner,'approved',u.id,first,null,'Stale'),'P0001')
   }
   await denied(()=>work(creator,'approved',u.id,current,null,''),'42501')
   await work(owner,'approved',u.id,current,null,'Internal approved')
   await work(creator,'publication',u.id,current,ref+'-publication')
   await denied(()=>work(creator,'publication',u.id,current,ref+'-publication'),'P0001')
  }
  await work(creator,'finish')
  const detail=(await db.query('select * from ccb_private.p07_execution_page($1,null)',[ids[creator]])).rows.find(r=>r.header.id===coll)
  assert.equal(detail.header.lifecycle,'completed');assert.equal(detail.units.length,2)
  phase='reviews'
  const review=async(who)=>{await claim(who);return db.query('select ccb_private.p08_review($1,$2,5::smallint,$3,$4)',[ids[who],coll,'Internal verified lifecycle feedback',randomUUID()])}
  const feedback=async(who)=>{await claim(who);return (await db.query('select * from ccb_private.p08_feedback($1,$2)',[ids[who],coll])).rows}
  await review(creator);assert.equal((await feedback(owner)).length,0)
  await denied(()=>review(creator),'23505')
  await review(owner);assert.equal((await feedback(creator)).filter(x=>x.published).length,2)
  assert.equal((await db.query('select * from ccb_private.p08_feedback_page($1,null)',[ids[creator]])).rows.find(r=>r.header.id===coll).feedback.length,2)
  assert.equal((await feedback(9)).length,0)
  await claim(owner)
  for(let n=0;n<5;n++){
   await timed('applications',()=>db.query("select * from ccb_private.p05_applications($1,null,'',null,null)",[ids[owner]]))
   await timed('execution',()=>db.query('select * from ccb_private.p08_feedback_page($1,null)',[ids[owner]]))
   await timed('history',()=>db.query('select * from ccb_private.p06_agreements($1,null)',[ids[owner]]))
   await timed('reviews',()=>db.query('select * from ccb_private.p08_feedback($1,$2)',[ids[owner],coll]))
  }
  checks.push(inventory[owner].kind+' explicit start, premature finish denial, duplicate revision, stale review denial, exact approvals, external references, unique-unit completion, double-blind and isolated feedback')
  checks.push(inventory[owner].kind+' atomic bulk rollback, application shortlist, stale decision denial, explicit selection, no agreement on selection')
  checks.push(inventory[owner].kind+' campaign publish, exact replay, scoped read, private budget, save, apply, duplicate denial, dependency freeze, presentation revision, foreign actor denial and outbox')
 }
 await db.query('set constraints all immediate');await db.query('rollback')
 const measures=Object.fromEntries(Object.entries(times).map(([k,v])=>{v.sort((a,b)=>a-b);return [k,{samples:v.length,medianMs:(v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2,p95Ms:v[Math.ceil(v.length*.95)-1]}]}))
 const dir='docs/ccb-engineering/P05-campaigns-applications';await mkdir(dir,{recursive:true})
 await writeFile(join(dir,'campaign-check.json'),JSON.stringify({checks,measures,conditions:'Warm internal session pooler, four scenarios, transaction rolled back'},null,2))
 console.log(checks,measures)
}catch(e){await db.query('rollback').catch(()=>{});console.error('P05 check stopped',phase,e.code??e.name,e.code?e.message:'assertion',e.where??'');process.exitCode=1}finally{await db.end()}

