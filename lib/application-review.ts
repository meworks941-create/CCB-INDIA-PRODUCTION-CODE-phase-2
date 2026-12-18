import type { Application, ApplicationStatus, Campaign } from './ccb-data'
import type { ComparisonProfile } from './creator-comparison/model'
import type { PortfolioProjection } from './portfolio-projection'
import type { CreatorShortlist } from './creator-shortlists/model'
import { projectBrandApplications } from './brand-dashboard.ts'
import { allowedApplicationTransitions,recordApplicationStage } from './opportunity-applications.ts'
import { campaignOwnerMatches, validCampaignOwner } from './campaigns/identity.ts'
import { parseMoneyMinorUnits } from './campaigns/money.ts'
import { campaignMatchingLimitations } from './brand-matching/brief.ts'
import { rank, type Match } from './brand-matching/scoring.ts'
import { dayNumber, retention } from './growth/contracts.ts'
import { normalize } from './discovery/search.ts'
import { assessCampaign, planningSpec, prepareDirectory, prepareOffers, scopeIds } from './planning/prepare.ts'
import { context, packageCost, verify, type Allocation, type Objective, type Spec } from './planning/model.ts'

export const reviewBatchLimit = 20
export type Decision = 'Shortlisted' | 'Rejected' | 'Accepted'
export type DecisionRequest = {
  campaignId: string
  revision: string
  targets: { id: string; status: ApplicationStatus; rate: number }[]
  next: Decision
}
export type PlanReference = {
  spec: Spec
  objective: Objective
  plan: Allocation
  explicit: string[]
  status: 'OPTIMAL' | 'FEASIBLE'
}
const occupiedStages = new Set<ApplicationStatus>(['Accepted','Negotiating','Agreement sent','In progress','Submitted','Revision requested','Approved','Published','Completed'])
export const committedStages = new Set<ApplicationStatus>(['In progress','Submitted','Revision requested','Approved','Published','Completed'])

export function reviewRevision(campaign: Campaign) {
  return JSON.stringify([campaign.id,campaign.revision??1,campaign.requirementsRevision??1,campaign.status,
    campaign.totalBudget??campaign.budget,campaign.maximumPerCreator,campaign.perDeliverableRate,campaign.creators,
    campaign.deadline,campaign.startDate,campaign.endDate,campaign.timezone,campaign.deliverableRequirements,
    campaign.requiredFormats,campaign.requiredLanguages,campaign.opportunityCriteria,campaign.category,campaign.targetCountry,campaign.targetAgeGroups])
}
export function reviewIndex(brand:string,campaigns:readonly Campaign[],applications:readonly Application[]) {
  const campaignCounts = new Map<string,number>()
  const appCounts = new Map<string,number>()
  for(const campaign of campaigns)campaignCounts.set(campaign.id,(campaignCounts.get(campaign.id)??0)+1)
  for(const application of applications)appCounts.set(application.id,(appCounts.get(application.id)??0)+1)
  const owned=campaigns.filter(c=>campaignCounts.get(c.id)===1 && validCampaignOwner(c.brand,c.ownerBrandId) && campaignOwnerMatches(c,brand))
  const byCampaign=new Map<string,Application[]>()
  const rows=projectBrandApplications(brand,owned,applications).filter(row=>appCounts.get(row.id)===1)
  for(const row of rows){
    const group=byCampaign.get(row.campaignId)??[]
    group.push(row)
    byCampaign.set(row.campaignId,group)
  }
  return {owned,byCampaign}
}

export function summarizeApplications(rows: readonly Application[], slots:number) {
  const counts=new Map<ApplicationStatus,number>()
  const occupied=new Set<string>()
  let received=0, selected=0, committed=BigInt(0), complete=true
  for(const row of rows){
    counts.set(row.status,(counts.get(row.status)??0)+1)
    if(row.status!=='Invited')received++
    if(!occupiedStages.has(row.status))continue
    selected++
    occupied.add(row.creatorId)
    if(committedStages.has(row.status)){
      const amount=declaredFee(row)
      if(amount===null)complete=false
      else committed+=BigInt(amount)
    }
  }
  return {counts,received,selected,remaining:Math.max(0,slots-occupied.size),occupied,
    committed:complete && committed<=BigInt(Number.MAX_SAFE_INTEGER)?Number(committed):null,
    selectionRate:received?selected/received:null}
}

export const declaredFee=(row:Application)=>{
  const amount=parseMoneyMinorUnits(String(row.rate))
  return amount!==null && amount>0?amount:null
}

export function applicantMatches(campaign:Campaign,rows:readonly Pick<Application,'creatorId'>[],directory:ReadonlyMap<string,ComparisonProfile>,pool:ReturnType<typeof prepareDirectory>,day:string) {
  const ids=new Set(rows.map(row=>row.creatorId))
  const currentIds=new Set([...ids].filter(id=>pool.byId.has(id)))
  try {
    const matches=rank(assessCampaign(campaign,directory,pool,ids,day).matches)
    return {currentIds,byCreator:new Map(matches.map((match,index)=>[match.id,{match,index}])),limitations:campaignMatchingLimitations(campaign)}
  } catch {
    return {currentIds,byCreator:new Map<string,{match:Match;index:number}>(),limitations:['The current brief needs confirmation.']}
  }
}

export type ReviewRow = { application:Application; profile?:ComparisonProfile; match?:Match; rank?:number;
  submitted:string|null; followers?:number; searchText:string }
export function joinApplicants(rows:readonly Application[],directory:ReadonlyMap<string,ComparisonProfile>,matches:ReturnType<typeof applicantMatches>,day:string) {
  return rows.filter(row=>row.status!=='Invited').map((application):ReviewRow=>{
    const match=matches.byCreator.get(application.creatorId)
    const profile=matches.currentIds.has(application.creatorId)?directory.get(application.creatorId):undefined
    const event=application.stageHistory?.find(stage=>stage.status==='Under review' && Number.isFinite(Date.parse(stage.at)))
    const released=profile?.row.source==='published'?profile.portfolio?.metrics.find(metric=>{
      const age=dayNumber(day)-dayNumber(metric.observedOn)
      return metric.id==='followers' && age>=0 && age<=retention && Number.isSafeInteger(metric.value) && metric.value>=0
    }):undefined
    const followers=released?.value
    return {application,profile,match:match?.match,rank:match?.index,submitted:event?.at??null,followers,
      searchText:normalize([application.creator,profile?.row.handle??'',profile?.row.name??''].join(' '))}
  })
}

export type ReviewFilters = {query?:string;status?:ApplicationStatus;from?:string;through?:string;category?:string;language?:string;
  evidence?:'available'|'unavailable'; match?:Match['group']|'unknown';minimumFollowers?:number;
  sort:'recent'|'oldest'|'compatibility'|'followers'|'status'}
export function filterApplicants(rows:readonly ReviewRow[],filters:ReviewFilters) {
  const terms=normalize(filters.query??'').split(' ').filter(Boolean)
  const includes=(values:string[],value:string)=>values.some(item=>normalize(item)===normalize(value))
  const compareDate=(a:ReviewRow,b:ReviewRow,descending:boolean)=>{
    if(!a.submitted||!b.submitted)return Number(!a.submitted)-Number(!b.submitted)
    return (Date.parse(a.submitted)-Date.parse(b.submitted))*(descending?-1:1)
  }
  return rows.filter(row=>
    terms.every(term=>row.searchText.includes(term)) &&
    (!filters.status || row.application.status===filters.status) &&
    (!filters.from || !!row.submitted && row.submitted.slice(0,10)>=filters.from) &&
    (!filters.through || !!row.submitted && row.submitted.slice(0,10)<=filters.through) &&
    (!filters.category || !!row.profile && includes(row.profile.row.fields.category,filters.category)) &&
    (!filters.language || !!row.profile && includes(row.profile.row.fields.language,filters.language)) &&
    (!filters.match || (row.match?.group??'unknown')===filters.match) &&
    (!filters.evidence || (filters.evidence==='available')===(row.followers!==undefined)) &&
    (filters.minimumFollowers===undefined || row.followers!==undefined && row.followers>=filters.minimumFollowers))
    .sort((a,b)=>{
      let order=0
      if(filters.sort==='compatibility')order=(a.rank??Infinity)-(b.rank??Infinity)
      if(filters.sort==='status')order=a.application.status.localeCompare(b.application.status)
      if(filters.sort==='recent')order=compareDate(a,b,true)
      if(filters.sort==='oldest')order=Number(!['Under review','Shortlisted'].includes(a.application.status))-Number(!['Under review','Shortlisted'].includes(b.application.status))||compareDate(a,b,false)
      if(filters.sort==='followers')order=(b.followers??-1)-(a.followers??-1)
      return order || (a.application.id<b.application.id?-1:a.application.id>b.application.id?1:0)
    })
}

export function revalidatePlan(reference:PlanReference,campaign:Campaign,brand:string,day:string,
  directory:ReadonlyMap<string,ComparisonProfile>,pool:ReturnType<typeof prepareDirectory>,lists:readonly CreatorShortlist[]) {
  const {spec,objective,plan}=reference
  const current=planningSpec(campaign,brand,day,spec.scope)
  if(typeof current==='string'|| !['all','shortlist','explicit'].includes(spec.scope) ||
    context({...current,locked:spec.locked,excluded:spec.excluded},objective)!==context(spec,objective))return null
  const scoped=scopeIds(brand,campaign.id,lists,spec.scope,reference.explicit)
  const prepared=prepareOffers(campaign,spec,directory,pool,scoped,day)
  if(prepared.invalid || !verify(spec,prepared.offers,objective,plan))return null
  const selected=new Set(plan.ids)
  return prepared.offers.filter(offer=>selected.has(offer.id))
}

export type DecisionContext = {
  brand:string; campaigns:readonly Campaign[]; applications:readonly Application[]; day:string
  directory:ReadonlyMap<string,ComparisonProfile>; published:PortfolioProjection|null
  linkedApplicationIds?:ReadonlySet<string>
  preparedPool?:ReturnType<typeof prepareDirectory>
}
type Failure = {ok:false;message:string}
type Success = {ok:true;targets:Application[];campaign:Campaign;confirmationRequired:boolean;basis:string}
const failure=(message:string):Failure=>({ok:false,message})

export function validateDecision(input:DecisionContext,request:DecisionRequest):Success|Failure {
  const {brand,campaigns,applications,day,directory,published}=input
  if(!['Shortlisted','Rejected','Accepted'].includes(request.next)||request.targets.length<1||request.targets.length>reviewBatchLimit ||
    new Set(request.targets.map(target=>target.id)).size!==request.targets.length)return failure('Choose between 1 and 20 distinct applications.')
  const review=reviewIndex(brand,campaigns,applications)
  const campaign=review.owned.find(row=>row.id===request.campaignId)
  if(!campaign || reviewRevision(campaign)!==request.revision)return failure('Campaign details changed. Review the current requirements before deciding.')
  if(!['Open','Active'].includes(campaign.status))return failure('Decisions are available for open or active campaigns.')
  const rows=review.byCampaign.get(campaign.id)??[]
  const byId=new Map(rows.map(row=>[row.id,row]))
  const targets:Application[]=[]
  for(const target of request.targets){
    const row=byId.get(target.id)
    if(!row)return failure('An application is unavailable in this campaign.')
    if(row.status===request.next)continue
    if(row.status!==target.status||row.rate!==target.rate||!allowedApplicationTransitions('brand',row.status).includes(request.next))
      return failure('An application stage or proposal changed. Review the current records.')
    if(input.linkedApplicationIds?.has(row.id))return failure('A dependent collaboration already exists for an application.')
    targets.push(row)
  }
  const result={ok:true as const,targets,campaign,confirmationRequired:false,basis:request.revision}
  if(request.next!=='Accepted'||!targets.length)return result
  const spec=planningSpec(campaign,brand,day,'explicit')
  if(typeof spec==='string')return failure(spec)
  // An ambiguous source record cannot increase available capacity or budget.
  const rawOccupied=applications.filter(row=>row.campaignId===campaign.id && occupiedStages.has(row.status))
  if(rawOccupied.some(row=>!byId.has(row.id)))return failure('Resolve conflicting selected records before filling more slots.')
  const summary=summarizeApplications(rows,spec.max)
  if(targets.some(row=>summary.occupied.has(row.creatorId)))return failure('A creator already occupies a slot in this campaign.')
  if(targets.length>summary.remaining)return failure('The selection exceeds the '+summary.remaining+' remaining creator slots.')
  if(spec.currency!=='INR')return failure('Application proposals are denominated in INR. Review campaign currency before selecting.')
  const ids=new Set(targets.map(row=>row.creatorId))
  const pool=input.preparedPool??prepareDirectory(directory,published,day)
  const prepared=prepareOffers(campaign,spec,directory,pool,ids,day)
  if(prepared.invalid)return failure('Review the current matching brief before selecting.')
  const offers=new Map(prepared.offers.map(offer=>[offer.creator,offer]))
  let existing=BigInt(0), proposed=BigInt(0), allConfirmed=true, confirmedCost=0
  const confirmed=[]
  for(const row of [...rows.filter(row=>occupiedStages.has(row.status)),...targets]){
    const amount=declaredFee(row)
    if(amount===null)allConfirmed=false
    if(!ids.has(row.creatorId)){
      if(amount!==null)existing+=BigInt(amount)
      continue
    }
    const offer=offers.get(row.creatorId)
    if(!offer && pool.byId.has(row.creatorId))return failure('An applicant fails a mandatory requirement in the current brief.')
    if(amount!==null && spec.cap!==undefined && amount>spec.cap)return failure('An applicant’s proposal exceeds the per-creator cap.')
    const cost=offer?packageCost(spec,offer):null
    const knownCost=offer?.price?packageCost(spec,{...offer,capacity:true,eligibility:'pass'}):null
    if(cost===null||offer?.terms!=='confirmed')allConfirmed=false
    else {confirmed.push(offer);confirmedCost+=cost}
    if(offer?.price && (offer.price.currency!==spec.currency || knownCost===null))
      return failure('An applicant’s current package conflicts with the campaign price limits or currency.')
    proposed+=BigInt(Math.max(amount??0,knownCost??0))
  }
  if(existing+proposed>BigInt(spec.budget))return failure('The combined proposals and occupied slots exceed the exact campaign budget.')
  if(allConfirmed){
    const batch={...spec,min:targets.length,max:targets.length,budget:Number(BigInt(spec.budget)-existing),locked:[...ids]}
    const plan={context:context(batch,'economy'),ids:confirmed.map(offer=>offer.id),cost:confirmedCost,utility:0}
    if(!verify(batch,confirmed,'economy',plan))return failure('The selected packages do not satisfy the shared budget and deliverable constraints.')
  }
  const basis=JSON.stringify([request.revision,day,existing.toString(),proposed.toString(),summary.remaining,
    targets.map(row=>{const offer=offers.get(row.creatorId);return [row.id,row.rate,offer?.eligibility,offer?.capacity,offer?.basis,offer?.price,offer?.terms]})])
  return {...result,basis,confirmationRequired:!allConfirmed}
}

/** Materialize an already validated, owner-bound decision in one application pass. */
export function applyReviewedDecision(applications:Application[],validated:Success,next:Decision,at:string){
  if(!validated.targets.length)return applications
  const ids=new Set(validated.targets.map(row=>row.id))
  return applications.map(row=>ids.has(row.id)?recordApplicationStage(row,next,at,'brand',validated.campaign):row)
}
