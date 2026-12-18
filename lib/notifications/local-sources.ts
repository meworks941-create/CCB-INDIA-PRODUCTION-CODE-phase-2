import {currentActor,identityDirectory,localAuthority,partyFor,readRelationships} from '../connections/local.ts'
import {decodePair,type Actor,type Party} from '../connections/participants.ts'
import {permissions} from '../connections/model.ts'
import {Conversation} from '../messaging/model.ts'
import {messagePrefix} from '../messaging/local.ts'
import {localReviewEvents,reportableReview} from '../reputation/local.ts'
import {readModeration} from '../moderation/storage.ts'
import {localRepository} from '../trust-access/browser.ts'
import {currentDemoReviewer,currentFinancialReviewer} from '../trust-access/admin-browser.ts'
import {readActionState,readActionPreferences} from '../action-center/persistence.ts'
import {DEMO_STORAGE_KEY} from '../portfolio-data.ts'
import {CampaignLedger} from '../campaign-payments/ledger.ts'
import {campaignPaymentKey} from '../campaign-payments/local.ts'
import {FinancialJournal} from '../financial-admin/model.ts'
import {financeKey} from '../financial-admin/local.ts'
import {billingKey,loadSimulation} from '../billing/storage.ts'
import {key as billingEntryKey,managementAuthority} from '../billing/ledger.ts'
import {engine,pageDecision,scopeFor,subscriptionTime} from '../entitlements/local.ts'
import {businessNotifications,makeReminder,planningReminders} from './business.ts'
import {event,ownerKey,type Access,type Event,type Recipient,type Reminder} from './contracts.ts'
import {policies,type EventKind,type Destination} from './policy.ts'

const billingTypes:Record<string,EventKind>={'subscription.activated':'billing-activated','renewal.completed':'billing-renewed',
 'payment.failed':'billing-failed','cancellation.confirmed':'billing-cancelled','billing.expired':'billing-ended',
 'reconciliation.required':'billing-reconciliation'}
const campaignTypes=new Set<EventKind>(['obligation-created','payment-requested','payment-collected','payment-failed',
 'creator-earnings-recognized','split-confirmed','settlement-updated','settlement-completed'])
const financeTypes=new Set<EventKind>(['refund-requested','refund-approved','refund-completed','refund-failed','refund-rejected'])
type Native={id:string;type:string;target:string;occurredAt:string;actor:string;revision?:number}
const same=(a:Recipient|null,b:Recipient)=>!!a&&ownerKey(a)===ownerKey(b)
const exactActor=(a:Actor)=>a.side==='creator'?identityDirectory.user(a.user)?.creatorId===a.participant:
 partyFor(a.participant).side===a.side&&identityDirectory.membership(a.user,a.participant)?.orgId===a.participant
function adapt(kind:EventKind,row:Native,recipient:Recipient,destination?:Destination){
 const at=Date.parse(row.occurredAt)
 return Number.isSafeInteger(at)&&at>=0?event(kind,row.id,row.target,recipient,at,{actor:row.actor,destination}):null
}

export type SourceBatch={access:Access;events:Event[];reminders:Reminder[];verificationOnly?:true}
export function applicantSources(expected:Actor):SourceBatch|null{
 const actor=currentActor('brand',expected.participant)
 if(expected.side!=='brand'||actor.user!==expected.user||partyFor(actor.participant).side!=='brand'||
  !identityDirectory.user(actor.user)?.active||!identityDirectory.membership(actor.user,actor.participant)?.active)return null
 const repo=localRepository(),request=repo.current(actor.user,actor.participant)
 const recipient:Party={side:'brand',id:actor.participant}
 const events=(request?repo.detail(request.id)?.events??[]:[]).flatMap(row=>{
  if(row.recipient!==actor.user||row.organization!==actor.participant||row.type==='brand.access.requested')return []
  const e=adapt('access-updated',row,recipient)
  return e?[e]:[]
 })
 const authorized=new Set(events.map(e=>e.id))
 return {access:{actor,recipient,user:actor.user,allows:e=>authorized.has(e.id)},events,reminders:[],verificationOnly:true}
}

export function localSources(expected:Actor,now:number):SourceBatch|null{
 const actor=currentActor(expected.side,expected.participant),organization=actor.side==='creator'?null:identityDirectory.organization(actor.participant)
 const authority=localAuthority(),relationships=readRelationships()
 if(!relationships||actor.user!==expected.user||actor.participant!==expected.participant||!authority.actor(actor.user,actor.side,actor.participant))return null
 const recipient:Party={side:actor.side,id:actor.participant},events:Event[]=[],reminders:Reminder[]=[]
 function add(kind:EventKind,row:Native,destination?:Destination){const e=adapt(kind,row,recipient,destination);if(e)events.push(e)}
 const ownRelationships=new Map(relationships.forParticipant(actor.side,actor.participant).map(row=>[JSON.stringify(row.kinds?[2,...row.kinds,row.creator,row.org]:[row.creator,row.org]),row]))
 for(const row of relationships.events){
  if(row.recipient!==recipient.id||row.recipientSide&&row.recipientSide!==recipient.side||!ownRelationships.has(row.target))continue
  if(row.type==='request')add('connection-request',row)
  if(row.type==='accept')add('connection-accepted',row)
 }
 for(const [key,pair] of ownRelationships){
  if(!permissions(authority,actor,pair).message)continue
  try{
   const thread=Conversation.decode(pair,localStorage.getItem(messagePrefix+key),exactActor)
   for(const row of thread.internalEvents())if(row.type==='message-persisted'&&row.recipient===actor.participant&&
    (!row.recipientSide||row.recipientSide===actor.side))add('message-received',row)
  }catch{ /* Source conversation is unavailable. */ }
 }
 const state=JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY)??'{}')
 const business=businessNotifications({campaigns:state.campaigns??[],applications:state.applications??[],records:state.professional?.deals??[]},
  actor,organization?.legacyWorkspace??null)
 events.push(...business.events);reminders.push(...business.reminders)
 const moderation=readModeration(),reports=new Set<string>()
 const applicant=actor.side==='brand'?applicantSources(actor):null
 if(applicant)events.push(...applicant.events)
 for(const row of moderation.events()){
  if(row.type==='report-submitted'&&row.actor===actor.user||row.recipient===actor.participant){
   try{
    moderation.reporterCase(actor,row.target)
    reports.add(row.target)
    add(row.type==='report-submitted'?'report-received':'report-updated',row)
   }catch{ /* Reporter-only case projection */ }
  }
 }
 const restrictions=new Set<string>()
 for(const row of [...moderation.notices(actor),...moderation.restrictionUpdates(actor)]){
  restrictions.add(row.id)
  const restriction=adapt('restriction-updated',{id:row.id,target:row.id,type:'restriction',occurredAt:new Date(row.at).toISOString(),actor:'moderation'},recipient)
  if(restriction)events.push(restriction)
 }
 try{
  for(const row of localReviewEvents(now))if(row.type==='review-published'&&row.recipient===actor.participant)add('review-published',row)
 }catch{ /* Unavailable private review ledger */ }
 const owner={workspace:actor.side,id:actor.participant},scope=scopeFor(owner.workspace,owner.id,now)
 const member=identityDirectory.membership(actor.user,actor.participant)
 const managesBilling=managementAuthority(scope.principal,member).billingManager
 try{
  if(managesBilling&&localStorage.getItem(billingKey(owner))){
   const book=loadSimulation(localStorage,owner).book
   // Use a local append-order reference. Native evidence IDs may contain provider identifiers.
   for(const [sequence,row] of Object.values(book.outbox).entries()){
    const kind=billingTypes[row.type]
    if(kind==='billing-failed'&&(!('reference' in row)||book.payments[billingEntryKey('simulator:'+row.reference)]?.purpose!=='charge'))continue
    if(kind==='billing-reconciliation'&&(!('result' in row)||row.target!==book.current||
     !['creation-uncertain','provider-disagreement','missing-webhook','unknown-outcome','duplicate-collection','reversal'].includes(row.result)))continue
    if(kind&&row.recipient===owner.id)add(kind,{...row,id:'billing:'+sequence})
   }
   if(book.access?.end&&book.access.end>subscriptionTime(book.access,now)){
    const due=makeReminder('coverage-due',book.access.id,recipient,book.access.end,book.access.end)
    if(due)reminders.push(due)
   }
  }
 }catch{ /* Missing or inconsistent fixture billing evidence */ }
 const ledger=CampaignLedger.restore(localStorage.getItem(campaignPaymentKey))
 const ownedCampaignFunds=new Set<string>()
 for(const row of ledger.outbox){
  if(row.type==='reconciliation-required'&&ledger.obligation(row.target)&&
   same(ledger.obligation(row.target)!.payer,recipient)&&ledger.view(recipient,row.target)?.issues){
   ownedCampaignFunds.add(row.target);add('payment-reconciliation',{...row,id:'campaign:'+row.revision})
   continue
  }
  if(!same(row.recipient,recipient)||!campaignTypes.has(row.type as EventKind)||!ledger.view(recipient,row.target))continue
  ownedCampaignFunds.add(row.target);add(row.type as EventKind,{...row,id:'campaign:'+row.revision})
 }
 if(actor.side!=='creator'){
  for(const row of ledger.rows(recipient,0,50).rows){
   if(!row.outstanding)continue
   const accepted=Date.parse(row.obligation.acceptedAt)
   const due=makeReminder('payment-due',row.obligation.id,recipient,accepted+48*3600000,accepted+14*86400000)
   if(due)reminders.push(due)
  }
 }
 const finances=FinancialJournal.restore(localStorage.getItem(financeKey)),refunds=new Set<string>()
 for(const row of finances.events){
  if(!financeTypes.has(row.type as EventKind))continue
  const refund=finances.refund(row.target)
  if(!refund||!same(row.recipient,recipient)&&!(recipient.side==='creator'&&refund.original.creator===recipient.id))continue
  refunds.add(row.target)
  add(row.type as EventKind,row,refund.original.source==='subscription'?'Subscription':actor.side==='creator'?'Earnings':'Campaign Payments')
 }
 if(actor.side==='creator'){
  const preferences=readActionPreferences(localStorage,actor.participant)
  if(preferences.deadlineReminders)
   reminders.push(...planningReminders(recipient,readActionState(localStorage,actor.participant).actions.filter(row=>
    preferences.enabledSources.includes(row.source)&&engine.decide(scope,row.source==='C08'?'C08-CR09-CR10':'FUN-007').allowed)))
 }
 const currentReminders=new Set(reminders.filter(row=>row.expires>now).map(row=>row.event.id))
 const currentEvents=new Map(events.map(row=>[row.id,row]))
 const allows=(e:Event)=>{
  if(!same(e.recipient,recipient))return false
  if(e.destination!=='Brand access'&&!pageDecision(scope,e.destination).allowed)return false
  const p=policies[e.kind]
  const current=currentEvents.get(e.id)
  if(p.resource!=='reminder'&&(!current||current.kind!==e.kind||current.destination!==e.destination||
   current.resource!==e.resource||current.at!==e.at||current.versionReference!==e.versionReference))return false
  switch(p.resource){
   case 'relationship':
   case 'conversation':{
    const pair=ownRelationships.get(e.resource)
    if(!pair||!decodePair(e.resource))return false
    const right=permissions(authority,actor,pair)
    return p.resource==='conversation'?right.message:e.kind==='connection-request'?right.accept:right.visible&&pair.state==='accepted'
   }
   case 'business':return business.resources.has(e.resource)
   case 'reminder':return currentReminders.has(e.id)
   case 'review':try{return !!reportableReview(actor,e.resource,now)}catch{return false}
   case 'account':return e.kind==='access-updated'?!!applicant?.access.allows(e):
    e.kind==='restriction-updated'?restrictions.has(e.resource):reports.has(e.resource)
   case 'money':return e.kind.startsWith('billing-')?managesBilling:(
    e.kind.startsWith('refund-')?refunds.has(e.resource):ownedCampaignFunds.has(e.resource))
  }
 }
 return {access:{actor,recipient,user:actor.user,allows},events,reminders}
}
export function adminSources():SourceBatch|null{
 const reviewer=currentDemoReviewer(),finance=currentFinancialReviewer()
 if(!reviewer&&!finance)return null
 const recipient:Recipient=reviewer?{side:'reviewer',id:reviewer}:{side:'finance',id:finance!.id}
 const events:Event[]=[]
 const add=(kind:EventKind,row:Native)=>{const e=adapt(kind,row,recipient);if(e)events.push(e)}
 if(reviewer){
  for(const request of localRepository().index().sorted){
   const detail=localRepository().detail(request.id)
   for(const row of detail?.events??[])if(row.type==='brand.access.requested')add('access-requested',row)
  }
  for(const row of readModeration().events())if(row.type==='report-submitted')add('moderation-case',{...row,actor:'moderation'})
 }else if(finance?.rights.includes('reconcile')){
  for(const row of FinancialJournal.restore(localStorage.getItem(financeKey)).events)
   if(['financial-reconciliation-required','settlement-discrepancy-detected','financial-reconciliation-resolved'].includes(row.type))add('finance-case',row)
 }
 const authorized=new Set(events.map(row=>row.id))
 return {access:{actor:null,recipient,user:recipient.id,allows:e=>authorized.has(e.id)},events,reminders:[]}
}
