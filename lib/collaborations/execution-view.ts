import type { Application, Campaign } from '../ccb-data'
import type { CollaborationRecord } from '../professional-data'
import type { C13Actor, CollaborationDeliverable, SubmissionRecord } from './contracts'
import { currentSubmission, executionCompletion, executionInstant, executionReference, fulfilled, resolveExecutionAgreement, resolveExecutionUnits, revisionsFor, type ExecutionContext } from './execution.ts'
import { isDateOnly, localDateAt } from './scheduling.ts'
import { validateDependencies } from './workflow.ts'
import { quantile } from '../content-intelligence/statistics.ts'
import { projectExecutionPerformance, type ExecutionEvidence } from './execution-performance.ts'
import { transitionCampaign } from '../campaigns/lifecycle.ts'

function uniqueIndex<T extends { id: string }>(rows: readonly T[]) {
  const index = new Map<string, T | null>()
  for (const row of rows) index.set(row.id, index.has(row.id) ? null : row)
  return index
}

export function indexExecution(campaigns: readonly Campaign[], applications: readonly Application[], records: readonly CollaborationRecord[]) {
  const byApplication = new Map<string, CollaborationRecord | null>()
  for (const record of records) if (record.applicationId) byApplication.set(record.applicationId, byApplication.has(record.applicationId) ? null : record)
  return { campaigns: uniqueIndex(campaigns), applications: uniqueIndex(applications), records: uniqueIndex(records), byApplication }
}

export function executionContext(index: ReturnType<typeof indexExecution>, recordId: string, actor: C13Actor): ExecutionContext | null {
  const record = index.records.get(recordId)
  const application = record?.applicationId && index.applications.get(record.applicationId)
  const campaign = record?.campaignId && index.campaigns.get(record.campaignId)
  return record && application && campaign && index.byApplication.get(application.id) === record ? { record, application, campaign, actor } : null
}

export function completeExecutionCampaign(input: Omit<Parameters<typeof transitionCampaign>[0], 'nextStatus'>, records: readonly CollaborationRecord[]) {
  const index = indexExecution(input.campaigns, input.applications ?? [], records)
  const campaign = index.campaigns.get(input.campaignId)
  const actor = { role: 'brand' as const, id: input.requesterBrand }
  if (campaign?.brand === input.requesterBrand && campaign.status !== 'Completed') {
    for (const record of records) {
      if (record.campaignId !== campaign.id || !record.workflow?.negotiation?.agreement) continue
      const context = executionContext(index, record.id, actor)
      const agreement = context && resolveExecutionAgreement(context)
      const units = agreement && resolveExecutionUnits(record, agreement)
      if (record.workflow.lifecycle !== 'completed' || !units || !executionCompletion(units)) {
        return { ok: false as const, reason: 'agreed-work-incomplete' as const, campaigns: [...input.campaigns], issues: undefined }
      }
    }
  }
  return transitionCampaign({ ...input, nextStatus: 'Completed' })
}

export function deadlineStatus(deadline: string | undefined, now: string, zone: string, satisfiedAt?: string) {
  if (!deadline || !executionInstant(now)) return { status: 'unavailable' as const, lateness: null, remaining: null }
  const dateOnly = isDateOnly(deadline)
  const delta = (at: string) => {
    if (!executionInstant(at)) return null
    const day = dateOnly ? localDateAt(at, zone) : null
    if (dateOnly && !day || !dateOnly && !executionInstant(deadline)) return null
    return dateOnly ? (Date.parse(deadline) - Date.parse(day!)) / 86_400_000 : Date.parse(deadline) - Date.parse(at)
  }
  const remaining = delta(now)
  if (remaining === null) return { status: 'unavailable' as const, lateness: null, remaining: null }
  if (satisfiedAt) {
    const observed = delta(satisfiedAt)
    return { status: 'satisfied' as const, lateness: observed === null ? null : Math.max(0, -observed), remaining: null }
  }
  const approaching = dateOnly ? 3 : 3 * 86_400_000
  return { status: remaining < 0 ? 'overdue' as const : remaining <= approaching ? 'approaching' as const : 'on-track' as const,
    lateness: Math.max(0, -remaining), remaining }
}

const percent = (count: number, total: number) => total > 0 ? count / total * 100 : null
function occurred(event: SubmissionRecord, nowMs: number) {
  return executionInstant(event.submittedAt) && Date.parse(event.submittedAt) <= nowMs
}

export function executionMeasures(units: readonly CollaborationDeliverable[], now: string, timezone: string, assignedAt?: string, closed = false) {
  let submitted = 0, approved = 0, completed = 0, published = 0, due = 0, onTime = 0, timed = 0
  let timedCompletion = 0, onTimeCompletion = 0, reviewed = 0, revised = 0
  const turnaround: number[] = []
  const nowMs = Date.parse(now)
  const blocked = new Set(validateDependencies(units).errors.map(error => error.deliverableId))
  const reportingDay = localDateAt(now, timezone)
  const deadlines = new Map<string, ReturnType<typeof deadlineStatus>>()
  const assessDeadline = (deadline: string | undefined, at?: string) => {
    const key = JSON.stringify([deadline, at])
    const result = deadlines.get(key)
    if (result) return result
    const assessment = deadlineStatus(deadline, now, timezone, at)
    deadlines.set(key, assessment)
    return assessment
  }
  const rows = units.map(unit => {
    const submissions = new Map<number, SubmissionRecord>()
    const reviews: SubmissionRecord[] = []
    let publication: SubmissionRecord | undefined
    for (const event of unit.submissionHistory) {
      if (!occurred(event, nowMs)) continue
      if (event.source === 'creator-submission' && executionReference(event.url)) submissions.set(event.version, event)
      if (event.source === 'brand-review') reviews.push(event)
      if (event.source === 'manual-publication' && executionReference(event.url)) publication = event
    }
    const first = submissions.values().next().value
    const current = currentSubmission(unit)
    const currentReview = reviews.findLast(event => event.version === current?.version && (!event.reviewedSubmissionId || event.reviewedSubmissionId === current?.id))
    const isApproved = currentReview?.state === 'approved'
    const done = fulfilled(unit)
    if (first) submitted++
    if (isApproved) approved++
    if (done) completed++
    if (unit.state === 'published' && publication?.version === current?.version) published++
    const completionAt = done ? unit.completedAt ?? currentReview?.submittedAt : undefined
    const delivery = assessDeadline(unit.dueDate, completionAt)
    const submission = first ? assessDeadline(unit.dueDate, first.submittedAt) : delivery
    if (unit.state !== 'cancelled' && unit.dueDate && reportingDay && unit.dueDate < reportingDay) {
      due++
      if (first && submission.lateness !== null || !first && unit.state !== 'completed' && unit.state !== 'published') {
        timed++
        if (first && submission.lateness === 0) onTime++
      }
      if (completionAt && delivery.lateness !== null) {
        timedCompletion++
        if (delivery.lateness === 0) onTimeCompletion++
      }
      const observedReviews = reviews.filter(event => {
        const source = submissions.get(event.version)
        if (!source || event.reviewedSubmissionId && event.reviewedSubmissionId !== source.id) return false
        const elapsed = Date.parse(event.submittedAt) - Date.parse(source.submittedAt)
        if (elapsed < 0) return false
        turnaround.push(elapsed / 3_600_000)
        return true
      })
      if (observedReviews.length) reviewed++
      if (observedReviews.some(event => event.state === 'changes-requested')) revised++
    }
    const needsReview = unit.requiresApproval && ['submitted', 'resubmitted'].includes(unit.state)
    const next = done ? 'fulfilled' : closed || unit.state === 'cancelled' ? 'cancelled' : blocked.has(unit.id) ? 'dependency'
      : needsReview ? 'review' : unit.state === 'changes-requested' ? 'revision' : !first ? 'submission'
        : unit.requiresPublication ? 'publication' : 'delivery'
    const enteredAt = next === 'review' ? current?.submittedAt : next === 'revision' ? currentReview?.submittedAt
      : next === 'publication' || next === 'delivery' ? currentReview?.submittedAt ?? current?.submittedAt
        : next === 'submission' ? assignedAt : undefined
    const elapsed = enteredAt && executionInstant(enteredAt) ? nowMs - Date.parse(enteredAt) : NaN
    const deadline = done || closed || unit.state === 'cancelled' ? 'closed' : next === 'submission' ? submission.status
      : next === 'publication' || next === 'delivery' ? delivery.status : 'unavailable'
    return { unit, current, currentReview, next, deadline, deliveryStatus: done || closed || unit.state === 'cancelled' ? 'closed' : delivery.status,
      deliveryLateness: done ? delivery.lateness : null,
      pendingHours: Number.isFinite(elapsed) && elapsed >= 0 ? elapsed / 3_600_000 : null }
  })
  const total = units.length
  turnaround.sort((a, b) => a - b)
  return { rows, progress: { total, submitted, approved, completed, published, fulfillment: percent(completed, total), submission: percent(submitted, total), approval: percent(approved, total) },
    reliability: { due, timed, onTime, punctuality: percent(onTime, timed), timedCompletion, onTimeCompletion,
      completionPunctuality: percent(onTimeCompletion, timedCompletion), reviewed, revised, revisionIncidence: percent(revised, reviewed),
      reviewMedianHours: quantile(turnaround, .5), reviewQ1Hours: quantile(turnaround, .25), reviewQ3Hours: quantile(turnaround, .75), reviewCount: turnaround.length } }
}

function visibleEvent(event: SubmissionRecord) {
  return { id: event.id, version: event.version, at: event.submittedAt, state: event.state, source: event.source,
    reference: executionReference(event.url), notes: event.notes, feedback: event.reviewerNote, reviewedSubmissionId: event.reviewedSubmissionId }
}

export function projectExecution(context: ExecutionContext, now: string, evidence?: ExecutionEvidence) {
  const agreement = resolveExecutionAgreement(context)
  if (!agreement) return null
  const { record, application, campaign } = context
  const flow = record.workflow!
  const units = resolveExecutionUnits(record, agreement)
  if (!units) return null
  return {...projectExecutionUnits({
    id:record.id,campaignId:campaign.id,campaign:record.title,brand:agreement.brandId,creator:application.creator,
    timezone:agreement.terms.timezone,lifecycle:flow.lifecycle,revision:flow.revision,campaignStatus:campaign.status,
    agreementVersion:agreement.offerVersion,currency:agreement.terms.currency,amount:agreement.terms.amount.minorUnits,
    allowance:agreement.terms.revisionAllowance,acceptedAt:agreement.acceptedAt
  },units,now),performance:projectExecutionPerformance(context,now,evidence)}
}

export type ExecutionHeader={id:string;campaignId:string;campaign:string;brand:string;creator:string;timezone:string;
 lifecycle:NonNullable<CollaborationRecord['workflow']>['lifecycle'];revision:number;campaignStatus:Campaign['status'];
 agreementVersion:number;currency:string;amount:number;allowance:number;acceptedAt:string}
export function projectExecutionUnits(header:ExecutionHeader,units:CollaborationDeliverable[],now:string){
  const {rows,progress,reliability}=executionMeasures(units,now,header.timezone,header.acceptedAt,header.lifecycle==='cancelled'||header.campaignStatus==='Cancelled')
  const bottlenecks: Record<string, number> = {}
  let overdue = 0
  for (const row of rows) {
    bottlenecks[row.next] = (bottlenecks[row.next] ?? 0) + 1
    if (row.deadline === 'overdue') overdue++
  }
  return { ...header, completionEligible:header.lifecycle==='in-progress' && executionCompletion(units),
    progress, reliability, bottlenecks, overdue, revisions: revisionsFor(units, header.allowance),
    units: rows.map(({ unit, current, currentReview, ...computed }) => ({
      ...computed, id: unit.id, title: unit.title, format: unit.type, requirements: unit.requirements, dueDate: unit.dueDate,
      state: unit.state, requiresApproval: unit.requiresApproval, requiresPublication: unit.requiresPublication,
      current: current && visibleEvent(current), feedback: currentReview?.reviewerNote,
      history: unit.submissionHistory.map(visibleEvent),
    })) }
}
export type ExecutionView = NonNullable<ReturnType<typeof projectExecution>>
