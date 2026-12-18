'use server'

import { verifiedSubject } from '@/lib/foundation/auth.server'
import { identityTransaction } from '@/lib/foundation/profile.server'
import { withWorkspaceReader, workspacePool } from '@/lib/foundation/reader'
import { requiredId, optionalId, searchText } from '@/lib/foundation/social-input'
import { canonicalCampaign } from '@/lib/campaigns/canonical-input'
import type { Campaign } from '@/lib/ccb-data'
import type {Preferences} from '@/lib/planning/preferences'
import {projectBrandDashboard,type BrandDashboardProjection} from '@/lib/brand-dashboard'
import type {AvailabilitySettings} from '@/lib/professional-data'
import type {ScheduledCommitment,CollaborationLifecycle} from '@/lib/collaborations/contracts'
import {updateAvailabilitySettings} from '@/lib/collaborations/scheduling'
import type { ApplicationStatus } from '@/lib/ccb-data'
import { opportunityView,type OpportunityRow } from '@/lib/campaigns/opportunity-view'
import { normalizeOfferTerms } from '@/lib/collaborations/negotiation'
import type { NegotiationRow } from '@/lib/collaborations/negotiation-view'
import { projectExecutionUnits,type ExecutionHeader } from '@/lib/collaborations/execution-view'
import { executionReference,type ExecutionAction } from '@/lib/collaborations/execution'
import type { CollaborationDeliverable } from '@/lib/collaborations/contracts'
import { validFeedback } from '@/lib/reputation/model'
import { eligibleCategories,normalizeTarget,validExplanation,type Target,type Category,type Action,type Status } from '@/lib/moderation/model'

async function command<T>(run:(subject:string)=>Promise<T>) {
  const actor=await verifiedSubject()
  if(!actor) return {ok:false as const,message:'Sign in to access this workspace.'}
  try { return {ok:true as const,value:await run(actor.subject)} }
  catch(e) {
    const code=(e as {code?:string}).code
    return {ok:false as const,message:code==='42501'?'Your workspace does not have access to this action.':
      code==='P0001'?'The campaign changed or this transition is unavailable. Refresh and review its current state.':
      'The request could not be completed. Check your entries and try again.'}
  }
}
import {commercialInstagramDisclosure} from '@/lib/release-scope'
export async function commercialOverview(workspace:string){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
    type Summary=Record<keyof BrandDashboardProjection['summary'],number>&{
      pendingInvitations:number;offersAwaitingResponse:number;agreementsAwaitingConfirmation:number;confirmedCollaborations:number
      expiries:number;committed:string;budget:string|null;campaigns:BrandDashboardProjection['campaigns']}
    const {rows}=await db.query<{stats:Summary}>('select ccb_private.p05_overview($1) stats',[requiredId(workspace)])
    const stats=rows[0].stats
    const view=projectBrandDashboard({brandId:workspace,asOfDate:new Date().toISOString().slice(0,10)})
    if(!view)throw Error()
    for(const key of Object.keys(view.summary) as (keyof typeof view.summary)[]){
      if(Number.isSafeInteger(stats[key]))view.summary[key]={value:stats[key],availability:'available'}
    }
    view.campaigns=stats.campaigns
    view.sources={campaigns:'available',applications:'available',shortlists:'available',collaborations:'available',activity:'unavailable'}
    if(Number.isSafeInteger(Number(stats.budget)))view.specifiedCampaignBudgets={availability:'available',totals:stats.budget?[{currency:'INR',minorUnits:Number(stats.budget)}]:[]}
    const access=await accessFor(db,workspace)
    if(!permits(access,'Overview'))throw Error()
    const directory=permits(access,'Discover Creators')
      ?(await db.query<DirectoryEntry>('select id,followers,observed from ccb_private.p11_features($1,null)',[workspace])).rows:null
    const coverage=directory?{profiles:directory.length,measured:commercialInstagramDisclosure?directory.filter(row=>released(row,new Date().toISOString().slice(0,10))).length:0}:null
    return {view,coverage,negotiations:{pendingInvitations:stats.pendingInvitations,offersAwaitingResponse:stats.offersAwaitingResponse,
      agreementsAwaitingConfirmation:stats.agreementsAwaitingConfirmation,confirmedCollaborations:stats.confirmedCollaborations,
      upcomingDeadlines:stats.expiries,committed:stats.committed}}
  }))
}
export async function campaignHistory(workspace:string,id:string,before:string|null){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
    await requireFeature(db,workspace,'Campaigns')
    const {rows}=await db.query<{revision:string;requirements:string;title:string;status:string|null}>(
      'select * from ccb_private.p05_history($1,$2,$3)',[requiredId(workspace),requiredId(id),before])
    return {rows:rows.slice(0,20),more:rows.length>20}
  }))
}
export async function campaignPage(workspace:string,query:string,cursor:{at:string;id:string}|null){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
    await requireFeature(db,workspace,'Campaigns')
    if(cursor && (typeof cursor.at!=='string'||cursor.at.length>50||!Number.isFinite(Date.parse(cursor.at))))throw Error()
    const {rows}=await db.query<{record:Campaign}>('select * from ccb_private.p05_campaign_page($1,$2,$3,$4)',
      [requiredId(workspace),searchText(query),cursor?.at??null,optionalId(cursor?.id)])
    return {rows:rows.slice(0,20).map(row=>row.record),more:rows.length>20}
  }))
}
export async function saveCampaign(workspace:string,campaign:Campaign,mode:'draft'|'publish',operation:string){
  return command(subject=>{
    if(!['draft','publish'].includes(mode))throw Error()
    const expected=campaign.revision??0
    if(!Number.isSafeInteger(expected)||expected<0)throw Error()
    const fields=canonicalCampaign(campaign,mode==='publish'||campaign.status==='Open'?'publish':'draft',new Date().toISOString())
    return identityTransaction(subject,async db=>{
    await requireFeature(db,workspace,'Campaigns')
      await db.query('select ccb_private.p05_write_campaign($1,$2,$3,$4,$5,$6)',
        [requiredId(workspace),requiredId(campaign.id),expected,requiredId(operation),mode==='draft'?'save':'publish',fields])
    })
  })
}
export async function transitionCampaign(workspace:string,id:string,expected:number,next:string,operation:string){
  return command(subject=>identityTransaction(subject,async db=>{
    await requireFeature(db,workspace,'Campaigns')
    if(!['Active','Cancelled','Archived','Completed'].includes(next)||!Number.isSafeInteger(expected)||expected<1)throw Error()
    await db.query('select ccb_private.p05_write_campaign($1,$2,$3,$4,$5,$6)',
      [requiredId(workspace),requiredId(id),expected,requiredId(operation),next.toLowerCase(),{}])
  }))
}

import {opportunityEvidence} from '@/lib/instagram/opportunities'
import type {WorkspaceData} from '@/lib/instagram/prepare'
async function currentEvidence(db:import('pg').PoolClient,workspace:string,listings:OpportunityRow[],now:string){
  const access=await accessFor(db,workspace)
  if(access?.kind!=='creator'||!permits(access,'Opportunities'))throw Error()
  const criteria=listings.map(row=>row.listing.opportunityCriteria)
  if(!criteria.some(c=>c?.audience||c?.performance))return
  const {rows}=await db.query<{data:WorkspaceData}>('select ccb_private.p10_read($1) data',[workspace])
  return opportunityEvidence(workspace,rows[0].data,criteria,now,{growth:permits(access,'Growth Analytics'),
   engagement:permits(access,'Engagement Analytics'),audience:permits(access,'Audience Intelligence')})
}
export async function opportunityPage(workspace:string,query:string,saved:boolean,cursor:{at:string;id:string}|null){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
    await requireFeature(db,workspace,'Opportunities')
    if(typeof saved!=='boolean'||cursor && (typeof cursor.at!=='string'||cursor.at.length>50||!Number.isFinite(Date.parse(cursor.at))))throw Error()
    const id=requiredId(workspace)
    const {rows}=await db.query<OpportunityRow>('select * from ccb_private.p05_opportunities($1,null,$2,$3,$4,$5)',
      [id,searchText(query),saved,cursor?.at??null,optionalId(cursor?.id)])
    const now=new Date().toISOString()
    const snapshot=await currentEvidence(db,id,rows,now)
    return {category:rows[0]?.profile_category??null,rows:rows.slice(0,20).map(row=>opportunityView(id,row,now,snapshot)),more:rows.length>20}
  }))
}
export async function actOnOpportunity(workspace:string,campaign:string,revision:number,action:'apply'|'save'|'unsave',fee:number|null,acknowledged:boolean,operation:string){
  return command(subject=>identityTransaction(subject,async db=>{
    await requireFeature(db,workspace,'Opportunities')
    const id=requiredId(workspace),target=requiredId(campaign)
    if(!['apply','save','unsave'].includes(action)||typeof acknowledged!=='boolean'||!Number.isSafeInteger(revision)||revision<1)throw Error()
    const {rows}=await db.query<OpportunityRow>("select * from ccb_private.p05_opportunities($1,$2,'',false,null,null)",[id,target])
    const row=rows[0]
    if(!row||row.listing.revision!==revision)throw Error()
    if(action==='apply'){
      const now=new Date().toISOString()
      const snapshot=await withWorkspaceReader(workspacePool(),subject,reader=>currentEvidence(reader,id,[row],now))
      const {match}=opportunityView(id,row,now,snapshot)
      if(match.eligibility==='ineligible'||!match.applicationOpen||match.eligibility==='unconfirmed'&&!acknowledged||
        fee===null||!Number.isSafeInteger(fee)||fee<1||fee>100000000)throw Error()
    }
    await db.query('select ccb_private.p05_opportunity_command($1,$2,$3,$4,$5,$6,$7)',
      [id,target,action,revision,row.profile_revision,action==='apply'?fee!*100:null,requiredId(operation)])
  }))
}

type Applicant={id:string;campaign_id:string;campaign_revision:string;campaign_title:string;creator_name:string;organization_name:string;
  state:ApplicationStatus;fee:string|null;revision:string;submitted_revision:string;requirements_revision:string;updated_time:string;history:{at:string;stage:ApplicationStatus}[]}
export async function applicationPage(workspace:string,query:string,cursor:{at:string;id:string}|null){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
    const member=await accessFor(db,workspace)
    if(!permits(member,member.kind==='creator'?'My Applications':'Applications'))throw Error()
    if(cursor && (typeof cursor.at!=='string'||cursor.at.length>50||!Number.isFinite(Date.parse(cursor.at))))throw Error()
    const {rows}=await db.query<Applicant>('select * from ccb_private.p05_applications($1,null,$2,$3,$4)',
      [requiredId(workspace),searchText(query),cursor?.at??null,optionalId(cursor?.id)])
    return {rows:rows.slice(0,20),more:rows.length>20}
  }))
}
export async function decideApplications(workspace:string,campaign:string,campaignRev:string,next:string,
  targets:{id:string;revision:string}[],confirmed:boolean,operation:string){
  return command(subject=>identityTransaction(subject,async db=>{
    await requireFeature(db,workspace,'Applications')
    if(!['Shortlisted','Accepted','Rejected','Withdrawn'].includes(next)||!Array.isArray(targets)||targets.length<1||targets.length>20||
      typeof confirmed!=='boolean'||!/^\d{1,18}$/.test(campaignRev))throw Error()
    const batch=targets.map(row=>{
      if(!/^\d{1,18}$/.test(row.revision))throw Error()
      return {id:requiredId(row.id),revision:row.revision}
    }).sort((a,b)=>a.id.localeCompare(b.id))
    await db.query('select ccb_private.p05_decide($1,$2,$3,$4,$5,$6,$7)',
      [requiredId(workspace),requiredId(campaign),campaignRev,next,JSON.stringify(batch),confirmed,requiredId(operation)])
  }))
}

export async function agreementPage(workspace:string,after:string|null){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
    const {rows}=await db.query<NegotiationRow>('select * from ccb_private.p06_agreements($1,$2)',[requiredId(workspace),optionalId(after)])
    const current=rows.slice(0,20)
    const grants=new Map<string,number>()
    if(current.length){
      const access=await accessFor(db,workspace)
      if(commercialInstagramDisclosure&&access?.kind==='brand'&&permits(access,'Discover Creators')&&permits(access,'Collaborations')){
        const ids=[...new Set(current.map(row=>row.application.creatorId))]
        const result=await db.query<DirectoryEntry>('select id,followers,observed from ccb_private.p11_features($1,$2)',[workspace,ids])
        const day=new Date().toISOString().slice(0,10)
        for(const row of result.rows){
          const allowed=released(row,day)
          if(allowed)grants.set(row.id,allowed.value)
        }
      }
    }
    return {rows:current.map(row=>({...row,sharedFollowers:grants.get(row.application.creatorId)??null})),more:rows.length>20}
  }))
}
export async function negotiate(workspace:string,app:string,action:'propose'|'accept'|'decline'|'withdraw',revision:number,offer:string|null,
  operation:string,terms:unknown,available:boolean,confirmed:boolean){
  return command(subject=>{
    if(!['propose','accept','decline','withdraw'].includes(action)||!Number.isSafeInteger(revision)||revision<0||typeof available!=='boolean'||typeof confirmed!=='boolean')throw Error()
    const normalized=action==='propose'?normalizeOfferTerms(terms):null
    if(normalized&&(!normalized.ok||normalized.value.currency!=='INR'))throw Error()
    return identityTransaction(subject,async db=>{
      await db.query('select ccb_private.p06_negotiation($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [requiredId(workspace),requiredId(app),action,revision,optionalId(offer),requiredId(operation),normalized?.ok?normalized.value:null,available,confirmed])
    })
  })
}

import {campaignViews,type ReleasedView} from '@/lib/instagram/performance'
export async function executionPage(workspace:string,after:string|null){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
    const {rows}=await db.query<{header:ExecutionHeader & {commercialKind:'brand'|'agent'};units:CollaborationDeliverable[];feedback:{id:string;rating:number;feedback:string;own:boolean;published:boolean}[]}>(
      'select * from ccb_private.p08_feedback_page($1,$2)',[requiredId(workspace),optionalId(after)])
    const now=new Date().toISOString()
    const current=rows.slice(0,10)
    const metrics=commercialInstagramDisclosure&&current.length&&permits(await accessFor(db,workspace),'Campaign Analytics')
      ?(await db.query<ReleasedView>('select * from ccb_private.p11_campaign_views($1,$2)',[workspace,current.map(r=>r.header.id)])).rows:[]
    return {rows:current.map(r=>({...projectExecutionUnits(r.header,r.units,now),commercialKind:r.header.commercialKind,performance:campaignViews(r.header,r.units,metrics),feedback:r.feedback})),more:rows.length>10}
  }))
}
export async function cancelWork(workspace:string,coll:string,rev:number,operation:string){
  return command(subject=>identityTransaction(subject,async db=>{
    if(!Number.isSafeInteger(rev)||rev<1)throw Error()
    await db.query('select ccb_private.p07_cancel($1,$2,$3,$4)',[requiredId(workspace),requiredId(coll),rev,requiredId(operation)])
  }))
}
export async function executeWork(workspace:string,coll:string,rev:number,operation:string,action:ExecutionAction){
  return command(subject=>identityTransaction(subject,async db=>{
    if(!Number.isSafeInteger(rev)||rev<1||!['start','finish','submit','review','publication','fulfill'].includes(action.kind))throw Error()
    if(action.kind==='review'&&!['approved','changes-requested'].includes(action.decision))throw Error()
    const url='reference' in action?executionReference(action.reference):null
    if('reference' in action&&!url)throw Error()
    await db.query('select ccb_private.p07_execute($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[
      requiredId(workspace),requiredId(coll),rev,requiredId(operation),action.kind==='review'?action.decision:action.kind,
      'unitId' in action?requiredId(action.unitId):null,'submissionId' in action?requiredId(action.submissionId):null,url,
      action.kind==='submit'?action.description:action.kind==='review'?action.feedback:null,action.kind==='submit'?action.format:null])
  }))
}
export async function collaborationFeedback(workspace:string,coll:string){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>(await db.query<{id:string;rating:number;feedback:string;own:boolean;published:boolean}>(
    'select * from ccb_private.p08_feedback($1,$2)',[requiredId(workspace),requiredId(coll)])).rows))
}
export async function reviewWork(workspace:string,coll:string,input:{rating:number;text:string},operation:string){
  return command(subject=>identityTransaction(subject,async db=>{
    if(!validFeedback(input))throw Error()
    await db.query('select ccb_private.p08_review($1,$2,$3,$4,$5)',[requiredId(workspace),requiredId(coll),input.rating,input.text,requiredId(operation)])
  }))
}

import {released,type DirectoryEntry} from '@/lib/instagram/disclosure'
import type {SafeMetric} from '@/lib/portfolio-disclosure'
import {permits,accessFor,requireFeature} from '@/lib/instagram/access'
import type {NetworkPerson} from '@/lib/foundation/social-model'
import type {PoolClient} from 'pg'
import {rankDirectory,planningDirectory,checkList,matchesQuery,resultPage,directorySize} from '@/lib/foundation/ranked-directory'
import {planningSpec,prepareDirectory,prepareOffers} from '@/lib/planning/prepare'
import {analyze} from '@/lib/planning/analysis'
import {restorePreferences} from '@/lib/planning/preferences'
type Discovery={rows:NetworkPerson[];categories:string[];locations:string[];total:number}
async function browse(db:PoolClient,id:string,term:string,offset:number,category='',location='',connected=false,order='name'){
 if(!Number.isSafeInteger(offset)||offset<0||offset%directorySize||typeof connected!=='boolean'||![category,location].every(s=>typeof s==='string'&&s.length<=500)||!['name','reverse','connected'].includes(order))throw Error()
 return (await db.query<{page:Discovery}>('select ccb_private.f01_discovery($1,$2,$3,$4,$5,$6,$7) page',[id,searchText(term),category,location,connected,order,offset])).rows[0].page
}
export async function discoverCreators(workspace:string,query:string,offset:number,category:string,location:string,connected:boolean,order:string){
 return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
  const id=requiredId(workspace),access=await accessFor(db,id)
  if(!access||!['brand','agent'].includes(access.kind)||!permits(access,'Discover Creators'))throw Error()
  const batch=await browse(db,id,query,offset,category,location,connected,order)
  const balances=new Map<string,number>()
  if(commercialInstagramDisclosure&&access.kind==='brand'&&batch.rows.length){
   const rows=await db.query<DirectoryEntry>('select id,followers,observed from ccb_private.p11_features($1,$2)',[id,batch.rows.map(r=>r.participant_id)])
   const day=new Date().toISOString().slice(0,10)
   for(const row of rows.rows){
    const metric=released(row,day)
    if(metric)balances.set(row.id,metric.value)
   }
  }
  return {...batch,more:batch.total>offset+directorySize,followers:Array.from(balances)}
 }))
}
async function population(db:PoolClient,workspace:string,campaign:string){
 const access=await requireFeature(db,requiredId(workspace),'Campaign Planner')
 const result=(await db.query<{result:PlanningInputs}>('select ccb_private.f01_plan_population($1,$2) result',[workspace,requiredId(campaign)])).rows[0].result
 result.campaign.ownerBrandId=workspace
 if(commercialInstagramDisclosure&&access.kind==='brand'){
  const day=new Date().toISOString().slice(0,10)
  for(let i=0;i<result.people.length;i+=500){
   const batch=result.people.slice(i,i+500)
   const features=await db.query<DirectoryEntry>('select id,followers,observed from ccb_private.p11_features($1,$2)',[workspace,batch.map(r=>r.id)])
   const index=new Map(features.rows.map(r=>[r.id,r]))
   for(const person of batch){
    const row=index.get(person.id)
    if(row)person.metric=released(row,day)
   }
  }
 }
 return result
}
export async function commercialFeatures(workspace:string,page:string,requested:string[]=[],term='',offset=0,campaign=''){
 return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
  const id=requiredId(workspace),access=await accessFor(db,id)
  if(!access||!['Recommended Creators','Creator matching','Creator Comparison','Creator Evaluation','Discover Creators'].includes(page)||!permits(access,page))throw Error()
  const pinned=[...new Set(checkList(requested,5).map(requiredId))]
  const ranked=campaign?rankDirectory(await population(db,id,campaign),id,new Date().toISOString().slice(0,10),searchText(term),offset,pinned):null
  const unranked=ranked?null:await browse(db,id,term,offset)
  const visible=ranked?ranked.page.map(m=>m.id):unranked!.rows.map(r=>r.participant_id)
  const ids=[...new Set([...visible,...(ranked?.extra??pinned)])]
  const rows=ids.length?(await db.query<DirectoryEntry>('select * from ccb_private.p11_features($1,$2)',[id,ids])).rows:[]
  if(!commercialInstagramDisclosure)for(const row of rows){row.followers=null;row.observed=null}
  if(access.kind!=='brand')for(const row of rows){row.followers=null;row.observed=null}
  if(page!=='Creator Evaluation')for(const row of rows)delete row.outcomes
  const index=new Map(rows.map(row=>[row.id,row]))
  const total=ranked?.total??unranked!.total
  return {rows:ids.flatMap(key=>index.get(key)??[]),visible,total,more:offset+directorySize<total,
    matches:ranked?[...ranked.page,...ranked.extraMatches]:null,limitations:ranked?.limitations??[]}
 }))
}
export async function applicantRanking(workspace:string,campaign:string,offset:number){
 return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
  await requireFeature(db,requiredId(workspace),'Applications')
  const data=await population(db,workspace,campaign)
  return rankDirectory(data,workspace,new Date().toISOString().slice(0,10),'',offset,[],true)
 }))
}
type PlanningInputs={campaign:Campaign;people:{id:string;name:string;category:string|null;location:string|null;fee:number|null;listed:boolean;metric?:SafeMetric|null}[];
  settings:Preferences|null;applications:number;ongoing:number}
type CalendarItem={id:string;title:string;organization:string|null;revision:number;source:'external'|'platform';lifecycle:CollaborationLifecycle;
  plans:{id:string;unit:string;title:string;startAt:string;endAt:string;minutes:number|null;certainty:'confirmed'|'tentative'}[]
  commitments:ScheduledCommitment[];deliverables:Pick<CollaborationDeliverable,'id'|'collaborationId'|'dependencies'|'title'|'state'|'dueDate'|'estimatedEffortMinutes'>[]}
export async function creatorCalendar(workspace:string){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
    const {rows}=await db.query<{result:{revision:number;settings:AvailabilitySettings|null;items:CalendarItem[]}}>(
      'select ccb_private.p07_calendar($1) result',[requiredId(workspace)])
    return rows[0].result
  }))
}
export async function saveAvailability(workspace:string,revision:number,settings:AvailabilitySettings,operation:string){
  return command(subject=>identityTransaction(subject,async db=>{
    await requireFeature(db,workspace,'Capacity')
    const check=updateAvailabilitySettings({current:settings,next:settings,actor:{id:workspace,role:'creator'},ownerCreatorId:workspace})
    if(!check.ok||!Number.isSafeInteger(revision)||!Array.isArray(settings.preferredFormats)||!Array.isArray(settings.availableDays)
      ||!settings.status||!settings.timezone||!settings.preferredDuration||!settings.maxConcurrent)throw Error()
    await db.query('select ccb_private.p07_availability($1,$2,$3,$4)',[requiredId(workspace),revision,check.value,requiredId(operation)])
  }))
}
export async function scheduleWork(workspace:string,collaboration:string,revision:number,action:'external'|'start'|'finish'|'cancel'|'schedule'|'unschedule'|'plan'|'discard-plan'|'add-unit'|'remove-unit',
  value:Record<string,string|number|null>,operation:string){
  return command(subject=>identityTransaction(subject,async db=>{
    if(!Number.isSafeInteger(revision)||!['external','start','finish','cancel','schedule','unschedule','plan','discard-plan','add-unit','remove-unit'].includes(action))throw Error()
    if(action==='external'||action==='plan')await requireFeature(db,workspace,'Capacity')
    if(action==='remove-unit')requiredId(value.unit)
    if(action==='discard-plan')requiredId(value.plan)
    if(action==='schedule'||action==='plan'){
      requiredId(value.unit)
      for(const time of [value.startAt,value.endAt])if(typeof time!=='string'||new Date(time).toISOString()!==time)throw Error()
    }
    await db.query('select ccb_private.p07_schedule($1,$2,$3,$4,$5,$6)',[requiredId(workspace),requiredId(collaboration),revision,action,value,requiredId(operation)])
  }))
}
export async function planInputs(workspace:string,campaign:string,query='',offset=0){
 return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
  const data=await population(db,workspace,campaign)
  const term=searchText(query)
  const page=resultPage(data.people.filter(row=>matchesQuery(row,term)),offset,[])
  return {...data,people:page.page,total:data.people.length,matched:page.total,more:page.more}
 }))
}

export async function generateAllocation(workspace:string,settings:Preferences){
 return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
  const data=await population(db,workspace,settings.id)
  const c=data.campaign,day=new Date().toISOString().slice(0,10)
  const {directory,listed}=planningDirectory(data,workspace,c.id)
  for(const list of [settings.explicit,settings.locked,settings.excluded])checkList(list,500).forEach(requiredId)
  const choices=restorePreferences(JSON.stringify(settings),workspace,c.id,c.revision??1,c.requirementsRevision??1,new Set(directory.keys()))
  if(!choices||choices.explicit.length!==settings.explicit.length||choices.excluded.length!==settings.excluded.length)throw Error()
  const spec=planningSpec(c,c.brand,day,choices.scope,workspace)
  if(typeof spec==='string')throw Error()
  const scope=choices.scope==='all'?null:new Set(choices.scope==='shortlist'?listed:choices.explicit)
  const dataSet=prepareOffers(c,spec,directory,prepareDirectory(directory,null,day),scope,day,workspace)
  if('invalid' in dataSet&&dataSet.invalid)throw Error()
  const analysis=analyze({...spec,locked:choices.locked,excluded:choices.excluded},dataSet.offers,choices.objective)
  const returned=new Set([...(analysis.result.plan?.ids??[]),...analysis.alternatives.flatMap(a=>a.ids),...analysis.sensitivity.flatMap(v=>v.result.plan?.ids??[])])
  return {analysis,count:dataSet.count,messages:dataSet.messages,offers:dataSet.offers.filter(o=>returned.has(o.creator)),names:data.people.filter(p=>returned.has(p.id)).map(p=>[p.id,p.name] as const)}
 }))
}
export async function savePlan(workspace:string,settings:Preferences,operation:string){
  return command(subject=>identityTransaction(subject,async db=>{
    await requireFeature(db,workspace,'Campaign Planner')
    await db.query('select ccb_private.p05_save_plan($1,$2,$3,$4)',[requiredId(workspace),requiredId(settings.id),settings,requiredId(operation)])
  }))
}

export async function shortlistPage(workspace:string,list:string|null,after:string|null){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
    await requireFeature(db,workspace,'Saved Creators')
    const actor=requiredId(workspace)
    const lists=await db.query<{id:string;name:string;campaign_id:string|null;revision:string}>('select * from ccb_private.p05_lists($1)',[actor])
    const members=await db.query<{id:string;name:string;category:string|null}>('select * from ccb_private.p05_saved_creators($1,$2,$3)',[actor,optionalId(list),optionalId(after)])
    return {lists:lists.rows,members:members.rows.slice(0,20),more:members.rowCount===21}
  }))
}

export async function changeShortlist(workspace:string,input:{list:string|null;revision:string;action:'create'|'rename'|'delete'|'add'|'remove';
  name?:string;campaign?:string|null;members?:string[];operation:string}){
  return command(subject=>identityTransaction(subject,async db=>{
    await requireFeature(db,workspace,'Saved Creators')
    if(!/^\d{1,18}$/.test(input.revision)||(input.members?.length??0)>500)throw Error()
    await db.query('select ccb_private.p05_list_command($1,$2,$3,$4,$5,$6,$7,$8)',[requiredId(workspace),optionalId(input.list),
      input.revision,input.action,input.name??null,optionalId(input.campaign),(input.members??[]).map(requiredId),requiredId(input.operation)])
  }))
}

export async function changeInvitation(workspace:string,campaign:string,target:string,revision:number,applicationRevision:number,
  action:'invite'|'accept'|'decline'|'withdraw',operation:string){
  return command(subject=>identityTransaction(subject,async db=>{
    if(action==='invite')await requireFeature(db,workspace,'Applications')
    if(!['invite','accept','decline','withdraw'].includes(action)||![revision,applicationRevision].every(Number.isSafeInteger))throw Error()
    await db.query('select ccb_private.p05_invitation($1,$2,$3,$4,$5,$6,$7)',[
      requiredId(workspace),requiredId(campaign),requiredId(target),revision,applicationRevision,action,requiredId(operation)])
  }))
}

export async function reportIncident(workspace:string,input:{target:Target;category:Category;explanation:string;operation:string}){
  return command(subject=>identityTransaction(subject,async db=>{
    const target=normalizeTarget(input.target)
    if(!target||!eligibleCategories(target.kind).includes(input.category)||!validExplanation(input.explanation))throw Error()
    const ref=target.kind==='profile'?target.party.id:target.kind==='collaboration'?target.collaboration:target.kind==='review'?target.review:target.conversation
    const messages=target.kind==='conversation'?target.messages:target.kind==='message'?[target.message]:[]
    const {rows}=await db.query<{id:string}>('select ccb_private.p08_report($1,$2,$3,$4,$5,$6,$7) id',
      [requiredId(workspace),target.kind,requiredId(ref),messages.map(requiredId),input.category,input.explanation,requiredId(input.operation)])
    return rows[0]
  }))
}
export async function casesPage(workspace:string|null,cursor:string|null){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
    const {rows}=await db.query<{id:string;reference:string;target:string;category:Category;status:Status;revision:string;notice:string|null;request:string|null;explanation:string|null}>(
      'select * from ccb_private.p08_cases($1,$2)',[optionalId(workspace),optionalId(cursor)])
    const notices=workspace&&!cursor?(await db.query<{action:string;notice:string;at_time:Date;reversed:boolean}>(
      'select * from ccb_private.p08_notices($1)',[requiredId(workspace)])).rows:[]
    return {rows:rows.slice(0,20),more:rows.length>20,notices}
  }))
}
export async function inspectEvidence(id:string,operation:string){
  type Detail={evidence:{kind:string;facts:string;excerpt:string|null;explanation:string}[];
    decisions:{revision:number;action:string;reason:string;at:string}[];accesses:{at:string;result:string}[];restrictions:{scope:string;id:string}[]}
  return command(subject=>identityTransaction(subject,async db=>(await db.query<{detail:Detail}>(
    'select ccb_private.p08_case_detail($1,$2) detail',[requiredId(id),requiredId(operation)])).rows[0].detail))
}
export async function decideCase(workspace:string|null,id:string,revision:string,action:Action,reason:string,notice:string,restriction:string|null,operation:string){
  return command(subject=>identityTransaction(subject,async db=>{
    if(action!=='start'&&!validExplanation(reason)||notice&&!validExplanation(notice)||!/^\d{1,18}$/.test(revision))throw Error()
    await db.query('select ccb_private.p08_case_action($1,$2,$3,$4,$5,$6,$7,$8)',[optionalId(workspace),requiredId(id),revision,requiredId(operation),action,reason,notice,optionalId(restriction)])
  }))
}

