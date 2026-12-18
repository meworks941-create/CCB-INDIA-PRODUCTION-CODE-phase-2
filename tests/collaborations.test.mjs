import test from 'node:test'
import assert from 'node:assert/strict'
import { initialApplications, initialCampaigns } from '../lib/ccb-data.ts'
import { initialProfessionalState } from '../lib/professional-data.ts'
import {
  addDateDays,
  assessCapacity,
  detectSchedulingConflicts,
  localDateAt,
  localDateTimeToInstant,
  resolveAvailability,
  updateAvailabilitySettings,
  weekdayForDate,
} from '../lib/collaborations/scheduling.ts'
import { collaborationCalendarEntries } from '../lib/collaborations/calendar.ts'
import { restoreC13ProfessionalState } from '../lib/collaborations/persistence.ts'
import {
  addDeliverable,
  amendCancelledScope,
  calculateProgress,
  completeDeliverable,
  confirmCollaborationScope,
  emptyWorkflow,
  prioritizeDeadlines,
  recordExternalFeedback,
  recordPublication,
  reviewInternalDeliverable,
  scheduleCommitment,
  submitDeliverable,
  syncAcceptedApplication,
  transitionCollaboration,
  validateCollaborationTransition,
  validateDependencies,
  validateDeliverableTransition,
} from '../lib/collaborations/workflow.ts'

const OWNER = 'creator-owner'
const BRAND = 'brand-test'
const NOW = '2026-12-07T08:00:00.000Z'
const CREATOR = { role: 'creator', id: OWNER }
const BRAND_ACTOR = { role: 'brand', id: BRAND }

function deal({ id = 'collaboration-1', sourceKind = 'internal', lifecycle = 'awaiting-agreement', ownerCreatorId = OWNER, brandId = BRAND, workflow = {} } = {}) {
  return {
    id,
    applicationId: sourceKind === 'internal' ? `application-${id}` : undefined,
    title: id,
    description: 'Controlled collaboration fixture',
    brand: sourceKind === 'internal' ? brandId : 'Manual brand entry',
    contact: '',
    contactEmail: '',
    category: 'Finance',
    deliverables: '',
    format: '',
    source: sourceKind === 'internal' ? 'CCB India' : 'External',
    status: 'Negotiating',
    proposed: 0,
    negotiated: 0,
    agreed: 0,
    paid: 0,
    expenses: 0,
    hours: 0,
    paymentTerms: 'To be agreed',
    startDate: '',
    endDate: '',
    draftDue: '',
    publishDue: '',
    reportingDue: '',
    usageRights: 'To be agreed',
    exclusivity: 'To be agreed',
    revisionLimit: 0,
    notes: '',
    creatorReported: sourceKind === 'external',
    workflow: {
      ...emptyWorkflow({ ownerCreatorId, sourceKind, brandId: sourceKind === 'internal' ? brandId : undefined, provenance: sourceKind === 'internal' ? 'accepted-application' : 'manual-entry', at: NOW }),
      lifecycle,
      ...workflow,
    },
  }
}

function add(record, options = {}) {
  const id = options.id ?? 'deliverable-1'
  const result = addDeliverable(record, CREATOR, {
    id,
    type: options.type ?? 'reel',
    title: options.title ?? id,
    description: options.description ?? '',
    requirements: options.requirements ?? 'Create the agreed content and submit a reference.',
    dueDate: options.dueDate,
    mandatory: options.mandatory ?? true,
    dependencies: options.dependencies ?? [],
    requiresApproval: options.requiresApproval ?? false,
    requiresPublication: options.requiresPublication ?? false,
    estimatedEffortMinutes: options.estimatedEffortMinutes,
  }, `add-${id}`, NOW)
  assert.equal(result.ok, true, `add deliverable failed: ${result.reason}`)
  return result.value
}

function confirm(record, { applicationStatus = 'In progress', startDate, endDate, operationId = 'confirm-scope' } = {}) {
  const result = confirmCollaborationScope(record, CREATOR, 'Two agreed short-form deliverables with the listed review and deadline terms.', operationId, NOW, applicationStatus, { startDate, endDate })
  assert.equal(result.ok, true, `confirm scope failed: ${result.reason}`)
  return result.value
}

function start(record, operationId = 'start-work') {
  const result = transitionCollaboration(record, CREATOR, 'in-progress', operationId, NOW, 'In progress')
  assert.equal(result.ok, true, `start collaboration failed: ${result.reason}`)
  return result.value
}

function commit({ id, collaborationId = 'collaboration-1', deliverableId = 'deliverable-1', ownerCreatorId = OWNER, startAt, endAt, certainty = 'confirmed', state = 'scheduled', allocatedMinutes, deadlineDate } = {}) {
  return { id, collaborationId, deliverableId, ownerCreatorId, startAt, endAt, certainty, state, ...(allocatedMinutes === undefined ? {} : { allocatedMinutes }), ...(deadlineDate ? { deadlineDate } : {}) }
}

function availability(overrides = {}) {
  return {
    timezone: 'Asia/Kolkata',
    availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    weeklyIntervals: Object.fromEntries(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => [day, [{ start: '09:00', end: '17:00' }]])),
    unavailableDates: [],
    status: 'Available',
    ...overrides,
  }
}

function withCommitments(record, commitments) {
  return { ...record, workflow: { ...record.workflow, commitments } }
}

function application(overrides = {}) {
  const source = initialApplications[0]
  return { ...source, id: 'application-c13', campaignId: 'campaign-1', campaign: 'Creator education series', brand: BRAND, creatorId: OWNER, creator: 'Creator', rate: 25_000, status: 'Accepted', ...overrides }
}

test('C12 accepted-application sync is owner-scoped, stable, and leaves agreement fields unconfirmed', () => {
  const pending = application({ status: 'Under review' })
  assert.deepEqual(syncAcceptedApplication([], pending, initialCampaigns[0], OWNER, NOW), [])

  const accepted = application()
  const first = syncAcceptedApplication([], accepted, initialCampaigns[0], OWNER, NOW)
  const second = syncAcceptedApplication(first, accepted, initialCampaigns[0], OWNER, NOW)
  assert.equal(first.length, 1)
  assert.equal(second.length, 1)
  assert.equal(second[0].id, first[0].id)
  assert.equal(second[0].workflow.lifecycle, 'awaiting-agreement')
  assert.equal(second[0].workflow.scopeConfirmed, false)
  assert.deepEqual(second[0].workflow.deliverables, [])
  assert.equal(second[0].startDate, '')
  assert.equal(second[0].endDate, '')
  assert.equal(second[0].description, initialCampaigns[0].description)
  assert.deepEqual(syncAcceptedApplication([], accepted, initialCampaigns[0], 'another-creator', NOW), [])
})

test('C13 persistence restores accepted applications once and recovers only valid owner state', () => {
  const accepted = application()
  const malformedAccepted = { ...deal({ id: 'deal-application-c13' }), applicationId: accepted.id, workflow: { version: 77 } }
  const crossOwnerExternal = deal({ id: 'private-other-owner', sourceKind: 'external', ownerCreatorId: 'someone-else' })
  const legacy = initialProfessionalState.deals[0]
  const source = { ...initialProfessionalState, deals: [null, malformedAccepted, crossOwnerExternal, legacy] }
  const restored = restoreC13ProfessionalState({ professional: source, ownerCreatorId: OWNER, applications: [accepted], campaigns: initialCampaigns, fallbackAvailability: initialProfessionalState.availability, at: NOW })
  const restoredAgain = restoreC13ProfessionalState({ professional: restored, ownerCreatorId: OWNER, applications: [accepted], campaigns: initialCampaigns, fallbackAvailability: initialProfessionalState.availability, at: NOW })
  assert.equal(restored.deals.filter((item) => item.applicationId === accepted.id).length, 1)
  assert.equal(restoredAgain.deals.filter((item) => item.applicationId === accepted.id).length, 1)
  assert.equal(restored.deals.some((item) => item.id === 'private-other-owner'), false)
  assert.equal(restored.deals.some((item) => item.id === legacy.id), true)
  assert.equal(restored.deals.find((item) => item.applicationId === accepted.id).workflow.ownerCreatorId, OWNER)
})

test('C07 collaboration lifecycle requires confirmed application scope and rejects actor, jump and terminal violations', () => {
  const unconfirmed = add(deal(), { requiresApproval: true })
  assert.equal(confirmCollaborationScope(unconfirmed, CREATOR, 'Proposed scope', 'confirm-unaccepted', NOW, 'Accepted').reason, 'application-agreement-not-confirmed')
  const scoped = confirm(unconfirmed)
  assert.equal(scoped.workflow.lifecycle, 'confirmed')
  assert.equal(scoped.workflow.scopeConfirmed, true)
  assert.equal(scoped.deliverables, 'Two agreed short-form deliverables with the listed review and deadline terms.')
  assert.equal(scoped.workflow.history.length, 2)
  assert.equal(validateCollaborationTransition({ record: scoped, actor: { role: 'creator', id: 'intruder' }, next: 'in-progress', operationId: 'wrong-owner' }).reason, 'owner-or-brand-mismatch')
  assert.equal(transitionCollaboration(scoped, BRAND_ACTOR, 'in-progress', 'brand-start', NOW, 'In progress').reason, 'creator-action-required')
  assert.equal(transitionCollaboration(scoped, CREATOR, 'completed', 'skip-work', NOW).reason, 'required-deliverables-unresolved')
  const inProgress = start(scoped)
  assert.equal(transitionCollaboration(inProgress, CREATOR, 'confirmed', 'backwards', NOW).reason, 'invalid-transition')
  const cancelled = transitionCollaboration(inProgress, CREATOR, 'cancelled', 'cancel-collaboration', NOW)
  assert.equal(cancelled.ok, true)
  assert.equal(transitionCollaboration(cancelled.value, CREATOR, 'in-progress', 'reopen-cancelled', NOW).reason, 'terminal-collaboration')
  assert.equal(submitDeliverable(cancelled.value, CREATOR, { deliverableId: 'deliverable-1', url: 'https://instagram.com/p/a', notes: '', operationId: 'submit-cancelled', at: NOW }).reason, 'collaboration-not-submittable')
  assert.equal(cancelled.value.workflow.commitments.length, 0)
})

test('C07 internal submission and review enforce actor boundaries and preserve revision history', () => {
  let record = start(confirm(add(deal(), { requiresApproval: true })))
  const submitted = submitDeliverable(record, CREATOR, { deliverableId: 'deliverable-1', url: 'https://www.instagram.com/p/first', notes: 'First version', operationId: 'submit-1', at: NOW, contentItemId: 'post-c11-1' })
  assert.equal(submitted.ok, true)
  record = submitted.value
  assert.equal(record.workflow.deliverables[0].submissionHistory[0].version, 1)
  assert.equal(record.workflow.deliverables[0].submissionHistory[0].contentItemId, 'post-c11-1')
  assert.equal(JSON.stringify(record).includes('mediaData'), false)
  assert.equal(submitDeliverable(record, CREATOR, { deliverableId: 'deliverable-1', url: 'javascript:alert(1)', notes: '', operationId: 'unsafe-url', at: NOW }).reason, 'invalid-content-url')
  assert.equal(submitDeliverable(record, CREATOR, { deliverableId: 'deliverable-1', url: 'data:text/html,hi', notes: '', operationId: 'data-url', at: NOW }).reason, 'invalid-content-url')
  assert.equal(submitDeliverable(record, { role: 'creator', id: 'another-creator' }, { deliverableId: 'deliverable-1', url: 'https://instagram.com/p/a', notes: '', operationId: 'foreign-submit', at: NOW }).reason, 'owner-mismatch')
  assert.equal(reviewInternalDeliverable(record, CREATOR, 'deliverable-1', 'approved', 'Self approval', 'self-approval', NOW).reason, 'brand-review-required')
  const revised = reviewInternalDeliverable(record, BRAND_ACTOR, 'deliverable-1', 'changes-requested', 'Please correct the caption.', 'brand-revision', NOW)
  assert.equal(revised.ok, true)
  assert.equal(submitDeliverable(revised.value, CREATOR, { deliverableId: 'deliverable-1', url: 'https://instagram.com/p/second', notes: 'Revised version', operationId: 'submit-2', at: '2026-12-08T09:00:00+05:30' }).value.workflow.deliverables[0].submissionHistory.at(-1).version, 2)
  const secondSubmission = submitDeliverable(revised.value, CREATOR, { deliverableId: 'deliverable-1', url: 'https://instagram.com/p/second', notes: 'Revised version', operationId: 'submit-2', at: '2026-12-08T09:00:00+05:30' })
  assert.equal(secondSubmission.ok, true)
  assert.equal(secondSubmission.value.workflow.deliverables[0].submissionHistory.length, 3)
  assert.equal(submitDeliverable(secondSubmission.value, CREATOR, { deliverableId: 'deliverable-1', url: 'https://instagram.com/p/second', notes: 'Revised version', operationId: 'submit-3', at: '2026-12-08T09:00:00+05:30' }).reason, 'duplicate-submission')
  const approved = reviewInternalDeliverable(secondSubmission.value, BRAND_ACTOR, 'deliverable-1', 'approved', 'Approved', 'brand-approve', NOW)
  assert.equal(approved.ok, true)
  assert.equal(calculateProgress(approved.value).progressPercent, 100)
  assert.equal(transitionCollaboration(approved.value, CREATOR, 'completed', 'complete-approved', NOW).ok, true)
})

test('C07 external feedback and manual completion are explicitly creator-reported', () => {
  const external = add(deal({ id: 'external-1', sourceKind: 'external' }), { requiresApproval: true })
  let record = start(confirm(external, { applicationStatus: undefined }))
  record = submitDeliverable(record, CREATOR, { deliverableId: 'deliverable-1', url: 'https://brand.example/brief', notes: '', operationId: 'external-submit', at: NOW }).value
  assert.notEqual(recordExternalFeedback(record, BRAND_ACTOR, 'deliverable-1', 'approved', 'Pretend verified review', 'wrong-external-actor', NOW).ok, true)
  const feedback = recordExternalFeedback(record, CREATOR, 'deliverable-1', 'approved', 'Brand confirmed in email; creator recorded.', 'record-external-feedback', NOW)
  assert.equal(feedback.ok, true)
  assert.equal(feedback.value.workflow.deliverables[0].submissionHistory.at(-1).source, 'manual-external-review')
  assert.equal(feedback.value.workflow.deliverables[0].submissionHistory.at(-1).reviewerNote.includes('creator'), true)

  let manual = add(deal({ id: 'external-manual', sourceKind: 'external' }), { requiresApproval: false })
  manual = start(confirm(manual, { applicationStatus: undefined }))
  const completed = completeDeliverable(manual, CREATOR, 'deliverable-1', 'complete-manual-external', NOW)
  assert.equal(completed.ok, true)
  assert.equal(completed.value.workflow.history.at(-1).note.includes('not independently verified'), true)
})

test('C18 availability distinguishes known, unknown, unavailable, partial and date overrides', () => {
  const allDays = availability({ weeklyIntervals: { Monday: [{ start: '09:00', end: '17:00' }], Tuesday: [{ start: '09:00', end: '17:00' }], Sunday: [{ start: '09:00', end: '17:00' }] } })
  const monday = resolveAvailability(allDays, '2026-12-07', '2026-12-07', [], OWNER)
  assert.equal(monday.state, 'available')
  assert.equal(monday.knownAvailableMinutes, 480)
  const unknown = resolveAvailability({ timezone: 'Asia/Kolkata' }, '2026-12-07', '2026-12-07', [], OWNER)
  assert.equal(unknown.state, 'unknown')
  assert.equal(unknown.knownAvailableMinutes, null)
  const exceptionSource = availability({ availableDays: ['Monday'], weeklyIntervals: { Monday: [{ start: '09:00', end: '17:00' }] }, dateExceptions: [{ date: '2026-12-13', state: 'partially-available', intervals: [{ start: '12:00', end: '16:00' }] }, { date: '2026-12-07', state: 'unavailable' }] })
  assert.equal(resolveAvailability(exceptionSource, '2026-12-13', '2026-12-13', [], OWNER).knownAvailableMinutes, 240)
  assert.equal(resolveAvailability(exceptionSource, '2026-12-07', '2026-12-07', [], OWNER).state, 'unavailable')
  const explicitlyUnavailable = resolveAvailability(availability({ status: 'Unavailable' }), '2026-12-07', '2026-12-07', [], OWNER)
  assert.equal(explicitlyUnavailable.state, 'unavailable')
})

test('C18 availability subtracts the union of overlapping blocks and only the requested creator commitments', () => {
  const source = availability({ availableDays: ['Monday'], weeklyIntervals: { Monday: [{ start: '09:00', end: '17:00' }] }, unavailableIntervals: [{ startAt: '2026-12-07T11:00:00+05:30', endAt: '2026-12-07T13:00:00+05:30' }, { startAt: '2026-12-07T12:00:00+05:30', endAt: '2026-12-07T14:00:00+05:30' }], bufferBeforeMinutes: 15, bufferAfterMinutes: 15 })
  const otherOwner = commit({ id: 'foreign-booking', ownerCreatorId: 'another-creator', startAt: '2026-12-07T15:00:00+05:30', endAt: '2026-12-07T16:00:00+05:30' })
  const mine = commit({ id: 'own-booking', startAt: '2026-12-07T13:00:00+05:30', endAt: '2026-12-07T14:00:00+05:30' })
  const result = resolveAvailability(source, '2026-12-07', '2026-12-07', [otherOwner, mine], OWNER)
  assert.equal(result.knownAvailableMinutes, 285)
  assert.equal(result.days[0].state, 'partially-available')
  assert.equal(result.days[0].intervals.reduce((sum, interval) => sum + (Date.parse(interval.endAt) - Date.parse(interval.startAt)) / 60_000, 0), 285)
})

test('C18 recurring and overnight hours respect timezone and malformed intervals stay unknown', () => {
  assert.equal(weekdayForDate('2026-12-07'), 'Monday')
  assert.equal(addDateDays('2026-12-07', 1), '2026-12-08')
  const instant = localDateTimeToInstant('2026-12-08', '00:30', 'Asia/Kolkata')
  assert.equal(instant, '2026-12-07T19:00:00.000Z')
  assert.equal(localDateAt(instant, 'Asia/Kolkata'), '2026-12-08')
  const overnight = availability({ availableDays: ['Monday'], weeklyIntervals: { Monday: [{ start: '22:00', end: '02:00' }] } })
  const carry = resolveAvailability(overnight, '2026-12-08', '2026-12-08', [], OWNER)
  assert.equal(carry.state, 'partially-available')
  assert.equal(carry.knownAvailableMinutes, 120)
  const invalid = resolveAvailability(availability({ unavailableIntervals: [{ startAt: '2026-12-08T12:00:00+05:30', endAt: '2026-12-08T12:00:00+05:30' }] }), '2026-12-07', '2026-12-07', [], OWNER)
  assert.equal(invalid.state, 'unknown')
  const updated = updateAvailabilitySettings({ current: availability(), next: availability({ dateExceptions: [{ date: '2026-12-07', state: 'unavailable' }, { date: '2026-12-07', state: 'available' }] }), actor: CREATOR, ownerCreatorId: OWNER })
  assert.equal(updated.reason, 'duplicate-or-invalid-date-exception')
  assert.equal(updateAvailabilitySettings({ current: availability(), next: availability(), actor: { role: 'creator', id: 'other' }, ownerCreatorId: OWNER }).reason, 'owner-mismatch')
})

test('C18 conflict detection uses half-open intervals and flags tentative, unavailable, outside-hours and proposed work', () => {
  const first = commit({ id: 'first', startAt: '2026-12-07T09:00:00+05:30', endAt: '2026-12-07T10:00:00+05:30' })
  const adjacent = commit({ id: 'adjacent', collaborationId: 'collaboration-2', startAt: '2026-12-07T10:00:00+05:30', endAt: '2026-12-07T11:00:00+05:30' })
  assert.equal(detectSchedulingConflicts({ commitments: [first, adjacent] }).length, 0)
  const overlap = commit({ id: 'overlap', collaborationId: 'collaboration-2', startAt: '2026-12-07T09:30:00+05:30', endAt: '2026-12-07T10:30:00+05:30', certainty: 'tentative' })
  const tentative = detectSchedulingConflicts({ commitments: [first, overlap] })
  assert.equal(tentative[0].kind, 'tentative-overlap')
  assert.equal(tentative[0].severity, 'warning')
  const proposed = commit({ id: 'proposal', collaborationId: 'collaboration-2', startAt: '2026-12-07T09:30:00+05:30', endAt: '2026-12-07T10:30:00+05:30' })
  const proposedResult = detectSchedulingConflicts({ commitments: [first], proposedCommitment: proposed })
  assert.equal(proposedResult[0].kind, 'commitment-overlap')
  assert.equal(proposedResult[0].severity, 'warning')
  const blocked = detectSchedulingConflicts({ commitments: [first], availabilityByCreator: { [OWNER]: availability({ unavailableIntervals: [{ startAt: '2026-12-07T09:30:00+05:30', endAt: '2026-12-07T09:45:00+05:30' }] }) } })
  assert.equal(blocked.some((item) => item.kind === 'unavailable-time' && item.commitmentIds.includes('first')), true)
  const outside = commit({ id: 'outside', startAt: '2026-12-07T18:00:00+05:30', endAt: '2026-12-07T19:00:00+05:30' })
  assert.equal(detectSchedulingConflicts({ commitments: [outside], availabilityByCreator: { [OWNER]: availability() } }).some((item) => item.kind === 'outside-availability'), true)
})

test('C18 conflicts cover after-deadline work, invalid intervals, dependency order and ignore terminal commitments', () => {
  const late = commit({ id: 'late', startAt: '2026-12-08T22:00:00+05:30', endAt: '2026-12-09T00:30:00+05:30', deadlineDate: '2026-12-08' })
  assert.equal(detectSchedulingConflicts({ commitments: [late] }).some((item) => item.kind === 'after-deadline'), true)
  const invalid = commit({ id: 'invalid', startAt: '2026-12-08T10:00:00+05:30', endAt: '2026-12-08T09:00:00+05:30' })
  assert.equal(detectSchedulingConflicts({ commitments: [invalid] }).some((item) => item.kind === 'invalid-interval'), true)
  const canceled = { ...late, id: 'canceled', state: 'cancelled' }
  assert.equal(detectSchedulingConflicts({ commitments: [canceled] }).length, 0)
  const prerequisite = { id: 'pre', collaborationId: 'collaboration-1', dependencies: [], state: 'in-progress', plannedIntervals: [] }
  const dependent = { id: 'next', collaborationId: 'collaboration-1', dependencies: [{ deliverableId: 'pre', requires: 'completed' }], state: 'pending', plannedIntervals: [] }
  const preWork = commit({ id: 'pre-work', deliverableId: 'pre', startAt: '2026-12-08T12:00:00+05:30', endAt: '2026-12-08T13:00:00+05:30' })
  const nextWork = commit({ id: 'next-work', deliverableId: 'next', startAt: '2026-12-08T10:00:00+05:30', endAt: '2026-12-08T11:00:00+05:30' })
  assert.equal(detectSchedulingConflicts({ commitments: [preWork, nextWork], deliverables: [prerequisite, dependent] }).some((item) => item.kind === 'dependency-order'), true)
})

function capacityRecord(id, commitments = [], deliverables = [], lifecycle = 'in-progress', ownerCreatorId = OWNER) {
  const value = deal({ id, lifecycle, ownerCreatorId })
  return { ...value, workflow: { ...value.workflow, scopeConfirmed: true, commitments: commitments.map((item) => ({ ...item, collaborationId: id })), deliverables: deliverables.map((item) => ({ ...item, collaborationId: id })) } }
}

test('A03 capacity fixture A: confirmed plus tentative planned minutes produce 75%, 300 remaining and separate certainty totals', () => {
  const first = commit({ id: 'booked-600', startAt: '2026-12-07T09:00:00+05:30', endAt: '2026-12-07T19:00:00+05:30', allocatedMinutes: 600 })
  const second = commit({ id: 'tentative-300', startAt: '2026-12-08T09:00:00+05:30', endAt: '2026-12-08T14:00:00+05:30', certainty: 'tentative', allocatedMinutes: 300 })
  const result = assessCapacity({ collaborations: [capacityRecord('capacity-fixture-a', [first, second])], ownerCreatorId: OWNER, availability: availability({ maxWeeklyWorkMinutes: 1200 }), startDate: '2026-12-07', endDateInclusive: '2026-12-13', timezone: 'Asia/Kolkata' })
  assert.equal(result.weekly.confirmedWorkMinutes, 600)
  assert.equal(result.weekly.tentativeWorkMinutes, 300)
  assert.equal(result.weekly.knownWorkMinutes, 900)
  assert.equal(result.weekly.utilizationPercent, 75)
  assert.equal(result.weekly.remainingMinutes, 300)
  assert.equal(result.weekly.overloadMinutes, 0)
})

test('A03 capacity fixture B and C: 1,500/1,200 overloads by 300; four active records exceed a limit of three by one', () => {
  const commitments = [
    commit({ id: 'work-a', startAt: '2026-12-07T09:00:00+05:30', endAt: '2026-12-07T19:00:00+05:30', allocatedMinutes: 900 }),
    commit({ id: 'work-b', startAt: '2026-12-08T09:00:00+05:30', endAt: '2026-12-08T19:00:00+05:30', allocatedMinutes: 600 }),
  ]
  const records = [capacityRecord('capacity-a', commitments), ...['b', 'c', 'd'].map((id) => capacityRecord(`capacity-${id}`))]
  const result = assessCapacity({ collaborations: records, ownerCreatorId: OWNER, availability: availability({ maxWeeklyWorkMinutes: 1200, maxConcurrent: 3 }), startDate: '2026-12-07', endDateInclusive: '2026-12-13' })
  assert.equal(result.weekly.knownWorkMinutes, 1500)
  assert.equal(result.weekly.utilizationPercent, 125)
  assert.equal(result.weekly.remainingMinutes, 0)
  assert.equal(result.weekly.overloadMinutes, 300)
  assert.equal(result.weekly.state, 'over-capacity')
  assert.equal(result.activeCollaborations.count, 4)
  assert.equal(result.activeCollaborations.excess, 1)
  assert.equal(result.activeCollaborations.state, 'over-capacity')
})

test('A03 capacity handles zero/missing limits, unknown effort, duplicate IDs, mixed ownership and terminal work', () => {
  const estimate = { id: 'estimate', type: 'reel', title: 'Unscheduled estimate', description: '', requirements: 'Work', dueDate: '2026-12-10', mandatory: true, dependencies: [], requiresApproval: false, requiresPublication: false, state: 'pending', submissionHistory: [], plannedIntervals: [], estimatedEffortMinutes: 240 }
  const unknown = { ...estimate, id: 'unknown', dueDate: undefined, estimatedEffortMinutes: undefined }
  const duplicate = commit({ id: 'same', startAt: '2026-12-07T09:00:00+05:30', endAt: '2026-12-07T10:00:00+05:30', allocatedMinutes: 60 })
  const record = capacityRecord('capacity-edge', [duplicate, duplicate], [estimate, unknown])
  const result = assessCapacity({ collaborations: [record, capacityRecord('foreign-capacity', [commit({ id: 'foreign', ownerCreatorId: 'someone-else', collaborationId: 'foreign-capacity', startAt: '2026-12-07T09:00:00+05:30', endAt: '2026-12-07T19:00:00+05:30', allocatedMinutes: 5000 })], [], 'in-progress', 'someone-else')], ownerCreatorId: OWNER, availability: availability({ maxWeeklyWorkMinutes: 0, maxDailyWorkMinutes: 0 }), startDate: '2026-12-07', endDateInclusive: '2026-12-13' })
  assert.equal(result.weekly.confirmedWorkMinutes, 60)
  assert.equal(result.weekly.unscheduledEstimateMinutes, 240)
  assert.equal(result.weekly.unknownEffortCount, 1)
  assert.equal(result.weekly.overloadMinutes, 60)
  assert.equal(result.weekly.state, 'over-capacity')
  assert.equal(result.weekly.utilizationPercent, null)
  assert.equal(Number.isFinite(result.weekly.knownWorkMinutes), true)
  assert.equal(result.dailyByDate.find((item) => item.date === '2026-12-07').assessment.knownWorkMinutes, 60)
  const zero = assessCapacity({ collaborations: [], ownerCreatorId: OWNER, availability: availability({ maxWeeklyWorkMinutes: 0 }), startDate: '2026-12-07', endDateInclusive: '2026-12-13' })
  assert.equal(zero.weekly.utilizationPercent, null)
  assert.equal(zero.weekly.state, 'at-capacity')
  const missing = assessCapacity({ collaborations: [], ownerCreatorId: OWNER, availability: availability(), startDate: '2026-12-07', endDateInclusive: '2026-12-13' })
  assert.equal(missing.weekly, null)
  const tooLarge = assessCapacity({ collaborations: [], ownerCreatorId: OWNER, availability: availability(), startDate: '2026-01-01', endDateInclusive: '2027-01-02' })
  assert.equal(tooLarge.weekly, null)
  assert.match(tooLarge.limitations[0], /invalid/i)
})

test('A03 weekly workload respects local week boundaries and reports the busiest week', () => {
  const first = commit({ id: 'week-a', startAt: '2026-12-13T20:00:00+05:30', endAt: '2026-12-13T22:00:00+05:30' })
  const second = commit({ id: 'week-b', collaborationId: 'week-two', startAt: '2026-12-14T09:00:00+05:30', endAt: '2026-12-14T19:00:00+05:30', allocatedMinutes: 600 })
  const result = assessCapacity({ collaborations: [capacityRecord('week-one', [first]), capacityRecord('week-two', [second])], ownerCreatorId: OWNER, availability: availability({ maxWeeklyWorkMinutes: 480 }), startDate: '2026-12-07', endDateInclusive: '2026-12-20' })
  assert.equal(result.weeklyByWeek.length, 2)
  assert.equal(result.weeklyByWeek[0].weekStartDate, '2026-12-07')
  assert.equal(result.weeklyByWeek[0].assessment.knownWorkMinutes, 120)
  assert.equal(result.weeklyByWeek[1].weekStartDate, '2026-12-14')
  assert.equal(result.weeklyByWeek[1].assessment.knownWorkMinutes, 600)
  assert.equal(result.weekly.knownWorkMinutes, 600)
  assert.equal(result.weekly.overloadMinutes, 120)
})

test('A04 deadline priorities sort overdue action ahead of blocked and review-waiting work with stable ties', () => {
  let record = deal({ id: 'priority' })
  record = add(record, { id: 'overdue', dueDate: '2026-12-08' })
  record = add(record, { id: 'due-today-a', dueDate: '2026-12-09' })
  record = add(record, { id: 'due-today-b', dueDate: '2026-12-09' })
  record = add(record, { id: 'blocked', dueDate: '2026-12-10', dependencies: [{ deliverableId: 'overdue', requires: 'completed' }] })
  record = add(record, { id: 'no-deadline' })
  let priorities = prioritizeDeadlines([record], '2026-12-09', 'Asia/Kolkata', OWNER)
  assert.equal(priorities[0].deliverableId, 'overdue')
  assert.equal(priorities[0].urgency, 'overdue')
  assert.equal(priorities.find((item) => item.deliverableId === 'due-today-a').urgency, 'due-today')
  assert.ok(priorities.findIndex((item) => item.deliverableId === 'due-today-a') < priorities.findIndex((item) => item.deliverableId === 'due-today-b'))
  assert.equal(priorities.find((item) => item.deliverableId === 'blocked').actionable, false)
  assert.equal(priorities.find((item) => item.deliverableId === 'no-deadline').urgency, 'deadline-not-set')
  const blockedWithSharedId = deal({ id: 'blocked-collaboration' })
  blockedWithSharedId.workflow.deliverables = [node('same-deliverable', blockedWithSharedId.id, [{ deliverableId: 'missing', requires: 'completed' }])]
  const clearWithSharedId = deal({ id: 'clear-collaboration' })
  clearWithSharedId.workflow.deliverables = [node('same-deliverable', clearWithSharedId.id)]
  const scopedPriorities = prioritizeDeadlines([blockedWithSharedId, clearWithSharedId], '2026-12-09', 'Asia/Kolkata', OWNER)
  assert.equal(scopedPriorities.find((item) => item.collaborationId === blockedWithSharedId.id).urgency, 'blocked')
  assert.equal(scopedPriorities.find((item) => item.collaborationId === clearWithSharedId.id).urgency, 'deadline-not-set')
  let waiting = start(confirm(add(deal({ id: 'review-wait' }), { id: 'review', requiresApproval: true, dueDate: '2026-12-08' })))
  waiting = submitDeliverable(waiting, CREATOR, { deliverableId: 'review', url: 'https://instagram.com/p/review', notes: '', operationId: 'wait-submit', at: NOW }).value
  const waitingPriority = prioritizeDeadlines([waiting], '2026-12-09T20:00:00.000Z', 'Asia/Kolkata', OWNER)[0]
  assert.equal(waitingPriority.urgency, 'awaiting-review')
  assert.equal(waitingPriority.actionable, false)
})

test('A05 progress uses required scope only and does not count pending publication as complete', () => {
  let record = deal({ id: 'progress' })
  record = add(record, { id: 'required-a' })
  record = add(record, { id: 'required-b' })
  record = add(record, { id: 'required-c', requiresApproval: true })
  record = add(record, { id: 'required-d', requiresPublication: true, requiresApproval: true })
  record = add(record, { id: 'optional', mandatory: false })
  const removed = amendCancelledScope(record, CREATOR, 'optional', 'remove-optional-creator', NOW)
  assert.equal(removed.ok, true)
  const finalizedRemoval = amendCancelledScope(removed.value, BRAND_ACTOR, 'optional', 'remove-optional-brand', NOW)
  assert.equal(finalizedRemoval.ok, true)
  record = finalizedRemoval.value
  const unscoped = { ...record, workflow: { ...record.workflow, lifecycle: 'in-progress' } }
  assert.equal(transitionCollaboration(unscoped, CREATOR, 'completed', 'scope-required', NOW).reason, 'agreed-scope-required')
  record = { ...unscoped, workflow: { ...unscoped.workflow, scopeConfirmed: true } }
  record = { ...record, workflow: { ...record.workflow, deliverables: record.workflow.deliverables.map((item) => item.id === 'required-a' || item.id === 'required-b' ? { ...item, state: 'completed', completedAt: NOW } : item).map((item) => item.id === 'optional' ? { ...item, state: 'completed' } : item).map((item) => item.id === 'required-d' ? { ...item, state: 'approved' } : item) } }
  const progress = calculateProgress(record, '2026-12-09')
  assert.equal(progress.requiredTotal, 4)
  assert.equal(progress.requiredCompleted, 2)
  assert.equal(progress.optionalCompleted, 1)
  assert.equal(progress.progressPercent, 50)
  assert.equal(transitionCollaboration(record, CREATOR, 'completed', 'not-published', NOW).reason, 'required-deliverables-unresolved')
  const noRequired = start(confirm(add(deal({ id: 'optional-only' }), { id: 'optional-only-deliverable', mandatory: false })))
  assert.equal(calculateProgress(noRequired).assessable, false)
  const optionalCompleted = transitionCollaboration(noRequired, CREATOR, 'completed', 'complete-optional-only', NOW)
  assert.equal(optionalCompleted.ok, true)
})

function node(id, collaborationId = 'graph', dependencies = [], state = 'pending') {
  return { id, collaborationId, type: 'custom', title: id, description: '', requirements: '', plannedIntervals: [], mandatory: true, dependencies, requiresApproval: false, requiresPublication: false, state, submissionHistory: [] }
}

test('A06 dependency validation handles chains, duplicates, missing and cross-collaboration references, cycles and deterministic order', () => {
  const chain = [node('a', 'graph', [], 'completed'), node('b', 'graph', [{ deliverableId: 'a', requires: 'completed' }]), node('c', 'graph', [{ deliverableId: 'b', requires: 'completed' }])]
  const valid = validateDependencies(chain)
  assert.equal(valid.valid, true)
  assert.deepEqual(valid.topologicalOrder, ['a', 'b', 'c'])
  assert.deepEqual(validateDependencies(chain).topologicalOrder, valid.topologicalOrder)
  assert.equal(valid.errors.some((error) => error.code === 'unresolved-prerequisite' && error.deliverableId === 'c'), true)
  assert.equal(validateDependencies([node('self', 'graph', [{ deliverableId: 'self', requires: 'completed' }])]).valid, false)
  assert.equal(validateDependencies([node('a', 'graph', [{ deliverableId: 'b', requires: 'completed' }]), node('b', 'graph', [{ deliverableId: 'a', requires: 'completed' }])]).errors.filter((error) => error.code === 'cycle').length, 2)
  const longerCycle = [node('a', 'graph', [{ deliverableId: 'c', requires: 'completed' }]), node('b', 'graph', [{ deliverableId: 'a', requires: 'completed' }]), node('c', 'graph', [{ deliverableId: 'b', requires: 'completed' }])]
  assert.equal(validateDependencies(longerCycle).errors.filter((error) => error.code === 'cycle').length, 3)
  assert.equal(validateDependencies([node('a', 'graph', [{ deliverableId: 'missing', requires: 'completed' }])]).errors.some((error) => error.code === 'missing-dependency'), true)
  assert.equal(validateDependencies([node('a', 'one', [{ deliverableId: 'b', requires: 'completed' }]), node('b', 'two')]).errors.some((error) => error.code === 'cross-collaboration'), true)
  assert.equal(validateDependencies([node('a', 'graph', [{ deliverableId: 'b', requires: 'completed' }, { deliverableId: 'b', requires: 'completed' }]), node('b')]).errors.some((error) => error.code === 'duplicate-dependency'), true)
  const satisfied = validateDependencies([node('a', 'graph', [], 'completed'), node('b', 'graph', [{ deliverableId: 'a', requires: 'completed' }])])
  assert.equal(satisfied.errors.some((error) => error.code === 'unresolved-prerequisite'), false)
  assert.equal(validateDependencies(Array.from({ length: 500 }, (_, index) => node(`node-${index}`, 'large', index ? [{ deliverableId: `node-${index - 1}`, requires: 'completed' }] : []))).topologicalOrder.length, 500)
  const fanOut = [node('root', 'fan-out', [], 'completed'), ...Array.from({ length: 1000 }, (_, index) => node(`leaf-${index}`, 'fan-out', [{ deliverableId: 'root', requires: 'completed' }]))]
  const fanOutResult = validateDependencies(fanOut)
  assert.equal(fanOutResult.valid, true)
  assert.equal(fanOutResult.topologicalOrder.length, 1001)
})

test('A07 rejects invalid planned intervals and impossible scheduled timestamps', () => {
  const invalidPlan = addDeliverable(deal({ id: 'invalid-plan' }), CREATOR, { id: 'bad-plan', type: 'reel', title: 'Bad plan', description: '', requirements: 'Work', mandatory: true, dependencies: [], requiresApproval: false, requiresPublication: false, plannedIntervals: [{ startAt: '2026-02-30T10:00:00.000Z', endAt: '2026-02-30T11:00:00.000Z', certainty: 'confirmed' }] }, 'invalid-planned-interval', NOW)
  assert.equal(invalidPlan.reason, 'invalid-planned-interval')
  const confirmed = confirm(add(deal({ id: 'invalid-time' })))
  const invalidTime = scheduleCommitment(confirmed, CREATOR, { id: 'impossible-date', deliverableId: 'deliverable-1', startAt: '2026-02-30T10:00:00.000Z', endAt: '2026-02-30T11:00:00.000Z', certainty: 'confirmed' }, 'impossible-time', NOW)
  assert.equal(invalidTime.reason, 'invalid-interval')
})

test('A07 validates administrative scope removal with both internal actors and rejects invalid calendar scope', () => {
  const record = add(deal(), { id: 'remove-required' })
  const first = amendCancelledScope(record, CREATOR, 'remove-required', 'remove-creator', NOW)
  assert.equal(first.ok, true)
  assert.equal(first.value.workflow.deliverables[0].state, 'pending')
  assert.equal(calculateProgress(first.value).requiredTotal, 1)
  const second = amendCancelledScope(first.value, BRAND_ACTOR, 'remove-required', 'remove-brand', NOW)
  assert.equal(second.ok, true)
  assert.equal(second.value.workflow.deliverables[0].state, 'cancelled')
  assert.equal(calculateProgress(second.value).assessable, false)
  const badDate = confirmCollaborationScope(record, CREATOR, 'Scope', 'bad-dates', NOW, 'In progress', { startDate: '2026-12-20', endDate: '2026-12-10' })
  assert.equal(badDate.reason, 'invalid-collaboration-date-range')
})

test('C13 end-to-end domain flow covers accepted C12 work, dates, availability, conflicts, dependency, review, publication, progress and calendar', () => {
  const acceptedApp = application({ status: 'Accepted' })
  let [record] = syncAcceptedApplication([], acceptedApp, initialCampaigns[0], OWNER, NOW)
  record = add(record, { id: 'draft', title: 'Required Reel', dueDate: '2026-12-11', estimatedEffortMinutes: 60 })
  record = add(record, { id: 'story', title: 'Reviewed Story', type: 'story', dueDate: '2026-12-12', dependencies: [{ deliverableId: 'draft', requires: 'completed' }], requiresApproval: true, requiresPublication: true, estimatedEffortMinutes: 90 })
  record = confirm(record, { applicationStatus: 'In progress', startDate: '2026-12-07', endDate: '2026-12-13' })
  assert.equal(record.startDate, '2026-12-07')
  assert.equal(record.endDate, '2026-12-13')
  record = start(record)
  const calAtStart = collaborationCalendarEntries({ collaborations: [record], availability: availability({ dateExceptions: [{ date: '2026-12-09', state: 'unavailable' }] }), ownerCreatorId: OWNER, startDate: '2026-12-07', endDateInclusive: '2026-12-13' })
  assert.equal(calAtStart.some((item) => item.type === 'start' && item.date === '2026-12-07'), true)
  assert.equal(calAtStart.some((item) => item.type === 'deadline' && item.deliverableId === 'draft'), true)
  assert.equal(calAtStart.some((item) => item.type === 'unavailable' && item.date === '2026-12-09'), true)
  assert.equal(collaborationCalendarEntries({ collaborations: [record], availability: availability(), ownerCreatorId: 'someone-else', startDate: '2026-12-07', endDateInclusive: '2026-12-13' }).some((item) => item.collaborationId), false)

  const scheduleDraft = scheduleCommitment(record, CREATOR, { id: 'schedule-draft', deliverableId: 'draft', startAt: '2026-12-07T10:00:00+05:30', endAt: '2026-12-07T11:00:00+05:30', certainty: 'confirmed', allocatedMinutes: 60, deadlineDate: '2026-12-11' }, 'schedule-draft-op', NOW)
  assert.equal(scheduleDraft.ok, true)
  record = scheduleDraft.value
  const scheduleStory = scheduleCommitment(record, CREATOR, { id: 'schedule-story', deliverableId: 'story', startAt: '2026-12-08T12:00:00+05:30', endAt: '2026-12-08T13:00:00+05:30', certainty: 'confirmed', allocatedMinutes: 60, deadlineDate: '2026-12-12' }, 'schedule-story-op', NOW)
  assert.equal(scheduleStory.ok, true)
  record = scheduleStory.value
  const proposed = commit({ id: 'proposed-overlap', startAt: '2026-12-07T10:30:00+05:30', endAt: '2026-12-07T11:30:00+05:30' })
  assert.equal(detectSchedulingConflicts({ commitments: record.workflow.commitments, proposedCommitment: proposed })[0].severity, 'warning')
  const capacity = assessCapacity({ collaborations: [record], ownerCreatorId: OWNER, availability: availability({ maxWeeklyWorkMinutes: 600 }), startDate: '2026-12-07', endDateInclusive: '2026-12-13' })
  assert.equal(capacity.weekly.knownWorkMinutes, 120)
  assert.equal(capacity.weekly.utilizationPercent, 20)
  assert.equal(validateDependencies(record.workflow.deliverables).errors.some((item) => item.code === 'unresolved-prerequisite'), true)

  const completedDraft = completeDeliverable(record, CREATOR, 'draft', 'complete-draft', NOW)
  assert.equal(completedDraft.ok, true)
  record = completedDraft.value
  assert.equal(record.workflow.commitments.find((item) => item.id === 'schedule-draft').state, 'completed')
  const submitted = submitDeliverable(record, CREATOR, { deliverableId: 'story', url: 'https://www.instagram.com/p/ccb-c13-story', notes: 'First submission', operationId: 'story-submit-1', at: NOW, contentItemId: 'c11-story-id' })
  assert.equal(submitted.ok, true)
  record = reviewInternalDeliverable(submitted.value, BRAND_ACTOR, 'story', 'changes-requested', 'Update the call to action.', 'story-revision', NOW).value
  record = submitDeliverable(record, CREATOR, { deliverableId: 'story', url: 'https://www.instagram.com/p/ccb-c13-story-v2', notes: 'Updated CTA', operationId: 'story-submit-2', at: '2026-12-08T09:00:00+05:30', contentItemId: 'c11-story-id' }).value
  assert.equal(record.workflow.deliverables.find((item) => item.id === 'story').submissionHistory.length, 3)
  record = reviewInternalDeliverable(record, BRAND_ACTOR, 'story', 'approved', 'Approved in the existing application review path.', 'story-approved', NOW).value
  assert.equal(calculateProgress(record).progressPercent, 50)
  assert.equal(transitionCollaboration(record, CREATOR, 'completed', 'too-early-completion', NOW).reason, 'required-deliverables-unresolved')
  const published = recordPublication(record, CREATOR, 'story', 'https://www.instagram.com/p/ccb-c13-story-v2', 'story-published', NOW)
  assert.equal(published.ok, true)
  record = published.value
  assert.equal(calculateProgress(record).progressPercent, 100)
  assert.equal(validateDependencies(record.workflow.deliverables).errors.some((item) => item.code === 'unresolved-prerequisite'), false)
  const finished = transitionCollaboration(record, CREATOR, 'completed', 'finish-c13', NOW)
  assert.equal(finished.ok, true)
  assert.equal(finished.value.workflow.lifecycle, 'completed')
  assert.equal(finished.value.workflow.commitments.every((item) => item.state !== 'scheduled'), true)
  assert.equal(collaborationCalendarEntries({ collaborations: [finished.value], availability: availability(), ownerCreatorId: OWNER, startDate: '2026-12-07', endDateInclusive: '2026-12-13' }).some((item) => item.type === 'scheduled-work'), false)
})

test('A07 idempotency rejects duplicate transitions and malformed audit times without corrupting history', () => {
  const record = add(deal(), { id: 'audit' })
  assert.equal(transitionCollaboration(record, CREATOR, 'confirmed', 'bad-time', 'not-a-time', 'In progress').reason, 'invalid-timestamp')
  assert.equal(record.workflow.history.length, 1)
  const confirmed = confirm(record)
  const repeated = transitionCollaboration(confirmed, CREATOR, 'in-progress', 'same-op', NOW, 'In progress')
  assert.equal(repeated.ok, true)
  assert.equal(transitionCollaboration(repeated.value, CREATOR, 'cancelled', 'same-op', NOW).reason, 'duplicate-operation')
  assert.equal(transitionCollaboration(repeated.value, CREATOR, 'in-progress', 'same-op', NOW).reason, 'duplicate-operation')
})

