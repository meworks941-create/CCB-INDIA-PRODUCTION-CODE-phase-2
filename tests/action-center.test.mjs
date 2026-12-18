import test from 'node:test'
import assert from 'node:assert/strict'
import { actionId, emptyActionState, extractActions, prioritizeActions, reconcileActions, recordReminder, restoreActionState, updateAction } from '../lib/action-center/engine.ts'
import { defaultActionPreferences, restoreActionPreferences, updateActionPreferences, updateCreatorTimezone } from '../lib/action-center/settings.ts'
import { actionPreferencesKey, actionStateKey, readActionPreferences, readActionState, saveActionPreferences, saveActionState } from '../lib/action-center/persistence.ts'
import { extractCreatorActions } from '../lib/action-center/adapters.ts'
import { initialApplications, initialCampaigns, initialContent, verifiedCreatorProfile } from '../lib/ccb-data.ts'
import { initialProfessionalState } from '../lib/professional-data.ts'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { initialPortfolioSettings } from '../lib/portfolio-projection.ts'
import { emptyStudio } from '../lib/content-studio/storage.ts'
import { completeDeliverable } from '../lib/collaborations/workflow.ts'
import { projectPortfolio, publishPortfolio } from '../lib/portfolio-projection.ts'

const ownerId = verifiedCreatorProfile.id
const now = '2026-12-11T10:00:00+05:30'
const candidate = (patch = {}) => ({ ownerId, source: 'C13', entityType: 'deliverable', entityId: 'collab-1/deliverable-1', kind: 'deliverable-deadline', title: 'Finish the agreed deliverable', description: 'Open Collaborations to review the next step.', actionability: 'creator-action', destination: 'Collaborations', ...patch })
const stateWith = (candidates, before = emptyActionState(ownerId), asOf = now) => reconcileActions({ ownerId, candidates, previous: before, now: asOf })
const prefs = (patch = {}) => ({ ...defaultActionPreferences(ownerId), ...patch })

test('A01 extracts only owner-bound supported candidates and validates navigation destinations', () => {
  const result = extractActions({ ownerId, candidates: [candidate(), candidate(), candidate({ ownerId: 'creator-other' }), candidate({ destination: 'Settings' }), candidate({ deadline: 'not-a-date' }), candidate({ debugPayload: 'private' })] })
  assert.equal(result.candidates.length, 1)
  assert.equal(result.candidates[0].ownerId, ownerId)
  assert.equal(result.candidates[0].destination, 'Collaborations')
  assert.equal(result.exclusions.duplicate, 1)
  assert.equal(result.exclusions['owner-mismatch'], 1)
  assert.equal(result.exclusions['invalid-destination'], 1)
  assert.equal(result.exclusions['invalid-deadline'], 1)
  assert.equal(result.exclusions['invalid-content'], 1)
  assert.equal(Object.hasOwn(result.candidates[0], 'debugPayload'), false)
  const conflict = candidate({ entityId: 'conflict', title: 'Zeta copy', deadline: '2026-12-11', timezone: 'UTC', sourcePriority: 9, actionability: 'creator-action' })
  const moreSevere = candidate({ entityId: 'conflict', title: 'Alpha copy', deadline: '2026-12-11T19:00:00.000Z', timezone: 'Asia/Kolkata', sourcePriority: 1, actionability: 'blocked', critical: true })
  const merged = extractActions({ ownerId, candidates: [conflict, moreSevere] }).candidates[0]
  const mergedReverse = extractActions({ ownerId, candidates: [moreSevere, conflict] }).candidates[0]
  assert.deepEqual(merged, mergedReverse)
  assert.equal(merged.actionability, 'blocked')
  assert.equal(merged.deadline, '2026-12-11')
  assert.equal(merged.timezone, 'Asia/Kolkata')
  assert.equal(merged.sourcePriority, 1)
})

test('A02 deduplicates repeated extraction, preserves acknowledgment and resolves obsolete actions', () => {
  const triples = [candidate(), candidate(), candidate()]
  const first = stateWith(triples)
  assert.equal(first.actions.length, 1)
  const id = first.actions[0].id
  assert.equal(id, actionId(candidate()))
  const read = updateAction({ state: first, ownerId, id, operation: { kind: 'read' }, now })
  assert.equal(read.ok, true)
  const repeated = stateWith(triples, read.state)
  assert.equal(repeated.actions.length, 1)
  assert.equal(repeated.actions[0].id, id)
  assert.equal(repeated.actions[0].readAt, now)
  assert.equal(repeated.revision, read.state.revision)
  const resolved = stateWith([], repeated, '2026-12-11T10:01:00+05:30')
  assert.equal(resolved.actions.length, 0)
  assert.equal(resolved.resolved.length, 1)
  assert.equal(resolved.resolved[0].resolvedAt, '2026-12-11T10:01:00+05:30')
  assert.equal(stateWith([candidate()], resolved).actions.length, 0, 'a resolved continuous condition must not reopen')
})

test('A02 keeps legitimate actions distinct and treats recurring revisions as new occurrences', () => {
  const overdue = candidate({ entityId: 'collab-1/d1', deadline: '2026-12-11T09:00:00+05:30' })
  const revision1 = candidate({ entityId: 'collab-1/d2', kind: 'revision-request', occurrenceId: 'review-1' })
  const waiting = candidate({ entityId: 'collab-1/d3', actionability: 'awaiting', kind: 'deliverable-review' })
  const first = extractActions({ ownerId, candidates: [overdue, revision1, waiting] }).candidates
  assert.equal(first.length, 3)
  assert.equal(new Set(first.map(actionId)).size, 3)
  const readRevision = updateAction({ state: stateWith([revision1]), ownerId, id: actionId(revision1), operation: { kind: 'read' }, now })
  const closed = stateWith([], readRevision.state, '2026-12-11T11:00:00+05:30')
  const revision2 = { ...revision1, occurrenceId: 'review-2' }
  const recurring = stateWith([revision2], closed, '2026-12-11T12:00:00+05:30')
  assert.equal(recurring.actions.length, 1)
  assert.equal(recurring.actions[0].readAt, null)
  assert.notEqual(recurring.actions[0].id, actionId(revision1))
})

test('A03 orders an overdue, two-hour and eight-hour deadline deterministically', () => {
  const items = [
    candidate({ entityId: 'a', deadline: '2026-12-11T09:00:00+05:30', sourcePriority: 2 }),
    candidate({ entityId: 'b', deadline: '2026-12-11T12:00:00+05:30', sourcePriority: 2 }),
    candidate({ entityId: 'c', deadline: '2026-12-11T18:00:00+05:30', sourcePriority: 2 }),
  ]
  const state = stateWith(items)
  const rows = prioritizeActions({ state, preferences: prefs(), now })
  assert.deepEqual(rows.map(row => row.action.entityId), ['a', 'b', 'c'])
  assert.deepEqual(rows.map(row => row.remainingMs / 60_000), [-60, 120, 480])
  assert.deepEqual(rows.map(row => row.urgencyLabel), ['Overdue', 'Due soon', 'Due soon'])
  const waiting = stateWith([candidate({ entityId: 'waiting', actionability: 'awaiting', deadline: '2026-12-11T09:00:00+05:30' })])
  assert.equal(prioritizeActions({ state: waiting, preferences: prefs(), now })[0].urgencyLabel, 'Awaiting response')
  const invalid = extractActions({ ownerId, candidates: [candidate({ entityId: 'invalid', deadline: 'invalid' })] })
  assert.equal(invalid.candidates.length, 0)
})

test('A04 applies the 24-hour reminder threshold once without hiding work when preferences are disabled', () => {
  const deadline = '2026-12-12T18:00:00+05:30'
  const reminderAction = candidate({ entityId: 'friday-report', source: 'C15', entityType: 'campaign-report', kind: 'report-deadline', deadline, destination: 'Reports' })
  const state = stateWith([reminderAction])
  const lead = prioritizeActions({ state, preferences: prefs({ deadlineReminders: true, reminderLeadHours: 24 }), now: '2026-12-11T17:59:00+05:30' })[0]
  assert.equal(lead.reminderDue, false)
  const threshold = prioritizeActions({ state, preferences: prefs({ deadlineReminders: true, reminderLeadHours: 24 }), now: '2026-12-11T18:00:00+05:30' })[0]
  assert.equal(threshold.reminderDue, true)
  assert.equal(threshold.reminderActive, true)
  const recorded = recordReminder(state, threshold.action.id, '2026-12-11T18:00:00+05:30')
  const afterRecord = prioritizeActions({ state: recorded, preferences: prefs({ deadlineReminders: true, reminderLeadHours: 24 }), now: '2026-12-11T18:01:00+05:30' })[0]
  assert.equal(afterRecord.reminderDue, false)
  assert.equal(afterRecord.reminderActive, true, 'the due indicator remains visible after its occurrence is recorded')
  const disabled = prioritizeActions({ state, preferences: prefs({ enabledSources: ['C13'] }), now })[0]
  assert.equal(disabled.visible, true)
  assert.equal(disabled.notificationEligible, false)
})

test('A04 enforces read/unread, snooze expiry, resolution during snooze and dismissal boundaries', () => {
  const source = candidate({ deadline: '2026-12-11T18:00:00+05:30' })
  const state = stateWith([source])
  const id = state.actions[0].id
  const snoozed = updateAction({ state, ownerId, id, operation: { kind: 'snooze', until: '2026-12-11T14:00:00+05:30' }, now: '2026-12-11T12:00:00+05:30' })
  assert.equal(snoozed.ok, true)
  assert.equal(prioritizeActions({ state: snoozed.state, preferences: prefs(), now: '2026-12-11T13:00:00+05:30' })[0].visible, false)
  assert.equal(prioritizeActions({ state: snoozed.state, preferences: prefs(), now: '2026-12-11T14:00:00+05:30' })[0].visible, true)
  const pastDeadline = updateAction({ state, ownerId, id, operation: { kind: 'snooze', until: '2026-12-12T10:00:00+05:30' }, now: '2026-12-11T12:00:00+05:30' })
  assert.deepEqual(pastDeadline, { ok: false, reason: 'snooze-past-deadline' })
  const resolved = stateWith([], snoozed.state, '2026-12-11T13:30:00+05:30')
  assert.equal(resolved.actions.length, 0)
  assert.equal(prioritizeActions({ state: resolved, preferences: prefs(), now: '2026-12-11T14:00:00+05:30' }).length, 0)
  const markedRead = updateAction({ state, ownerId, id, operation: { kind: 'read' }, now })
  assert.equal(markedRead.state.actions[0].readAt, now)
  const markedUnread = updateAction({ state: markedRead.state, ownerId, id, operation: { kind: 'unread' }, now })
  assert.equal(markedUnread.state.actions[0].readAt, null)
  assert.equal(updateAction({ state, ownerId, id, operation: { kind: 'dismiss' }, now }).reason, 'invalid-transition')
  const info = stateWith([candidate({ entityId: 'info', source: 'C11', kind: 'review-complete', actionability: 'informational', destination: 'Content Studio' })])
  assert.equal(updateAction({ state: info, ownerId, id: info.actions[0].id, operation: { kind: 'dismiss' }, now }).ok, true)
})

test('A05 validates allowlisted settings updates, preserves unrelated preferences, and uses C13 for timezone', () => {
  const current = defaultActionPreferences(ownerId)
  const updated = updateActionPreferences({ ownerId, actorId: ownerId, current, patch: { informationalUpdates: true, enabledCategories: ['requires-attention', 'awaiting-response'] }, now })
  assert.equal(updated.ok, true)
  assert.deepEqual(updated.changedFields, ['enabledCategories', 'informationalUpdates'])
  assert.equal(updated.value.enabledSources.length, current.enabledSources.length)
  assert.equal(updated.value.deadlineReminders, current.deadlineReminders)
  assert.deepEqual(updateActionPreferences({ ownerId, actorId: ownerId, current, patch: { analyticsSharing: true }, now }), { ok: false, reason: 'unsupported-setting' })
  assert.deepEqual(updateActionPreferences({ ownerId, actorId: ownerId, current, patch: { reminderLeadHours: 13 }, now }), { ok: false, reason: 'invalid-preference' })
  assert.deepEqual(updateActionPreferences({ ownerId, actorId: 'creator-other', current, patch: { informationalUpdates: true }, now }), { ok: false, reason: 'owner-mismatch' })
  assert.equal(updateActionPreferences({ ownerId, actorId: ownerId, current, patch: {}, now }).value, current)
  assert.equal(updateActionPreferences({ ownerId, actorId: ownerId, current, patch: { enabledCategories: ['made-up'] }, now }).ok, false)
  const olderPreferences = restoreActionPreferences({ ...current, enabledCategories: undefined }, ownerId)
  assert.equal(olderPreferences.enabledCategories.length, current.enabledCategories.length, 'previous v1 preferences get the new category defaults')
  const availability = initialProfessionalState.availability
  const zone = updateCreatorTimezone({ ownerId, actorId: ownerId, current: availability, timezone: 'UTC' })
  assert.equal(zone.ok, true)
  assert.equal(zone.value.timezone, 'UTC')
  assert.equal(updateCreatorTimezone({ ownerId, actorId: ownerId, current: availability, timezone: 'Mars/Olympus' }).reason, 'invalid-timezone')
  assert.equal(updateCreatorTimezone({ ownerId, actorId: 'other', current: availability, timezone: 'UTC' }).reason, 'owner-mismatch')
})

test('A06 restores and persists owner-scoped state, rejects stale writes, and recovers malformed rows', () => {
  const memory = new Map()
  const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) }
  const state = stateWith([candidate()])
  const saved = saveActionState(storage, ownerId, 0, state)
  assert.equal(saved.ok, true)
  assert.equal(readActionState(storage, ownerId).actions[0].id, actionId(candidate()))
  assert.equal(memory.has(actionStateKey('creator-other')), false)
  assert.equal(saveActionState(storage, ownerId, 0, state).reason, 'stale-write')
  const preferences = defaultActionPreferences(ownerId)
  assert.equal(saveActionPreferences(storage, ownerId, readActionPreferences(storage, ownerId).updatedAt, preferences).ok, true)
  assert.equal(readActionPreferences(storage, ownerId).ownerId, ownerId)
  assert.equal(memory.has(actionPreferencesKey('creator-other')), false)
  const foreign = restoreActionState({ version: 1, ownerId: 'creator-other', revision: 1, actions: [state.actions[0]], resolved: [] }, ownerId)
  assert.equal(foreign.actions.length, 0)
  const corrupted = restoreActionState({ version: 1, ownerId, revision: 2, actions: [{ ...state.actions[0], source: 'C99' }, { ...state.actions[0], snoozedUntil: 'bad' }], resolved: [] }, ownerId)
  assert.equal(corrupted.actions.length, 0)
  const noThrow = readActionState({ getItem: () => '{bad' }, ownerId)
  assert.equal(noThrow.ownerId, ownerId)
  assert.equal(noThrow.actions.length, 0)
})

test('A01–A06 integrate controlled C08–C15 outputs without leaking the other creator', () => {
  const collaboration = {
    id: 'c13-fixture', applicationId: 'fixture-application', title: 'Fixture collaboration', brand: 'Fixture brand', source: 'CCB India',
    workflow: { version: 1, ownerCreatorId: ownerId, brandId: 'brand-fixture', sourceKind: 'internal', provenance: 'accepted-application', lifecycle: 'in-progress',
      scopeConfirmed: true, createdAt: now, updatedAt: now, revision: 2, deliverables: [
        { id: 'late', collaborationId: 'c13-fixture', title: 'Late Reel', mandatory: true, dueDate: '2026-12-08', dependencies: [], state: 'pending', submissionHistory: [], requiresApproval: true, requiresPublication: false },
        { id: 'review', collaborationId: 'c13-fixture', title: 'Submitted Reel', mandatory: true, dueDate: '2026-12-12', dependencies: [], state: 'submitted', submissionHistory: [{ id: 'sub-1', state: 'submitted', contentItemId: 'post-5', submittedAt: now }], requiresApproval: true, requiresPublication: false },
      ], commitments: [], history: [] },
  }
  const professional = {
    ...initialProfessionalState,
    availability: { ...initialProfessionalState.availability, timezone: 'Asia/Kolkata' },
    deals: [collaboration],
    growthPlanner: { version: 1, goals: [], plans: [{ account: ownerId, week: '2026-12-07', actions: [{ id: 'review', title: 'Review this week\'s plan', description: 'Choose your next planned step.', date: '2026-12-10', minutes: 15, complete: false }] }] },
    experimentLab: { version: 1, records: [{ id: 'exp-1', account: ownerId, name: 'Fixture test', hypothesis: 'A clear testable hypothesis.', dimension: 'format', metric: 'views', start: '2026-12-01', end: '2026-12-20', age: 24, scope: 'organic', target: 3,
      variants: [{ label: 'Short', format: 'reel' }, { label: 'Long', format: 'image' }], assignments: [{ id: 'a1', group: 'A' }, { id: 'a2', group: 'A' }, { id: 'a3', group: 'A' }, { id: 'b1', group: 'B' }], status: 'collecting', revision: 1, created: now, updated: now }] },
  }
  const content = initialContent.map(item => item.id === 'post-5' ? { ...item, applicationId: 'fixture-application' } : item)
  const studio = { ...emptyStudio, history: [{ id: 'studio-unknown', accountId: ownerId, source: { id: 'post-9' }, mode: 'demo', format: 'Reel', title: 'Fixture publishing attempt', caption: '', status: 'unknown', updatedAt: now }] }
  const portfolio = { ...initialPortfolio, headline: '', disclosure: initialPortfolioSettings(ownerId) }
  const inputs = { ownerId, now, professional, applications: [...initialApplications.filter(item => item.creatorId === ownerId), { id: 'fixture-application', campaignId: 'fixture-campaign', campaign: 'Fixture', brand: 'Fixture brand', creatorId: ownerId, creator: verifiedCreatorProfile.name, rate: 1, status: 'Invited' }],
    campaigns: initialCampaigns, content, studio, portfolio, reportSettings: [{ id: 'stale-report', ownerId, shared: true, collaborationId: 'deleted', updatedAt: now }] }
  const candidates = extractCreatorActions(inputs)
  const snapshot = extractActions({ ownerId, candidates: [...candidates, ...candidates] })
  assert.equal(snapshot.candidates.length, candidates.length)
  const state = stateWith(candidates)
  const ordered = prioritizeActions({ state, preferences: prefs(), now })
  assert.equal(state.actions.filter(item => item.source === 'C13').length >= 2, true)
  assert.equal(state.actions.some(item => item.source === 'C08'), true)
  assert.equal(state.actions.some(item => item.source === 'C09'), true)
  assert.equal(state.actions.some(item => item.source === 'C11' && item.kind === 'publishing-verification'), true)
  assert.equal(state.actions.some(item => item.source === 'C12' && item.entityId === 'fixture-application'), true)
  assert.equal(state.actions.some(item => item.source === 'C14'), true)
  assert.equal(state.actions.some(item => item.source === 'C15'), true)
  assert.equal(ordered.some(item => item.action.entityId === 'c13-fixture/late' && item.urgencyLabel === 'Overdue'), true)
  assert.equal(ordered.some(item => item.action.entityId === 'c13-fixture/review' && item.urgencyLabel === 'Awaiting response'), true)
  assert.equal(state.actions.some(item => item.ownerId === 'creator-other'), false)
  assert.equal(state.actions.some(item => item.source === 'C11' && item.entityId === 'post-5'), false, 'C13 owns the linked review action')
})

test('A02 metadata refresh preserves acknowledgment while recurrence remains a new action', () => {
  const original = candidate({ sourceRevision: 'v1', deadline: '2026-12-13', timezone: 'Asia/Kolkata' })
  const first = stateWith([original])
  const acknowledged = updateAction({ state: first, ownerId, id: first.actions[0].id, operation: { kind: 'read' }, now })
  const refreshed = stateWith([{ ...original, title: 'Updated agreed deliverable', sourceRevision: 'v2' }], acknowledged.state, '2026-12-11T10:05:00+05:30')
  assert.equal(refreshed.actions[0].title, 'Updated agreed deliverable')
  assert.equal(refreshed.actions[0].readAt, now)
  assert.equal(refreshed.actions[0].createdAt, first.actions[0].createdAt)
  assert.equal(refreshed.actions[0].sourceRevision, 'v2')
})

test('A03 uses creator timezone for date-only deadlines and deterministic source and ID ties', () => {
  const rows = stateWith([
    candidate({ entityId: 'z', deadline: '2026-12-11', timezone: 'UTC', sourcePriority: 2 }),
    candidate({ entityId: 'a', deadline: '2026-12-11', timezone: 'UTC', sourcePriority: 2 }),
    candidate({ entityId: 'india', deadline: '2026-12-11', timezone: 'Asia/Kolkata' }),
    candidate({ entityId: 'no-deadline', deadline: undefined }),
  ])
  const priority = prioritizeActions({ state: rows, preferences: prefs(), now: '2026-12-11T20:00:00.000Z' })
  assert.deepEqual(priority.map(row => row.action.entityId), ['india', 'a', 'z', 'no-deadline'])
  assert.deepEqual(priority.map(row => row.urgencyLabel), ['Overdue', 'Due today', 'Due today', 'Needs attention'])
  const closed = stateWith([], rows, now)
  assert.equal(prioritizeActions({ state: closed, preferences: prefs(), now }).length, 0)
})

test('A04 category and information preferences affect notification counts but not business action visibility', () => {
  const mandatory = candidate({ entityId: 'mandatory', source: 'C13', deadline: '2026-12-12' })
  const awaiting = candidate({ entityId: 'awaiting', actionability: 'awaiting' })
  const informational = candidate({ entityId: 'saved-opportunity', source: 'C12', entityType: 'saved-opportunity', kind: 'saved-deadline', actionability: 'informational', destination: 'Brand Opportunities' })
  const state = stateWith([mandatory, awaiting, informational])
  const settings = prefs({ enabledCategories: ['awaiting-response'], informationalUpdates: false })
  const rows = prioritizeActions({ state, preferences: settings, now })
  assert.equal(rows.find(row => row.action.entityId === 'mandatory').visible, true)
  assert.equal(rows.find(row => row.action.entityId === 'mandatory').notificationEligible, false)
  assert.equal(rows.find(row => row.action.entityId === 'awaiting').notificationEligible, true)
  assert.equal(rows.find(row => row.action.entityId === 'saved-opportunity').notificationEligible, false)
  const infoEnabled = prioritizeActions({ state, preferences: { ...settings, informationalUpdates: true }, now })
  assert.equal(infoEnabled.find(row => row.action.entityId === 'saved-opportunity').notificationEligible, true)
})

test('A06 mixed 250-action fixture is deterministic, deduplicated, acknowledged and owner isolated', () => {
  const base = Array.from({ length: 250 }, (_, index) => candidate({
    entityId: `mixed-${String(index).padStart(3, '0')}`,
    kind: index % 2 ? 'deliverable-deadline' : 'revision-request',
    occurrenceId: index % 2 ? undefined : `revision-${index}`,
    actionability: index % 11 === 0 ? 'awaiting' : index % 7 === 0 ? 'blocked' : 'creator-action',
    ...(index % 3 === 0 ? { deadline: `2026-12-${String(12 + index % 5).padStart(2, '0')}`, timezone: 'Asia/Kolkata' } : {}),
    sourcePriority: index % 5,
  }))
  const repeated = base.flatMap(item => [item, { ...item, title: `Duplicate ${item.entityId}` }, item])
  const extraction = extractActions({ ownerId, candidates: [...repeated, ...base.slice(0, 30).map(item => ({ ...item, ownerId: 'creator-other' }))] })
  const reverse = extractActions({ ownerId, candidates: [...repeated].reverse() })
  assert.equal(extraction.candidates.length, 250)
  assert.equal(extraction.exclusions.duplicate, 500)
  assert.equal(extraction.exclusions['owner-mismatch'], 30)
  assert.deepEqual(extraction.candidates, reverse.candidates)
  const first = reconcileActions({ ownerId, candidates: extraction.candidates, previous: emptyActionState(ownerId), now })
  const acknowledged = first.actions.slice(0, 25).reduce((state, item, index) => {
    const result = updateAction({ state, ownerId, id: item.id, operation: { kind: 'read' }, now: new Date(Date.parse(now) + index).toISOString() })
    return result.state
  }, first)
  const ordered = prioritizeActions({ state: acknowledged, preferences: prefs(), now })
  assert.equal(ordered.length, 250)
  assert.equal(new Set(ordered.map(item => item.action.id)).size, 250)
  assert.ok(ordered.every(item => item.action.ownerId === ownerId))
  assert.equal(ordered.filter(item => item.action.readAt).length, 25)
  assert.deepEqual(ordered.map(item => item.action.id), prioritizeActions({ state: acknowledged, preferences: prefs(), now }).map(item => item.action.id))
})

test('C13 source completion resolves its action and C14 disclosure revocation removes the projection', () => {
  const collaboration = {
    id: 'external-owned', title: 'Creator reported collaboration', brand: 'Local client', source: 'External', applicationId: '',
    workflow: { version: 1, ownerCreatorId: ownerId, sourceKind: 'external', provenance: 'manual-entry', lifecycle: 'in-progress', scopeConfirmed: true,
      createdAt: now, updatedAt: now, revision: 1, deliverables: [{ id: 'complete-me', collaborationId: 'external-owned', type: 'custom', title: 'Finish a draft', description: '', requirements: 'Creator records completion', mandatory: true,
        dueDate: '2026-12-12', plannedIntervals: [], dependencies: [], state: 'pending', submissionHistory: [], requiresApproval: false, requiresPublication: false }], commitments: [], history: [] },
  }
  const base = { ...initialProfessionalState, deals: [collaboration], availability: { ...initialProfessionalState.availability, timezone: 'Asia/Kolkata' } }
  const extract = professional => extractCreatorActions({ ownerId, now, professional, applications: [], campaigns: [], content: [], studio: emptyStudio, portfolio: initialPortfolio })
  const open = stateWith(extract(base))
  const work = open.actions.find(item => item.source === 'C13' && item.entityId === 'external-owned/complete-me')
  assert.ok(work)
  const snoozed = updateAction({ state: open, ownerId, id: work.id, operation: { kind: 'snooze', until: '2026-12-11T11:00:00+05:30' }, now })
  assert.equal(snoozed.ok, true)
  const completed = completeDeliverable(collaboration, { role: 'creator', id: ownerId }, 'complete-me', 'finish-1', '2026-12-11T10:30:00+05:30')
  assert.equal(completed.ok, true)
  const afterBusinessCompletion = { ...base, deals: [completed.value] }
  const reconciled = stateWith(extract(afterBusinessCompletion), snoozed.state, '2026-12-11T10:31:00+05:30')
  assert.equal(reconciled.actions.some(item => item.id === work.id), false)
  assert.equal(reconciled.resolved.some(item => item.id === work.id), true)
  assert.equal(prioritizeActions({ state: reconciled, preferences: prefs(), now: '2026-12-11T11:01:00+05:30' }).some(item => item.action.id === work.id), false)

  const settings = { ...initialPortfolioSettings(ownerId), selectedSections: ['about', 'expertise', 'services', 'analytics'], selectedMetrics: ['followers'] }
  const publication = publishPortfolio(initialPortfolio, settings, { id: ownerId, handle: verifiedCreatorProfile.handle }, [])
  assert.equal(publication.ok, true)
  const access = { evidence: [{ metric: 'followers', accountId: ownerId, provenance: 'measured', value: 1200, observedOn: '2026-12-10' }], collaborations: [], asOf: '2026-12-11' }
  const view = projectPortfolio({ ...access, profile: publication.value, policy: settings, expectedOwnerId: ownerId, viewerRole: 'brand', surface: 'brand-profile' })
  assert.equal(view.metrics.some(metric => metric.id === 'followers'), true)
  const revokedPolicy = { ...settings, selectedMetrics: [] }
  const revoked = projectPortfolio({ ...access, profile: publication.value, policy: revokedPolicy, expectedOwnerId: ownerId, viewerRole: 'brand', surface: 'brand-profile' })
  assert.equal(revoked.metrics.some(metric => metric.id === 'followers'), false)
})
