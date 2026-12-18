import type { Application, Campaign } from '../ccb-data'
import type { CollaborationRecord } from '../professional-data'
import { campaignOwnerMatches } from '../campaigns/identity.ts'
import { recordApplicationStage } from '../opportunity-applications.ts'
import type { AgreementSnapshot, C13Actor, CollaborationDeliverable, DomainResult } from './contracts'
import { completeDeliverable, recordPublication, reviewInternalDeliverable, submitDeliverable, transitionCollaboration, validateDependencies } from './workflow.ts'
import { isDateOnly } from './scheduling.ts'

export type ExecutionContext = { record: CollaborationRecord; application: Application; campaign: Campaign; actor: C13Actor }
const eligibleStages = new Set(['Accepted', 'Negotiating', 'Agreement sent', 'In progress', 'Submitted', 'Revision requested', 'Approved', 'Published', 'Completed'])
export const executionInstant = (value: string) => /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i.test(value)
  && isDateOnly(value.slice(0, 10)) && Number.isFinite(Date.parse(value))
const failure = (reason: string) => ({ ok: false as const, reason })

/** Scope the business record independently of portfolio publication or analytics. */
export function resolveExecutionAgreement({ record, application, campaign, actor }: ExecutionContext) {
  const flow = record.workflow
  const negotiation = flow?.negotiation
  const agreement = negotiation?.agreement
  if (!flow?.scopeConfirmed || flow.sourceKind !== 'internal' || flow.provenance !== 'accepted-application' || record.source !== 'CCB India'
    || !agreement || agreement.state !== 'confirmed-demo' || agreement.legalSignature !== false || agreement.actualPayment !== false
    || negotiation.state !== 'agreed' || agreement.negotiationId !== negotiation.id || agreement.collaborationId !== record.id
    || agreement.id !== `agreement-${record.id}-${agreement.offerVersion}`
    || !Number.isSafeInteger(agreement.campaignRevision) || agreement.campaignRevision < 1
    || !Number.isSafeInteger(agreement.requirementsRevision) || agreement.requirementsRevision < 1
    || agreement.applicationId !== application.id || record.applicationId !== application.id
    || agreement.campaignId !== campaign.id || record.campaignId !== campaign.id || application.campaignId !== campaign.id || flow.opportunityId !== campaign.id
    || agreement.creatorId !== application.creatorId || flow.ownerCreatorId !== application.creatorId
    || agreement.brandId !== campaign.brand || application.brand !== campaign.brand || record.brand !== campaign.brand || flow.brandId !== campaign.brand
    || !campaignOwnerMatches(campaign, campaign.brand) || !eligibleStages.has(application.status)
    || (application.invitation && application.invitation.state !== 'accepted')
    || !(actor.role === 'brand' && actor.id === agreement.brandId || actor.role === 'creator' && actor.id === agreement.creatorId)) return null
  const offer = negotiation.offers.at(-1)
  if (!offer || offer.id !== agreement.offerId || offer.version !== agreement.offerVersion || offer.negotiationId !== negotiation.id
    || !executionInstant(offer.proposedAt) || !executionInstant(offer.terms.expiresAt)
    || JSON.stringify(offer.terms) !== JSON.stringify(agreement.terms) || !executionInstant(agreement.acceptedAt)) return null
  const acceptances = negotiation.acceptances.filter(event => event.offerId === offer.id && executionInstant(event.acceptedAt)
    && Date.parse(event.acceptedAt) >= Date.parse(offer.proposedAt) && Date.parse(event.acceptedAt) <= Date.parse(agreement.acceptedAt)
    && Date.parse(event.acceptedAt) < Date.parse(offer.terms.expiresAt))
  return acceptances.some(s => s.actor.role === 'brand' && s.actor.id === agreement.brandId)
    && acceptances.some(s => s.actor.role === 'creator' && s.actor.id === agreement.creatorId) ? agreement : null
}

/** Retain the original B10 line ID for unit one, including any existing C13 history. */
export function resolveExecutionUnits(record: CollaborationRecord, agreement: AgreementSnapshot) {
  const existing = new Map<string, CollaborationDeliverable | null>()
  for (const row of record.workflow?.deliverables ?? []) existing.set(row.id, existing.has(row.id) ? null : row)
  const units: CollaborationDeliverable[] = []
  let consumed = 0
  for (const [index, line] of agreement.terms.deliverables.entries()) {
    const id = `${record.id}:agreement:${agreement.offerVersion}:${index + 1}`
    const first = existing.get(id)
    if (!first || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 1000) return null
    for (let i = 1; i <= line.quantity; i++) {
      const unitId = i === 1 ? id : `${id}:unit:${i}`
      const stored = existing.get(unitId)
      if (stored === null) return null
      if (!stored && record.workflow?.executionVersion === 1) return null
      if (stored) {
        consumed++
        if (stored.collaborationId !== record.id || stored.type !== line.format || stored.dueDate !== line.dueDate
          || stored.requirements !== line.requirements || !stored.mandatory || stored.requiresApproval !== line.requiresApproval
          || stored.requiresPublication !== line.requiresPublication || stored.scopeRemoval) return null
      }
      const row = stored ?? { ...first, id: unitId, state: 'pending' as const, completedAt: undefined, submissionHistory: [], plannedIntervals: [], dependencies: [] }
      units.push({ ...row, title: line.quantity > 1 ? `${line.format} ${i} of ${line.quantity}` : line.format })
    }
  }
  return units.length > 0 && existing.size === consumed ? units : null
}

/** Durable, public HTTPS references only. The application never fetches these links. */
export function executionReference(value: string) {
  if (value.length > 2048) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || !url.hostname.includes('.') || url.username || url.password || url.search || url.hash || url.port) return null
    if (/^(?:\d+\.){3}\d+$/.test(url.hostname) || /\.(?:local|internal|localhost)$/.test(url.hostname)) return null
    return url.href
  } catch { return null }
}

export function currentSubmission(unit: CollaborationDeliverable) {
  return unit.submissionHistory.findLast(event => event.source === 'creator-submission')
}

export function revisionsFor(units: readonly CollaborationDeliverable[], allowance: number | undefined) {
  const consumed = units.reduce((total, unit) => total + new Set(unit.submissionHistory.filter(event => event.source === 'brand-review' && event.state === 'changes-requested').map(event => event.version)).size, 0)
  return { consumed, remaining: Number.isSafeInteger(allowance) && allowance! >= 0 ? Math.max(0, allowance! - consumed) : null }
}

export function fulfilled(unit: CollaborationDeliverable) {
  const submission = currentSubmission(unit)
  if (!submission || !executionReference(submission.url) || unit.state === 'cancelled' || unit.state === 'changes-requested') return false
  const approved = !unit.requiresApproval || unit.submissionHistory.some(event => event.source === 'brand-review' && event.state === 'approved'
    && event.version === submission.version && (!event.reviewedSubmissionId || event.reviewedSubmissionId === submission.id))
  if (!approved) return false
  if (unit.requiresPublication) return unit.state === 'published' && unit.submissionHistory.some(event => event.source === 'manual-publication'
    && event.version === submission.version && !!executionReference(event.url))
  return unit.requiresApproval ? ['approved', 'completed'].includes(unit.state) : unit.state === 'completed'
}

export function executionCompletion(units: readonly CollaborationDeliverable[]) {
  return units.length > 0 && units.every(fulfilled) && validateDependencies(units).errors.length === 0
}

export type ExecutionAction =
  | { kind: 'start' | 'finish' }
  | { kind: 'submit'; unitId: string; reference: string; description: string; format: CollaborationDeliverable['type'] }
  | { kind: 'review'; unitId: string; submissionId: string; decision: 'approved' | 'changes-requested'; feedback: string }
  | { kind: 'publication'; unitId: string; submissionId: string; reference: string }
  | { kind: 'fulfill'; unitId: string; submissionId: string }

export function applyExecution(context: ExecutionContext, action: ExecutionAction, request: { revision: number; operationId: string; now: string }): DomainResult<{ record: CollaborationRecord; application: Application }> {
  const agreement = resolveExecutionAgreement(context)
  if (!agreement) return failure('agreement-unavailable')
  const { record, application, campaign, actor } = context
  const flow = record.workflow!
  if ((action.kind === 'review' ? actor.role !== 'brand' : actor.role !== 'creator')) return failure('actor-denied')
  const { revision, operationId, now } = request
  if (!operationId.trim() || !executionInstant(now)) return failure('operation-unavailable')
  if (flow.history.some(event => event.operationId === operationId && event.actor.id === actor.id && event.actor.role === actor.role)) return { ok: true, value: { record, application } }
  if (Date.parse(now) < Date.parse(flow.updatedAt)) return failure('operation-unavailable')
  if (revision !== flow.revision) return failure('stale-execution')
  if (!['Open', 'Active'].includes(campaign.status)) return failure('campaign-inactive')
  const units = resolveExecutionUnits(record, agreement)
  if (!units) return failure('assignments-unavailable')
  if (['completed', 'cancelled'].includes(flow.lifecycle)) return failure('terminal-execution')
  let result: DomainResult<CollaborationRecord>
  let nextApplication = application
  const staged = { ...record, workflow: { ...flow, executionVersion: 1 as const, deliverables: units } }
  if (action.kind === 'start') {
    const confirmed = flow.lifecycle === 'awaiting-agreement'
      ? transitionCollaboration(staged, actor, 'confirmed', `${operationId}:scope`, now, 'In progress')
      : { ok: true as const, value: staged }
    if (!confirmed.ok) return confirmed
    result = transitionCollaboration(confirmed.value, actor, 'in-progress', operationId, now)
    if (result.ok) nextApplication = recordApplicationStage(application, 'In progress', now, 'creator', campaign)
  } else if (action.kind === 'finish') {
    if (flow.lifecycle !== 'in-progress' || !executionCompletion(units)) return failure('delivery-incomplete')
    result = transitionCollaboration(staged, actor, 'completed', operationId, now)
    if (result.ok) nextApplication = recordApplicationStage(application, 'Completed', now, 'creator', campaign)
  } else if ('unitId' in action) {
    if (flow.lifecycle !== 'in-progress') return failure('start-required')
    const unit = units.find(row => row.id === action.unitId)
    if (!unit) return failure('deliverable-not-found')
    const latest = currentSubmission(unit)
    if (action.kind === 'submit') {
      const reference = executionReference(action.reference)
      const description = action.description.trim()
      if (!reference) return failure('invalid-content-url')
      if (!description || description.length > 2000 || action.format !== unit.type) return failure('submission-details-required')
      if (units.some(row => row.id !== unit.id && row.submissionHistory.some(event => event.source === 'creator-submission' && executionReference(event.url) === reference))) return failure('reference-already-assigned')
      if (latest?.url === reference && latest.notes === description) return failure('unchanged-submission')
      result = submitDeliverable(staged, actor, { deliverableId: unit.id, url: reference, notes: description, operationId, at: now })
    } else {
      if (!latest || latest.id !== action.submissionId) return failure('stale-submission')
      if (action.kind === 'review') {
        if (!unit.requiresApproval || !['submitted', 'resubmitted'].includes(unit.state)) return failure('review-unavailable')
        if (action.feedback.length > 2000 || action.decision === 'changes-requested' && !action.feedback.trim()) return failure('feedback-required')
        if (action.decision === 'changes-requested' && !(revisionsFor(units, agreement.terms.revisionAllowance).remaining! > 0)) return failure('revision-unavailable')
        result = reviewInternalDeliverable(staged, actor, unit.id, action.decision, action.feedback, operationId, now)
      } else if (action.kind === 'publication') {
        const reference = executionReference(action.reference)
        if (!reference) return failure('invalid-content-url')
        if (units.some(row => row.id !== unit.id && row.submissionHistory.some(event => event.source === 'manual-publication' && executionReference(event.url) === reference))) return failure('reference-already-assigned')
        result = recordPublication(staged, actor, unit.id, reference, operationId, now)
      } else {
        result = completeDeliverable(staged, actor, unit.id, operationId, now)
      }
    }
  } else return failure('operation-unavailable')
  return result.ok ? { ok: true, value: { record: result.value, application: nextApplication } } : result
}
