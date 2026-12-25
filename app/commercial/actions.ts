'use server'

import { verifiedSubject,workspaceBinding } from '@/lib/foundation/auth.server'
import { identityTransaction } from '@/lib/foundation/profile.server'
import { reason,transient,withWorkspaceReader, workspacePool } from '@/lib/foundation/reader'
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
import { projectReviews,reviewQuery,type ReviewRecord } from '@/lib/reputation/workspace'
import { agenciesVisible } from '@/lib/release-scope'
import { eligibleCategories,normalizeTarget,validExplanation,type Target,type Category,type Action,type Status } from '@/lib/moderation/model'

async function command<T>(run:(subject:string)=>Promise<T>) {
  const actor=await verifiedSubject()
  if(!actor) return {ok:false as const,message:'Sign in to access this workspace.'}
  try { return {ok:true as const,value:await run(actor.subject)} }
  catch(e) {
    const code=(e as {code?:string}).code
    return {ok:false as const,message:code==='42501'?'Your workspace does not have access to this action.':
      code==='REVIEW_EXISTS'?'A review has already been submitted for this collaboration.':
      code==='P0001'?'The campaign changed or this transition is unavailable. Refresh and review its current state.':
      'The request could not be completed. Check your entries and try again.'}
  }
}
import {sharingStatus,preferenceVersion} from '@/lib/portfolio-sharing-controls'
import {commercialInstagramDisclosure} from '@/lib/release-scope'
export async function commercialOverview(workspace:string){
  return command(async subject=>{
   const read=()=>withWorkspaceReader(workspacePool(),subject,async db=>{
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
    const directory=permits(access,'Discover Creators')?await browse(db,workspace,'',0).catch(()=>null):null
    const coverage=directory?{profiles:directory.total}:null
    return {view,coverage,negotiations:{pendingInvitations:stats.pendingInvitations,offersAwaitingResponse:stats.offersAwaitingResponse,
      agreementsAwaitingConfirmation:stats.agreementsAwaitingConfirmation,confirmedCollaborations:stats.confirmedCollaborations,
      upcomingDeadlines:stats.expiries,committed:stats.committed}}
   })
   try{return await read()}catch(error){
    const code=reason(error)
    if(!transient.includes(code))throw error
    console.warn('[CCB] Overview read interrupted code='+code+' retry=1')
    return read()
   }
  })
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
export async function workspaceReviews(workspace:string){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
    const id=requiredId(workspace)
    const access=await requireFeature(db,id,'Reviews')
    const rows=await db.query<ReviewRecord>(reviewQuery,[id])
    return projectReviews(rows.rows,id,access.kind==='creator'||!!access.source?.manage,agenciesVisible)
  }))
}
export async function reviewWork(workspace:string,coll:string,input:{rating:number;text:string},operation:string){
  return command(subject=>identityTransaction(subject,async db=>{
    if(!validFeedback(input))throw Error()
    try{
      await db.query('select ccb_private.p08_review($1,$2,$3,$4,$5)',[requiredId(workspace),requiredId(coll),input.rating,input.text,requiredId(operation)])
    }catch(e){
      if((e as {code?:string}).code==='23505')throw Object.assign(Error(),{code:'REVIEW_EXISTS'})
      throw e
    }
  }))
}

import {released,type DirectoryEntry} from '@/lib/instagram/disclosure'
import {type SafeMetric} from '@/lib/portfolio-disclosure'
import {permits,accessFor,requireFeature} from '@/lib/instagram/access'
import {creatorProfile,directoryReady,planningReady,type DirectorySource,type DirectoryPage} from '@/lib/foundation/creator-directory'
import {safePortfolioProjection,type PortfolioSource} from '@/lib/foundation/portfolio-model'
import type {PoolClient} from 'pg'
import {rankDirectory,planningDirectory,checkList,matchesQuery,resultPage,directorySize} from '@/lib/foundation/ranked-directory'
import {planningSpec,prepareDirectory,prepareOffers} from '@/lib/planning/prepare'
import {analyze} from '@/lib/planning/analysis'
import {restorePreferences} from '@/lib/planning/preferences'
import {attachCards,previewEnabled,readInternalProfile,viewerEnabled,reportedLeaders} from '@/lib/foundation/internal-directory.server'
import {projectedInsights} from '@/lib/foundation/internal-insights'
async function browse(db:PoolClient,id:string,term:string,offset:number,category='',location='',connected=false,order='name'){
 if(!Number.isSafeInteger(offset)||offset<0||offset%directorySize||typeof connected!=='boolean'||![category,location].every(s=>typeof s==='string'&&s.length<=500)||!['name','reverse','connected'].includes(order))throw Error()
 const page=(await db.query<{page:DirectoryPage}>('select ccb_private.f01_discovery($1,$2,$3,$4,$5,$6,$7) page',[id,searchText(term),category,location,connected,order,offset])).rows[0].page
 if(!directoryReady(page))throw Error('Invalid directory projection')
 return page
}

// Both profile paths use the same membership-bound projection. The database
// evaluates active status, blocks and relationships inside the definer function.
async function readProfile(db:PoolClient,viewer:string,owner:string,kind:string,internal=false,pilot=false,distributions=false){
 const record=internal?await readInternalProfile(db,viewer,owner,pilot,distributions):(await db.query<{profile:DirectorySource|null}>(
  'select ccb_private.f05_profile($1,$2) as profile',[viewer,owner])).rows[0]
 const {profile}=record
 if(!profile||profile.participant_id!==owner)return null
 const row=creatorProfile(profile,kind,new Date().toISOString().slice(0,10))
 if(!row)return null
 if(internal&&'projection' in record)Object.assign(row,record.projection)
 const publication=kind==='brand'?await profilePublication(db,viewer,owner,row):null
 return {row,publication}
}

async function directoryCommand<T>(workspace:string,binding:string|undefined,run:(subject:string)=>Promise<T>){
 try{
  const actor=await verifiedSubject(true)
  if(!actor||binding!==undefined&&workspaceBinding(actor.subject,workspace)!==binding)
   return {ok:false as const,temporary:false}
  for(let attempt=0;;attempt++){
   try{return {ok:true as const,value:await run(actor.subject)}}
   catch(error){
    const code=reason(error)
    if(!attempt&&transient.includes(code)){
     console.warn('[CCB] Directory read interrupted code='+code+' retry=1')
     continue
    }
    throw error
   }
  }
 }catch(error){
  const code=reason(error)
  const temporary=transient.includes(code)||['auth-unreachable','57014','53300'].includes(code)
  if(temporary)console.error('[CCB] Directory temporarily unavailable code='+code)
  return {ok:false as const,temporary}
 }
}
export async function discoverCreators(workspace:string,query:string,offset:number,category:string,location:string,connected:boolean,order:string,target?:string,binding?:string){
 return directoryCommand(workspace,binding,async subject=>{
  const id=requiredId(workspace)
  let projection=false
  const features={reported:false,distributions:false}
  const read=(tryInternal:boolean,includePilot=true)=>withWorkspaceReader(workspacePool(),subject,async db=>{
   const access=await requireFeature(db,id,'Discover Creators')
   if(!['brand','agent'].includes(access.kind))throw Error()
   // The selected workspace must be the subject's verified, eligible scope.
   if(access.source&&access.source.owner!==id)throw Error()
   projection=!!(tryInternal&&access.source)
   const internal=projection&&await viewerEnabled(db,access,includePilot?features:undefined)
   const pilot=includePilot&&features.reported
   projection=internal
   if(target!==undefined){
    const profile=await readProfile(db,id,requiredId(target),access.kind,internal,pilot,includePilot&&features.distributions&&access.kind==='brand')
    return {state:'profile' as const,row:profile?.row??null,publication:profile?.publication??null}
   }
   const batch=await browse(db,id,query,offset,category,location,connected,order)
   const day=new Date().toISOString().slice(0,10)
   const rows=batch.rows.flatMap(row=>creatorProfile(row,access.kind,day)??[])
   return {state:'ready' as const,rows:internal?await attachCards(db,id,rows,pilot):rows,total:batch.total,categories:batch.categories,
    locations:batch.locations,more:batch.total>offset+directorySize}
  })
  // withWorkspaceReader rolls back the aborted transaction first. Re-authorize even for the fallback.
  try{return await read(true)}
  catch(error){
   if(transient.includes(reason(error)))throw error
   if((features.reported||features.distributions)&&['42883','42P01','42501','3F000'].includes((error as {code?:string}).code??''))return read(true,false)
   if(!projection&&!['42883','42P01','42501','57014','3F000'].includes((error as {code?:string}).code??'')&&
    !(error instanceof Error&&/query read timeout/i.test(error.message)))throw error
   console.warn('[CCB] Directory projection unavailable code='+reason(error))
   return read(false)
  }
 })
}

async function profilePublication(db:PoolClient,id:string,owner:string,row:NonNullable<ReturnType<typeof creatorProfile>>){
 // The viewer may see its own published reviews of this creator only.
 // P08 also checks membership, release time and moderation for every result.
 // Never project a participant's private history into the generic owner preview.
 const publication=(await db.query<PortfolioSource & {reviews?:typeof row.reviews}>(`
  select p.*,r.reviews from (select jsonb_agg(jsonb_build_object(
    'rating',f.rating,'feedback',f.feedback,'completed',c.completed_at,'published',true)
    order by c.completed_at desc,c.id) reviews
   from ccb_private.collaborations c
   cross join lateral ccb_private.p08_feedback($1,c.id) f
   where $1<>$2 and c.commercial_owner_participant_id=$1 and c.creator_participant_id=$2
    and c.source_kind='platform' and c.lifecycle='completed' and c.scope_confirmed
    and c.completed_at is not null and f.own and f.published and f.rating between 1 and 5) r
  left join lateral ccb_private.p03_portfolio_projection($1,$2,$3) p on true`,[id,owner,id===owner?'not-connected':null])).rows[0]
 if(id!==owner&&publication?.reviews?.length)row.reviews=publication.reviews
 // A portfolio is optional. The profile's authorized metrics are rendered separately.
 return publication?.viewer_kind==='brand'&&publication.snapshot.owner===owner?safePortfolioProjection(publication):null
}

export async function previewCreator(workspace:string,surface:'card'|'profile'='card',_privateDraft?:unknown,binding?:string){
 return directoryCommand(workspace,binding,async subject=>{
  if(surface!=='card'&&surface!=='profile')throw Error()
  const id=requiredId(workspace)
  let projection=false
  const features={reported:false,distributions:false}
  const read=(project:boolean,includePilot=true)=>withWorkspaceReader(workspacePool(),subject,async db=>{
   const access=await requireFeature(db,id,'View as Brand')
   if(access.kind!=='creator'||access.source&&access.source.owner!==id)throw Error()
   const result=await readProfile(db,id,id,'brand')
   if(!result)return null
   const sharing=permits(access,'Sharing')
   const canPreview=project&&sharing&&access.source&&permits(access,'Overview')
   projection=!!canPreview
   const active=!!canPreview&&await previewEnabled(db,access,includePilot?features:undefined)
   let audienceNotice:{canExplore:boolean;validForMs:number;performanceStatus:string}|undefined
   if(active){
    const started=Date.now(),clock=performance.now()
    const pilot=includePilot&&features.reported&&permits(access,'Audience Intelligence')
    const shares=includePilot&&features.distributions&&surface==='profile'&&permits(access,'Audience Intelligence')
    const extra=pilot?',ccb_private.f70_preview($1,$2) as reported':''
    // Only the owner can request this preview. Confirm an omitted dimension
    // against the same database snapshot, never against a saved switch alone.
    const answer=await db.query(`with projected as materialized (
     select ccb_private.${shares?'f71_preview':'f69_preview'}($1,$2) as insights
    )
    select insights,statement_timestamp() as as_of,
     case when insights is null or not (insights ? 'groups' or insights->'data' ? 'audience')
       then ccb_private.f69_preferences($1) end as settings${extra}
    from projected`,[id,surface])
    const {insights:raw,as_of,settings}=answer.rows[0]??{}
    const {insights,validUntil,validForMs}=projectedInsights(raw,surface,as_of,started,shares)
    if(insights){
     if(!permits(access,'Engagement Analytics'))insights.performance=[]
     if(!permits(access,'Content Analytics'))delete insights.content
     if(!permits(access,'Audience Intelligence'))insights.audience=[]
     if(insights.performance.length||insights.audience.length||insights.content)Object.assign(result.row,{insights,validUntil,validForMs})
    }
    if(pilot){
     const reported=reportedLeaders(answer.rows[0]?.reported,as_of,clock)
     if(reported)result.row.reported=reported
    }
    const omitted=raw===null||insights&&!('groups' in raw)&&!Object.hasOwn(raw.data,'audience')
    if(omitted&&as_of instanceof Date&&settings?.notice===preferenceVersion&&settings.enabled===true&&
     settings.proposed?.audience===true&&settings.authorized?.audience===true&&
     settings.effective?.audience===true&&settings.audienceConflict===false&&
     (settings.status==='authorized'||settings.status==='restricted'&&settings.performanceConflict===true)&&
     typeof settings.expires==='string'){
     const lifetime=Math.min(validForMs??30000,Date.parse(settings.expires)-as_of.getTime())
     if(started+lifetime>Date.now()){
      const available={performance:!!(insights?.performance.length||insights?.content),audience:false}
      audienceNotice={canExplore:permits(access,'Audience Intelligence'),validForMs:lifetime,
       performanceStatus:sharingStatus({...settings,available},'performance')}
     }
    }
   }
   return {...result,sharing,privateOnly:!active,audienceNotice}
  })
  try{return await read(true)}catch(error){
   if(transient.includes(reason(error)))throw error
   if((features.reported||features.distributions)&&['42883','42P01','42501','3F000'].includes((error as {code?:string}).code??''))return read(true,false)
   if(!projection&&!['42883','42P01','42501','57014','3F000'].includes((error as {code?:string}).code??'')&&
    !(error instanceof Error&&/query read timeout/i.test(error.message)))throw error
   return read(false)
  }
 })
}
async function population(db:PoolClient,workspace:string,campaign:string){
 const access=await requireFeature(db,requiredId(workspace),'Campaign Planner')
 const result=(await db.query<{result:PlanningInputs}>('select ccb_private.f01_plan_population($1,$2) result',[workspace,requiredId(campaign)])).rows[0].result
 if(!planningReady(result)||result.campaign.id!==campaign)throw Error('Invalid planning population')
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
  const pool=campaign?await population(db,id,campaign):null
  const ranked=pool?rankDirectory(pool,id,new Date().toISOString().slice(0,10),searchText(term),offset,pinned):null
  const unranked=ranked?null:await browse(db,id,term,offset)
  const visible=ranked?ranked.page.map(m=>m.id):unranked!.rows.map(r=>r.participant_id)
  // URL selections are untrusted. The ranked engine intersects pins with its
  // active population. Verify every other off-page selection in this snapshot.
  const extra=ranked?ranked.extra:pinned.filter(key=>!visible.includes(key))
  const ids=[...new Set([...visible,...extra])]
  const rows=ids.length?(await db.query<DirectoryEntry>(`
    select id,name,category,location,saved,
      case when $3::boolean then followers end followers,
      case when $3::boolean then observed end observed,
      case when $4::boolean then outcomes end outcomes
    from ccb_private.p11_features($1,$2)
    where case when id=any($5::uuid[]) then ccb_private.f05_profile($1,id) is not null else true end`,
    [id,ids,commercialInstagramDisclosure&&access.kind==='brand',page==='Creator Evaluation',ranked?[]:extra])).rows:[]
  if(!commercialInstagramDisclosure)for(const row of rows){row.followers=null;row.observed=null}
  if(access.kind!=='brand')for(const row of rows){row.followers=null;row.observed=null}
  if(page!=='Creator Evaluation')for(const row of rows)delete row.outcomes
  // Evaluation's due-date cohort excludes early completions. Keep the CRM
  // totals separate. Never match on a display name or count a contract twice.
  if(page==='Creator Evaluation'&&ids.length&&permits(access,'Collaborations')&&permits(access,access.kind==='agent'?'Creator CRM':'Relationships')){
   const {rows:agreements}=await db.query<NegotiationRow>('select * from ccb_private.p06_agreements($1,null)',[id])
   const record=await db.query<{data:{rows:import('@/lib/foundation/contract-history').ContractRow[]}}>(
    "select ccb_private.f01_contracts($1,'activity','',null,null,'completed',0) data",[id])
   const seen=new Set<string>()
   // A truncated identity set cannot establish a unique join.
   if(agreements.length<=20)for(const contract of record.rows[0]?.data?.rows??[]){
    if(seen.has(contract.id)||contract.lifecycle!=='completed')continue
    const matches=agreements.filter(r=>r.application.campaignId===contract.campaignId&&
     r.negotiation.agreement?.offerVersion===contract.agreementVersion&&r.negotiation.agreement.acceptedAt===contract.acceptedAt)
    if(matches.length!==1)continue
    const row=rows.find(r=>r.id===matches[0].application.creatorId)
    if(!row)continue
    seen.add(contract.id)
    const work=row.completedWork??={done:0,total:0,agreements:0}
    work.done+=contract.progress.completed
    work.total+=contract.progress.total
    work.agreements++
   }
  }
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
type PlanningInputs={activeOnly:true;settingsWithheld:boolean;campaign:Campaign;people:{instagramActive:true;id:string;name:string;category:string|null;location:string|null;fee:number|null;listed:boolean;metric?:SafeMetric|null}[];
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
  return command(async subject=>{
    // F05 reads belong to the workspace reader, never the mutation login.
    await withWorkspaceReader(workspacePool(),subject,async db=>{
      const current=await population(db,workspace,settings.id)
      const eligible=new Set(current.people.map(person=>person.id))
      if(current.settingsWithheld||[settings.explicit,settings.locked,settings.excluded]
       .some(list=>checkList(list,500).some(key=>!eligible.has(requiredId(key)))))throw Error()
    })
    return identityTransaction(subject,async db=>{
      await requireFeature(db,workspace,'Campaign Planner')
      await db.query('select ccb_private.p05_save_plan($1,$2,$3,$4)',[requiredId(workspace),requiredId(settings.id),settings,requiredId(operation)])
    })
  })
}

export async function shortlistPage(workspace:string,list:string|null,after:string|null){
  return command(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
    const access=await requireFeature(db,workspace,'Saved Creators')
    const actor=requiredId(workspace)
    const lists=await db.query<{id:string;name:string;campaign_id:string|null;revision:string}>('select * from ccb_private.p05_lists($1)',[actor])
    const members=await db.query<{id:string;name:string;category:string|null}>('select * from ccb_private.p05_saved_creators($1,$2,$3)',[actor,optionalId(list),optionalId(after)])
    const visible=members.rows.slice(0,20)
    // Preserve list memberships and removal even when a profile ceases to be discoverable.
    const profiles=visible.length&&permits(access,'Discover Creators')?(await db.query<{profile:DirectorySource|null}>(
     'select ccb_private.f05_profile($1,id) as profile from unnest($2::uuid[]) as ids(id)',
     [actor,visible.map(m=>m.id)])).rows:[]
    const lookup=new Map(profiles.flatMap(({profile})=>profile?[[profile.participant_id,profile] as const]:[]))
    return {lists:lists.rows,members:visible.map(m=>{
     const profile=lookup.get(m.id)
     return {...m,discoverable:!!profile,location:profile?.location??null,description:profile?.description??null,state:profile?.state??''}
    }),more:members.rowCount===21}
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

