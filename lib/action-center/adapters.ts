import type { Application, Campaign, ContentItem } from '../ccb-data.ts'
import type { CollaborationRecord, ProfessionalDemoState } from '../professional-data.ts'
import { readPlanner, weekStart } from '../growth-planner/planner.ts'
import { readExperiments } from '../content-experiments/contracts.ts'
import { forAccount, type StudioState } from '../content-studio/storage.ts'
import { isDateOnly, localDateAt, addDateDays, weekdayForDate, validTimezone, detectSchedulingConflicts, assessCapacity } from '../collaborations/scheduling.ts'
import { prioritizeDeadlines } from '../collaborations/workflow.ts'
import { initialPortfolioSettings, validatePortfolio } from '../portfolio-projection.ts'
import type { PortfolioProfile } from '../portfolio-data.ts'
import { reportCollaborations } from '../campaign-reporting/report.ts'
import type { ReportSettings } from '../campaign-reporting/settings.ts'
import type { ActionCandidate } from './contracts.ts'

const dateOnly = (value: unknown): value is string => typeof value === 'string' && isDateOnly(value)
const action = (candidate: ActionCandidate) => candidate

export type ActionSources = {
  ownerId: string
  now: string
  professional: ProfessionalDemoState
  applications: readonly Application[]
  campaigns: readonly Campaign[]
  content: readonly ContentItem[]
  studio: StudioState
  portfolio: PortfolioProfile
  reportSettings?: readonly ReportSettings[]
}

function plannerActions(input: ActionSources, timezone: string, today: string): ActionCandidate[] {
  const planner = readPlanner(input.professional.growthPlanner)
  const output: ActionCandidate[] = []
  for (const plan of planner.plans) {
    if (plan.account !== input.ownerId) continue
    for (const activity of plan.actions) {
      if (activity.complete || activity.cancelled || activity.id.startsWith('improve:')) continue
      // Keep overdue incomplete plan actions visible until their authoritative plan is updated.
      output.push(action({ ownerId: input.ownerId, source: 'C08', entityType: 'planned-activity', entityId: `${plan.week}:${activity.id}`,
        occurrenceId: plan.week, kind: 'planned-activity', title: activity.title, description: activity.description,
        actionability: 'creator-action', deadline: activity.date, timezone, destination: 'Growth & experiments', sourceRevision: `${plan.week}:${activity.complete}` }))
    }
  }
  for (const goal of planner.goals) {
    if (goal.account !== input.ownerId || goal.completedAt || goal.deadline < today || goal.deadline > (addDateDays(today, 7) ?? today)) continue
    output.push(action({ ownerId: input.ownerId, source: 'C08', entityType: 'growth-goal', entityId: goal.id, kind: 'goal-check-in', title: 'Review your growth goal before its target date',
      description: 'Check your latest progress and decide whether the goal still reflects your plan.', actionability: 'creator-action', deadline: goal.deadline,
      timezone, destination: 'Growth & experiments', sourceRevision: `${goal.deadline}:${goal.completedAt ?? 'active'}` }))
  }
  return output
}

function experimentActions(input: ActionSources, timezone: string, today: string): ActionCandidate[] {
  const state = input.professional.experimentLab
  const experiments = readExperiments(state)
  return experiments.flatMap(experiment => {
    if (experiment.account !== input.ownerId || experiment.status !== 'collecting') return []
    const counts = new Map<string, number>([['A', 0], ['B', 0]])
    for (const assignment of experiment.assignments) counts.set(assignment.group, (counts.get(assignment.group) ?? 0) + 1)
    // Evidence absence alone is not a notification. A started, in-window collection with an unfilled arm is actionable.
    const needsInput = experiment.assignments.length > 0 && experiment.end >= today &&
      (counts.get('A')! < experiment.target || counts.get('B')! < experiment.target)
    if (!needsInput) return []
    return [action({ ownerId: input.ownerId, source: 'C09', entityType: 'experiment', entityId: experiment.id, kind: 'collect-experiment-observations',
      title: 'Continue your experiment plan', description: 'Add the next planned observation in the Content Experiment Lab.', actionability: 'creator-action',
      deadline: experiment.end, timezone, destination: 'Growth & experiments', sourceRevision: `r${experiment.revision}:${experiment.status}` })]
  })
}

function studioActions(input: ActionSources, timezone: string, today: string, c13ContentIds: Set<string>): ActionCandidate[] {
  const output: ActionCandidate[] = []
  for (const item of input.content) {
    if (item.approvalStatus === 'Revision requested' && !c13ContentIds.has(item.id)) {
      const occurrence = [...(item.approvalHistory ?? [])].reverse().find(event => event.status === 'Revision requested')
      output.push(action({ ownerId: input.ownerId, source: 'C11', entityType: 'content-item', entityId: item.id, kind: 'content-revision',
        occurrenceId: occurrence?.at ?? `state-${item.approvalHistory?.length ?? 0}`, title: 'Your content needs changes',
        description: 'Review the current feedback in Content Studio before resubmitting.', actionability: 'creator-action', deadline: item.date && dateOnly(item.date) ? item.date : undefined,
        timezone, destination: 'Content Studio', sourceRevision: occurrence?.at ?? item.approvalStatus }))
    } else if (item.approvalStatus === 'Pending review' && !c13ContentIds.has(item.id)) {
      const occurrence = [...(item.approvalHistory ?? [])].reverse().find(event => event.status === 'Pending review')
      output.push(action({ ownerId: input.ownerId, source: 'C11', entityType: 'content-item', entityId: item.id, kind: 'content-awaiting-review',
        occurrenceId: occurrence?.at ?? 'current', title: 'Your content is awaiting review', description: 'This submission is with the reviewer.', actionability: 'awaiting',
        destination: 'Content Studio', sourceRevision: occurrence?.at ?? item.approvalStatus }))
    }
    if (item.status !== 'Scheduled' || !dateOnly(item.date)) continue
    const overdue = item.date < today
    output.push(action({ ownerId: input.ownerId, source: 'C11', entityType: 'content-item', entityId: item.id,
      occurrenceId: `${item.date}:${item.time ?? ''}`, kind: overdue ? 'scheduled-status-check' : 'scheduled-content',
      title: overdue ? 'Review a past planned post' : 'A planned post is coming up',
      description: overdue ? 'The planned date has passed. Check its current status in Content Studio; this record does not confirm publication.' : 'Review the planned post details in your content calendar. A scheduled status does not confirm live publication.',
      actionability: 'creator-action', deadline: item.date, timezone, destination: 'Content Calendar', sourceRevision: `${item.status}:${item.date}:${item.time ?? ''}` }))
  }
  for (const activity of forAccount(input.studio, input.ownerId).history) {
    if (activity.status !== 'failed' && activity.status !== 'unknown') continue
    output.push(action({ ownerId: input.ownerId, source: 'C11', entityType: 'publishing-attempt', entityId: activity.id,
      occurrenceId: `${activity.updatedAt}:${activity.status}`, kind: activity.status === 'unknown' ? 'publishing-verification' : 'publishing-failure',
      title: activity.status === 'unknown' ? 'Check the demo publishing result' : 'Review a demo publishing issue',
      description: activity.status === 'unknown' ? 'The publishing outcome was not confirmed. Verify its state in Content Studio.' : 'A demo publishing attempt did not complete. Review the item in Content Studio.',
      actionability: 'creator-action', timezone, destination: 'Content Studio', sourceRevision: `${activity.updatedAt}:${activity.status}` }))
  }
  return output
}

function applicationActions(input: ActionSources): ActionCandidate[] {
  const eligible = input.applications.filter(application => application.creatorId === input.ownerId)
  const c13Applications = new Set(input.professional.deals.filter(deal => deal.workflow?.ownerCreatorId === input.ownerId && deal.applicationId).map(deal => deal.applicationId!))
  const appliedCampaignIds = new Set(eligible.map(application => application.campaignId))
  const campaignsById = new Map(input.campaigns.map(campaign => [campaign.id, campaign]))
  const output: ActionCandidate[] = []
  for (const application of eligible) {
    const latest = application.stageHistory?.filter(event => Number.isFinite(Date.parse(event.at))).at(-1)
    const actionability = ['Invited', 'Accepted', 'Agreement sent', 'In progress', 'Revision requested'].includes(application.status) ? 'creator-action' as const :
      ['Under review', 'Shortlisted', 'Negotiating', 'Submitted', 'Published'].includes(application.status) ? 'awaiting' as const : null
    if (!actionability || (c13Applications.has(application.id) && ['In progress', 'Submitted', 'Revision requested', 'Published'].includes(application.status))) continue
    const labels: Partial<Record<Application['status'], [string, string]>> = {
      Invited: ['Review your creator invitation', 'Accept or decline the invitation from My Applications.'],
      Accepted: ['Your application was accepted', 'Continue the next step from My Applications.'],
      'Agreement sent': ['Review the collaboration agreement', 'Confirm the agreed terms from My Applications.'],
      'In progress': ['Continue your accepted collaboration', 'Open My Applications to review the next workflow step.'],
      'Revision requested': ['Your application needs a revision', 'Review the request and resubmit through the existing workflow.'],
      'Under review': ['Your application is with the brand', 'The brand is reviewing this application.'],
      Shortlisted: ['Your application was shortlisted', 'The brand is reviewing its next step.'],
      Negotiating: ['A collaboration is awaiting a brand response', 'Review the current application status when the brand responds.'],
      Submitted: ['Your application submission is awaiting review', 'The brand has not recorded its decision yet.'],
      Published: ['Your published collaboration is awaiting completion', 'The brand still needs to confirm the final workflow step.'],
    }
    const [title, description] = labels[application.status] ?? ['Review your application', 'Open My Applications to review its current status.']
    output.push(action({ ownerId: input.ownerId, source: 'C12', entityType: 'application', entityId: application.id,
      occurrenceId: latest?.at ?? application.status, kind: `application-${application.status.toLowerCase().replaceAll(' ', '-')}`,
      title, description, actionability, destination: 'My Applications', sourceRevision: `${application.status}:${latest?.at ?? ''}` }))
  }
  for (const opportunityId of input.professional.savedOpportunityIds) {
    const campaign = campaignsById.get(opportunityId)
    if (!campaign || campaign.status !== 'Open' || !dateOnly(campaign.deadline) || appliedCampaignIds.has(campaign.id)) continue
    const today = localDateAt(input.now, input.professional.availability.timezone ?? 'Asia/Kolkata')
    if (!today || campaign.deadline < today || campaign.deadline > (addDateDays(today, 7) ?? today)) continue
    output.push(action({ ownerId: input.ownerId, source: 'C12', entityType: 'saved-opportunity', entityId: campaign.id, kind: 'saved-opportunity-deadline',
      title: 'A saved opportunity is nearing its deadline', description: 'Review the listing and its current eligibility before applying.', actionability: 'informational',
      deadline: campaign.deadline, timezone: input.professional.availability.timezone, destination: 'Brand Opportunities', sourceRevision: campaign.deadline }))
  }
  return output
}

function collaborationActions(input: ActionSources, timezone: string, today: string): ActionCandidate[] {
  const records = input.professional.deals.filter(record => record.workflow?.ownerCreatorId === input.ownerId &&
    record.workflow.scopeConfirmed && !['cancelled', 'completed'].includes(record.workflow.lifecycle))
  const recordsById = new Map(records.map(record => [record.id, record]))
  const deliverablesByKey = new Map(records.flatMap(record => (record.workflow?.deliverables ?? []).map(deliverable => [`${record.id}/${deliverable.id}`, deliverable] as const)))
  const priorities = prioritizeDeadlines(records, today, timezone, input.ownerId)
  const output: ActionCandidate[] = priorities.map(priority => {
    const record = recordsById.get(priority.collaborationId)!
    const deliverable = deliverablesByKey.get(`${priority.collaborationId}/${priority.deliverableId}`)!
    const revision = deliverable.state === 'changes-requested' ? [...deliverable.submissionHistory].reverse().find(item => item.state === 'changes-requested') : undefined
    const isRevision = deliverable.state === 'changes-requested'
    const waiting = priority.urgency === 'awaiting-review'
    const blocked = priority.urgency === 'blocked'
    return action({ ownerId: input.ownerId, source: 'C13', entityType: 'deliverable', entityId: `${record.id}/${deliverable.id}`,
      ...(isRevision ? { occurrenceId: revision?.id ?? `revision-${record.workflow!.revision}` } : {}), kind: isRevision ? 'deliverable-revision' : 'deliverable-deadline',
      title: isRevision ? 'Your deliverable requires changes' : waiting ? 'Your submission is awaiting brand review' : blocked ? 'A deliverable is blocked' : 'A collaboration deliverable needs attention',
      description: isRevision ? 'Review the requested changes in Collaborations before resubmitting.' : waiting ? 'The submitted work is with the reviewer.' :
        blocked ? 'A prerequisite must be resolved before this deliverable can move forward.' : 'Open Collaborations to review the next agreed deliverable step.',
      actionability: waiting ? 'awaiting' : blocked ? 'blocked' : 'creator-action', ...(priority.deadline ? { deadline: priority.deadline } : {}), timezone,
      sourcePriority: ({ overdue: 0, 'due-today': 1, upcoming: 2, 'deadline-not-set': 4, blocked: 3, 'awaiting-review': 5, terminal: 9 })[priority.urgency],
      critical: priority.urgency === 'overdue' && priority.actionable, destination: 'Collaborations', sourceRevision: `workflow-${record.workflow!.revision}:${deliverable.state}` })
  })
  const commitments = records.flatMap(record => record.workflow?.commitments ?? [])
  const deliverables = records.flatMap(record => record.workflow?.deliverables ?? [])
  const conflicts = detectSchedulingConflicts({ commitments, deliverables, availabilityByCreator: { [input.ownerId]: input.professional.availability } })
  const conflictTitles: Record<string, string> = {
    'unavailable-time': 'Scheduled work overlaps unavailable time', 'outside-availability': 'Scheduled work falls outside your availability',
    'after-deadline': 'Scheduled work falls after its deadline', 'commitment-overlap': 'Two scheduled commitments overlap', 'tentative-overlap': 'Tentative commitments may overlap',
  }
  for (const conflict of conflicts) {
    const title = conflictTitles[conflict.kind]
    if (!title || !conflict.collaborationIds.some(id => records.some(record => record.id === id))) continue
    const ids = [...conflict.commitmentIds].sort().join(',')
    output.push(action({ ownerId: input.ownerId, source: 'C13', entityType: 'schedule-conflict', entityId: conflict.kind, occurrenceId: ids,
      kind: 'schedule-conflict', title, description: 'Review the affected schedule in Collaborations. Your availability details remain private.',
      actionability: conflict.severity === 'blocking' ? 'blocked' : 'creator-action', sourcePriority: conflict.severity === 'blocking' ? 1 : 4,
      critical: conflict.severity === 'blocking', destination: 'Collaborations', sourceRevision: ids }))
  }
  const zone = validTimezone(timezone) ? timezone : 'Asia/Kolkata'
  const date = weekdayForDate(today)
  const offset = date ? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].indexOf(date) : 0
  const start = addDateDays(today, -Math.max(0, offset)) ?? today
  const end = addDateDays(start, 6) ?? start
  const capacity = assessCapacity({ collaborations: records, ownerCreatorId: input.ownerId, availability: input.professional.availability,
    startDate: start, endDateInclusive: end, timezone: zone })
  if ((capacity.weekly?.overloadMinutes ?? 0) > 0 || (capacity.activeCollaborations.excess ?? 0) > 0) {
    output.push(action({ ownerId: input.ownerId, source: 'C13', entityType: 'weekly-capacity', entityId: start, occurrenceId: start, kind: 'capacity-warning',
      title: 'Your scheduled workload exceeds a saved limit', description: 'Review your commitments and capacity settings in Collaborations.',
      actionability: 'blocked', sourcePriority: 1, critical: true, destination: 'Collaborations', sourceRevision: `${capacity.weekly?.overloadMinutes ?? 0}:${capacity.activeCollaborations.excess ?? 0}` }))
  }
  return output
}

function portfolioActions(input: ActionSources): ActionCandidate[] {
  const disclosure = input.portfolio.disclosure ?? initialPortfolioSettings(input.ownerId)
  if (disclosure.ownerId !== input.ownerId) return []
  const validation = validatePortfolio(input.portfolio, disclosure.selectedSections)
  if (validation.valid) return []
  const issueKey = [...validation.missingRequired, ...validation.invalid].sort().join(',') || 'portfolio-configuration'
  return [action({ ownerId: input.ownerId, source: 'C14', entityType: 'portfolio', entityId: input.ownerId, occurrenceId: issueKey,
    kind: 'portfolio-validation', title: 'Review your portfolio before publishing',
    description: 'Open Portfolio Builder to check its required profile and publication settings.', actionability: 'creator-action',
    destination: 'My Portfolio', sourceRevision: issueKey })]
}

function reportActions(input: ActionSources): ActionCandidate[] {
  const eligible = new Set(reportCollaborations(input.professional.deals, input.ownerId).map(record => record.id))
  return (input.reportSettings ?? []).flatMap(report => {
    if (report.ownerId !== input.ownerId || report.shared !== true || eligible.has(report.collaborationId)) return []
    return [action({ ownerId: input.ownerId, source: 'C15', entityType: 'campaign-report', entityId: report.id, kind: 'saved-report-eligibility',
      title: 'Review a saved campaign report', description: 'Its collaboration is no longer eligible for the saved report configuration.',
      actionability: 'creator-action', destination: 'Reports', sourceRevision: `${report.updatedAt}:${report.collaborationId}` })]
  })
}

/** Adapter composition is the only place that knows the source record shapes. */
export function extractCreatorActions(input: ActionSources): ActionCandidate[] {
  if (!Number.isFinite(Date.parse(input.now)) || !input.ownerId.trim()) return []
  const timezone = input.professional.availability.timezone && validTimezone(input.professional.availability.timezone) ? input.professional.availability.timezone : 'Asia/Kolkata'
  const today = localDateAt(input.now, timezone)
  if (!today) return []
  const c13ContentIds = new Set(input.professional.deals.filter(deal => deal.workflow?.ownerCreatorId === input.ownerId)
    .flatMap(deal => deal.workflow?.deliverables.flatMap(deliverable => deliverable.submissionHistory.map(submission => submission.contentItemId).filter((id): id is string => !!id)) ?? []))
  return [
    ...plannerActions(input, timezone, today), ...experimentActions(input, timezone, today),
    ...studioActions(input, timezone, today, c13ContentIds), ...applicationActions(input),
    ...collaborationActions(input, timezone, today), ...portfolioActions(input), ...reportActions(input),
  ]
}
