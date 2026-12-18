import type {Application,Campaign} from '../ccb-data.ts'
import type {CollaborationRecord} from '../professional-data.ts'
import {validCampaignOwner,demoBrandId} from '../campaigns/identity.ts'
import {partyFor} from '../connections/local.ts'
import {indexExecution,executionContext} from '../collaborations/execution-view.ts'
import {fulfilled,resolveExecutionAgreement,resolveExecutionUnits} from '../collaborations/execution.ts'
import {localDateTimeToInstant} from '../collaborations/scheduling.ts'
import type {Actor,Party} from '../connections/participants.ts'
import type {ActionRecord} from '../action-center/contracts.ts'
import {event,ownerKey,type Event,type Reminder,type ReminderKind,type Recipient} from './contracts.ts'
import type {EventKind} from './policy.ts'

const hour=3600000
const lead:Record<ReminderKind,number>={'deliverable-due':24*hour,'negotiation-due':12*hour,
 'payment-due':48*hour,'coverage-due':72*hour,'planning-due':24*hour}
export function makeReminder(kind:ReminderKind,source:string,owner:Recipient,when:number,expires=when+24*hour):Reminder|null{
 if(!Number.isSafeInteger(when)||!Number.isSafeInteger(expires)||expires<=when-lead[kind])return null
 const due=kind==='payment-due'?when:when-lead[kind]
 if(due<0||expires<=due)return null
 const key=JSON.stringify([kind,source,when,ownerKey(owner)])
 return {key,version:1,event:event(kind,key,source,owner,due),due,expires}
}
export type Commerce={campaigns:readonly Campaign[];applications:readonly Application[];records:readonly CollaborationRecord[]}
export function businessNotifications(input:Commerce,actor:Actor,organizationName:string|null){
 const {applications,records,campaigns}=input,owner={side:actor.side,id:actor.participant},index=indexExecution(campaigns,applications,records)
 const events:Event[]=[],reminders:Reminder[]=[],resources=new Set<string>()
 const belongs=(p:Party)=>ownerKey(p)===ownerKey(owner)
 const visible=(application:Application,campaign:Campaign|null|undefined)=>{
  if(!campaign||!validCampaignOwner(campaign.brand,campaign.ownerBrandId)||campaign.brand!==application.brand)return false
  return actor.side==='creator'?application.creatorId===actor.participant:demoBrandId(campaign.brand)===actor.participant
 }
 const push=(kind:EventKind,key:string,resource:string,at:string,sourceActor?:string,reference?:string)=>{
  const time=Date.parse(at)
  if(Number.isSafeInteger(time)&&time>0)events.push(event(kind,key,resource,owner,time,{actor:sourceActor,reference}))
 }
 for(const application of applications){
  const campaign=index.campaigns.get(application.campaignId)
  if(index.applications.get(application.id)!==application||!visible(application,campaign))continue
  resources.add(application.id)
  const invite=application.invitation
  if(actor.side==='creator'&&invite?.state==='pending'&&campaign&&['Open','Active'].includes(campaign.status))
   push('campaign-invitation',application.id+'/'+invite.invitedAt,application.id,invite.invitedAt)
  for(const entry of application.stageHistory??[]){
   const key=JSON.stringify([application.id,entry.status,entry.at,entry.campaignRevision??null])
   if(actor.side!=='creator'&&entry.status==='Under review')
    push('application-received',key,application.id,entry.at,application.creatorId)
   if(actor.side==='creator'&&['Accepted','Shortlisted','Rejected'].includes(entry.status))
    push(entry.status==='Accepted'?'creator-selected':'application-updated',key,application.id,entry.at)
  }
 }
 for(const record of records){
  const flow=record.workflow,negotiation=flow?.negotiation
  if(!flow||flow.sourceKind!=='internal'||!negotiation)continue
  const context=executionContext(index,record.id,{role:actor.side==='creator'?'creator':'brand',id:actor.side==='creator'?actor.participant:organizationName??''})
  if(!context||!visible(context.application,context.campaign)||flow.ownerCreatorId!==context.application.creatorId||flow.brandId!==context.campaign.brand)continue
  resources.add(record.id)
  const commercial=partyFor(demoBrandId(context.campaign.brand)!)
  const role=actor.side==='creator'?'creator':'brand'
  for(const transition of negotiation.events){
   if(transition.actor.role===role)continue
   if(transition.action==='offer-proposed')
    push('proposal-received',transition.id,record.id,transition.at,transition.actor.id,transition.offerId)
   if(transition.action==='offer-accepted'&&!negotiation.agreement)
    push('agreement-action',transition.id,record.id,transition.at,transition.actor.id,transition.offerId)
  }
  const proposal=negotiation.offers.at(-1)
  if(!negotiation.agreement&&proposal&&negotiation.state!=='declined'&&
   !negotiation.acceptances.some(a=>a.offerId===proposal.id&&a.actor.role===role)){
   const planned=makeReminder('negotiation-due',record.id,owner,Date.parse(proposal.terms.expiresAt),Date.parse(proposal.terms.expiresAt))
   if(planned)reminders.push(planned)
  }
  const agreement=resolveExecutionAgreement(context)
  if(!agreement)continue
  push('agreement-accepted',agreement.id,record.id,agreement.acceptedAt,undefined,agreement.id)
  const units=resolveExecutionUnits(record,agreement)
  if(!units)continue
  for(const unit of units){
   for(const entry of unit.submissionHistory){
    const kind=entry.source==='creator-submission'&&belongs(commercial)?'deliverable-submitted':
     entry.source==='manual-publication'&&belongs(commercial)?'publication-recorded':
      entry.source==='brand-review'&&role==='creator'&&entry.state==='approved'?'content-approved':
       entry.source==='brand-review'&&role==='creator'&&entry.state==='changes-requested'?'revision-requested':null
    if(kind)push(kind,entry.id,record.id,entry.submittedAt,undefined,entry.reviewedSubmissionId??entry.id)
   }
   if(!['completed','cancelled'].includes(flow.lifecycle)&&unit.dueDate&&!fulfilled(unit)&&role==='creator'){
    const at=localDateTimeToInstant(unit.dueDate,'23:59',agreement.terms.timezone)
    const planned=at&&makeReminder('deliverable-due',JSON.stringify([record.id,unit.id]),owner,Date.parse(at))
    if(planned)reminders.push(planned)
   }
  }
  for(const transition of flow.history){
   if(transition.action==='collaboration-transition'&&transition.to==='completed')
    push('collaboration-completed',transition.id,record.id,transition.at,transition.actor.id)
  }
  const latest=context.campaign.statusHistory?.at(-1)
  if(latest)push('campaign-updated',JSON.stringify([context.campaign.id,latest.at,latest.to]),record.id,latest.at)
 }
 return {events,reminders,resources}
}
export function planningReminders(owner:Party,actions:readonly ActionRecord[]){
 if(owner.side!=='creator')return []
 return actions.flatMap(row=>{
  if(row.ownerId!==owner.id||!['C08','C09'].includes(row.source)||row.resolvedAt||row.dismissedAt||!row.deadline)return []
  const time=row.deadline.length===10?localDateTimeToInstant(row.deadline,'23:59',row.timezone??'Asia/Kolkata'):row.deadline
  const reminder=time&&makeReminder('planning-due',row.id,owner,Date.parse(time))
  return reminder?[reminder]:[]
 })
}
