import type { Application, ApplicationStatus, Campaign, CreatorProfile, WorkspaceRole } from './ccb-data'
import { isOpportunityOpenForApplications, isValidDateOnly } from './opportunity-intelligence.ts'

export const APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  'Invited', 'Under review', 'Shortlisted', 'Accepted', 'Negotiating', 'Agreement sent', 'In progress',
  'Submitted', 'Revision requested', 'Approved', 'Published', 'Completed', 'Rejected', 'Withdrawn',
]

const statusSet = new Set<ApplicationStatus>(APPLICATION_STATUSES)
const creatorTransitions: Partial<Record<ApplicationStatus, readonly ApplicationStatus[]>> = {
  Invited: ['Accepted', 'Withdrawn'],
  'Under review': ['Withdrawn'],
  Shortlisted: ['Withdrawn'],
  Accepted: ['Negotiating'],
  'Agreement sent': ['In progress'],
  'In progress': ['Submitted'],
  'Revision requested': ['Submitted'],
  Approved: ['Published'],
}
const brandTransitions: Partial<Record<ApplicationStatus, readonly ApplicationStatus[]>> = {
  Accepted: ['Negotiating'],
  'Under review': ['Shortlisted'],
  Shortlisted: ['Accepted', 'Rejected'],
  Negotiating: ['Agreement sent'],
  Submitted: ['Approved', 'Revision requested'],
  Published: ['Completed'],
}

export function allowedApplicationTransitions(role: WorkspaceRole, status: ApplicationStatus): readonly ApplicationStatus[] {
  return (role === 'brand' ? brandTransitions : creatorTransitions)[status] ?? []
}

export function isApplicationTransitionAllowed(role: WorkspaceRole, current: ApplicationStatus, next: ApplicationStatus): boolean {
  return allowedApplicationTransitions(role, current).includes(next)
}

export function canAccountChangeApplication(role: WorkspaceRole, accountId: string, application: Application, next: ApplicationStatus): boolean {
  const ownsRecord = role === 'brand' ? application.brand === accountId : application.creatorId === accountId
  return ownsRecord && isApplicationTransitionAllowed(role, application.status, next)
}

export function canAccountChangeApplicationRate(role: WorkspaceRole, accountId: string, application: Application): boolean {
  const ownsRecord = role === 'brand' ? application.brand === accountId : application.creatorId === accountId
  return ownsRecord && application.status === 'Negotiating'
}

export function isApplicationStatus(value: unknown): value is ApplicationStatus {
  return typeof value === 'string' && statusSet.has(value as ApplicationStatus)
}

export function recordApplicationStage(application:Application,status:ApplicationStatus,at:string,role:WorkspaceRole,campaign?:Campaign):Application {
  const event={status,at,note:(role==='brand'?'Brand':'Creator')+' workspace recorded '+status.toLowerCase()+'.',
    ...(campaign?{campaignRevision:campaign.revision??1,requirementsRevision:campaign.requirementsRevision??1}:{})}
  return {...application,status,stageHistory:[...(application.stageHistory??[]),event].slice(-100)}
}

/** The Creator receives only their application facts and public stage history. */
export function creatorApplicationView(applications:readonly Application[],creatorId:string):Application[] {
  return applications.filter(row=>row.creatorId===creatorId).map(row=>({
    id:row.id,campaignId:row.campaignId,campaign:row.campaign,brand:row.brand,creatorId:row.creatorId,creator:row.creator,
    rate:row.rate,status:row.status,deliverableContentId:row.deliverableContentId,
    ...(row.invitation ? { invitation: { ...row.invitation } } : {}),
    stageHistory:row.stageHistory?.map(event=>({status:event.status,at:event.at,note:'Status updated.'})),
  }))
}

export function hasSafeApplicationRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 100_000_000
}

export function buildCreatorApplication(campaign: Campaign, creator: CreatorProfile, proposedFee: number, submittedAt: string): Application | null {
  if (!campaign.id.trim() || !creator.id.trim() || !creator.name.trim() || !hasSafeApplicationRate(proposedFee)
    || !Number.isFinite(Date.parse(submittedAt))) return null

  return {
    id: `application-${encodeURIComponent(creator.id)}-${encodeURIComponent(campaign.id)}`,
    campaignId: campaign.id,
    campaign: campaign.title,
    brand: campaign.brand,
    creatorId: creator.id,
    creator: creator.name,
    rate: proposedFee,
    status: 'Under review',
    ...(campaign.requirementsRevision!==undefined ? {submittedRequirementsRevision:campaign.requirementsRevision}:{}),
    stageHistory: [{ status: 'Under review', at: submittedAt, note: 'Creator submitted an application to the open opportunity.' }],
  }
}

export type AddApplicationResult =
  | { status: 'added'; application: Application; applications: Application[] }
  | { status: 'duplicate' | 'unavailable' | 'expired' | 'deadline-unverified' | 'unknown-opportunity' | 'invalid-rate' }

export function addCreatorApplication(input: {
  campaigns: readonly Campaign[]
  applications: readonly Application[]
  campaignId: string
  creator: CreatorProfile
  proposedFee: number
  today: string
  submittedAt: string
}): AddApplicationResult {
  if (!hasSafeApplicationRate(input.proposedFee)) return { status: 'invalid-rate' }
  const matches = input.campaigns.filter((item) => item.id === input.campaignId)
  const campaign = matches.length===1?matches[0]:undefined
  if (!campaign) return { status: 'unknown-opportunity' }
  if (campaign.status !== 'Open') return { status: 'unavailable' }
  if (!isValidDateOnly(campaign.deadline)) return { status: 'deadline-unverified' }
  if (campaign.deadline < input.today) return { status: 'expired' }
  if (!isOpportunityOpenForApplications(campaign, input.today)) return { status: 'unavailable' }
  if (input.applications.some((item) => item.creatorId === input.creator.id && item.campaignId === campaign.id)) return { status: 'duplicate' }
  const application = buildCreatorApplication(campaign, input.creator, input.proposedFee, input.submittedAt)
  if(!application)return {status:'invalid-rate'}
  if(input.applications.some(row=>row.id===application.id)){
    application.id='application:'+encodeURIComponent(application.creatorId)+':'+encodeURIComponent(application.campaignId)
    if(input.applications.some(row=>row.id===application.id))return {status:'duplicate'}
  }
  return {status:'added',application,applications:[application,...input.applications]}
}
