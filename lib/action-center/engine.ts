import { isDateOnly, localDateAt, localDateTimeToInstant, validTimezone } from '../collaborations/scheduling.ts'
import { actionSources, supportedDestinations, type ActionCandidate, type ActionGroup, type ActionPreferences, type ActionRecord, type ActionState, type ExclusionCode, type ExtractionResult, type PrioritizedAction } from './contracts.ts'

const MAX_TITLE = 140
const MAX_DESCRIPTION = 320
const MAX_RESOLVED = 200
const idPart = (value: string) => encodeURIComponent(value.trim())
const stamp = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value))
const text = (value: unknown, max: number): value is string => typeof value === 'string' && !!value.trim() && value.trim().length <= max
const candidateKeys = new Set(['ownerId', 'source', 'entityType', 'entityId', 'kind', 'occurrenceId', 'title', 'description', 'actionability', 'deadline', 'timezone', 'sourcePriority', 'critical', 'destination', 'sourceRevision'])
const recordKeys = new Set([...candidateKeys, 'id', 'createdAt', 'updatedAt', 'readAt', 'snoozedUntil', 'dismissedAt', 'resolvedAt', 'lastReminderKey'])

function safeCandidate(raw: ActionCandidate): ActionCandidate {
  return { ownerId: raw.ownerId.trim(), source: raw.source, entityType: raw.entityType.trim(), entityId: raw.entityId.trim(), kind: raw.kind.trim(),
    ...(raw.occurrenceId ? { occurrenceId: raw.occurrenceId.trim() } : {}), title: raw.title.trim(), description: raw.description.trim(),
    actionability: raw.actionability, ...(raw.deadline ? { deadline: raw.deadline } : {}), ...(raw.timezone ? { timezone: raw.timezone } : {}),
    ...(raw.sourcePriority !== undefined ? { sourcePriority: raw.sourcePriority } : {}), ...(raw.critical !== undefined ? { critical: raw.critical } : {}),
    destination: raw.destination, ...(raw.sourceRevision ? { sourceRevision: raw.sourceRevision } : {}) }
}

export function actionId(candidate: Pick<ActionCandidate, 'ownerId' | 'source' | 'entityType' | 'entityId' | 'kind' | 'occurrenceId'>) {
  return ['action', candidate.ownerId, candidate.source, candidate.entityType, candidate.entityId, candidate.kind, candidate.occurrenceId ?? 'continuous']
    .map(idPart).join(':')
}

function validCandidate(raw: ActionCandidate, ownerId: string): ExclusionCode | null {
  if (!raw || typeof raw !== 'object') return 'invalid-content'
  if (Object.keys(raw).some(key => !candidateKeys.has(key))) return 'invalid-content'
  if (raw.ownerId !== ownerId) return 'owner-mismatch'
  if (!actionSources.includes(raw.source)) return 'invalid-source'
  if (!supportedDestinations[raw.source].includes(raw.destination)) return 'invalid-destination'
  if (!text(raw.entityType, 50) || !text(raw.entityId, 180) || !text(raw.kind, 60)) return 'invalid-identity'
  if (raw.occurrenceId !== undefined && !text(raw.occurrenceId, 180)) return 'invalid-identity'
  if (!text(raw.title, MAX_TITLE) || !text(raw.description, MAX_DESCRIPTION) ||
      !['creator-action', 'blocked', 'awaiting', 'informational'].includes(raw.actionability) ||
      (raw.critical !== undefined && typeof raw.critical !== 'boolean') ||
      (raw.sourcePriority !== undefined && (!Number.isFinite(raw.sourcePriority) || raw.sourcePriority < 0 || raw.sourcePriority > 100))) return 'invalid-content'
  if (raw.deadline !== undefined) {
    if (typeof raw.deadline !== 'string' || !(isDateOnly(raw.deadline) || stamp(raw.deadline))) return 'invalid-deadline'
  }
  if (raw.timezone !== undefined && !validTimezone(raw.timezone)) return 'invalid-deadline'
  if (raw.sourceRevision !== undefined && (typeof raw.sourceRevision !== 'string' || raw.sourceRevision.length > 180)) return 'invalid-content'
  return null
}

/** A01. Validates ownership, source policy, lifecycle-ready metadata and module destinations. */
export function extractActions(input: { ownerId: string; candidates: readonly ActionCandidate[] }): ExtractionResult {
  const exclusions: Partial<Record<ExclusionCode, number>> = {}
  const indexed = new Map<string, ActionCandidate>()
  if (!text(input.ownerId, 180) || !Array.isArray(input.candidates)) return { candidates: [], exclusions: { 'invalid-identity': 1 } }
  for (const raw of input.candidates) {
    const issue = validCandidate(raw, input.ownerId)
    if (issue) { exclusions[issue] = (exclusions[issue] ?? 0) + 1; continue }
    const id = actionId(raw)
    const previous = indexed.get(id)
    const normalized = safeCandidate(raw)
    if (!previous) { indexed.set(id, normalized); continue }
    exclusions.duplicate = (exclusions.duplicate ?? 0) + 1
    // Duplicate normalization is independent of input order. Prefer a valid earlier deadline,
    // critical business metadata and then lexicographically stable customer copy.
    const timezones = [previous.timezone, normalized.timezone].filter((item): item is string => !!item).sort()
    const timezone = timezones[0]
    const deadlines = [previous.deadline, normalized.deadline].filter((item): item is string => !!item)
    const deadline = deadlines.sort((a, b) => (deadlineAt(a, timezone) ?? Number.MAX_SAFE_INTEGER) -
      (deadlineAt(b, timezone) ?? Number.MAX_SAFE_INTEGER) || a.localeCompare(b))[0]
    const titles = [previous.title, normalized.title].sort()
    const descriptions = [previous.description, normalized.description].sort()
    const actionabilityRank = { blocked: 0, 'creator-action': 1, awaiting: 2, informational: 3 } as const
    const actionability = [previous.actionability, normalized.actionability].sort((a, b) => actionabilityRank[a] - actionabilityRank[b])[0]
    const destinations = [previous.destination, normalized.destination].sort()
    indexed.set(id, { ...previous, title: titles[0], description: descriptions[0],
      ...(deadline ? { deadline } : {}), actionability, destination: destinations[0], ...(timezone ? { timezone } : {}),
      critical: previous.critical === true || normalized.critical === true,
      sourcePriority: Math.min(previous.sourcePriority ?? 100, normalized.sourcePriority ?? 100),
      sourceRevision: [previous.sourceRevision, normalized.sourceRevision].filter(Boolean).sort().at(-1) })
  }
  const candidates = [...indexed.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, row]) => row)
  return { candidates, exclusions }
}

export function emptyActionState(ownerId: string): ActionState {
  return { version: 1, ownerId, revision: 0, actions: [], resolved: [] }
}

function record(candidate: ActionCandidate, id: string, now: string, previous?: ActionRecord): ActionRecord {
  return {
    ...candidate, id, createdAt: previous?.createdAt ?? now, updatedAt: now,
    readAt: previous?.readAt ?? null, snoozedUntil: previous?.snoozedUntil ?? null,
    dismissedAt: previous?.dismissedAt ?? null, resolvedAt: null, lastReminderKey: previous?.lastReminderKey ?? null,
  }
}

function sameBusinessMetadata(a: ActionRecord, b: ActionCandidate) {
  return a.title === b.title && a.description === b.description && a.deadline === b.deadline && a.actionability === b.actionability &&
    a.destination === b.destination && a.sourceRevision === b.sourceRevision && a.critical === b.critical && a.sourcePriority === b.sourcePriority &&
    a.timezone === b.timezone
}

/** A02. Indexed O(N + M) source reconciliation. Stable IDs preserve acknowledgments; new occurrences use distinct IDs. */
export function reconcileActions(input: { ownerId: string; candidates: readonly ActionCandidate[]; previous: ActionState; now: string }): ActionState {
  if (!stamp(input.now) || input.previous.ownerId !== input.ownerId) return emptyActionState(input.ownerId)
  const normalized = extractActions({ ownerId: input.ownerId, candidates: input.candidates }).candidates
  const priorById = new Map(input.previous.actions.map(item => [item.id, item]))
  const resolvedById = new Map(input.previous.resolved.map(item => [item.id, item]))
  const nextActions: ActionRecord[] = []
  const nextResolved = new Map(resolvedById)
  const seen = new Set<string>()
  for (const candidate of normalized) {
    const id = actionId(candidate)
    seen.add(id)
    const old = priorById.get(id)
    if (old) {
      nextActions.push(sameBusinessMetadata(old, candidate) ? old : record(candidate, id, input.now, old))
      continue
    }
    // A resolved continuous condition remains resolved until its adapter supplies a new occurrence key.
    if (resolvedById.has(id)) continue
    nextActions.push(record(candidate, id, input.now))
  }
  for (const old of input.previous.actions) {
    if (seen.has(old.id)) continue
    if (nextResolved.has(old.id)) continue
    nextResolved.set(old.id, { ...old, resolvedAt: input.now, updatedAt: input.now, snoozedUntil: null })
  }
  const resolved = [...nextResolved.values()].sort((a, b) => (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? '') || a.id.localeCompare(b.id)).slice(0, MAX_RESOLVED)
  const unchanged = nextActions.length === input.previous.actions.length && resolved.length === input.previous.resolved.length &&
    nextActions.every((item, i) => item === input.previous.actions[i]) && resolved.every((item, i) => item === input.previous.resolved[i])
  return unchanged ? input.previous : { version: 1, ownerId: input.ownerId, revision: input.previous.revision + 1, actions: nextActions, resolved }
}

function deadlineAt(value: string | undefined, timezone: string | undefined) {
  if (!value) return null
  if (!isDateOnly(value)) return Number.isFinite(Date.parse(value)) ? Date.parse(value) : null
  const zone = timezone && validTimezone(timezone) ? timezone : 'Asia/Kolkata'
  const end = localDateTimeToInstant(value, '23:59', zone)
  return end ? Date.parse(end) + 59_999 : null
}

function category(action: ActionRecord, remainingMs: number | null): ActionGroup {
  if (action.actionability === 'awaiting') return 'awaiting-response'
  if (action.actionability === 'informational') return 'informational'
  if (action.actionability === 'blocked') return 'requires-attention'
  if (action.deadline && remainingMs !== null && remainingMs >= 0) return 'upcoming'
  return 'requires-attention'
}

/** A03/A04. Separates urgency, source ownership and optional reminder eligibility. */
export function prioritizeActions(input: { state: ActionState; preferences: ActionPreferences; now: string }): PrioritizedAction[] {
  const nowMs = Date.parse(input.now)
  if (!Number.isFinite(nowMs) || input.preferences.ownerId !== input.state.ownerId) return []
  const rows = input.state.actions.flatMap(action => {
    if (action.resolvedAt || action.dismissedAt) return []
    const until = action.snoozedUntil ? Date.parse(action.snoozedUntil) : NaN
    const visible = !Number.isFinite(until) || until <= nowMs
    const dueAt = deadlineAt(action.deadline, action.timezone)
    const remainingMs = dueAt === null ? null : dueAt - nowMs
    const group = category(action, remainingMs)
    const sourceEnabled = input.preferences.enabledSources.includes(action.source)
    const categoryEnabled = group === 'informational' || (group !== 'resolved' && input.preferences.enabledCategories.includes(group))
    const notificationEligible = sourceEnabled && categoryEnabled && (action.actionability !== 'informational' || input.preferences.informationalUpdates)
    const reminderKey = action.deadline ? `${action.id}|${action.deadline}` : ''
    const threshold = dueAt === null ? null : dueAt - input.preferences.reminderLeadHours * 3_600_000
    const reminderActive = visible && notificationEligible && input.preferences.deadlineReminders && threshold !== null && nowMs >= threshold
    const reminderDue = reminderActive && action.lastReminderKey !== reminderKey
    const dueToday = !!action.deadline && isDateOnly(action.deadline) && localDateAt(input.now, action.timezone && validTimezone(action.timezone) ? action.timezone : 'Asia/Kolkata') === action.deadline
    const urgencyLabel = action.actionability === 'awaiting' ? 'Awaiting response' : action.actionability === 'informational' ? 'Update' :
      action.actionability === 'blocked' ? 'Blocked' : remainingMs !== null && remainingMs < 0 ? 'Overdue' : dueToday ? 'Due today' :
        remainingMs !== null && remainingMs <= 72 * 3_600_000 ? 'Due soon' : action.deadline ? 'Upcoming' : 'Needs attention'
    return [{ action, group, urgencyLabel, remainingMs, visible, notificationEligible, reminderActive, reminderDue }]
  })
  const order = (row: PrioritizedAction) => {
    const a = row.action
    if (a.actionability === 'creator-action' && a.critical) return 0
    if (a.actionability === 'creator-action' && row.remainingMs !== null && row.remainingMs < 0) return 1
    if (a.actionability === 'creator-action' && row.remainingMs !== null && row.remainingMs >= 0 && row.remainingMs <= 72 * 3_600_000) return 2
    if (a.actionability === 'blocked') return 3
    if (a.actionability === 'creator-action' && row.remainingMs !== null) return 4
    if (a.actionability === 'creator-action') return 5
    if (a.actionability === 'awaiting') return 6
    return 7
  }
  return rows.sort((a, b) => Number(b.visible) - Number(a.visible) || order(a) - order(b) ||
    (a.remainingMs ?? Number.MAX_SAFE_INTEGER) - (b.remainingMs ?? Number.MAX_SAFE_INTEGER) ||
    (a.action.sourcePriority ?? 100) - (b.action.sourcePriority ?? 100) || a.action.id.localeCompare(b.action.id))
}

export type ActionOperation = { kind: 'read' } | { kind: 'unread' } | { kind: 'dismiss' } | { kind: 'snooze'; until: string }
export type ActionOperationResult = { ok: true; state: ActionState } | { ok: false; reason: 'owner-mismatch' | 'action-not-found' | 'invalid-transition' | 'invalid-snooze' | 'snooze-past-deadline' }

/** A04. Acknowledgment never changes business state. Dismissal is limited to informational updates. */
export function updateAction(input: { state: ActionState; ownerId: string; id: string; operation: ActionOperation; now: string }): ActionOperationResult {
  if (input.ownerId !== input.state.ownerId) return { ok: false, reason: 'owner-mismatch' }
  if (!stamp(input.now)) return { ok: false, reason: 'invalid-transition' }
  const index = input.state.actions.findIndex(action => action.id === input.id)
  if (index < 0) return { ok: false, reason: 'action-not-found' }
  const current = input.state.actions[index]
  let updated: ActionRecord
  if (input.operation.kind === 'read') updated = { ...current, readAt: current.readAt ?? input.now, updatedAt: input.now }
  else if (input.operation.kind === 'unread') updated = { ...current, readAt: null, updatedAt: input.now }
  else if (input.operation.kind === 'dismiss') {
    if (current.actionability !== 'informational') return { ok: false, reason: 'invalid-transition' }
    updated = { ...current, dismissedAt: input.now, updatedAt: input.now }
  } else {
    if (!stamp(input.operation.until) || Date.parse(input.operation.until) <= Date.parse(input.now) ||
        !['creator-action', 'blocked'].includes(current.actionability)) return { ok: false, reason: 'invalid-snooze' }
    const dueAt = deadlineAt(current.deadline, current.timezone)
    if (dueAt !== null && Date.parse(input.operation.until) > dueAt) return { ok: false, reason: 'snooze-past-deadline' }
    updated = { ...current, snoozedUntil: new Date(input.operation.until).toISOString(), updatedAt: input.now }
  }
  if (JSON.stringify(current) === JSON.stringify(updated)) return { ok: true, state: input.state }
  const actions = [...input.state.actions]
  actions[index] = updated
  return { ok: true, state: { ...input.state, revision: input.state.revision + 1, actions } }
}

export function recordReminder(state: ActionState, id: string, now: string): ActionState {
  const action = state.actions.find(item => item.id === id)
  if (!action || !action.deadline || !stamp(now)) return state
  const key = `${action.id}|${action.deadline}`
  if (action.lastReminderKey === key) return state
  return { ...state, revision: state.revision + 1, actions: state.actions.map(item => item.id === id ? { ...item, lastReminderKey: key, updatedAt: now } : item) }
}

function restoreCandidate(raw: unknown, ownerId: string): ActionCandidate | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as ActionCandidate
  if (Object.keys(row as object).some(key => !recordKeys.has(key))) return null
  const candidate = Object.fromEntries(Object.entries(row as object).filter(([key]) => candidateKeys.has(key))) as unknown as ActionCandidate
  return validCandidate(candidate, ownerId) === null ? safeCandidate(candidate) : null
}

/** A06. Rejects mismatched owners and drops malformed/stale interaction records during restoration. */
export function restoreActionState(raw: unknown, ownerId: string): ActionState {
  const empty = emptyActionState(ownerId)
  if (!raw || typeof raw !== 'object') return empty
  const value = raw as Partial<ActionState>
  if (value.version !== 1 || value.ownerId !== ownerId || !Number.isSafeInteger(value.revision) || value.revision! < 0) return empty
  const restoreRows = (rows: unknown, resolved: boolean) => {
    if (!Array.isArray(rows)) return []
    const seen = new Set<string>()
    const output: ActionRecord[] = []
    for (const item of rows.slice(0, 500)) {
      if (!item || typeof item !== 'object') continue
      const row = item as ActionRecord
      if (Object.keys(row as object).some(key => !recordKeys.has(key))) continue
      const candidate = restoreCandidate(row, ownerId)
      if (!candidate) continue
      const id = actionId(candidate)
      if (row.id !== id || seen.has(id) || !stamp(row.createdAt) || !stamp(row.updatedAt) ||
          !(row.readAt === null || stamp(row.readAt)) || !(row.snoozedUntil === null || stamp(row.snoozedUntil)) ||
          !(row.dismissedAt === null || stamp(row.dismissedAt)) || !(row.resolvedAt === null || stamp(row.resolvedAt)) ||
          !(row.lastReminderKey === null || typeof row.lastReminderKey === 'string' && row.lastReminderKey.length <= 400) ||
          resolved !== !!row.resolvedAt) continue
      seen.add(id)
      output.push({ ...candidate, id, createdAt: row.createdAt, updatedAt: row.updatedAt,
        readAt: row.readAt, snoozedUntil: row.snoozedUntil, dismissedAt: row.dismissedAt,
        resolvedAt: row.resolvedAt, lastReminderKey: row.lastReminderKey })
    }
    return output
  }
  return { version: 1, ownerId, revision: value.revision!, actions: restoreRows(value.actions, false), resolved: restoreRows(value.resolved, true).slice(0, MAX_RESOLVED) }
}
