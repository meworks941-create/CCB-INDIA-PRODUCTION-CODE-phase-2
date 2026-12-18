import { permissions, pairKey, type Actor, type Authority, type Pair, type RelationshipIndex, type Side } from '../connections/model.ts'
import type { AccessEvent } from '../trust-access/requests.ts'
import {kinds,other,decodePair,partyOf,position,pairPolicy} from '../connections/participants.ts'
import { validText } from './content.ts'

export type Access = { actor: Actor; authority: Authority; relationships: RelationshipIndex }
export type Message = {
  id: string
  conversation: string
  sequence: number
  actor: Actor
  operation: string
  kind: 'text'
  text: string
  createdAt: string
}
type ReadPosition = { member: Actor; through: number }
export type Event = Omit<AccessEvent, 'type' | 'recipient'> & {
  type: 'conversation-created' | 'message-persisted' | 'messaging-eligibility-invalidated'
  recipient: string | null
  recipientSide?: Side
  messageId?: string
}
const validKey = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9][\w:-]{0,127}$/i.test(value)
const memberKey = (actor: Actor) => JSON.stringify([actor.side, actor.participant, actor.user])
const unavailable = () => new Error('This conversation is unavailable.')
export const conversationId = pairKey

export function conversationPair(id: string): Pair | null {
  return decodePair(id)
}

export function availability(context: Access, pair: Pair, exists: boolean) {
  const relationship = context.relationships.get(pair)
  const decision = permissions(context.authority, context.actor, relationship)
  return decision.message ? 'active' : decision.visible && pairPolicy(pair).message && exists ? 'read-only' : 'unavailable'
}

function actorMatches(actor: Actor, pair: Pair) {
  return !!actor && validKey(actor.user) && !!position(partyOf(actor),pair)
}

function countThrough(sequences: readonly number[], position: number) {
  let low = 0, high = sequences.length
  while (low < high) {
    const mid = low + Math.floor((high - low) / 2)
    if (sequences[mid] <= position) low = mid + 1
    else high = mid
  }
  return low
}

export class Conversation {
  readonly id: string
  private messages: Message[] = []
  private operations = new Map<string, Message>()
  private positions = new Map<string, ReadPosition>()
  private incoming: Record<'creator'|'brand', number[]> = { creator: [], brand: [] }
  private lifecycleEvents: Event[] = []

  readonly pair: Readonly<Pair>

  constructor(pair: Pair) {
    this.pair = Object.freeze({ ...pair })
    this.id = conversationId(pair)
    if (!conversationPair(this.id)) throw unavailable()
  }

  get exists() { return this.messages.length > 0 }
  private verify(context: Access) {
    const status = availability(context, this.pair, this.exists)
    if (status === 'unavailable') throw unavailable()
    return status
  }

  private event(type: Event['type'], actor: Actor, revision: number, occurredAt: string, recipient: string | null, messageId?: string): Event {
    return { id: JSON.stringify([this.id, type, recipient, revision]),
      type, actor: actor.user, target: this.id, recipient, ...(recipient && this.pair.kinds?{recipientSide:other(actor,this.pair).side}:{}), organization: kinds(this.pair)[1]==='creator'?'':this.pair.org, revision, occurredAt,
      ...(messageId ? { messageId } : {}) }
  }

  private append(message: Message) {
    this.messages.push(message)
    this.operations.set(JSON.stringify([memberKey(message.actor), message.operation]), message)
    const recipient = position(partyOf(message.actor),this.pair) === 'creator' ? 'brand' : 'creator'
    this.incoming[recipient].push(message.sequence)
    if (message.sequence === 1) this.lifecycleEvents.push(this.event('conversation-created', message.actor, 1, message.createdAt, null))
    this.lifecycleEvents.push(this.event('message-persisted', message.actor, message.sequence, message.createdAt,
      recipient === 'brand' ? this.pair.org : this.pair.creator, message.id))
  }

  send(context: Access, input: { operation: string; text: string; connectionRevision: number }, now: string) {
    if (this.verify(context) !== 'active') throw unavailable()
    if (!actorMatches(context.actor, this.pair) || !validKey(input.operation) || !validText(input.text) || !validInstant(now)) throw Error('Enter a valid message.')
    const prior = this.operations.get(JSON.stringify([memberKey(context.actor), input.operation]))
    if (prior) {
      if (input.text !== prior.text) throw Error('This send reference is already in use.')
      return { message: view(prior, context.actor), changed: false }
    }
    if (context.relationships.get(this.pair).revision !== input.connectionRevision) throw unavailable()
    const sequence = this.messages.length + 1
    const previousTime = this.messages.at(-1)?.createdAt ?? now
    const message: Message = { id: JSON.stringify([this.id, sequence]), conversation: this.id, sequence,
      actor: { ...context.actor }, operation: input.operation, kind: 'text', text: input.text,
      createdAt: previousTime > now ? previousTime : now }
    this.append(message)
    return { message: view(message, context.actor), changed: true }
  }

  summary(context: Access) {
    const status = this.verify(context)
    const latest = this.messages.at(-1)
    const received = this.incoming[position(partyOf(context.actor),this.pair)!]
    const through = this.positions.get(memberKey(context.actor))?.through ?? 0
    return { id: this.id, status, preview: latest?.text.slice(0, 120) ?? '', latestAt: latest?.createdAt ?? '',
      unread: received.length - countThrough(received, through),
      connectionRevision: context.relationships.get(this.pair).revision }
  }

  /** Safety selection is bounded and exposes only messages authored by the opposite party.
   * The repository must establish current identity and historical participation first. */
  evidence(actor: Actor, ids?: readonly string[], before?: number) {
    if (!actorMatches(actor, this.pair)) return []
    const received = this.incoming[position(partyOf(actor),this.pair)!]
    const end = Number.isSafeInteger(before) ? countThrough(received, before! - 1) : received.length
    const source = ids ? ids.map(id => {
      try {
        const [thread, sequence] = JSON.parse(id)
        if (thread !== this.id || !Number.isSafeInteger(sequence) || sequence < 1) return undefined
        const message = this.messages[sequence - 1]
        return message?.id === id ? message : undefined
      } catch { return undefined }
    }) : received.slice(Math.max(0,end - 10),end).reverse().map(sequence => this.messages[sequence - 1])
    return source.flatMap(message => message && (message.actor.side !== actor.side||message.actor.participant!==actor.participant)
      ? [{ id: message.id, sequence: message.sequence, text: message.text, createdAt: message.createdAt }] : [])
  }

  history(context: Access, before?: number, limit = 30) {
    this.verify(context)
    if (before !== undefined && (!Number.isSafeInteger(before) || before < 1 || before > this.messages.length)) throw Error('History page unavailable.')
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw Error('History page unavailable.')
    const end = before === undefined ? this.messages.length : before - 1
    const start = Math.max(0, end - limit)
    return { messages: this.messages.slice(start, end).map(message => view(message, context.actor)), before: start ? start + 1 : undefined }
  }

  markRead(context: Access, through: number) {
    this.verify(context)
    if (!Number.isSafeInteger(through) || through < 1 || through > this.messages.length) throw Error('Read position unavailable.')
    const key = memberKey(context.actor)
    if ((this.positions.get(key)?.through ?? 0) >= through) return false
    this.positions.set(key, { member: { ...context.actor }, through })
    return true
  }

  /** Service-side metadata. Never return this collection from participant reads. */
  internalEvents() { return this.lifecycleEvents.map(event => ({ ...event })) }

  encode() {
    return JSON.stringify({ version: 1, messages: this.messages, positions: [...this.positions.values()] })
  }

  static decode(pair: Pair, data: string | null, historicalActor: (actor: Actor) => boolean) {
    const result = new Conversation(pair)
    if (data === null) return result
    const stored = JSON.parse(data)
    if (stored?.version !== 1 || !Array.isArray(stored.messages) || !stored.messages.length || !Array.isArray(stored.positions)) throw unavailable()
    for (const raw of stored.messages as Message[]) {
      const sequence = result.messages.length + 1
      if (!raw || raw.sequence !== sequence || raw.id !== JSON.stringify([result.id, sequence]) || raw.conversation !== result.id ||
          raw.kind !== 'text' || !actorMatches(raw.actor, pair) || !historicalActor(raw.actor) || !validText(raw.text) ||
          !validKey(raw.operation) || !validInstant(raw.createdAt) || (result.messages.at(-1)?.createdAt ?? '') > raw.createdAt ||
          result.operations.has(JSON.stringify([memberKey(raw.actor), raw.operation]))) throw unavailable()
      const { id, conversation, actor, operation, kind, text, createdAt } = raw
      result.append({ id, conversation, actor: { user: actor.user, side: actor.side, participant: actor.participant }, operation, kind, text, createdAt, sequence })
    }
    for (const read of stored.positions as ReadPosition[]) {
      if (!read || !actorMatches(read.member, pair) || !historicalActor(read.member) || !Number.isSafeInteger(read.through) ||
          read.through < 1 || read.through > result.messages.length || result.positions.has(memberKey(read.member))) throw unavailable()
      result.positions.set(memberKey(read.member), { member: read.member, through: read.through })
    }
    return result
  }
}

function validInstant(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)) return false
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
}

function view(message: Message, viewer: Actor) {
  return { id: message.id, sequence: message.sequence, text: message.text, createdAt: message.createdAt,
    own: viewer.side === message.actor.side && viewer.participant===message.actor.participant }
}

/** Stable identifiers only. Future E05 evidence access must use its own audited policy. */
export type ReportTarget =
  | { kind: 'participant'; side: Side; participant: string }
  | { kind: 'conversation'; conversation: string }
  | { kind: 'message'; conversation: string; messageId: string }

export type MessageView = ReturnType<typeof view>
export type Summary = ReturnType<Conversation['summary']> & { name: string; target: string }

export function inboxPage(rows: readonly Summary[], query: string, unreadOnly: boolean, page: number) {
  const size = 12, needle = query.trim().toLocaleLowerCase()
  const filtered = rows.filter(row => (!unreadOnly || row.unread > 0) && row.name.toLocaleLowerCase().includes(needle))
    .sort((a, b) => b.latestAt.localeCompare(a.latestAt) || a.id.localeCompare(b.id))
  const pages = Math.max(1, Math.ceil(filtered.length / size))
  const current = Number.isSafeInteger(page) ? Math.max(1, Math.min(pages, page)) : 1
  return { rows: filtered.slice((current - 1) * size, current * size), page: current, pages }
}
