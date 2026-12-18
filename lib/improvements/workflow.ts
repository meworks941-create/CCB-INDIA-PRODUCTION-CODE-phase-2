import { validateExperiment, readExperiments, type Experiment } from '../content-experiments/contracts.ts'
import { dayNumber, isoDay } from '../growth/contracts.ts'
import { readPlanner, weekStart, type Action, type PlannerState } from '../growth-planner/planner.ts'
import { schedulePlan, validatePlacements, type Calendar } from '../growth-planner/schedule.ts'
import { DEMO_STORAGE_KEY } from '../portfolio-data.ts'
import { families, policyVersion, validOwner, validText, type DiagnosticInput, type Identity, type Window } from './contracts.ts'
import { evaluateImprovements, type Finding } from './engine.ts'
import { categoryIdentity } from '../audience/contracts.ts'

export const improvementExampleAccount = (ownerId: string) => 'improvement-example:' + ownerId
export const improvementExperimentPrefix = 'c18-'
function stableReference(id: string) {
  let first = 2166136261, second = 2246822519
  for (const code of id) {
    const point = code.codePointAt(0)!
    first = Math.imul(first ^ point, 16777619)
    second = Math.imul(second ^ point, 3266489917)
  }
  return (first >>> 0).toString(16).padStart(8, '0') + (second >>> 0).toString(16).padStart(8, '0')
}
export const improvementActivityIds = (id: string) => {
  const key = 'improve:' + stableReference(id)
  return [key + '-review', key + '-followup'] as const
}
export const improvementExperimentId = (id: string) => improvementExperimentPrefix + stableReference(id)
export const canPropose = (row: Finding) => row.grade === 'Supported finding' || row.grade === 'Limited evidence'
const getCurrent = (input: DiagnosticInput, id: string) => evaluateImprovements(input).all.find(row => row.id === id)

export function proposeImprovementPlan(input: DiagnosticInput, id: string, planner: unknown, calendar: Calendar,
  duration: { review: number; followup: number }) {
  const row = getCurrent(input, id)
  if (!row || !canPropose(row) || row.definition.action === 'investigate') return null
  const week = weekStart(input.asOf)
  if (!week || calendar.week !== week || calendar.account !== input.identity.accountId ||
      ![duration.review, duration.followup].every(n => Number.isSafeInteger(n) && n >= 5 && n <= 240)) return null
  const state = readPlanner(planner)
  const previous = state.plans.find(plan => plan.account === input.identity.accountId && plan.week === week) ??
    { account: input.identity.accountId, week, actions: [] }
  const ids = improvementActivityIds(id)
  const common = { date: input.asOf, account: input.identity.accountId, planWeek: week, complete: false, priority: 0 }
  const additions: Action[] = [
    { ...common, id: ids[0], title: 'Review a private improvement', description: 'Review the supporting evidence and select one change to test.', minutes: duration.review },
    { ...common, id: ids[1], title: 'Prepare the follow-up check', description: 'Record how you will measure a comparable result.', minutes: duration.followup,
      dependencies: [ids[0]] },
  ]
  const existing = new Set(previous.actions.map(a => a.id))
  if (previous.actions.length + additions.filter(a => !existing.has(a.id)).length > 32) return null
  const keepPlacement = new Set(previous.actions.filter(a => !a.locked && a.placement && !a.scheduleReason &&
    !a.complete && !a.cancelled && a.placement.start >= calendar.start).map(a => a.id))
  const queued = [...previous.actions.map(a => keepPlacement.has(a.id) ? { ...a, locked: true } : a),
    ...additions.filter(a => !existing.has(a.id))]
  const placement = schedulePlan({ ...previous, actions: queued }, calendar)
  const scheduled = { ...placement, plan: { ...placement.plan,
    actions: placement.plan.actions.map(a => keepPlacement.has(a.id) ? { ...a, locked: undefined } : a) } }
  const proposed = ids.flatMap(key => scheduled.plan.actions.filter(a => a.id === key))
  // Keep valid independent work and existing confirmations. An unrelated invalid locked placement cannot be ignored.
  const verified = validatePlacements(scheduled.plan, calendar)
  const feasible = proposed.length === ids.length && !verified.size && proposed.every(a => a.complete || a.placement && !a.scheduleReason)
  return { state, previous, proposed, scheduled, feasible, created: additions.some(a => !existing.has(a.id)) }
}
export function confirmImprovementPlan(input: DiagnosticInput, id: string, approved: boolean, planner: unknown, calendar: Calendar,
  duration: { review: number; followup: number }) {
  if (!validOwner(input) || !approved) return { ok: false, reason: 'Review and confirm the plan first.' } as const
  const proposal = proposeImprovementPlan(input, id, planner, calendar, duration)
  if (!proposal?.feasible) return { ok: false, reason: 'At least one proposed activity has no verified placement. Review availability or adjust the estimates.' } as const
  const plan = proposal.scheduled.plan
  const state: PlannerState = { ...proposal.state, plans: [...proposal.state.plans.filter(p => p.account !== plan.account || p.week !== plan.week), plan] }
  return { ok: true, state, ids: improvementActivityIds(id), created: proposal.created } as const
}

export function proposeImprovementExperiment(input: DiagnosticInput, id: string) {
  const row = getCurrent(input, id)
  return row && canPropose(row) ? row.definition.experiment ?? null : null
}
export const experimentDates = (asOf: string) => ({ start: asOf, end: isoDay(dayNumber(asOf) + 21), target: 3 })
export function confirmImprovementExperiment(input: DiagnosticInput, id: string, approved: boolean, records: unknown,
  dates: ReturnType<typeof experimentDates>) {
  if (!validOwner(input) || !input.connected || !approved) return { ok: false, reason: 'Review and confirm the experiment first.' } as const
  const variant = proposeImprovementExperiment(input, id)
  if (!variant || dates.start < input.asOf)
    return { ok: false, reason: 'The proposed comparison is unavailable. Review the evidence and dates.' } as const
  const entry: Experiment = {
    id: improvementExperimentId(id), account: input.identity.accountId, name: 'Compare a corrective content variation',
    hypothesis: variant.dimension === 'format'
      ? 'Compare the two formats for a similar topic. Keep measurement age and paid scope consistent.'
      : 'Compare the revised approach with the usual treatment. Keep format, measurement age and paid scope consistent.',
    dimension: variant.dimension, metric: variant.metric, scope: variant.scope, age: variant.age,
    variants: variant.dimension === 'format' ? [{ label: variant.control, format: variant.controlFormat },
      { label: variant.candidate, format: variant.candidateFormat }] : [{ label: variant.control }, { label: variant.candidate }], assignments: [],
    status: 'collecting', revision: 1, created: input.now, updated: input.now, ...dates,
  }
  const error = validateExperiment(entry)
  if (error) return { ok: false, reason: error } as const
  const current = readExperiments(records)
  const existing = current.find(x => x.id === entry.id)
  if (existing?.account === entry.account)
    return { ok: true, state: { version: 1 as const, records: current }, entry: existing, created: false } as const
  if (existing || current.length >= 200) return { ok: false, reason: 'The experiment list cannot accept another record.' } as const
  const next = { version: 1 as const, records: [...current, entry] }
  return { ok: true, state: next, entry, created: true } as const
}

export type SavedFinding = { id: string; anchor: Window; plan?: { week: string; ids: readonly string[] }; experiment?: string }
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>
const storeKey = (identity: Identity) => DEMO_STORAGE_KEY + ':private-improvements:' + JSON.stringify([identity.ownerId, identity.accountId, identity.mode])
function acceptedId(id: unknown, identity: Identity): id is string {
  if (!validText(id, 1000)) return false
  try {
    const parts = JSON.parse(id)
    return Array.isArray(parts) && parts.length === 7 && parts[0] === policyVersion && parts[1] === identity.ownerId &&
      parts[2] === identity.accountId && families.includes(parts[3]) && parts.slice(4).every(x => validText(x)) &&
      JSON.stringify(parts) === id
  } catch { return false }
}
const validAnchor = (window: Window | undefined): window is Window =>
  !!window && Number.isFinite(dayNumber(window.start)) && Number.isFinite(dayNumber(window.end)) && window.start < window.end
export function restoreImprovements(storage: Pick<StoragePort, 'getItem'>, identity: Identity, actorId: string) {
  const result = new Map<string, SavedFinding>()
  if (!validOwner({ identity, actorId, role: 'creator' })) return result
  try {
    const raw = storage.getItem(storeKey(identity))
    if (!raw || raw.length > 125000) return result
    const parsed = JSON.parse(raw)
    if (parsed?.version !== policyVersion || parsed.owner !== identity.ownerId || parsed.account !== identity.accountId ||
      parsed.mode !== identity.mode || !Array.isArray(parsed.entries)) return result
    for (const row of parsed.entries.slice(0, 120)) {
      if (!acceptedId(row?.id, identity) || !validAnchor(row.anchor)) continue
      const plan = row.plan, ids = improvementActivityIds(row.id)
      result.set(row.id, { id: row.id, anchor: { start: row.anchor.start, end: row.anchor.end },
        ...(row.experiment === improvementExperimentId(row.id) ? { experiment: row.experiment } : {}),
        ...(plan && weekStart(plan.week) === plan.week && Array.isArray(plan.ids) && JSON.stringify(plan.ids) === JSON.stringify(ids)
          ? { plan: { week: plan.week, ids } } : {}),
      })
    }
  } catch { /* Corrupted or unavailable storage leaves the workspace empty. */ }
  return result
}
export function writeImprovement(storage: StoragePort, input: DiagnosticInput, id: string, keep: boolean,
  link: Pick<SavedFinding, 'plan' | 'experiment'> = {}) {
  if (!validOwner(input) || !acceptedId(id, input.identity)) throw new Error('Invalid finding owner or identity')
  const saved = restoreImprovements(storage, input.identity, input.actorId)
  if (!keep) saved.delete(id)
  else {
    const before = saved.get(id)
    const current = getCurrent(input, id)
    if (!before && (!current || !canPropose(current) && current.grade !== 'Exploratory investigation'))
      throw new Error('Finding unavailable')
    const anchor = before?.anchor ?? current!.current.window
    const plan = link.plan
    if (plan && (weekStart(plan.week) !== plan.week || JSON.stringify(plan.ids) !== JSON.stringify(improvementActivityIds(id))))
      throw new Error('Invalid plan reference')
    if (link.experiment && link.experiment !== improvementExperimentId(id)) throw new Error('Invalid experiment reference')
    saved.set(id, { ...before, id, anchor, ...link })
    if (saved.size > 120) throw new Error('Saved improvement limit reached')
  }
  storage.setItem(storeKey(input.identity), JSON.stringify({ version: policyVersion, owner: input.identity.ownerId,
    account: input.identity.accountId, mode: input.identity.mode, entries: [...saved.values()] }))
  return saved
}

export type ImprovementPreferences = { maxTopicShare?: number; maxFormatShare?: number; country?: { label: string; share: number } }
function restorePreferences(raw: unknown): ImprovementPreferences | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as ImprovementPreferences
  const fraction = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x > 0 && x <= 1
  const country = value.country && validText(value.country.label, 80) ? categoryIdentity('country', value.country.label) : null
  if ((value.maxTopicShare !== undefined && !fraction(value.maxTopicShare)) ||
      (value.maxFormatShare !== undefined && !fraction(value.maxFormatShare)) ||
      (value.country && (!country?.recognized || country.kind !== 'known' || !fraction(value.country.share)))) return null
  return {
    ...(value.maxTopicShare !== undefined ? { maxTopicShare: value.maxTopicShare } : {}),
    ...(value.maxFormatShare !== undefined ? { maxFormatShare: value.maxFormatShare } : {}),
    ...(country && value.country ? { country: { label: country.id.split(':')[1], share: value.country.share } } : {}),
  }
}
export function readImprovementPreferences(storage: Pick<StoragePort, 'getItem'>, identity: Identity, actorId: string) {
  if (!validOwner({ identity, actorId, role: 'creator' }) || identity.mode !== 'account') return {}
  try {
    const raw = storage.getItem(storeKey(identity) + ':preferences')
    const record = raw && raw.length <= 1000 ? JSON.parse(raw) : null
    return record?.owner === identity.ownerId && record.account === identity.accountId && record.version === policyVersion
      ? restorePreferences(record.value) ?? {} : {}
  } catch { return {} }
}
export function writeImprovementPreferences(storage: StoragePort, identity: Identity, actorId: string, value: ImprovementPreferences) {
  if (!validOwner({ identity, actorId, role: 'creator' }) || identity.mode !== 'account') throw new Error('Creator preferences unavailable')
  const restored = restorePreferences(value)
  if (!restored) throw new Error('Enter valid percentages and a recognized country')
  storage.setItem(storeKey(identity) + ':preferences', JSON.stringify({ owner: identity.ownerId, account: identity.accountId, version: policyVersion, value: restored }))
  return restored
}
