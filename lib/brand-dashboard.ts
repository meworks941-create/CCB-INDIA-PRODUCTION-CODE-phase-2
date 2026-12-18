import type { Application, ApplicationStatus, Campaign, CampaignStatus } from './ccb-data'
import type { CollaborationWorkflow, WorkflowEvent } from './collaborations/contracts'
import { isDateOnly } from './collaborations/scheduling.ts'
import { calculateProgress } from './collaborations/workflow.ts'
import type { CollaborationRecord } from './professional-data'
import { campaignOwnerMatches } from './campaigns/identity.ts'
import { totalBudgetMoney, sumMoneyByCurrency } from './campaigns/money.ts'
import { plannedDeliverableTotals } from './campaigns/requirements.ts'

export type DashboardAvailability = 'available' | 'unavailable'
export type DashboardDeadlineState = 'overdue' | 'due-today' | 'upcoming' | 'not-set' | 'terminal'
export type DashboardActionUrgency = 'overdue' | 'due-today' | 'approaching' | 'review'
export type DashboardDestination = 'Campaigns' | 'Applications' | 'Collaborations' | 'Content Approvals'

export type DashboardMetric = { value: number | null; availability: DashboardAvailability }

export type BrandCampaignSummary = {
  id: string
  title: string
  status: CampaignStatus
  deadline: string | null
  deadlineState: DashboardDeadlineState
  creatorCount: number | null
  awaitingDecisionCount: number | null
  ongoingCollaborationCount: number | null
  deliveryProgress: { completed: number; total: number } | null
}

export type BrandDashboardAction = {
  id: string
  urgency: DashboardActionUrgency
  title: string
  detail: string
  deadline: string | null
  destination: DashboardDestination
  sourceId: string
}

export type BrandDashboardActivity = {
  id: string
  at: string
  title: string
  detail: string
  sourceId: string
  timestamp: number
}

export type BrandDashboardProjection = {
  asOfDate: string
  sources: {
    campaigns: DashboardAvailability
    applications: DashboardAvailability
    collaborations: DashboardAvailability
    shortlists: DashboardAvailability
    activity: 'available' | 'partial' | 'unavailable'
  }
  summary: {
    activeCampaigns: DashboardMetric
    draftCampaigns: DashboardMetric
    publishedOpportunities: DashboardMetric
    plannedDeliverables: DashboardMetric
    shortlistedCreators: DashboardMetric
    receivedApplications: DashboardMetric
    applicationsAwaitingDecision: DashboardMetric
    acceptedApplications: DashboardMetric
    rejectedApplications: DashboardMetric
    ongoingCollaborations: DashboardMetric
    awaitingContentReview: DashboardMetric
    upcomingDeadlines: DashboardMetric
    overdueCommitments: DashboardMetric
  }
  campaigns: BrandCampaignSummary[]
  specifiedCampaignBudgets: { availability: DashboardAvailability; totals: { currency: string; minorUnits: number }[] }
  actions: BrandDashboardAction[]
  activity: BrandDashboardActivity[]
}

export type BrandDashboardInput = {
  /** Demo tenant key today; production must supply the authenticated immutable tenant ID. */
  brandId: string
  asOfDate: string
  campaigns?: readonly Campaign[] | null
  applications?: readonly Application[] | null
  collaborations?: readonly CollaborationRecord[] | null
  /** Per-brand saved creator IDs from the existing shortlist feature. */
  savedCreatorIds?: readonly string[] | null
  /** IDs resolved from the existing creator directory; unknown persisted IDs are ignored. */
  knownCreatorIds?: readonly string[] | null
}

type OwnedCampaign = Campaign
type OwnedApplication = Application & { campaignTitle: string; campaignStatus: CampaignStatus }
type LinkedCollaboration = { record: CollaborationRecord; workflow: CollaborationWorkflow; application: OwnedApplication }

const campaignStatuses = new Set<CampaignStatus>(['Open', 'Draft', 'Active', 'Completed', 'Cancelled', 'Archived'])
const applicationStatuses = new Set<ApplicationStatus>([
  'Invited', 'Under review', 'Shortlisted', 'Accepted', 'Negotiating', 'Agreement sent', 'In progress', 'Submitted',
  'Revision requested', 'Approved', 'Published', 'Completed', 'Rejected', 'Withdrawn',
])
const receivedStatuses = new Set<ApplicationStatus>(Array.from(applicationStatuses).filter((status) => status !== 'Invited'))
const decisionStatuses = new Set<ApplicationStatus>(['Under review', 'Shortlisted'])
const ongoingStatuses = new Set<ApplicationStatus>([
  'In progress', 'Submitted', 'Revision requested', 'Approved', 'Published',
])
const collaborationLifecycles = new Set(['awaiting-agreement', 'confirmed', 'in-progress', 'completed', 'cancelled'])
const deliverableLifecycleStates = new Set(['pending', 'in-progress', 'submitted', 'changes-requested', 'resubmitted', 'approved', 'completed', 'published', 'cancelled'])
const deliveredStates = new Set(['submitted', 'resubmitted', 'approved', 'completed', 'published', 'cancelled'])
const terminalApplicationStates = new Set<ApplicationStatus>(['Rejected', 'Withdrawn', 'Completed'])
const campaignOrder: Record<CampaignStatus, number> = { Open: 0, Active: 1, Draft: 2, Completed: 3, Cancelled: 4, Archived: 5 }
const urgencyOrder: Record<DashboardActionUrgency, number> = { overdue: 0, 'due-today': 1, approaching: 2, review: 3 }
const actionTypeOrder: Record<string, number> = { deliverable: 0, campaign: 1, content: 2, application: 3 }

function metric(available: boolean, value: number): DashboardMetric {
  return { value: available ? value : null, availability: available ? 'available' : 'unavailable' }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function validDate(value: unknown): value is string {
  return typeof value === 'string' && isDateOnly(value)
}

function validInstant(value: unknown): value is string {
  return typeof value === 'string'
    && /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)
    && Number.isFinite(Date.parse(value))
}

function dateDistance(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000
}

function fingerprintCampaign(item: Campaign): string {
  return JSON.stringify([item.ownerBrandId, item.brand, item.title, item.category, item.status, item.deadline, item.creators, item.startDate, item.endDate, item.revision])
}

function fingerprintApplication(item: Application): string {
  return JSON.stringify([item.brand, item.campaignId, item.creatorId, item.creator, item.status, item.stageHistory ?? []])
}

/** Identical duplicate rows collapse; conflicting rows with the same primary key fail closed. */
function uniqueById<T extends { id: string }>(rows: readonly T[], fingerprint: (row: T) => string): T[] {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    if (!validId(row.id)) continue
    const group = groups.get(row.id)
    if (group) group.push(row)
    else groups.set(row.id, [row])
  }
  const unique: T[] = []
  for (const group of groups.values()) {
    if (group.every((row) => fingerprint(row) === fingerprint(group[0]))) unique.push(group[0])
  }
  return unique
}

function ownedCampaigns(input: Pick<BrandDashboardInput,'brandId'|'campaigns'>, available: boolean): OwnedCampaign[] {
  if (!available || !input.brandId.trim()) return []
  const rows = (input.campaigns ?? []).filter((item) => isRecord(item)
    && campaignOwnerMatches(item as Campaign, input.brandId)
    && validId(item.id)
    && typeof item.title === 'string'
    && item.title.trim().length > 0
    && campaignStatuses.has(item.status as CampaignStatus))
  return uniqueById(rows, fingerprintCampaign)
}

function ownedApplications(input: Pick<BrandDashboardInput,'brandId'|'applications'>, campaigns: readonly OwnedCampaign[], available: boolean): OwnedApplication[] {
  if (!available || !input.brandId.trim()) return []
  const campaignById = new Map(campaigns.map((campaign) => [campaign.id, campaign]))
  const rows = (input.applications ?? []).filter((item) => isRecord(item)
    && item.brand === input.brandId
    && validId(item.id)
    && validId(item.campaignId)
    && validId(item.creatorId)
    && typeof item.creator === 'string'
    && item.creator.trim().length > 0
    && applicationStatuses.has(item.status as ApplicationStatus)
    && campaignById.has(item.campaignId))
    .filter((item) => {
      const campaign = campaignById.get(item.campaignId)!
      if (campaign.status === 'Draft') return false
      if (campaign.status === 'Completed' || campaign.status === 'Cancelled' || campaign.status === 'Archived') return terminalApplicationStates.has(item.status)
      return true
    })
    .map((item) => ({ ...item, campaignTitle: campaignById.get(item.campaignId)!.title, campaignStatus: campaignById.get(item.campaignId)!.status }))
  const records = uniqueById(rows, fingerprintApplication)
  const relationCounts = new Map<string, number>()
  for (const row of records) {
    const relation = `${row.campaignId}\u0000${row.creatorId}`
    relationCounts.set(relation, (relationCounts.get(relation) ?? 0) + 1)
  }
  return records.filter((row) => relationCounts.get(`${row.campaignId}\u0000${row.creatorId}`) === 1)
}

export function projectBrandApplications(brandId:string,campaigns:readonly Campaign[],applications:readonly Application[]) {
  const input={brandId,campaigns,applications}
  return ownedApplications(input,ownedCampaigns(input,true),true)
}

function linkCollaborations(
  input: BrandDashboardInput,
  campaigns: readonly OwnedCampaign[],
  applications: readonly OwnedApplication[],
  available: boolean,
): LinkedCollaboration[] {
  if (!available || !input.brandId.trim()) return []
  const applicationById = new Map(applications.map((application) => [application.id, application]))
  const campaignIds = new Set(campaigns.map((campaign) => campaign.id))
  const byApplication = new Map<string, CollaborationRecord[]>()
  const records = uniqueById((input.collaborations ?? []).filter((record) => isRecord(record) && validId(record.id)), (record) => JSON.stringify([
    record.applicationId, record.campaignId, record.brand, record.source, record.workflow,
  ]))
  for (const record of records) {
    const applicationId = record.applicationId
    if (!validId(applicationId)) continue
    const rows = byApplication.get(applicationId)
    if (rows) rows.push(record)
    else byApplication.set(applicationId, [record])
  }
  const linked: LinkedCollaboration[] = []
  for (const [applicationId, rows] of byApplication) {
    if (rows.length !== 1) continue
    const record = rows[0]
    const application = applicationById.get(applicationId)
    const workflow = record.workflow
    if (!application || !workflow || !campaignIds.has(application.campaignId)) continue
    if (record.source !== 'CCB India' || record.brand !== input.brandId || record.campaignId !== application.campaignId) continue
    if (workflow.sourceKind !== 'internal' || workflow.provenance !== 'accepted-application') continue
    if (workflow.brandId !== input.brandId || workflow.opportunityId !== application.campaignId || workflow.ownerCreatorId !== application.creatorId) continue
    if (workflow.version !== 1 || !validId(workflow.ownerCreatorId) || typeof workflow.scopeConfirmed !== 'boolean'
      || !collaborationLifecycles.has(workflow.lifecycle) || !Array.isArray(workflow.deliverables) || !Array.isArray(workflow.history)
      || !hasUniqueDeliverableIdentity(workflow, record.id)) continue
    linked.push({ record, workflow, application })
  }
  return linked.sort((a, b) => a.record.id.localeCompare(b.record.id))
}

/** Only return records linked to this tenant through an owned campaign and application. */
export function ownedEvaluationRecords(input: BrandDashboardInput) {
  const campaigns = ownedCampaigns(input,Array.isArray(input.campaigns))
  const apps = ownedApplications(input,campaigns,Array.isArray(input.applications))
  const appById = new Map(apps.map(a=>[a.id,a]))
  const scoped = { ...input, collaborations:input.collaborations?.filter(r=>r?.brand===input.brandId
    && r.workflow?.brandId===input.brandId && r.source==='CCB India' && r.workflow.sourceKind==='internal'
    && r.workflow.provenance==='accepted-application' && matchesApplication(r)) }
  function matchesApplication(record: CollaborationRecord) {
    const app = record.applicationId && appById.get(record.applicationId)
    return !!app && (ongoingStatuses.has(app.status) || ['Accepted','Completed','Agreement sent'].includes(app.status)) && app.creatorId===record.workflow?.ownerCreatorId && app.campaignId===record.campaignId && app.campaignId===record.workflow.opportunityId
  }
  return linkCollaborations(scoped,campaigns,apps,true).map(link=>link.record)
}

function classifyCampaignDeadline(campaign: Campaign, asOfDate: string): DashboardDeadlineState {
  if (campaign.status !== 'Open' && campaign.status !== 'Active') return 'terminal'
  if (!validDate(campaign.deadline)) return 'not-set'
  if (campaign.deadline < asOfDate) return 'overdue'
  if (campaign.deadline === asOfDate) return 'due-today'
  return 'upcoming'
}

function isDeadlineWorkState(state: string): boolean {
  return !deliveredStates.has(state)
}

function isActiveCollaboration(application: OwnedApplication, link: LinkedCollaboration | undefined): boolean {
  if (application.campaignStatus === 'Completed' || application.campaignStatus === 'Draft') return false
  if (terminalApplicationStates.has(application.status)) return false
  if (link) return link.workflow.lifecycle === 'confirmed' || link.workflow.lifecycle === 'in-progress'
  return ongoingStatuses.has(application.status)
}

function deliveryProgressByCampaign(links: readonly LinkedCollaboration[], asOfDate: string): Map<string, { completed: number; total: number }> {
  const totals = new Map<string, { completed: number; total: number }>()
  for (const link of links) {
    if (!link.workflow.scopeConfirmed) continue
    const progress = calculateProgress(link.record, asOfDate)
    if (!progress.assessable) continue
    const current = totals.get(link.application.campaignId) ?? { completed: 0, total: 0 }
    current.total += progress.requiredTotal
    current.completed += progress.requiredCompleted
    totals.set(link.application.campaignId, current)
  }
  return totals
}

function buildCampaignSummaries(
  campaigns: readonly OwnedCampaign[],
  applications: readonly OwnedApplication[],
  links: readonly LinkedCollaboration[],
  asOfDate: string,
  applicationsAvailable: boolean,
  progressByCampaign: ReadonlyMap<string, { completed: number; total: number }>,
): BrandCampaignSummary[] {
  const linkByApplication = new Map(links.map((link) => [link.application.id, link]))
  const applicationsByCampaign = new Map<string, OwnedApplication[]>()
  for (const application of applications) {
    const matching = applicationsByCampaign.get(application.campaignId)
    if (matching) matching.push(application)
    else applicationsByCampaign.set(application.campaignId, [application])
  }
  const rows = campaigns.map((campaign) => {
    const matching = applicationsByCampaign.get(campaign.id) ?? []
    const participants = new Set(matching.filter((application) => application.status !== 'Rejected' && application.status !== 'Withdrawn' && application.status !== 'Invited').map((item) => item.creatorId))
    const waiting = matching.filter((application) => decisionStatuses.has(application.status)).length
    const ongoing = matching.filter((application) => isActiveCollaboration(application, linkByApplication.get(application.id))).length
    const participationAvailable = applicationsAvailable
    const progress = progressByCampaign.get(campaign.id) ?? null
    return {
      id: campaign.id,
      title: campaign.title,
      status: campaign.status,
      deadline: validDate(campaign.deadline) ? campaign.deadline : null,
      deadlineState: classifyCampaignDeadline(campaign, asOfDate),
      creatorCount: participationAvailable ? participants.size : null,
      awaitingDecisionCount: participationAvailable ? waiting : null,
      ongoingCollaborationCount: participationAvailable ? ongoing : null,
      deliveryProgress: progress,
    }
  })
  return rows.sort((a, b) => campaignOrder[a.status] - campaignOrder[b.status]
    || (a.deadline ?? '9999-12-31').localeCompare(b.deadline ?? '9999-12-31')
    || a.title.localeCompare(b.title)
    || a.id.localeCompare(b.id))
}

function makeAction(input: Omit<BrandDashboardAction, 'id'> & { kind: 'deliverable' | 'campaign' | 'application' | 'content' }): BrandDashboardAction {
  return { ...input, id: `${input.kind}:${input.sourceId}` }
}

function prioritizeActions(actions: readonly BrandDashboardAction[]): BrandDashboardAction[] {
  const unique = new Map<string, BrandDashboardAction>()
  for (const action of actions) if (!unique.has(action.id)) unique.set(action.id, action)
  return [...unique.values()].sort((a, b) => urgencyOrder[a.urgency] - urgencyOrder[b.urgency]
    || (a.deadline ?? '9999-12-31').localeCompare(b.deadline ?? '9999-12-31')
    || (actionTypeOrder[a.id.split(':', 1)[0]] ?? 99) - (actionTypeOrder[b.id.split(':', 1)[0]] ?? 99)
    || a.sourceId.localeCompare(b.sourceId)
    || a.id.localeCompare(b.id))
}

function deadlineActions(
  campaigns: readonly OwnedCampaign[],
  links: readonly LinkedCollaboration[],
  asOfDate: string,
): { actions: BrandDashboardAction[]; upcoming: number; overdue: number } {
  const actions: BrandDashboardAction[] = []
  let upcoming = 0, overdue = 0
  for (const campaign of campaigns) {
    const state = classifyCampaignDeadline(campaign, asOfDate)
    if (state === 'upcoming') upcoming++
    if (state === 'overdue') overdue++
    if (!validDate(campaign.deadline) || state === 'terminal' || state === 'not-set') continue
    const distance = dateDistance(asOfDate, campaign.deadline)
    if (state === 'overdue') actions.push(makeAction({ kind: 'campaign', sourceId: campaign.id, urgency: 'overdue', title: 'Campaign deadline passed', detail: campaign.title, deadline: campaign.deadline, destination: 'Campaigns' }))
    else if (state === 'due-today') actions.push(makeAction({ kind: 'campaign', sourceId: campaign.id, urgency: 'due-today', title: 'Campaign deadline is today', detail: campaign.title, deadline: campaign.deadline, destination: 'Campaigns' }))
    else if (distance <= 7) actions.push(makeAction({ kind: 'campaign', sourceId: campaign.id, urgency: 'approaching', title: 'Campaign deadline approaching', detail: campaign.title, deadline: campaign.deadline, destination: 'Campaigns' }))
  }
  for (const link of links) {
    if (link.workflow.lifecycle === 'completed' || link.workflow.lifecycle === 'cancelled' || !link.workflow.scopeConfirmed) continue
    for (const deliverable of link.workflow.deliverables) {
      if (!isDashboardDeliverable(deliverable, link.record.id) || typeof deliverable.dueDate !== 'string' || !isDeadlineWorkState(deliverable.state)) continue
      if (link.workflow.negotiation?.agreement && (deliverable.state === 'changes-requested' ||
        deliverable.submissionHistory.some(event => event.source === 'creator-submission'))) continue
      const dueDate = deliverable.dueDate
      const state = dueDate < asOfDate ? 'overdue' : dueDate === asOfDate ? 'due-today' : 'upcoming'
      if (state === 'overdue') overdue++
      else if (state === 'upcoming') upcoming++
      const distance = dateDistance(asOfDate, dueDate)
      if (state === 'overdue') actions.push(makeAction({ kind: 'deliverable', sourceId: `${link.record.id}:${deliverable.id}`, urgency: 'overdue', title: 'Creator deliverable is overdue', detail: `${link.application.creator} · ${deliverable.title}`, deadline: dueDate, destination: 'Collaborations' }))
      else if (state === 'due-today') actions.push(makeAction({ kind: 'deliverable', sourceId: `${link.record.id}:${deliverable.id}`, urgency: 'due-today', title: 'Creator deliverable is due today', detail: `${link.application.creator} · ${deliverable.title}`, deadline: dueDate, destination: 'Collaborations' }))
      else if (distance <= 7) actions.push(makeAction({ kind: 'deliverable', sourceId: `${link.record.id}:${deliverable.id}`, urgency: 'approaching', title: 'Creator deliverable deadline approaching', detail: `${link.application.creator} · ${deliverable.title}`, deadline: dueDate, destination: 'Collaborations' }))
    }
  }
  return { actions, upcoming, overdue }
}

function applicationActions(applications: readonly OwnedApplication[], links: readonly LinkedCollaboration[]): BrandDashboardAction[] {
  const actions: BrandDashboardAction[] = []
  const linkByApplication = new Map(links.map((link) => [link.application.id, link]))
  const contentReviewIds = new Set<string>()
  for (const application of applications) {
    if (decisionStatuses.has(application.status)) {
      actions.push(makeAction({ kind: 'application', sourceId: application.id, urgency: 'review', title: application.status === 'Shortlisted' ? 'Decide on shortlisted creator' : 'Review creator application', detail: `${application.creator} · ${application.campaignTitle}`, deadline: null, destination: 'Applications' }))
    }
    if (application.status === 'Submitted' && !linkByApplication.get(application.id)?.workflow.negotiation?.agreement) {
      contentReviewIds.add(application.id)
      actions.push(makeAction({ kind: 'content', sourceId: application.id, urgency: 'review', title: 'Review creator submission', detail: `${application.creator} · ${application.campaignTitle}`, deadline: null, destination: 'Applications' }))
    }
  }
  for (const link of links) {
    const agreement = link.workflow.negotiation?.agreement
    const pending = link.workflow.deliverables.filter(item => (!agreement || item.requiresApproval) && (item.state === 'submitted' || item.state === 'resubmitted'))
    if (!pending.length || contentReviewIds.has(link.application.id)) continue
    actions.push(makeAction({ kind: 'content', sourceId: link.application.id, urgency: 'review', title: `Review ${pending.length} creator submission${pending.length === 1 ? '' : 's'}`, detail: `${link.application.creator} · ${link.application.campaignTitle}`, deadline: null, destination: agreement ? 'Content Approvals' : 'Applications' }))
    contentReviewIds.add(link.application.id)
  }
  return actions
}

function eventKindForStatus(status: ApplicationStatus): string {
  if (status === 'Submitted') return 'submission'
  if (status === 'Revision requested' || status === 'Approved') return 'review'
  if (status === 'Published') return 'publication'
  if (status === 'Completed') return 'completion'
  return `application:${status}`
}

function applicationEventTitle(status: ApplicationStatus): string {
  const labels: Record<ApplicationStatus, string> = {
    Invited: 'Creator invited',
    'Under review': 'Application received for review',
    Shortlisted: 'Creator shortlisted',
    Accepted: 'Application accepted',
    Negotiating: 'Collaboration terms in discussion',
    'Agreement sent': 'Agreement sent',
    'In progress': 'Collaboration in progress',
    Submitted: 'Creator submission received',
    'Revision requested': 'Revision requested',
    Approved: 'Submission approved',
    Published: 'Content publication recorded',
    Completed: 'Collaboration completed',
    Withdrawn: 'Creator withdrew application',
    Rejected: 'Application declined',
  }
  return labels[status]
}

const workflowActivityLabels: Record<string, { kind: string; title: string }> = {
  'collaboration-transition': { kind: 'collaboration-status', title: 'Collaboration status updated' },
  'deliverable-added': { kind: 'scope', title: 'Deliverable added to agreed scope' },
  'commitment-scheduled': { kind: 'schedule', title: 'Collaboration work scheduled' },
  'deliverable-submitted': { kind: 'submission', title: 'Creator submission received' },
  'brand-review-recorded': { kind: 'review', title: 'Brand review recorded' },
  'external-feedback-recorded': { kind: 'review', title: 'Delivery feedback recorded' },
  'publication-recorded': { kind: 'publication', title: 'Content publication recorded' },
  'deliverable-completed': { kind: 'completion', title: 'Deliverable completed' },
  'external-deliverable-completed': { kind: 'completion', title: 'Creator recorded deliverable completion' },
  'scope-removal-confirmed': { kind: 'scope-change', title: 'Deliverable scope updated' },
}

function isWorkflowEvent(value: unknown): value is WorkflowEvent {
  return isRecord(value) && validId(value.id) && validId(value.operationId) && validInstant(value.at) && typeof value.action === 'string'
}

function isDashboardDeliverable(value: unknown, collaborationId: string): value is CollaborationWorkflow['deliverables'][number] {
  return isRecord(value)
    && validId(value.id)
    && value.collaborationId === collaborationId
    && typeof value.title === 'string'
    && typeof value.mandatory === 'boolean'
    && typeof value.requiresApproval === 'boolean'
    && typeof value.requiresPublication === 'boolean'
    && typeof value.state === 'string'
    && deliverableLifecycleStates.has(value.state)
    && Array.isArray(value.dependencies)
    && Array.isArray(value.plannedIntervals)
    && Array.isArray(value.submissionHistory)
    && (value.dueDate === undefined || (typeof value.dueDate === 'string' && isDateOnly(value.dueDate)))
}

function hasUniqueDeliverableIdentity(workflow: CollaborationWorkflow, collaborationId: string): boolean {
  const ids = new Set<string>()
  for (const value of workflow.deliverables) {
    if (!isDashboardDeliverable(value, collaborationId) || ids.has(value.id)) return false
    ids.add(value.id)
  }
  return true
}

function buildActivity(applications: readonly OwnedApplication[], links: readonly LinkedCollaboration[]): BrandDashboardActivity[] {
  const activity = new Map<string, BrandDashboardActivity>()
  for (const application of applications) {
    for (const event of Array.isArray(application.stageHistory) ? application.stageHistory : []) {
      if (!isRecord(event) || !applicationStatuses.has(event.status as ApplicationStatus) || !validInstant(event.at)) continue
      const status = event.status as ApplicationStatus
      const kind = eventKindForStatus(status)
      const timestamp = Date.parse(event.at)
      const id = `${application.id}:${kind}:${timestamp}`
      activity.set(id, { id, at: new Date(timestamp).toISOString(), timestamp, title: applicationEventTitle(status), detail: `${application.creator} · ${application.campaignTitle}`, sourceId: application.id })
    }
  }
  for (const link of links) {
    for (const event of link.workflow.history) {
      if (!isWorkflowEvent(event)) continue
      const label = workflowActivityLabels[event.action]
      if (!label) continue
      const timestamp = Date.parse(event.at)
      const id = ['submission', 'review', 'publication', 'completion'].includes(label.kind)
        ? `${link.application.id}:${label.kind}:${timestamp}`
        : `workflow:${event.operationId}`
      if (!activity.has(id)) activity.set(id, { id, at: new Date(timestamp).toISOString(), timestamp, title: label.title, detail: `${link.application.creator} · ${link.application.campaignTitle}`, sourceId: link.application.id })
    }
  }
  return [...activity.values()].sort((a, b) => b.timestamp - a.timestamp || a.id.localeCompare(b.id))
}

/**
 * B01 A01–A05: one owner-scoped read model for overview metrics, campaigns, attention and activity.
 * After indexing, the projection is O(A + W + D + E + K + C log C + W log W + E log E + T log T),
 * where K is creator-directory IDs and T is actionable items. Sorting provides stable output.
 * Auxiliary space is O(C + A + W + D + E + K + T); no per-card source scans occur.
 */
export function projectBrandDashboard(input: BrandDashboardInput): BrandDashboardProjection {
  if (!validId(input.brandId)) throw new RangeError('B01 requires a Brand workspace ID.')
  if (!validDate(input.asOfDate)) throw new RangeError('B01 requires a valid local as-of date.')
  const asOfDate = input.asOfDate
  const campaignsAvailable = Array.isArray(input.campaigns)
  const applicationsAvailable = Array.isArray(input.applications)
  const collaborationsAvailable = Array.isArray(input.collaborations)
  const creatorDirectoryAvailable = Array.isArray(input.knownCreatorIds)
  const shortlistsAvailable = Array.isArray(input.savedCreatorIds) && creatorDirectoryAvailable
  const campaigns = ownedCampaigns(input, campaignsAvailable)
  const applications = ownedApplications(input, campaigns, applicationsAvailable)
  const links = linkCollaborations(input, campaigns, applications, collaborationsAvailable)
  const linkByApplication = new Map(links.map((link) => [link.application.id, link]))
  const progressByCampaign = collaborationsAvailable ? deliveryProgressByCampaign(links, asOfDate) : new Map<string, { completed: number; total: number }>()
  const deadlines = deadlineActions(campaigns, links, asOfDate)
  const actions = prioritizeActions([...deadlines.actions, ...applicationActions(applications, links)])
  const received = applications.filter((item) => receivedStatuses.has(item.status))
  const awaitingContentReviewIds = new Set(applications.filter(item => item.status === 'Submitted' && !linkByApplication.get(item.id)?.workflow.negotiation?.agreement).map(item => item.id))
  for (const link of links) if (link.workflow.deliverables.some(item => (!link.workflow.negotiation?.agreement || item.requiresApproval)
    && (item.state === 'submitted' || item.state === 'resubmitted'))) awaitingContentReviewIds.add(link.application.id)
  const ongoing = new Set(applications.filter((item) => isActiveCollaboration(item, linkByApplication.get(item.id))).map((item) => item.id))
  const campaignSummaries = buildCampaignSummaries(campaigns, applications, links, asOfDate, applicationsAvailable, progressByCampaign)
  const statusCounts: Record<CampaignStatus, number> = { Draft: 0, Open: 0, Active: 0, Completed: 0, Cancelled: 0, Archived: 0 }
  for (const campaign of campaigns) statusCounts[campaign.status] += 1
  const plannedRows = campaigns.map((campaign) => plannedDeliverableTotals(campaign).total)
  const plannedAvailable = campaigns.length === 0 || plannedRows.every((value) => value !== null)
  const budgetRows = campaigns.flatMap((campaign) => { const value = totalBudgetMoney(campaign); return value ? [value] : [] })
  const budgetsAvailable = campaigns.length === 0 || budgetRows.length === campaigns.length
  const budgets = sumMoneyByCurrency(budgetRows)
  const activitySourcesAvailable = campaignsAvailable && applicationsAvailable && collaborationsAvailable
  const activity = buildActivity(applications, links)
  const knownCreatorIds = new Set(Array.isArray(input.knownCreatorIds) ? input.knownCreatorIds.filter(validId) : [])
  const shortlisted = new Set(applications.filter((item) => item.status === 'Shortlisted').map((item) => item.creatorId))
  if (shortlistsAvailable) for (const creatorId of input.savedCreatorIds ?? []) if (validId(creatorId) && knownCreatorIds.has(creatorId)) shortlisted.add(creatorId)
  return {
    asOfDate,
    sources: {
      campaigns: campaignsAvailable ? 'available' : 'unavailable',
      applications: applicationsAvailable ? 'available' : 'unavailable',
      collaborations: collaborationsAvailable ? 'available' : 'unavailable',
      shortlists: shortlistsAvailable ? 'available' : 'unavailable',
      activity: activitySourcesAvailable ? 'available' : campaignsAvailable || applicationsAvailable || collaborationsAvailable ? 'partial' : 'unavailable',
    },
    summary: {
      activeCampaigns: metric(campaignsAvailable, campaigns.filter((item) => item.status === 'Open' || item.status === 'Active').length),
      draftCampaigns: metric(campaignsAvailable, statusCounts.Draft),
      publishedOpportunities: metric(campaignsAvailable, statusCounts.Open),
      plannedDeliverables: { value: campaignsAvailable && plannedAvailable ? plannedRows.reduce<number>((sum, value) => sum + (value ?? 0), 0) : null,
        availability: campaignsAvailable && plannedAvailable ? 'available' : 'unavailable' },
      shortlistedCreators: metric(applicationsAvailable && campaignsAvailable && shortlistsAvailable, shortlisted.size),
      receivedApplications: metric(applicationsAvailable && campaignsAvailable, received.length),
      applicationsAwaitingDecision: metric(applicationsAvailable && campaignsAvailable, applications.filter((item) => decisionStatuses.has(item.status)).length),
      acceptedApplications: metric(applicationsAvailable && campaignsAvailable, applications.filter((item) => item.status === 'Accepted').length),
      rejectedApplications: metric(applicationsAvailable && campaignsAvailable, applications.filter((item) => item.status === 'Rejected').length),
      ongoingCollaborations: metric(applicationsAvailable && campaignsAvailable, ongoing.size),
      awaitingContentReview: metric(applicationsAvailable && campaignsAvailable, awaitingContentReviewIds.size),
      upcomingDeadlines: metric(campaignsAvailable && applicationsAvailable && collaborationsAvailable, deadlines.upcoming),
      overdueCommitments: metric(campaignsAvailable && applicationsAvailable && collaborationsAvailable, deadlines.overdue),
    },
    campaigns: campaignSummaries,
    specifiedCampaignBudgets: { availability: campaignsAvailable && budgetsAvailable ? 'available' : 'unavailable', totals: budgets },
    actions,
    activity: activity.slice(0, 8),
  }
}

