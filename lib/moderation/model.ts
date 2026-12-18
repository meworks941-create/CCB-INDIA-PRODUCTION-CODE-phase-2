import {canonicalPair,pairPolicy} from '../connections/participants.ts'
import type { Actor, Side } from '../connections/model.ts'
import type { AccessEvent } from '../trust-access/requests.ts'

export type Party = { side: Side; id: string }
export type Target =
  | { kind: 'profile'; party: Party }
  | { kind: 'message'; conversation: string; message: string }
  | { kind: 'conversation'; conversation: string; messages: string[] }
  | { kind: 'review'; review: string }
  | { kind: 'collaboration'; collaboration: string }
export const targetKinds = ['profile', 'message', 'conversation', 'review', 'collaboration'] as const
export const categories = {
  harassment: { label: 'Harassment or abusive behavior', targets: targetKinds },
  spam: { label: 'Spam or unwanted contact', targets: ['profile', 'message', 'conversation'] },
  impersonation: { label: 'Impersonation or misleading identity', targets: ['profile'] },
  fraud: { label: 'Fraud or suspicious commercial conduct', targets: ['profile', 'message', 'conversation', 'collaboration'] },
  inappropriate: { label: 'Inappropriate content', targets: ['profile', 'message', 'conversation', 'review'] },
  privacy: { label: 'Privacy violation', targets: targetKinds },
  misconduct: { label: 'Collaboration misconduct', targets: ['collaboration'] },
  other: { label: 'Other', targets: targetKinds },
} as const
export type Category = keyof typeof categories
export const statuses = ['submitted', 'under-review', 'needs-information', 'resolved', 'dismissed', 'withdrawn', 'reopened'] as const
export type Status = typeof statuses[number]
export const decisionKinds = ['start', 'request-information', 'dismiss', 'resolve', 'warn', 'restrict-social', 'restrict-review', 'reverse', 'reopen', 'note', 'inspect', 'respond', 'withdraw'] as const
export type Action = typeof decisionKinds[number]
export const explanationLimit = 2000
export type Evidence = Readonly<{
  kind: 'profile' | 'message' | 'review' | 'collaboration'
  reference: string
  fact: string
  excerpt?: string
  sourceTime?: string
}>
export type VerifiedTarget = { party: Party; evidence: readonly Evidence[] }
export type ReportCommand = { kind: 'submit'; id: string; operation: string; reporter: Actor; target: Target; category: Category; explanation: string; proof: VerifiedTarget; at: number }
export type CaseCommand = { kind: Action; id: string; operation: string; actor: string; expected: number; at: number; reason?: string; notice?: string; restriction?: string; reporter?: Actor }
export type DuplicateReceipt = { kind: 'duplicate'; id: string; actor: string; operation: string; fingerprint: string; at: number }
export type Entry = ReportCommand | CaseCommand | DuplicateReceipt
export type Restriction = Readonly<{
  id: string; decision: string; caseId: string; scope: 'social' | 'review'; party: Party
  review?: string; actor: string; effectiveAt: number; notice: string
  released?: { actor: string; at: number; decision: string }
}>
export type AppealReference = { decision: string; restriction?: string; subject: Party }
export type Event = Omit<AccessEvent, 'type' | 'recipient'> & {
  type: 'report-submitted' | 'information-requested' | 'information-received' | 'report-resolved' |
    'restriction-applied' | 'restriction-reversed' | 'review-visibility-changed' | 'authorization-invalidated' | 'case-audit'
  recipient: string | null
  action: Entry['kind']
}
type Case = {
  id: string; reporter: Actor; target: Target; party: Party; category: Category; explanation: string
  submittedAt: number; revision: number; state: Status; evidence: readonly Evidence[]
  reviewer?: string; request?: string; notice?: string
  audit: CaseCommand[]
  restrictions: string[]
}
type DecisionContext = { reviewer?: string; reporter?: Actor }
const unavailable = () => new Error('This report is unavailable.')
const validKey = (v: unknown): v is string => typeof v === 'string' && /^[\w:-]{1,160}$/u.test(v)
const reference = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 800 && !/[\u0000-\u001f]/u.test(v)
const instant = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 8.64e15
const partyKey = (party: Party) => JSON.stringify([party.side, party.id])
const sameParty = (a: Party, b: Party) => a.side === b.side && a.id === b.id
const asParty = (actor: Actor): Party => ({ side: actor.side, id: actor.participant })
function isParty(value: unknown): value is Party {
  const row = value as Party | null
  return !!row && (row.side === 'creator' || row.side === 'brand' || row.side==='agent') && validKey(row.id)
}
function isActor(value: unknown): value is Actor {
  const row = value as Actor | null
  return !!row && validKey(row.user) && isParty(asParty(row))
}
export function validExplanation(value: unknown): value is string {
  return typeof value === 'string' && value.length <= explanationLimit
    && /[^\s\p{Cf}\p{Cc}]/u.test(value) && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value)
}
export function normalizeTarget(value: unknown): Target | null {
  if (!value || typeof value !== 'object' || !('kind' in value)) return null
  const target = value as Target
  switch (target.kind) {
    case 'profile': return isParty(target.party) ? { kind: target.kind, party: { side: target.party.side, id: target.party.id } } : null
    case 'message': return reference(target.conversation) && reference(target.message) ?
      { kind: target.kind, conversation: target.conversation, message: target.message } : null
    case 'conversation': return reference(target.conversation) && Array.isArray(target.messages) && target.messages.length >= 1 &&
      target.messages.length <= 3 && target.messages.every(reference) && new Set(target.messages).size === target.messages.length
      ? { kind: target.kind, conversation: target.conversation, messages: [...target.messages].sort() } : null
    case 'review': return reference(target.review) ? { kind: target.kind, review: target.review } : null
    case 'collaboration': return validKey(target.collaboration) ? { kind: target.kind, collaboration: target.collaboration } : null
    default: return null
  }
}
export function eligibleCategories(kind: Target['kind']) {
  return (Object.keys(categories) as Category[]).filter(category => (categories[category].targets as readonly string[]).includes(kind))
}
const active = (state: Status) => ['submitted', 'under-review', 'needs-information', 'reopened'].includes(state)
const transitions: Partial<Record<Action, readonly Status[]>> = {
  start: ['submitted', 'reopened'],
  'request-information': ['under-review'],
  respond: ['needs-information'],
  withdraw: ['submitted'],
  dismiss: ['under-review'],
  resolve: ['under-review'],
  warn: ['under-review'],
  'restrict-social': ['under-review'],
  'restrict-review': ['under-review'],
  reopen: ['resolved', 'dismissed'],
  reverse: ['resolved', 'under-review'],
}
const next: Partial<Record<Action, Status>> = {
  start: 'under-review', 'request-information': 'needs-information', respond: 'under-review', withdraw: 'withdrawn',
  dismiss: 'dismissed', resolve: 'resolved', warn: 'resolved', 'restrict-social': 'resolved', 'restrict-review': 'resolved', reopen: 'reopened'
}
const resolution: Partial<Record<Action, string>> = {
  dismiss: 'Review completed without enforcement.', resolve: 'The report was resolved.',
  warn: 'The review is complete and an applicable action was recorded.',
  'restrict-social': 'The review is complete and an applicable action was recorded.',
  'restrict-review': 'The review is complete and an applicable action was recorded.'
}

function proofMatches(target: Target, proof: VerifiedTarget) {
  if (!proof || !isParty(proof.party) || !Array.isArray(proof.evidence)) return false
  const references = target.kind === 'conversation' ? target.messages :
    [target.kind === 'profile' ? target.party.id : target.kind === 'message' ? target.message : target.kind === 'review' ? target.review : target.collaboration]
  const type = target.kind === 'conversation' ? 'message' : target.kind
  return (target.kind !== 'profile' || sameParty(target.party, proof.party)) && proof.evidence.length === references.length &&
    proof.evidence.every((row, i) => row?.kind === type && row.reference === references[i] && validExplanation(row.fact) &&
      (row.excerpt === undefined || typeof row.excerpt === 'string' && row.excerpt.length <= 4000) &&
      (row.sourceTime === undefined || typeof row.sourceTime === 'string' && Number.isFinite(Date.parse(row.sourceTime))))
}

const ordered = (a: Case, b: Case) => b.submittedAt - a.submittedAt || a.id.localeCompare(b.id)
function pageOf<T>(rows: readonly T[], page: number, size = 10) {
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const current = Number.isSafeInteger(page) ? Math.min(pages, Math.max(1, page)) : 1
  return { rows: rows.slice((current - 1) * size, current * size), page: current, pages }
}
function summary(row: Case) {
  return { id: row.id, state: row.state, category: row.category, target: row.target.kind,
    submittedAt: row.submittedAt, revision: row.revision }
}
function safeCase(row: Case) {
  return { ...summary(row), explanation: row.explanation, request: row.request, notice: row.notice,
    history: row.audit.flatMap(event => event.kind === 'respond' ? [{ text: event.reason!, at: event.at }] : []) }
}
const submissionFingerprint = (command: ReportCommand) => JSON.stringify([
  command.reporter.side, command.reporter.participant, command.target, command.category, command.explanation.trim().normalize().replace(/\s+/gu, ' ')
])

export class ModerationIndex {
  private cases = new Map<string, Case>()
  private byReporter = new Map<string, Set<Case>>()
  private ops = new Map<string, { fingerprint: string; id: string }>()
  private incidents = new Map<string, Set<Case>>()
  private restrictions = new Map<string, Restriction>()
  private social = new Map<string, Set<string>>()
  private reviews = new Map<string, Set<string>>()
  private byRestrictedParty = new Map<string, Set<string>>()
  private warnings = new Map<string, { id: string; notice: string; at: number }[]>()
  private counts = new Map<Status, number>()
  private ordered: Case[] | undefined
  private entries: Entry[] = []

  private receipt(actor: string, operation: string, fingerprint: string) {
    const existing = this.ops.get(JSON.stringify([actor, operation]))
    if (existing && existing.fingerprint !== fingerprint) throw Error('This operation reference is already in use.')
    return existing
  }
  private append(entry: Entry, actor: string, fingerprint: string) {
    this.entries.push(entry)
    this.ops.set(JSON.stringify([actor, entry.operation]), { fingerprint, id: entry.id })
  }
  submit(command: ReportCommand) {
    const { reporter, category, operation, id, at, explanation, proof } = command
    const target = normalizeTarget(command.target)
    if (!target || !isActor(reporter) || !validKey(id) || !validKey(operation) || !instant(at) || !validExplanation(explanation) ||
        !eligibleCategories(target.kind).includes(category) || !proofMatches(target, proof) || sameParty(asParty(reporter), proof.party) || (target.kind !== 'review' && !pairPolicy(canonicalPair(asParty(reporter),proof.party)).connect)) throw unavailable()
    const normalized: ReportCommand = { kind: 'submit', id, operation, at, category, explanation, target,
      reporter: { user: reporter.user, side: reporter.side, participant: reporter.participant },
      proof: { party: { side: proof.party.side, id: proof.party.id }, evidence: proof.evidence.map(({ kind, reference, fact, excerpt, sourceTime }) =>
        ({ kind, reference, fact, excerpt, sourceTime })) } }
    const fingerprint = submissionFingerprint(normalized)
    const prior = this.receipt(reporter.user, operation, JSON.stringify([fingerprint, explanation]))
    if (prior) return { id: prior.id, changed: false, recorded: false }
    const incidents = this.incidents.get(fingerprint) ?? new Set<Case>()
    const open = [...incidents].find(row => active(row.state))
    if (open) {
      this.append({ kind:'duplicate', id:open.id, actor:reporter.user, operation,
        fingerprint:JSON.stringify([fingerprint, explanation]), at }, reporter.user, JSON.stringify([fingerprint, explanation]))
      return { id: open.id, changed: false, recorded: true }
    }
    if (this.cases.has(id)) throw unavailable()
    const row: Case = { id, reporter: normalized.reporter, target, party: normalized.proof.party, category, explanation, submittedAt: at,
      revision: 1, state: 'submitted', evidence: normalized.proof.evidence, audit: [], restrictions: [] }
    const key = partyKey(asParty(reporter))
    const own = this.byReporter.get(key) ?? new Set<Case>()
    own.add(row)
    this.byReporter.set(key, own)
    incidents.add(row)
    this.incidents.set(fingerprint, incidents)
    this.cases.set(id, row)
    this.counts.set('submitted', (this.counts.get('submitted') ?? 0) + 1)
    this.ordered = undefined
    this.append(normalized, reporter.user, JSON.stringify([fingerprint, explanation]))
    return { id, changed: true, recorded: true }
  }

  change(context: DecisionContext, command: CaseCommand) {
    const { actor, id, operation, expected, kind, at, reason, notice, restriction } = command
    const current = this.cases.get(id)
    const participant = kind === 'respond' || kind === 'withdraw'
    if (!current || !decisionKinds.includes(kind) || !validKey(operation) || !instant(at) || !validKey(actor) ||
        (participant ? !context.reporter || context.reporter.user !== actor || !sameParty(asParty(context.reporter), asParty(current.reporter)) : context.reviewer !== actor)) throw unavailable()
    const fingerprint = JSON.stringify([kind, id, expected, reason ?? null, notice ?? null, restriction ?? null])
    if (this.receipt(actor, operation, fingerprint)) return false
    if (at < (current.audit.at(-1)?.at ?? current.submittedAt)) throw Error('This operation timestamp is unavailable.')
    if (current.revision !== expected) throw Error('The case changed. Review the current revision.')
    if (transitions[kind] && !transitions[kind]!.includes(current.state)) throw Error('This action is unavailable at the current case status.')
    if (kind !== 'inspect' && kind !== 'start' && !validExplanation(reason)) throw Error('Enter a reason or response.')
    const enforcement = kind === 'restrict-social' || kind === 'restrict-review'
    if ((enforcement || kind === 'warn') && !validExplanation(notice)) throw Error('Enter a safe participant notice.')
    if (kind === 'restrict-review' && current.target.kind !== 'review') throw Error('This report does not identify a published review.')
    const original = kind === 'reverse' && restriction ? this.restrictions.get(restriction) : undefined
    if (kind === 'reverse' && (!original || original.released || original.caseId !== id)) throw Error('This restriction is unavailable.')
    if (enforcement) {
      const entry: Restriction = { id: operation, decision: operation, caseId: id, party: current.party, actor, effectiveAt: at,
        scope: kind === 'restrict-review' ? 'review' : 'social', notice: notice!,
        ...(kind === 'restrict-review' && current.target.kind === 'review' ? { review: current.target.review } : {}) }
      if (this.restrictions.has(entry.id)) throw unavailable()
      this.restrictions.set(entry.id, entry)
      const map = entry.review ? this.reviews : this.social
      const target = entry.review ?? partyKey(entry.party)
      const restrictions = map.get(target) ?? new Set<string>()
      restrictions.add(entry.id)
      map.set(target, restrictions)
      const party = partyKey(entry.party)
      const assigned = this.byRestrictedParty.get(party) ?? new Set<string>()
      assigned.add(entry.id)
      this.byRestrictedParty.set(party, assigned)
      current.restrictions.push(entry.id)
    }
    if (kind === 'warn') {
      const key = partyKey(current.party), rows = this.warnings.get(key) ?? []
      rows.push({ id: operation, notice: notice!, at })
      this.warnings.set(key, rows)
    }
    if (original) {
      this.restrictions.set(original.id, { ...original, released: { actor, at, decision: operation } })
      const map = original.review ? this.reviews : this.social
      map.get(original.review ?? partyKey(original.party))?.delete(original.id)
      this.byRestrictedParty.get(partyKey(original.party))?.delete(original.id)
    }
    if (kind !== 'inspect') current.revision++
    const state = next[kind]
    if (state && state !== current.state) {
      this.counts.set(current.state, (this.counts.get(current.state) ?? 1) - 1)
      this.counts.set(state, (this.counts.get(state) ?? 0) + 1)
      current.state = state
    }
    if (kind === 'start' || kind === 'reopen') current.reviewer = actor
    if (kind === 'request-information') current.request = reason
    if (kind === 'respond') current.request = undefined
    if (resolution[kind]) current.notice = resolution[kind]
    if (kind === 'reopen') current.notice = undefined
    const row = { kind, id, actor, operation, expected, reason, notice, restriction, at, ...(participant ? { reporter: context.reporter } : {}) }
    current.audit.push(row)
    this.append(row, actor, fingerprint)
    return true
  }

  private reviewer(context: DecisionContext) { if (!context.reviewer) throw unavailable() }
  private own(actor: Actor, id: string) {
    const row = this.cases.get(id)
    if (!row || !sameParty(asParty(row.reporter), asParty(actor))) throw unavailable()
    return row
  }
  reporterCase(actor: Actor, id: string) { return safeCase(this.own(actor, id)) }
  reporterList(actor: Actor, page: number) {
    const rows = [...(this.byReporter.get(partyKey(asParty(actor))) ?? [])].sort(ordered)
    const result = pageOf(rows, page)
    return { ...result, rows: result.rows.map(safeCase) }
  }
  queue(context: DecisionContext, filter: { query?: string; state?: string; kind?: string; category?: string; assignment?: string }, page: number) {
    this.reviewer(context)
    this.ordered ??= [...this.cases.values()].sort(ordered)
    const query = filter.query?.trim().toLowerCase()
    const rows = this.ordered.filter(row => (!query || row.id.toLowerCase().includes(query)) &&
      (!filter.state || row.state === filter.state) && (!filter.kind || row.target.kind === filter.kind) &&
      (!filter.category || row.category === filter.category) &&
      (!filter.assignment || (filter.assignment === 'mine' ? row.reviewer === context.reviewer : !row.reviewer)))
    const result = pageOf(rows, page)
    return { ...result, rows: result.rows.map(summary), counts: Object.fromEntries(statuses.map(status => [status, this.counts.get(status) ?? 0])) }
  }
  detail(context: DecisionContext, id: string, auditPage = 1) {
    this.reviewer(context)
    const row = this.cases.get(id)
    if (!row) throw unavailable()
    const pages = Math.max(1, Math.ceil(row.audit.length / 10))
    const page = Number.isSafeInteger(auditPage) ? Math.min(pages, Math.max(1,auditPage)) : 1
    const end = Math.max(0, row.audit.length - (page - 1) * 10)
    const audit = { rows: row.audit.slice(Math.max(0,end - 10),end).reverse(), page, pages }
    return { ...summary(row), explanation: row.explanation, party: row.party, reference: row.target, reviewer: row.reviewer,
      request: row.request, actions: decisionKinds.filter(kind => !['respond','withdraw','inspect'].includes(kind) &&
        (!transitions[kind] || transitions[kind]!.includes(row.state)) && (kind !== 'restrict-review' || row.target.kind === 'review')),
      evidenceCount: row.evidence.length, audit, restrictions: row.restrictions.map(key => this.restrictions.get(key)!) }
  }
  inspect(context: DecisionContext, command: CaseCommand): (Evidence & { capturedAt: number })[] {
    if (command.kind !== 'inspect') throw unavailable()
    this.change(context, command)
    const row = this.cases.get(command.id)!
    return row.evidence.map(item => ({ ...item, capturedAt: row.submittedAt }))
  }
  socialRestricted(party: Party) { return (this.social.get(partyKey(party))?.size ?? 0) > 0 }
  reviewRestricted(id: string) { return (this.reviews.get(id)?.size ?? 0) > 0 }
  notices(actor: Actor) {
    const key = partyKey(asParty(actor))
    const restrictions = [...(this.byRestrictedParty.get(key) ?? [])].map(id => this.restrictions.get(id)!)
    return [...(this.warnings.get(key) ?? []), ...restrictions.map(row => ({ id: row.id, notice: row.notice, at: row.effectiveAt }))]
      .map(({ id, notice, at }) => ({ id, notice, at }))
  }
  restrictionUpdates(actor:Actor){
    const key=partyKey(asParty(actor))
    return [...this.restrictions.values()].filter(row=>partyKey(row.party)===key&&row.released)
      .map(row=>({id:row.id+'/released/'+row.released!.decision,at:row.released!.at}))
  }

  events(): Event[] {
    return this.entries.flatMap(entry => {
      if (entry.kind === 'duplicate') return []
      const row = this.cases.get(entry.id)!
      const submission = entry.kind === 'submit'
      const type: Event['type'] = submission ? 'report-submitted' : entry.kind === 'request-information' ? 'information-requested' :
        entry.kind === 'respond' ? 'information-received' : entry.kind === 'reverse' ? 'restriction-reversed' :
        entry.kind === 'restrict-review' || entry.kind === 'restrict-social' ? 'restriction-applied' : resolution[entry.kind] ? 'report-resolved' : 'case-audit'
      const event: Event = { id: JSON.stringify([entry.id, entry.operation, type]), type, target: row.id,
        actor: submission ? entry.reporter.user : entry.actor, organization: row.party.side !== 'creator' ? row.party.id : row.reporter.side !== 'creator' ? row.reporter.participant : '',
        revision: submission ? 1 : entry.expected + (entry.kind === 'inspect' ? 0 : 1), occurredAt: new Date(entry.at).toISOString(), action: entry.kind,
        recipient: type === 'information-requested' || type === 'report-resolved' ? row.reporter.participant : null }
      const applied = !submission && (type === 'restriction-applied' || type === 'restriction-reversed')
      if (!applied) return [event]
      const restriction = this.restrictions.get(entry.restriction ?? entry.operation)
      const signal = restriction?.scope === 'review' ? 'review-visibility-changed' : 'authorization-invalidated'
      return [
        event,
        { ...event, type: signal, id: event.id + '/' + signal },
        ...(type === 'restriction-applied' ? [{ ...event, type: 'report-resolved' as const, id: event.id + '/resolved',
          recipient: row.reporter.participant }] : [])
      ]
    })
  }
  encode() { return JSON.stringify({ version: 1, entries: this.entries }) }
  static decode(raw: string | null, verifyActor: (actor: Actor) => boolean, verifyReviewer: (actor: string) => boolean) {
    const result = new ModerationIndex()
    if (raw === null) return result
    const stored = JSON.parse(raw)
    if (stored?.version !== 1 || !Array.isArray(stored.entries)) throw unavailable()
    for (const entry of stored.entries as Entry[]) {
      if (!entry || typeof entry !== 'object') throw unavailable()
      if (entry.kind === 'submit') {
        if (!isActor(entry.reporter) || !verifyActor(entry.reporter) || !result.submit(entry).changed) throw unavailable()
      } else if (entry.kind === 'duplicate') {
        const row = result.cases.get(entry.id)
        if (!row || !validKey(entry.actor) || !validKey(entry.operation) || !instant(entry.at) ||
            typeof entry.fingerprint !== 'string' || entry.fingerprint.length > 8000 ||
            !verifyActor({ ...row.reporter, user:entry.actor }) || result.receipt(entry.actor, entry.operation, entry.fingerprint)) throw unavailable()
        result.append(entry, entry.actor, entry.fingerprint)
      } else {
        const context = (entry.kind === 'respond' || entry.kind === 'withdraw')
          ? { reporter: isActor(entry.reporter) && verifyActor(entry.reporter) ? entry.reporter : undefined }
          : { reviewer: verifyReviewer(entry.actor) ? entry.actor : undefined }
        if (!result.change(context, entry)) throw unavailable()
      }
    }
    return result
  }
}
