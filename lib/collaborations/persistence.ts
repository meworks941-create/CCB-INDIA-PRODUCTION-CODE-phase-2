import type { Application, Campaign } from '../ccb-data'
import type { CollaborationRecord, ProfessionalDemoState } from '../professional-data'
import { isDateOnly, validTimezone } from './scheduling.ts'
import type { AvailabilityException, CollaborationAvailability, CollaborationWorkflow, ExplicitUnavailableInterval, LocalTimeInterval, ScheduledCommitment, SubmissionRecord, Weekday } from './contracts'
import { restoreWorkflow, syncAcceptedApplication } from './workflow.ts'

const weekdays: Weekday[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const deliverableStates = new Set(['pending', 'in-progress', 'submitted', 'changes-requested', 'resubmitted', 'approved', 'completed', 'published', 'cancelled'])
const deliverableTypes = new Set(['reel', 'feed-post', 'story', 'carousel', 'custom'])
const collaborationStates = new Set(['awaiting-agreement', 'confirmed', 'in-progress', 'completed', 'cancelled'])
const submissionStates = new Set(['submitted', 'resubmitted', 'changes-requested', 'approved', 'published', 'completed'])
const instantPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/i

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function validLegacyDeal(value: unknown): value is CollaborationRecord {
  if (!isObject(value)) return false
  const stringFields = ['id', 'title', 'brand', 'contact', 'contactEmail', 'category', 'deliverables', 'format', 'status', 'paymentTerms', 'startDate', 'endDate', 'draftDue', 'publishDue', 'reportingDue', 'usageRights', 'exclusivity', 'notes']
  const numberFields = ['proposed', 'negotiated', 'agreed', 'paid', 'expenses', 'hours', 'revisionLimit']
  return stringFields.every((key) => typeof value[key] === 'string') && ['CCB India', 'External'].includes(String(value.source)) && typeof value.creatorReported === 'boolean' && numberFields.every((key) => typeof value[key] === 'number' && Number.isFinite(value[key]))
}

function validInstant(value: unknown): value is string {
  return typeof value === 'string' && instantPattern.test(value) && Number.isFinite(Date.parse(value))
}

function validTime(value: unknown): value is string {
  const match = typeof value === 'string' ? /^(\d{2}):(\d{2})$/.exec(value) : null
  return !!match && Number(match[1]) < 24 && Number(match[2]) < 60
}

function validLocalIntervals(value: unknown): LocalTimeInterval[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value.filter((item): item is LocalTimeInterval => isObject(item) && validTime(item.start) && validTime(item.end) && item.start !== item.end)
}

function safeUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && !!url.hostname && !url.username && !url.password
  } catch { return false }
}

function validSubmission(value: unknown): value is SubmissionRecord {
  if (!isObject(value)) return false
  return typeof value.id === 'string' && typeof value.operationId === 'string' && safeUrl(value.url) && typeof value.notes === 'string' && validInstant(value.submittedAt) && Number.isInteger(value.version) && Number(value.version) > 0 && submissionStates.has(String(value.state)) && ['creator-submission', 'brand-review', 'manual-external-review', 'manual-publication'].includes(String(value.source))
}

function validDeliverable(value: unknown, collaborationId: string): boolean {
  if (!isObject(value)) return false
  return typeof value.id === 'string' && !!value.id && value.collaborationId === collaborationId && deliverableTypes.has(String(value.type)) && typeof value.title === 'string' && typeof value.requirements === 'string' && typeof value.description === 'string' && typeof value.mandatory === 'boolean' && typeof value.requiresApproval === 'boolean' && typeof value.requiresPublication === 'boolean' && deliverableStates.has(String(value.state)) && Array.isArray(value.dependencies) && value.dependencies.every((dependency) => isObject(dependency) && typeof dependency.deliverableId === 'string' && ['completed', 'approved', 'published'].includes(String(dependency.requires))) && Array.isArray(value.plannedIntervals) && value.plannedIntervals.every((interval) => isObject(interval) && validInstant(interval.startAt) && validInstant(interval.endAt) && Date.parse(interval.endAt) > Date.parse(interval.startAt) && ['confirmed', 'tentative'].includes(String(interval.certainty))) && Array.isArray(value.submissionHistory) && value.submissionHistory.every(validSubmission) && (value.dueDate === undefined || (typeof value.dueDate === 'string' && isDateOnly(value.dueDate))) && (value.estimatedEffortMinutes === undefined || (typeof value.estimatedEffortMinutes === 'number' && Number.isFinite(value.estimatedEffortMinutes) && value.estimatedEffortMinutes >= 0))
}

function validCommitment(value: unknown, collaborationId: string, ownerCreatorId: string): value is ScheduledCommitment {
  if (!isObject(value)) return false
  return typeof value.id === 'string' && !!value.id && value.collaborationId === collaborationId && value.ownerCreatorId === ownerCreatorId && validInstant(value.startAt) && validInstant(value.endAt) && Date.parse(value.endAt) > Date.parse(value.startAt) && ['confirmed', 'tentative'].includes(String(value.certainty)) && ['scheduled', 'completed', 'cancelled'].includes(String(value.state)) && (value.allocatedMinutes === undefined || (typeof value.allocatedMinutes === 'number' && Number.isFinite(value.allocatedMinutes) && value.allocatedMinutes >= 0)) && (value.deadlineDate === undefined || (typeof value.deadlineDate === 'string' && isDateOnly(value.deadlineDate)))
}

function safeWorkflow(value: unknown, record: CollaborationRecord, ownerCreatorId: string): CollaborationWorkflow | undefined {
  const workflow = restoreWorkflow(value, record)
  if (!workflow || workflow.ownerCreatorId !== ownerCreatorId || !collaborationStates.has(workflow.lifecycle) || !['accepted-application', 'manual-entry', 'legacy-demo'].includes(workflow.provenance)) return undefined
  const raw = value as Record<string, unknown>
  if (!validInstant(raw.createdAt) || !validInstant(raw.updatedAt) || !Number.isInteger(raw.revision) || Number(raw.revision) < 0) return undefined
  if (['confirmed', 'in-progress', 'completed'].includes(workflow.lifecycle) && !workflow.scopeConfirmed) return undefined
  if (workflow.sourceKind === 'internal' && (typeof workflow.brandId !== 'string' || !workflow.brandId.trim())) return undefined
  const deliverables = Array.isArray(raw.deliverables) ? raw.deliverables.filter((item) => validDeliverable(item, record.id)) : []
  const commitments = Array.isArray(raw.commitments) ? raw.commitments.filter((item): item is ScheduledCommitment => validCommitment(item, record.id, ownerCreatorId)) : []
  const history = Array.isArray(raw.history) ? raw.history.filter((event) => isObject(event) && typeof event.id === 'string' && typeof event.operationId === 'string' && typeof event.action === 'string' && validInstant(event.at) && isObject(event.actor) && ['creator', 'brand', 'system'].includes(String(event.actor.role)) && typeof event.actor.id === 'string') as CollaborationWorkflow['history'] : []
  return { ...workflow, deliverables, commitments, history }
}

export function restoreAvailabilitySettings(value: unknown, fallback: ProfessionalDemoState['availability']): ProfessionalDemoState['availability'] {
  if (!isObject(value)) return fallback
  const raw = value
  const availability: ProfessionalDemoState['availability'] = {
    ...fallback,
    maxConcurrent: typeof raw.maxConcurrent === 'number' && Number.isFinite(raw.maxConcurrent) && raw.maxConcurrent >= 0 ? Math.floor(raw.maxConcurrent) : fallback.maxConcurrent,
    preferredFormats: Array.isArray(raw.preferredFormats) ? raw.preferredFormats.filter((item): item is string => typeof item === 'string').slice(0, 20) : fallback.preferredFormats,
    preferredDuration: typeof raw.preferredDuration === 'string' ? raw.preferredDuration : fallback.preferredDuration,
    availableDays: Array.isArray(raw.availableDays) ? [...new Set(raw.availableDays.filter((item): item is string => typeof item === 'string' && weekdays.includes(item as Weekday)))] : fallback.availableDays,
    unavailableDates: Array.isArray(raw.unavailableDates) ? [...new Set(raw.unavailableDates.filter((item): item is string => typeof item === 'string' && isDateOnly(item)))].sort() : fallback.unavailableDates,
    status: ['Available', 'Limited', 'Unavailable'].includes(String(raw.status)) ? raw.status as ProfessionalDemoState['availability']['status'] : fallback.status,
  }
  if (typeof raw.timezone === 'string' && validTimezone(raw.timezone)) availability.timezone = raw.timezone
  if (isObject(raw.weeklyIntervals)) {
    const weekly: NonNullable<CollaborationAvailability['weeklyIntervals']> = {}
    for (const day of weekdays) {
      if (Object.hasOwn(raw.weeklyIntervals, day)) weekly[day] = validLocalIntervals(raw.weeklyIntervals[day]) ?? []
    }
    availability.weeklyIntervals = weekly
  }
  if (Array.isArray(raw.dateExceptions)) {
    const seen = new Set<string>()
    const exceptions: AvailabilityException[] = []
    for (const item of raw.dateExceptions) {
      if (!isObject(item) || typeof item.date !== 'string' || !isDateOnly(item.date) || seen.has(item.date) || !['available', 'partially-available', 'unavailable'].includes(String(item.state))) continue
      const intervals = item.intervals === undefined ? undefined : validLocalIntervals(item.intervals)
      if (item.intervals !== undefined && !intervals) continue
      if (item.state === 'partially-available' && !intervals?.length) continue
      seen.add(item.date)
      exceptions.push({ date: item.date, state: item.state as AvailabilityException['state'], ...(intervals ? { intervals } : {}), ...(typeof item.privateReason === 'string' ? { privateReason: item.privateReason.slice(0, 500) } : {}) })
    }
    availability.dateExceptions = exceptions
  }
  if (Array.isArray(raw.unavailableIntervals)) availability.unavailableIntervals = raw.unavailableIntervals.filter((item): item is ExplicitUnavailableInterval => isObject(item) && validInstant(item.startAt) && validInstant(item.endAt) && Date.parse(item.endAt) > Date.parse(item.startAt)).map((item) => ({ startAt: item.startAt, endAt: item.endAt, ...(typeof item.privateReason === 'string' ? { privateReason: item.privateReason.slice(0, 500) } : {}) }))
  for (const key of ['bufferBeforeMinutes', 'bufferAfterMinutes', 'maxDailyWorkMinutes', 'maxWeeklyWorkMinutes'] as const) {
    const candidate = raw[key]
    if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 0) availability[key] = Math.min(candidate, 1_000_000)
  }
  return availability
}

/** Restores C13 extensions without discarding existing local business records, then idempotently catches up accepted applications. */
export function restoreC13ProfessionalState(input: {
  professional: ProfessionalDemoState
  ownerCreatorId: string
  applications: readonly Application[]
  campaigns: readonly Campaign[]
  fallbackAvailability: ProfessionalDemoState['availability']
  at: string
}): ProfessionalDemoState {
  const recoverableApplications = new Set(input.applications.filter((application) => application.creatorId === input.ownerCreatorId && ['Accepted', 'Negotiating', 'Agreement sent', 'In progress', 'Submitted', 'Revision requested', 'Approved', 'Published', 'Completed'].includes(application.status)).map((application) => application.id))
  const deals = (Array.isArray(input.professional.deals) ? input.professional.deals : []).flatMap((candidate) => {
    if (!validLegacyDeal(candidate)) return []
    const deal = candidate
    if (!deal.workflow) return [deal]
    const workflow = safeWorkflow(deal.workflow, deal, input.ownerCreatorId)
    if (workflow) return [{ ...deal, workflow }]
    if (deal.source === 'CCB India' && deal.applicationId && recoverableApplications.has(deal.applicationId)) return [{ ...deal, workflow: undefined }]
    return []
  })
  const availability = restoreAvailabilitySettings(input.professional.availability, input.fallbackAvailability)
  const campaignById = new Map(input.campaigns.map((campaign) => [campaign.id, campaign]))
  const synchronizedDeals = input.applications.reduce((current, application) => syncAcceptedApplication(current, application, campaignById.get(application.campaignId), input.ownerCreatorId, input.at), deals)
  return { ...input.professional, deals: synchronizedDeals, availability }
}
