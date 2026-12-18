import type { Application, ApplicationStatus, Campaign } from '../ccb-data'
import type { CollaborationRecord } from '../professional-data'
import { isDateOnly, localDateAt, validTimezone } from './scheduling.ts'
import type { C13Actor, CollaborationDeliverable, CollaborationLifecycle, CollaborationProgress, CollaborationWorkflow, DeadlinePriority, DependencyValidation, DeliverableState, DomainResult, SubmissionRecord, WorkflowEvent } from './contracts'
import { emptyNegotiation, restoreNegotiation } from './negotiation.ts'

const ACTIVE_APPLICATION_STAGES = new Set<ApplicationStatus>(['Accepted', 'Negotiating', 'Agreement sent', 'In progress', 'Submitted', 'Revision requested', 'Approved', 'Published', 'Completed'])
const COMPLETE_STATES = new Set<DeliverableState>(['completed', 'approved', 'published'])
const noopResult = <T>(value: T): DomainResult<T> => ({ ok: true, value })
const rejection = <T>(reason: string, failures?: string[]): DomainResult<T> => ({ ok: false, reason, ...(failures?.length ? { failures } : {}) })
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/i

function validTimestamp(value: string): boolean {
  return ISO_TIMESTAMP.test(value) && Number.isFinite(Date.parse(value)) && isDateOnly(value.slice(0, 10))
}

function addEvent(workflow: CollaborationWorkflow, actor: C13Actor, action: string, operationId: string, at: string, from?: CollaborationLifecycle | DeliverableState, to?: CollaborationLifecycle | DeliverableState, note?: string): CollaborationWorkflow {
  const event: WorkflowEvent = { id: `event-${operationId}`, operationId, actor, action, at, ...(from ? { from } : {}), ...(to ? { to } : {}), ...(note ? { note } : {}) }
  return { ...workflow, revision: workflow.revision + 1, updatedAt: at, lastOperationId: operationId, history: [...workflow.history, event] }
}

function owns(record: CollaborationRecord, actor: C13Actor): boolean {
  const workflow = record.workflow
  if (!workflow) return false
  if (actor.role === 'creator') return actor.id === workflow.ownerCreatorId
  if (actor.role === 'brand') return workflow.sourceKind === 'internal' && !!workflow.brandId && actor.id === workflow.brandId
  return actor.role === 'system' && actor.id === 'c13-application-adapter'
}

export function emptyWorkflow(input: { ownerCreatorId: string; sourceKind: 'internal' | 'external'; brandId?: string; opportunityId?: string; provenance: CollaborationWorkflow['provenance']; at: string }): CollaborationWorkflow {
  return { version: 1, ownerCreatorId: input.ownerCreatorId, ...(input.brandId ? { brandId: input.brandId } : {}), ...(input.opportunityId ? { opportunityId: input.opportunityId } : {}), sourceKind: input.sourceKind, provenance: input.provenance, lifecycle: 'awaiting-agreement', scopeConfirmed: false, createdAt: input.at, updatedAt: input.at, revision: 0, ...(input.sourceKind === 'internal' ? { negotiation: emptyNegotiation(`negotiation-${input.opportunityId ?? input.ownerCreatorId}-${input.at.replace(/[^0-9]/g, '')}`) } : {}), deliverables: [], commitments: [], history: [] }
}

export function validateCollaborationTransition(input: {
  record: CollaborationRecord
  actor: C13Actor
  next: CollaborationLifecycle
  operationId: string
  applicationStatus?: ApplicationStatus
}): DomainResult<true> {
  const workflow = input.record.workflow
  if (!workflow) return rejection('workflow-missing')
  if (!owns(input.record, input.actor)) return rejection('owner-or-brand-mismatch')
  if (!input.operationId.trim()) return rejection('operation-id-required')
  if (workflow.history.some((event) => event.operationId === input.operationId) || workflow.lastOperationId === input.operationId) return rejection('duplicate-operation')
  if (workflow.lifecycle === 'completed' || workflow.lifecycle === 'cancelled') return rejection('terminal-collaboration')
  const allowed: Record<CollaborationLifecycle, CollaborationLifecycle[]> = {
    'awaiting-agreement': ['confirmed', 'cancelled'],
    confirmed: ['in-progress', 'cancelled', 'completed'],
    'in-progress': ['cancelled', 'completed'],
    completed: [],
    cancelled: [],
  }
  if (!allowed[workflow.lifecycle].includes(input.next)) return rejection('invalid-transition')
  if (workflow.sourceKind === 'external' && input.actor.role !== 'creator') return rejection('external-collaboration-owner-only')
  if (input.next === 'confirmed') {
    if (input.actor.role !== 'creator') return rejection('creator-confirmation-required')
    if (!workflow.scopeConfirmed || workflow.deliverables.length === 0) return rejection('agreed-scope-required', ['Add at least one structured deliverable and confirm the agreed scope.'])
    if (workflow.sourceKind === 'internal' && (!input.applicationStatus || !['In progress', 'Submitted', 'Revision requested', 'Approved', 'Published', 'Completed'].includes(input.applicationStatus))) return rejection('application-agreement-not-confirmed')
    const dependencies = validateDependencies(workflow.deliverables)
    if (!dependencies.valid) return rejection('invalid-deliverable-dependencies', dependencies.errors.map((error) => error.code))
  }
  if (input.next === 'in-progress' && input.actor.role !== 'creator') return rejection('creator-action-required')
  if (input.next === 'completed') {
    if (input.actor.role !== 'creator') return rejection('creator-action-required')
    if (!workflow.scopeConfirmed) return rejection('agreed-scope-required')
    const unresolvedRequired = workflow.deliverables.filter((item) => item.mandatory && !isDeliverableComplete(item, workflow))
    if (unresolvedRequired.length) return rejection('required-deliverables-unresolved', unresolvedRequired.map((item) => item.title))
  }
  if (input.next === 'cancelled' && !['creator', 'brand'].includes(input.actor.role)) return rejection('actor-not-authorized')
  return noopResult(true)
}

export function transitionCollaboration(record: CollaborationRecord, actor: C13Actor, next: CollaborationLifecycle, operationId: string, at: string, applicationStatus?: ApplicationStatus): DomainResult<CollaborationRecord> {
  if (!validTimestamp(at)) return rejection('invalid-timestamp')
  const valid = validateCollaborationTransition({ record, actor, next, operationId, applicationStatus })
  if (!valid.ok || !record.workflow) return valid.ok ? rejection('workflow-missing') : valid
  const workflow = addEvent(record.workflow, actor, 'collaboration-transition', operationId, at, record.workflow.lifecycle, next)
  workflow.lifecycle = next
  if (next === 'cancelled' || next === 'completed') workflow.commitments = workflow.commitments.map((item) => item.state === 'scheduled' ? { ...item, state: next } : item)
  const legacyStatus: Partial<Record<CollaborationLifecycle, CollaborationRecord['status']>> = { confirmed: 'Confirmed', 'in-progress': 'In production', completed: 'Completed', cancelled: 'Cancelled' }
  return noopResult({ ...record, ...(legacyStatus[next] ? { status: legacyStatus[next]! } : {}), workflow })
}

export function addDeliverable(record: CollaborationRecord, actor: C13Actor, input: Omit<CollaborationDeliverable, 'collaborationId' | 'submissionHistory' | 'state' | 'plannedIntervals'> & { plannedIntervals?: CollaborationDeliverable['plannedIntervals'] }, operationId: string, at: string): DomainResult<CollaborationRecord> {
  const workflow = record.workflow
  if (!workflow) return rejection('workflow-missing')
  if (!owns(record, actor) || actor.role !== 'creator') return rejection('owner-mismatch')
  if (!validTimestamp(at)) return rejection('invalid-timestamp')
  if (workflow.lifecycle !== 'awaiting-agreement' || workflow.scopeConfirmed) return rejection('scope-locked')
  if (!operationId.trim()) return rejection('operation-id-required')
  if (workflow.history.some((event) => event.operationId === operationId)) return rejection('duplicate-operation')
  if (!input.id.trim() || !input.title.trim() || !input.requirements.trim()) return rejection('deliverable-details-required')
  if (workflow.deliverables.some((item) => item.id === input.id)) return rejection('duplicate-deliverable-id')
  if (input.dueDate && !isDateOnly(input.dueDate)) return rejection('invalid-deadline')
  if (input.estimatedEffortMinutes !== undefined && (!Number.isFinite(input.estimatedEffortMinutes) || input.estimatedEffortMinutes < 0)) return rejection('invalid-effort-estimate')
  if (!['reel', 'feed-post', 'story', 'carousel', 'custom'].includes(input.type) || typeof input.mandatory !== 'boolean' || typeof input.requiresApproval !== 'boolean' || typeof input.requiresPublication !== 'boolean' || !Array.isArray(input.dependencies)) return rejection('invalid-deliverable-contract')
  if (input.dependencies.some((dependency) => !dependency || typeof dependency.deliverableId !== 'string' || !dependency.deliverableId.trim() || !['completed', 'approved', 'published'].includes(dependency.requires))) return rejection('invalid-deliverable-dependency')
  if (input.dependencies.some((dependency) => !workflow.deliverables.some((item) => item.id === dependency.deliverableId))) return rejection('dependency-must-reference-existing-deliverable')
  const plannedIntervals = input.plannedIntervals ?? []
  if (!Array.isArray(plannedIntervals) || plannedIntervals.some((interval) => !interval || !validTimestamp(interval.startAt) || !validTimestamp(interval.endAt) || Date.parse(interval.endAt) <= Date.parse(interval.startAt) || !['confirmed', 'tentative'].includes(interval.certainty) || (interval.effortMinutes !== undefined && (!Number.isFinite(interval.effortMinutes) || interval.effortMinutes < 0)))) return rejection('invalid-planned-interval')
  const deliverable: CollaborationDeliverable = { ...input, collaborationId: record.id, dependencies: input.dependencies.map((dependency) => ({ ...dependency })), plannedIntervals: plannedIntervals.map((interval) => ({ ...interval })), submissionHistory: [], state: 'pending' }
  const nextWorkflow = addEvent(workflow, actor, 'deliverable-added', operationId, at, undefined, 'pending', deliverable.title)
  nextWorkflow.deliverables = [...workflow.deliverables, deliverable]
  return noopResult({ ...record, workflow: nextWorkflow, deliverables: nextWorkflow.deliverables.map((item) => item.title).join('; ') })
}

export function confirmCollaborationScope(record: CollaborationRecord, actor: C13Actor, scope: string, operationId: string, at: string, applicationStatus?: ApplicationStatus, dates?: { startDate?: string; endDate?: string }): DomainResult<CollaborationRecord> {
  const workflow = record.workflow
  if (!workflow) return rejection('workflow-missing')
  if (!owns(record, actor) || actor.role !== 'creator') return rejection('owner-mismatch')
  if (workflow.lifecycle !== 'awaiting-agreement' || workflow.scopeConfirmed) return rejection('scope-not-editable')
  if (!scope.trim() || !workflow.deliverables.length) return rejection('agreed-scope-required')
  if ((dates?.startDate && !isDateOnly(dates.startDate)) || (dates?.endDate && !isDateOnly(dates.endDate))) return rejection('invalid-collaboration-date')
  if (dates?.startDate && dates.endDate && dates.endDate < dates.startDate) return rejection('invalid-collaboration-date-range')
  if (workflow.sourceKind === 'internal' && (!applicationStatus || !['In progress', 'Submitted', 'Revision requested', 'Approved', 'Published', 'Completed'].includes(applicationStatus))) return rejection('application-agreement-not-confirmed')
  const graph = validateDependencies(workflow.deliverables)
  if (!graph.valid) return rejection('invalid-deliverable-dependencies', graph.errors.map((error) => error.code))
  const scoped = { ...record, ...(dates ? { startDate: dates.startDate ?? '', endDate: dates.endDate ?? '' } : {}), deliverables: scope.trim(), workflow: { ...workflow, scopeConfirmed: true } }
  return transitionCollaboration(scoped, actor, 'confirmed', operationId, at, applicationStatus)
}

export function scheduleCommitment(record: CollaborationRecord, actor: C13Actor, input: { id: string; deliverableId: string; startAt: string; endAt: string; certainty: 'confirmed' | 'tentative'; allocatedMinutes?: number; deadlineDate?: string }, operationId: string, at: string): DomainResult<CollaborationRecord> {
  const workflow = record.workflow
  if (!workflow) return rejection('workflow-missing')
  if (!owns(record, actor) || actor.role !== 'creator') return rejection('owner-mismatch')
  if (!validTimestamp(at)) return rejection('invalid-timestamp')
  if (!['confirmed', 'in-progress'].includes(workflow.lifecycle)) return rejection('collaboration-not-schedulable')
  const start = validTimestamp(input.startAt) ? Date.parse(input.startAt) : NaN
  const end = validTimestamp(input.endAt) ? Date.parse(input.endAt) : NaN
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return rejection('invalid-interval')
  const target = workflow.deliverables.find((item) => item.id === input.deliverableId)
  if (!target) return rejection('deliverable-not-found')
  if (['completed', 'published', 'cancelled'].includes(target.state)) return rejection('deliverable-terminal')
  if (workflow.commitments.some((item) => item.id === input.id) || workflow.history.some((event) => event.operationId === operationId)) return rejection('duplicate-operation')
  if (!operationId.trim() || !input.id.trim()) return rejection('operation-id-required')
  if (!['confirmed', 'tentative'].includes(input.certainty)) return rejection('invalid-commitment-certainty')
  if (input.allocatedMinutes !== undefined && (!Number.isFinite(input.allocatedMinutes) || input.allocatedMinutes < 0)) return rejection('invalid-allocated-effort')
  if (input.deadlineDate && !isDateOnly(input.deadlineDate)) return rejection('invalid-deadline')
  const commitment = { ...input, collaborationId: record.id, ownerCreatorId: workflow.ownerCreatorId, state: 'scheduled' as const }
  const nextWorkflow = addEvent(workflow, actor, 'commitment-scheduled', operationId, at, undefined, undefined, input.deliverableId)
  nextWorkflow.commitments = [...workflow.commitments, commitment]
  return noopResult({ ...record, workflow: nextWorkflow })
}

function safeContentUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim())
    if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password) return null
    return url.toString()
  } catch { return null }
}

export function submitDeliverable(record: CollaborationRecord, actor: C13Actor, input: { deliverableId: string; url: string; notes: string; operationId: string; at: string; contentItemId?: string }): DomainResult<CollaborationRecord> {
  const workflow = record.workflow
  if (!workflow) return rejection('workflow-missing')
  if (!owns(record, actor) || actor.role !== 'creator') return rejection('owner-mismatch')
  if (!validTimestamp(input.at)) return rejection('invalid-timestamp')
  if (workflow.lifecycle !== 'in-progress') return rejection('collaboration-not-submittable')
  if (workflow.history.some((event) => event.operationId === input.operationId)) return rejection('duplicate-operation')
  const target = workflow.deliverables.find((item) => item.id === input.deliverableId)
  if (!target) return rejection('deliverable-not-found')
  const url = safeContentUrl(input.url)
  if (!url) return rejection('invalid-content-url')
  const priorCreatorSubmission = target.submissionHistory.filter((item) => item.source === 'creator-submission')
  const previous = priorCreatorSubmission[priorCreatorSubmission.length - 1]
  if (previous?.url === url && previous.notes === input.notes.trim() && target.state !== 'changes-requested') return rejection('duplicate-submission')
  if (!workflow.negotiation?.agreement && workflow.deliverables.some((item) => item.id !== target.id && (item.state === 'submitted' || item.state === 'resubmitted')) && workflow.sourceKind === 'internal') return rejection('review-already-pending', ['The shared application review has one active deliverable at a time. Complete that review before submitting another.'])
  if (!['pending', 'in-progress', 'changes-requested'].includes(target.state)) return rejection('invalid-deliverable-state')
  const graph = validateDependencies(workflow.deliverables)
  const unresolved = graph.errors.filter((error) => error.deliverableId === target.id && ['unresolved-prerequisite', 'missing-dependency', 'cross-collaboration', 'cycle'].includes(error.code))
  if (unresolved.length) return rejection('prerequisite-unresolved', unresolved.map((item) => item.dependencyId ?? item.code))
  const version = (previous?.version ?? 0) + 1
  const state: DeliverableState = version > 1 ? 'resubmitted' : 'submitted'
  const transition = validateDeliverableTransition({ record, deliverable: target, actor, next: state, operationId: input.operationId })
  if (!transition.ok) return transition
  const submission: SubmissionRecord = { id: `submission-${input.operationId}`, operationId: input.operationId, url, notes: input.notes.trim(), submittedAt: input.at, version, state, source: 'creator-submission', ...(input.contentItemId ? { contentItemId: input.contentItemId } : {}), ...(previous ? { previousSubmissionId: previous.id } : {}) }
  const nextTarget: CollaborationDeliverable = { ...target, state, submissionHistory: [...target.submissionHistory, submission] }
  const nextWorkflow = addEvent(workflow, actor, 'deliverable-submitted', input.operationId, input.at, target.state, state, target.title)
  nextWorkflow.deliverables = workflow.deliverables.map((item) => item.id === target.id ? nextTarget : item)
  return noopResult({ ...record, workflow: nextWorkflow })
}

function applyReview(record: CollaborationRecord, actor: C13Actor, deliverableId: string, decision: 'changes-requested' | 'approved', note: string, operationId: string, at: string, manual: boolean): DomainResult<CollaborationRecord> {
  const workflow = record.workflow
  if (!workflow) return rejection('workflow-missing')
  if (!owns(record, actor)) return rejection('owner-or-brand-mismatch')
  if (!validTimestamp(at)) return rejection('invalid-timestamp')
  if (workflow.history.some((event) => event.operationId === operationId)) return rejection('duplicate-operation')
  const target = workflow.deliverables.find((item) => item.id === deliverableId)
  if (!target) return rejection('deliverable-not-found')
  if (!['submitted', 'resubmitted'].includes(target.state)) return rejection('no-submission-awaiting-review')
  if (workflow.sourceKind === 'internal' && (actor.role !== 'brand' || manual)) return rejection('brand-review-required')
  if (workflow.sourceKind === 'external' && (actor.role !== 'creator' || !manual)) return rejection('external-feedback-must-be-owner-recorded')
  const transition = validateDeliverableTransition({ record, deliverable: target, actor, next: decision, operationId, manualExternalReview: manual })
  if (!transition.ok) return transition
  const latest = target.submissionHistory.findLast((item) => item.source === 'creator-submission')
  if (!latest) return rejection('submission-history-missing')
  const state: DeliverableState = decision
  const event: SubmissionRecord = { id: `review-${operationId}`, operationId, url: latest.url, notes: latest.notes, submittedAt: at, version: latest.version, state: decision, source: manual ? 'manual-external-review' : 'brand-review', reviewerNote: note.trim(), reviewedSubmissionId: latest.id, reviewerId: actor.id, ...(latest.contentItemId ? { contentItemId: latest.contentItemId } : {}) }
  const nextTarget: CollaborationDeliverable = { ...target, state, submissionHistory: [...target.submissionHistory, event] }
  const nextWorkflow = addEvent(workflow, actor, manual ? 'external-feedback-recorded' : 'brand-review-recorded', operationId, at, target.state, state, note.trim())
  nextWorkflow.deliverables = workflow.deliverables.map((item) => item.id === target.id ? nextTarget : item)
  return noopResult({ ...record, workflow: nextWorkflow })
}

export function reviewInternalDeliverable(record: CollaborationRecord, actor: C13Actor, deliverableId: string, decision: 'changes-requested' | 'approved', note: string, operationId: string, at: string): DomainResult<CollaborationRecord> {
  return applyReview(record, actor, deliverableId, decision, note, operationId, at, false)
}

export function recordExternalFeedback(record: CollaborationRecord, actor: C13Actor, deliverableId: string, decision: 'changes-requested' | 'approved', note: string, operationId: string, at: string): DomainResult<CollaborationRecord> {
  if (record.workflow?.sourceKind !== 'external') return rejection('external-collaboration-required')
  return applyReview(record, actor, deliverableId, decision, note, operationId, at, true)
}

export function recordPublication(record: CollaborationRecord, actor: C13Actor, deliverableId: string, urlInput: string, operationId: string, at: string): DomainResult<CollaborationRecord> {
  const workflow = record.workflow
  if (!workflow) return rejection('workflow-missing')
  if (!owns(record, actor) || actor.role !== 'creator') return rejection('owner-mismatch')
  if (!validTimestamp(at)) return rejection('invalid-timestamp')
  if (workflow.history.some((event) => event.operationId === operationId)) return rejection('duplicate-operation')
  const target = workflow.deliverables.find((item) => item.id === deliverableId)
  if (!target) return rejection('deliverable-not-found')
  const mayPublish = publicationAllowed(target, Boolean(workflow.negotiation?.agreement))
  if (!mayPublish || workflow.lifecycle !== 'in-progress') return rejection('publication-not-required-or-not-approved')
  const transition = validateDeliverableTransition({ record, deliverable: target, actor, next: 'published', operationId })
  if (!transition.ok) return transition
  const url = safeContentUrl(urlInput)
  if (!url) return rejection('invalid-content-url')
  const latest = target.submissionHistory.findLast((item) => item.source === 'creator-submission')
  const submission: SubmissionRecord = { id: `publication-${operationId}`, operationId, url, notes: '', submittedAt: at, version: latest?.version ?? 1, state: 'published', source: 'manual-publication', ...(latest?.contentItemId ? { contentItemId: latest.contentItemId } : {}) }
  const nextTarget = { ...target, state: 'published' as const, completedAt: at, submissionHistory: [...target.submissionHistory, submission] }
  const nextWorkflow = addEvent(workflow, actor, 'publication-recorded', operationId, at, target.state, 'published')
  nextWorkflow.deliverables = workflow.deliverables.map((item) => item.id === target.id ? nextTarget : item)
  return noopResult({ ...record, workflow: nextWorkflow })
}

export function completeDeliverable(record: CollaborationRecord, actor: C13Actor, deliverableId: string, operationId: string, at: string): DomainResult<CollaborationRecord> {
  const workflow = record.workflow
  if (!workflow) return rejection('workflow-missing')
  if (!owns(record, actor) || actor.role !== 'creator') return rejection('owner-mismatch')
  if (!validTimestamp(at)) return rejection('invalid-timestamp')
  if (workflow.lifecycle !== 'in-progress') return rejection('collaboration-not-in-progress')
  if (workflow.history.some((event) => event.operationId === operationId)) return rejection('duplicate-operation')
  const target = workflow.deliverables.find((item) => item.id === deliverableId)
  if (!target) return rejection('deliverable-not-found')
  if (target.requiresApproval || target.requiresPublication) return rejection('review-or-publication-required')
  if (!['pending', 'in-progress'].includes(target.state) && !(workflow.negotiation?.agreement && target.state === 'submitted')) return rejection('invalid-deliverable-state')
  const transition = validateDeliverableTransition({ record, deliverable: target, actor, next: 'completed', operationId })
  if (!transition.ok) return transition
  const nextTarget = { ...target, state: 'completed' as const, completedAt: at }
  const nextWorkflow = addEvent(workflow, actor, workflow.sourceKind === 'external' ? 'external-deliverable-completed' : 'deliverable-completed', operationId, at, target.state, 'completed', workflow.sourceKind === 'external' ? 'Recorded by the owning creator; not independently verified.' : undefined)
  nextWorkflow.deliverables = workflow.deliverables.map((item) => item.id === target.id ? nextTarget : item)
  nextWorkflow.commitments = workflow.commitments.map((item) => item.deliverableId === target.id && item.state === 'scheduled' ? { ...item, state: 'completed' } : item)
  return noopResult({ ...record, workflow: nextWorkflow })
}

export function completeExternalDeliverable(record: CollaborationRecord, actor: C13Actor, deliverableId: string, operationId: string, at: string): DomainResult<CollaborationRecord> {
  if (record.workflow?.sourceKind !== 'external') return rejection('external-collaboration-required')
  return completeDeliverable(record, actor, deliverableId, operationId, at)
}

export function amendCancelledScope(record: CollaborationRecord, actor: C13Actor, deliverableId: string, operationId: string, at: string): DomainResult<CollaborationRecord> {
  const workflow = record.workflow
  if (!workflow) return rejection('workflow-missing')
  if (workflow.negotiation?.agreement) return rejection('agreed-terms-immutable')
  if (!owns(record, actor) || !['creator', 'brand'].includes(actor.role)) return rejection('owner-or-brand-mismatch')
  if (!validTimestamp(at)) return rejection('invalid-timestamp')
  if (!operationId.trim()) return rejection('operation-id-required')
  if (['completed', 'cancelled'].includes(workflow.lifecycle)) return rejection('terminal-collaboration')
  if (workflow.history.some((event) => event.operationId === operationId)) return rejection('duplicate-operation')
  const target = workflow.deliverables.find((item) => item.id === deliverableId)
  if (!target || target.state === 'completed' || target.state === 'published') return rejection('deliverable-not-amendable')
  const removal = { removedAt: at, creatorConfirmed: target.scopeRemoval?.creatorConfirmed ?? false, brandConfirmed: target.scopeRemoval?.brandConfirmed ?? false, ...(workflow.sourceKind === 'external' ? { externalOwnerConfirmed: false } : {}) }
  if (workflow.sourceKind === 'external') {
    if (actor.role !== 'creator') return rejection('external-owner-confirmation-required')
    removal.externalOwnerConfirmed = true
  } else if (actor.role === 'creator') removal.creatorConfirmed = true
  else removal.brandConfirmed = true
  const validRemoval = workflow.sourceKind === 'external' ? removal.externalOwnerConfirmed === true : removal.creatorConfirmed && removal.brandConfirmed
  const nextTarget = { ...target, ...(validRemoval ? { state: 'cancelled' as const } : {}), scopeRemoval: removal }
  const nextWorkflow = addEvent(workflow, actor, 'scope-removal-confirmed', operationId, at, target.state, validRemoval ? 'cancelled' : target.state, validRemoval ? target.title : 'Awaiting the other party’s confirmation.')
  nextWorkflow.deliverables = workflow.deliverables.map((item) => item.id === target.id ? nextTarget : item)
  return noopResult({ ...record, workflow: nextWorkflow })
}

function validScopeRemoval(deliverable: CollaborationDeliverable, workflow: CollaborationWorkflow): boolean {
  const removal = deliverable.scopeRemoval
  if (!removal || deliverable.state !== 'cancelled') return false
  return workflow.sourceKind === 'external' ? removal.externalOwnerConfirmed === true : removal.creatorConfirmed && removal.brandConfirmed
}

export function isDeliverableComplete(deliverable: CollaborationDeliverable, workflow?: CollaborationWorkflow): boolean {
  if (deliverable.state === 'cancelled') return !!workflow && validScopeRemoval(deliverable, workflow)
  if (deliverable.requiresPublication) return deliverable.state === 'published'
  if (deliverable.requiresApproval) return deliverable.state === 'approved' || deliverable.state === 'completed' || deliverable.state === 'published'
  return COMPLETE_STATES.has(deliverable.state)
}

/** A05. Optional work is reported separately; invalidly cancelled required work stays in the denominator. */
export function calculateProgress(record: CollaborationRecord, today?: string): CollaborationProgress {
  const workflow = record.workflow
  if (!workflow) return { assessable: false, progressPercent: null, requiredTotal: 0, requiredCompleted: 0, requiredPending: 0, requiredInProgress: 0, awaitingReview: 0, changesRequested: 0, overdueOutstanding: 0, optionalTotal: 0, optionalCompleted: 0, reason: 'Collaboration workflow is not available.' }
  const required = workflow.deliverables.filter((item) => item.mandatory && !validScopeRemoval(item, workflow))
  const optional = workflow.deliverables.filter((item) => !item.mandatory)
  const completed = required.filter((item) => isDeliverableComplete(item, workflow)).length
  const localToday = today && isDateOnly(today) ? today : undefined
  return {
    assessable: required.length > 0,
    progressPercent: required.length > 0 ? completed / required.length * 100 : null,
    requiredTotal: required.length,
    requiredCompleted: completed,
    requiredPending: required.filter((item) => item.state === 'pending').length,
    requiredInProgress: required.filter((item) => item.state === 'in-progress').length,
    awaitingReview: required.filter((item) => item.state === 'submitted' || item.state === 'resubmitted').length,
    changesRequested: required.filter((item) => item.state === 'changes-requested').length,
    overdueOutstanding: required.filter((item) => !isDeliverableComplete(item, workflow) && item.dueDate && localToday && item.dueDate < localToday).length,
    optionalTotal: optional.length,
    optionalCompleted: optional.filter((item) => isDeliverableComplete(item, workflow)).length,
    reason: required.length ? null : 'No agreed required deliverables are defined; progress cannot be assessed.',
  }
}

/** A06. DFS validates each node and edge once after stable identifier ordering. */
export function validateDependencies(deliverables: readonly CollaborationDeliverable[]): DependencyValidation {
  const errors: DependencyValidation['errors'] = []
  const byId = new Map<string, CollaborationDeliverable>()
  for (const item of deliverables) {
    if (byId.has(item.id)) errors.push({ code: 'duplicate-id', deliverableId: item.id })
    else byId.set(item.id, item)
  }
  const graph = new Map<string, string[]>()
  const plannedExtents = new Map<string, { earliestStart: number; latestEnd: number }>()
  for (const item of byId.values()) {
    const extent = { earliestStart: Infinity, latestEnd: -Infinity }
    for (const interval of item.plannedIntervals ?? []) {
      const start = Date.parse(interval.startAt)
      const end = Date.parse(interval.endAt)
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue
      extent.earliestStart = Math.min(extent.earliestStart, start)
      extent.latestEnd = Math.max(extent.latestEnd, end)
    }
    plannedExtents.set(item.id, extent)
    graph.set(item.id, [])
  }
  for (const item of byId.values()) {
    const seen = new Set<string>()
    const dependencies = item.dependencies ?? []
    for (const dependency of dependencies) {
      if (seen.has(dependency.deliverableId)) errors.push({ code: 'duplicate-dependency', deliverableId: item.id, dependencyId: dependency.deliverableId })
      seen.add(dependency.deliverableId)
      if (dependency.deliverableId === item.id) errors.push({ code: 'self-dependency', deliverableId: item.id, dependencyId: item.id })
      const prerequisite = byId.get(dependency.deliverableId)
      if (!prerequisite) errors.push({ code: 'missing-dependency', deliverableId: item.id, dependencyId: dependency.deliverableId })
      else if (prerequisite.collaborationId !== item.collaborationId) errors.push({ code: 'cross-collaboration', deliverableId: item.id, dependencyId: dependency.deliverableId })
      else {
        graph.get(item.id)!.push(prerequisite.id)
        const satisfied = dependency.requires === 'published' ? prerequisite.state === 'published'
          : dependency.requires === 'approved' ? prerequisite.state === 'approved' || prerequisite.state === 'published'
            : isDeliverableComplete(prerequisite)
        if (!satisfied) errors.push({ code: 'unresolved-prerequisite', deliverableId: item.id, dependencyId: prerequisite.id })
        const prereqTime = plannedExtents.get(prerequisite.id)?.latestEnd
        const itemTime = plannedExtents.get(item.id)?.earliestStart
        if (prereqTime !== undefined && itemTime !== undefined && Number.isFinite(prereqTime) && Number.isFinite(itemTime) && itemTime < prereqTime) errors.push({ code: 'schedule-order', deliverableId: item.id, dependencyId: prerequisite.id })
      }
    }
  }
  const indices = new Map<string, number>()
  const lowLinks = new Map<string, number>()
  const order: string[] = []
  const cycleMembers = new Set<string>()
  const stack: string[] = []
  const inStack = new Set<string>()
  let nextIndex = 0
  const visit = (id: string): void => {
    indices.set(id, nextIndex)
    lowLinks.set(id, nextIndex)
    nextIndex += 1
    stack.push(id)
    inStack.add(id)
    for (const dependencyId of graph.get(id) ?? []) {
      if (!indices.has(dependencyId)) {
        visit(dependencyId)
        lowLinks.set(id, Math.min(lowLinks.get(id)!, lowLinks.get(dependencyId)!))
      } else if (inStack.has(dependencyId)) lowLinks.set(id, Math.min(lowLinks.get(id)!, indices.get(dependencyId)!))
    }
    if (lowLinks.get(id) === indices.get(id)) {
      const component: string[] = []
      let member: string | undefined
      do {
        member = stack.pop()
        if (member === undefined) break
        inStack.delete(member)
        component.push(member)
      } while (member !== id)
      if (component.length > 1 || (graph.get(id) ?? []).includes(id)) for (const cycleId of component) cycleMembers.add(cycleId)
      order.push(...component)
    }
  }
  for (const id of byId.keys()) if (!indices.has(id)) visit(id)
  for (const deliverableId of cycleMembers) errors.push({ code: 'cycle', deliverableId })
  const structuralErrors = new Set(['duplicate-id', 'missing-dependency', 'cross-collaboration', 'self-dependency', 'duplicate-dependency', 'cycle'])
  return { valid: !errors.some((error) => structuralErrors.has(error.code)), topologicalOrder: cycleMembers.size ? [] : order, errors }
}

/** A04. Actionable creator work sorts before review waits; within each urgency bucket, stable deadlines and IDs decide order. */
export function prioritizeDeadlines(records: readonly CollaborationRecord[], today: string, timezone: string, ownerCreatorId: string): DeadlinePriority[] {
  const localToday = isDateOnly(today) ? today : localDateAt(today, timezone)
  if (!localToday || !validTimezone(timezone) || !ownerCreatorId.trim()) return []
  const ownedRecords = records.filter((record) => record.workflow?.ownerCreatorId === ownerCreatorId)
  const all = ownedRecords.flatMap((record) => record.workflow ? record.workflow.deliverables.filter((item) => item.mandatory).map((deliverable) => ({ record, deliverable })) : [])
  const byCollaboration = new Map(ownedRecords.filter((record) => record.workflow).map((record) => [record.id, record]))
  const blocked = new Set<string>()
  for (const record of ownedRecords) if (record.workflow) {
    const graph = validateDependencies(record.workflow.deliverables)
    for (const error of graph.errors) if (error.code === 'unresolved-prerequisite' || error.code === 'missing-dependency' || error.code === 'cross-collaboration' || error.code === 'cycle') blocked.add(`${record.id}\u0000${error.deliverableId}`)
  }
  return all.map(({ record, deliverable }): DeadlinePriority => {
    const terminal = isDeliverableComplete(deliverable, record.workflow) || (deliverable.state === 'cancelled' && !!record.workflow && validScopeRemoval(deliverable, record.workflow))
    const awaiting = deliverable.state === 'submitted' || deliverable.state === 'resubmitted'
    const isBlocked = blocked.has(`${record.id}\u0000${deliverable.id}`)
    const actionable = !terminal && !awaiting && !isBlocked && ['pending', 'in-progress', 'changes-requested', 'approved'].includes(deliverable.state)
    let urgency: DeadlinePriority['urgency'] = 'deadline-not-set'
    if (terminal) urgency = 'terminal'
    else if (awaiting) urgency = 'awaiting-review'
    else if (isBlocked) urgency = 'blocked'
    else if (deliverable.dueDate && deliverable.dueDate < localToday) urgency = 'overdue'
    else if (deliverable.dueDate === localToday) urgency = 'due-today'
    else if (deliverable.dueDate) urgency = 'upcoming'
    return { collaborationId: record.id, deliverableId: deliverable.id, title: deliverable.title, brand: record.brand, ...(deliverable.dueDate ? { deadline: deliverable.dueDate } : {}), state: deliverable.state, urgency, actionable, blockedBy: deliverable.dependencies.filter((item) => !isDependencySatisfied(byCollaboration.get(record.id)?.workflow?.deliverables ?? [], item)).map((item) => item.deliverableId) }
  }).filter((item) => item.urgency !== 'terminal').sort((a, b) => Number(b.actionable) - Number(a.actionable) || urgencyOrder(a.urgency) - urgencyOrder(b.urgency) || (a.deadline ?? '9999-12-31').localeCompare(b.deadline ?? '9999-12-31') || a.collaborationId.localeCompare(b.collaborationId) || a.deliverableId.localeCompare(b.deliverableId))
}

function urgencyOrder(value: DeadlinePriority['urgency']): number {
  return ({ overdue: 0, 'due-today': 1, upcoming: 2, 'deadline-not-set': 3, blocked: 4, 'awaiting-review': 5, terminal: 6 })[value]
}

function isDependencySatisfied(deliverables: readonly CollaborationDeliverable[], dependency: CollaborationDeliverable['dependencies'][number]): boolean {
  const prerequisite = deliverables.find((item) => item.id === dependency.deliverableId)
  if (!prerequisite) return false
  return dependency.requires === 'published' ? prerequisite.state === 'published' : dependency.requires === 'approved' ? prerequisite.state === 'approved' || prerequisite.state === 'published' : isDeliverableComplete(prerequisite)
}

/** A07. Demo mutation services call these checks at their domain boundary; they are not production authorization. */
function publicationAllowed(deliverable: CollaborationDeliverable, agreed: boolean) {
  if (!deliverable.requiresPublication) return false
  if (deliverable.requiresApproval) return deliverable.state === 'approved'
  return deliverable.state === (agreed ? 'submitted' : 'in-progress')
}

export function validateDeliverableTransition(input: { record: CollaborationRecord; deliverable: CollaborationDeliverable; actor: C13Actor; next: DeliverableState; operationId: string; manualExternalReview?: boolean }): DomainResult<true> {
  const workflow = input.record.workflow
  if (!workflow) return rejection('workflow-missing')
  if (!owns(input.record, input.actor)) return rejection('owner-or-brand-mismatch')
  if (!input.operationId.trim() || workflow.history.some((event) => event.operationId === input.operationId)) return rejection('duplicate-operation')
  if (!workflow.deliverables.some((item) => item.id === input.deliverable.id)) return rejection('deliverable-not-owned')
  if (workflow.lifecycle === 'cancelled' || workflow.lifecycle === 'completed') return rejection('collaboration-terminal')
  const transitions: Record<DeliverableState, DeliverableState[]> = {
    pending: ['in-progress', 'submitted', 'completed', 'cancelled'],
    'in-progress': ['submitted', 'published', 'completed', 'cancelled'],
    submitted: ['changes-requested', 'approved'],
    'changes-requested': ['resubmitted', 'cancelled'],
    resubmitted: ['changes-requested', 'approved'],
    approved: ['published', 'completed'],
    published: [],
    completed: [],
    cancelled: [],
  }
  const agreedDelivery = workflow.negotiation?.agreement && input.deliverable.state === 'submitted' && !input.deliverable.requiresApproval && ['published', 'completed'].includes(input.next)
  if (!transitions[input.deliverable.state].includes(input.next) && !agreedDelivery) return rejection('invalid-deliverable-transition')
  if (input.actor.role === 'creator' && ['changes-requested', 'approved'].includes(input.next) && !(workflow.sourceKind === 'external' && input.manualExternalReview)) return rejection('creator-cannot-issue-brand-review')
  if (input.actor.role === 'brand' && ['in-progress', 'submitted', 'resubmitted', 'published', 'completed'].includes(input.next)) return rejection('brand-cannot-perform-creator-action')
  if (workflow.sourceKind === 'internal' && input.actor.role === 'creator' && ['approved', 'changes-requested'].includes(input.next)) return rejection('creator-cannot-approve-internal-work')
  if (workflow.sourceKind === 'internal' && input.actor.role === 'brand' && !['changes-requested', 'approved'].includes(input.next)) return rejection('brand-review-only')
  if (input.next === 'published' && !publicationAllowed(input.deliverable, Boolean(workflow.negotiation?.agreement))) return rejection('approval-required-before-publication')
  if (input.next === 'completed' && (input.deliverable.requiresApproval || input.deliverable.requiresPublication)) return rejection('review-or-publication-required')
  if (input.next === 'completed' && !isDeliverableComplete({ ...input.deliverable, state: 'completed' }, workflow)) return rejection('completion-condition-not-met')
  return noopResult(true)
}

/** Safe restore for the optional C13 metadata; malformed workflow is dropped without discarding legacy deal data. */
export function restoreWorkflow(value: unknown, deal: Pick<CollaborationRecord, 'id' | 'source' | 'campaignId' | 'applicationId'>): CollaborationWorkflow | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const candidate = value as Partial<CollaborationWorkflow>
  if (candidate.version !== 1 || typeof candidate.ownerCreatorId !== 'string' || !candidate.ownerCreatorId.trim() || !['internal', 'external'].includes(candidate.sourceKind ?? '') || !['awaiting-agreement', 'confirmed', 'in-progress', 'completed', 'cancelled'].includes(candidate.lifecycle ?? '') || typeof candidate.scopeConfirmed !== 'boolean' || !Array.isArray(candidate.deliverables) || !Array.isArray(candidate.commitments) || !Array.isArray(candidate.history)) return undefined
  if ((candidate.sourceKind === 'external') !== (deal.source === 'External')) return undefined
  const deliverables = candidate.deliverables.filter((item): item is CollaborationDeliverable => !!item && typeof item === 'object' && item.collaborationId === deal.id && typeof item.id === 'string' && typeof item.title === 'string' && Array.isArray(item.dependencies) && Array.isArray(item.submissionHistory))
  const commitments = candidate.commitments.filter((item) => !!item && typeof item === 'object' && item.collaborationId === deal.id && item.ownerCreatorId === candidate.ownerCreatorId && typeof item.id === 'string')
  const history = candidate.history.filter((item): item is WorkflowEvent => !!item && typeof item === 'object' && typeof item.operationId === 'string' && typeof item.action === 'string' && typeof item.at === 'string')
  const negotiation = candidate.sourceKind === 'internal' ? restoreNegotiation(candidate.negotiation, `negotiation-${candidate.opportunityId ?? candidate.ownerCreatorId}`) : undefined
  if (candidate.sourceKind === 'internal' && !negotiation) return undefined
  if (negotiation && (negotiation.offers.some((offer) => offer.proposer.role === 'creator' && offer.proposer.id !== candidate.ownerCreatorId || offer.proposer.role === 'brand' && offer.proposer.id !== candidate.brandId)
    || negotiation.acceptances.some((item) => item.actor.role === 'creator' && item.actor.id !== candidate.ownerCreatorId || item.actor.role === 'brand' && item.actor.id !== candidate.brandId)
    || (negotiation.agreement && (negotiation.agreement.creatorId !== candidate.ownerCreatorId || negotiation.agreement.brandId !== candidate.brandId
      || negotiation.agreement.collaborationId !== deal.id || negotiation.agreement.id !== `agreement-${deal.id}-${negotiation.agreement.offerVersion}`
      || negotiation.agreement.campaignId !== deal.campaignId
      || (deal.applicationId ? negotiation.agreement.applicationId !== deal.applicationId : negotiation.agreement.applicationId !== undefined))))) return undefined
  return { ...candidate, version: 1, ownerCreatorId: candidate.ownerCreatorId, sourceKind: candidate.sourceKind!, provenance: candidate.provenance ?? (deal.source === 'External' ? 'manual-entry' : 'accepted-application'), lifecycle: candidate.lifecycle!, scopeConfirmed: candidate.scopeConfirmed, createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : '', updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : '', revision: Number.isInteger(candidate.revision) && candidate.revision! >= 0 ? candidate.revision! : 0, ...(negotiation ? { negotiation } : {}), deliverables, commitments, history }
}

/** C12 adapter. Only an accepted application (or a later stage) creates one stable, unconfirmed collaboration. */
export function syncAcceptedApplication(deals: readonly CollaborationRecord[], application: Application, campaign: Campaign | undefined, ownerCreatorId: string, at: string): CollaborationRecord[] {
  if (!ownerCreatorId.trim() || !validTimestamp(at) || application.creatorId !== ownerCreatorId || !ACTIVE_APPLICATION_STAGES.has(application.status)) return deals.slice()
  const existingIndex = deals.findIndex((item) => item.applicationId === application.id)
  if (existingIndex >= 0 && deals[existingIndex].workflow?.ownerCreatorId === ownerCreatorId) return deals.slice()
  const record: CollaborationRecord = {
    id: `deal-${application.id}`, applicationId: application.id, campaignId: application.campaignId,
    title: application.campaign, description: campaign?.description ?? '', brand: application.brand, contact: 'Campaign contact', contactEmail: '', category: campaign?.category ?? 'Creator campaign',
    deliverables: '', format: '', source: 'CCB India', status: 'Negotiating', proposed: application.rate, negotiated: 0, agreed: 0, paid: 0, expenses: 0, hours: 0,
    paymentTerms: 'To be agreed', startDate: '', endDate: '', draftDue: '', publishDue: '', reportingDue: '', usageRights: 'To be agreed', exclusivity: 'To be agreed', revisionLimit: 0,
    notes: 'Created from an accepted CCB application. Scope, schedule and commercial details remain unconfirmed until explicitly agreed.', creatorReported: false,
    workflow: emptyWorkflow({ ownerCreatorId, sourceKind: 'internal', brandId: application.brand, opportunityId: campaign?.id, provenance: 'accepted-application', at }),
  }
  if (existingIndex >= 0) {
    const existing = deals[existingIndex]
    if (existing.source !== 'CCB India') return deals.slice()
    return deals.map((item, index) => index === existingIndex ? { ...existing, workflow: record.workflow } : item)
  }
  return [record, ...deals]
}
