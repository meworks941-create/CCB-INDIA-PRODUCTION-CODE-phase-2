import {other,position,partyOf} from '../connections/participants.ts'
import { partyFor,currentActor, identityDirectory, localAuthority, readRelationships, relationshipKey } from '../connections/local.ts'
import { permissions, type Actor, type Pair } from '../connections/model.ts'
import { subscribe, withAccessLock } from '../trust-access/browser.ts'
import { creators } from '../ccb-data.ts'
import { organizations } from '../trust-access/fixtures.ts'
import { availability, Conversation, conversationId, conversationPair, type Access, type Event, type Summary } from './model.ts'

export const messagePrefix = 'ccb:messages:v1:'
const messageChanged = 'ccb-messages-changed'
const organizationNames = new Map(organizations.map(row => [row.id, row.name]))
const creatorNames = new Map(creators.map(row => [row.id, row.name]))

const knownActor = (actor: Actor) => actor.side === 'creator'
  ? identityDirectory.user(actor.user)?.creatorId === actor.participant
  : partyFor(actor.participant).side===actor.side && identityDirectory.membership(actor.user, actor.participant)?.orgId === actor.participant

export function subscribeMessages(refresh: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === null || event.key === relationshipKey || event.key.startsWith(messagePrefix)) refresh()
  }
  const unsubscribe = subscribe(refresh)
  window.addEventListener('storage', storage)
  window.addEventListener(messageChanged, refresh)
  return () => {
    unsubscribe()
    window.removeEventListener('storage', storage)
    window.removeEventListener(messageChanged, refresh)
  }
}

function denied(): never { throw Error('This conversation is unavailable.') }

export class LocalMessaging {
  private cache = new Map<string, { raw: string | null; record: Conversation }>()

  private readonly scope: Actor

  constructor(scope: Actor) { this.scope = { ...scope } }

  private context(): Access {
    const actor = currentActor(this.scope.side, this.scope.participant)
    const authority = localAuthority()
    const relationships = readRelationships()
    if (!relationships || actor.user !== this.scope.user || actor.participant !== this.scope.participant ||
        !authority.actor(actor.user, actor.side, actor.participant)) return denied()
    return { actor, authority, relationships }
  }

  private allowedPair(context: Access, id: string) {
    const pair = conversationPair(id)
    if (!pair || !permissions(context.authority, context.actor, context.relationships.get(pair)).visible) return denied()
    return pair
  }

  private record(pair: Pair, fresh = false) {
    const id = conversationId(pair), raw = localStorage.getItem(messagePrefix + id)
    const cached = this.cache.get(id)
    if (!fresh && cached?.raw === raw) return cached.record
    const record = Conversation.decode(pair, raw, knownActor)
    if (!fresh && raw !== null) this.cache.set(id, { raw, record })
    return record
  }

  private store(record: Conversation) {
    const raw = record.encode()
    localStorage.setItem(messagePrefix + record.id, raw)
    this.cache.set(record.id, { raw, record })
    window.dispatchEvent(new Event(messageChanged))
  }

  private named(context: Access, record: Conversation, ownerName?: string): Summary {
    const peer=other(context.actor,record.pair),target=peer.id
    const name = peer.side === 'creator'
      ? (target === 'creator-owner' ? ownerName : undefined) || creatorNames.get(target) || 'Creator'
      : organizationNames.get(target) || 'Brand organization'
    return { ...record.summary(context), name, target }
  }

  inbox(ownerName?: string) {
    const context = this.context()
    const rows: Summary[] = [], accessible = new Set<string>()
    for (const relationship of context.relationships.forParticipant(context.actor.side, context.actor.participant)) {
      if (!permissions(context.authority, context.actor, relationship).visible) continue
      try {
        const record = this.record(relationship)
        if (record.exists) {
          accessible.add(record.id)
          rows.push(this.named(context, record, ownerName))
        }
      } catch { /* A malformed conversation cannot enter the inbox. */ }
    }
    for (const id of this.cache.keys()) if (!accessible.has(id)) this.cache.delete(id)
    return rows
  }

  open(id: string, ownerName?: string) {
    const context = this.context(), pair = this.allowedPair(context, id)
    return this.named(context, this.record(pair), ownerName)
  }

  history(id: string, before?: number) {
    const context = this.context(), pair = this.allowedPair(context, id)
    return this.record(pair).history(context, before)
  }

  async send(id: string, input: Parameters<Conversation['send']>[1]) {
    return withAccessLock(async () => {
      const context = this.context(), pair = this.allowedPair(context, id)
      if (availability(context, pair, false) !== 'active') return denied()
      const record = this.record(pair, true)
      const outcome = record.send(context, input, new Date().toISOString())
      if (outcome.changed) this.store(record)
      return outcome.message
    })
  }

  async markRead(id: string, through: number) {
    return withAccessLock(async () => {
      const context = this.context(), pair = this.allowedPair(context, id)
      const record = this.record(pair, true)
      if (record.markRead(context, through)) this.store(record)
    })
  }
}

/** Map E02 authorization changes to internal metadata. E01 revocations refresh via subscribeMessages. */
/** Exact-reference reporting, independent of ordinary E02 conversation visibility. */
export function messageEvidence(scope: Actor, id: string, selected?: readonly string[], before?: number) {
  const actor = currentActor(scope.side, scope.participant)
  const authority = localAuthority()
  if (actor.user !== scope.user || actor.participant !== scope.participant ||
      !authority.actor(actor.user, actor.side, actor.participant)) return denied()
  const pair = conversationPair(id)
  if (!pair || !position(partyOf(actor),pair) ||
      (selected !== undefined && (selected.length === 0 || selected.length > 3))) return denied()
  const record = Conversation.decode(pair, localStorage.getItem(messagePrefix + id), knownActor)
  if (!record.exists) return denied()
  return { pair, messages: record.evidence(actor, selected, before) }
}

export function messagingInvalidation(event: { id: string; type: string; actor: string; target: string; organization: string; revision: number; occurredAt: string }): Event | null {
  if (event.type !== 'permissions-changed') return null
  return { ...event, id: event.id + '/messaging', type: 'messaging-eligibility-invalidated', recipient: null }
}
