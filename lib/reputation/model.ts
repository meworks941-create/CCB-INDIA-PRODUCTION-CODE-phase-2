import type { Actor, Authority, Side } from '../connections/model.ts'
import {kinds} from '../connections/participants.ts'
export const reviewedSide=(side:Side,completion:Completion):Side=>side==='creator'?kinds(completion)[1]:'creator'
import type { AccessEvent } from '../trust-access/requests.ts'
import type { Completion } from './eligibility.ts'

export const reviewPolicy = Object.freeze({ publicationHoldMs: 14 * 86_400_000, maxText: 2000 })
export type Party = { side: Side; id: string }
export type Feedback = { rating: number; text: string }
export type Review = Readonly<Feedback & {
  id: string; completion: Completion; side: Side; actor: string; operation: string
  submittedAt: number; publishedAt: number | null
}>
export type ReviewEvent = Omit<AccessEvent, 'type' | 'recipient'> & {
  type: 'review-submitted' | 'review-published' | 'reputation-changed'
  recipient: string | null
}
export type ReviewReportTarget =
  | { kind: 'review'; id: string }
  | { kind: 'party'; party: Party }
  | { kind: 'collaboration'; id: string }
export type Eligibility = (id: string) => Completion | null
export type Restriction = (id: string) => boolean

const key = (value: unknown): value is string => typeof value === 'string' && /^[\w:-]{1,160}$/u.test(value)
const time = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15
const idFor = (collaboration: string, side: Side) => JSON.stringify([collaboration, side])
const partyId = (proof: Completion, side: Side) => side === 'creator' ? proof.creator : proof.org
const partyKey = (side: Side, id: string) => JSON.stringify([side, id])
const sameEvidence = (left: Completion, right: Completion) => left.collaboration === right.collaboration &&
  left.evidence === right.evidence && left.completedAt === right.completedAt && left.creator === right.creator && left.org === right.org && kinds(left)[1]===kinds(right)[1]
const unavailable = () => new Error('This collaboration is unavailable for review.')

export function validFeedback(value: unknown): value is Feedback {
  if (!value || typeof value !== 'object') return false
  const { rating, text } = value as Feedback
  return typeof rating === 'number' && Number.isInteger(rating) && rating >= 1 && rating <= 5 &&
    typeof text === 'string' && text.length <= reviewPolicy.maxText && /[^\s\p{Cf}\p{Cc}]/u.test(text) &&
    !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(text)
}

export function ownsCompletion(authority: Authority, actor: Actor, proof: Completion) {
  return (actor.side === 'creator' || actor.side === kinds(proof)[1]) && actor.participant === partyId(proof, actor.side)
    && authority.actor(actor.user, actor.side, actor.participant)
}

export class ReviewIndex {
  private records = new Map<string, Review>()
  private operations = new Map<string, Review>()
  private byAuthor = new Map<string, Set<Review>>()
  private pending = new Set<string>()

  private store(review: Review) {
    const author = partyKey(review.side, partyId(review.completion, review.side))
    const old = this.records.get(review.id)
    const entries = this.byAuthor.get(author) ?? new Set<Review>()
    if (old) entries.delete(old)
    entries.add(review)
    this.byAuthor.set(author, entries)
    this.records.set(review.id, review)
    this.operations.set(review.operation, review)
    if (review.publishedAt === null) this.pending.add(review.completion.collaboration)
  }

  publishedEvidence(id: string, resolve: Eligibility, now: number, restricted: Restriction) {
    const row = this.records.get(id)
    const proof = row && resolve(row.completion.collaboration)
    return row && proof && sameEvidence(proof, row.completion) && row.publishedAt !== null &&
      row.publishedAt <= now && !restricted(id) ? row : null
  }

  author(party: Party) { return [...(this.byAuthor.get(partyKey(party.side, party.id)) ?? [])] }

  own(authority: Authority, actor: Actor, proof: Completion) {
    if (!ownsCompletion(authority, actor, proof)) throw unavailable()
    const row = this.records.get(idFor(proof.collaboration, actor.side))
    return row && sameEvidence(row.completion, proof)
      ? { rating: row.rating, text: row.text, submittedAt: row.submittedAt, publishedAt: row.publishedAt }
      : null
  }

  submit(authority: Authority, actor: Actor, resolve: Eligibility, collaboration: string, input: Feedback & { operation: string }, now: number) {
    const proof = resolve(collaboration)
    if (!proof || proof.collaboration !== collaboration || ![proof.collaboration, proof.creator, proof.org, proof.evidence, actor.user].every(key) ||
        proof.creator === proof.org || !time(proof.completedAt) || !ownsCompletion(authority, actor, proof) ||
        !time(now) || now < proof.completedAt) throw unavailable()
    if (!validFeedback(input) || !key(input.operation)) throw Error('Choose one to five stars and enter valid written feedback.')
    const id = idFor(collaboration, actor.side)
    const prior = this.operations.get(input.operation)
    if (prior) {
      if (prior.id !== id || prior.actor !== actor.user || prior.rating !== input.rating || prior.text !== input.text ||
          !sameEvidence(prior.completion, proof)) throw Error('This submission reference is already in use.')
      return false
    }
    if (this.records.has(id)) throw Error('This party has already reviewed the collaboration.')
    this.store({ id, completion: { ...proof }, side: actor.side, actor: actor.user, operation: input.operation,
      rating: input.rating, text: input.text, submittedAt: now, publishedAt: null })
    this.release(resolve, now, collaboration)
    return true
  }

  release(resolve: Eligibility, now: number, only?: string, restricted: Restriction = () => false) {
    if (!time(now)) throw Error('Publication time unavailable.')
    let changed = false
    for (const id of only === undefined ? this.pending : [only]) {
      const proof = resolve(id)
      if (!proof) continue
      const rows = kinds(proof).flatMap(side => {
        const row = this.records.get(idFor(id, side))
        return row && sameEvidence(row.completion, proof) && row.submittedAt <= now && !restricted(row.id) ? [row] : []
      })
      const hold = proof.completedAt + reviewPolicy.publicationHoldMs
      if (rows.length === 2 || now >= hold) for (const row of rows) {
        if (row.publishedAt !== null) continue
        const eligibleAt = rows.length === 2 ? Math.min(hold, Math.max(...rows.map(value => value.submittedAt))) : hold
        this.store({ ...row, publishedAt: Math.max(row.submittedAt, eligibleAt) })
        changed = true
      }
      if (!kinds(proof).some(side => this.records.get(idFor(id, side))?.publishedAt === null)) this.pending.delete(id)
    }
    return changed
  }

  reputation(resolve: Eligibility, now: number, restricted: Restriction = () => false) {
    const buckets = new Map<string, Review[]>()
    for (const row of this.records.values()) {
      if (row.publishedAt === null || row.publishedAt > now || restricted(row.id)) continue
      const proof = resolve(row.completion.collaboration)
      if (!proof || !sameEvidence(proof, row.completion)) continue
      const side = reviewedSide(row.side,row.completion), target = partyKey(side, partyId(proof, side))
      const bucket = buckets.get(target)
      if (bucket) bucket.push(row)
      else buckets.set(target, [row])
    }
    return new Reputation(buckets)
  }

  internalEvents(): ReviewEvent[] {
    return [...this.records.values()].flatMap(row => {
      const event = { actor: row.actor, target: row.id, organization: row.completion.org }
      const submitted: ReviewEvent = { ...event, id: row.id + '/submitted', type: 'review-submitted', recipient: null,
        occurredAt: new Date(row.submittedAt).toISOString(), revision: 1 }
      if (row.publishedAt === null) return [submitted]
      const published = { ...event, occurredAt: new Date(row.publishedAt).toISOString(), revision: 2 }
      return [submitted,
        { ...published, id: row.id + '/published', type: 'review-published', recipient: partyId(row.completion, reviewedSide(row.side,row.completion)) },
        { ...published, id: row.id + '/reputation', type: 'reputation-changed', recipient: null }]
    })
  }

  encode() { return JSON.stringify({ version: 1, rows: [...this.records.values()] }) }

  static decode(raw: string | null, knownActor: (actor: Actor) => boolean) {
    const index = new ReviewIndex()
    if (raw === null) return index
    const data = JSON.parse(raw)
    if (data?.version !== 1 || !Array.isArray(data.rows)) throw Error('Reviews are unavailable.')
    for (const row of data.rows as Review[]) {
      if (!row || !validFeedback(row) || !key(row.operation) || !key(row.actor) ||
          (row.side !== 'creator' && row.side !== 'brand' && row.side!=='agent') || !row.completion) throw Error('Reviews are unavailable.')
      const { collaboration, creator, org, evidence, completedAt } = row.completion
      if (![collaboration, creator, org, evidence].every(key) || creator === org || !time(completedAt) ||
          !time(row.submittedAt) || row.submittedAt < completedAt ||
          (row.publishedAt !== null && (!time(row.publishedAt) || row.publishedAt < row.submittedAt)) ||
          (row.completion.kinds!==undefined && (row.completion.kinds.length!==2 || row.completion.kinds[0]!=='creator' || row.completion.kinds[1]!=='agent')) || !kinds(row.completion).includes(row.side) || row.id !== idFor(collaboration, row.side) || index.records.has(row.id) || index.operations.has(row.operation) ||
          !knownActor({ side: row.side, user: row.actor, participant: partyId(row.completion, row.side) })) throw Error('Reviews are unavailable.')
      const { id, side, actor, operation, submittedAt, publishedAt, rating, text } = row
      index.store({ id, side, actor, operation, submittedAt, publishedAt, rating, text,
        completion: { collaboration, creator, org, evidence, completedAt,...(row.completion.kinds?{kinds:row.completion.kinds}:{}) } })
    }
    for (const row of index.records.values()) {
      if (row.publishedAt === null || row.publishedAt >= row.completion.completedAt + reviewPolicy.publicationHoldMs) continue
      const peer = index.records.get(idFor(row.completion.collaboration, reviewedSide(row.side,row.completion)))
      if (!peer || !sameEvidence(peer.completion, row.completion) || peer.publishedAt !== row.publishedAt ||
          peer.submittedAt > row.publishedAt) throw Error('Reviews are unavailable.')
    }
    return index
  }
}

export function aggregate(ratings: Iterable<number>) {
  const distribution = [0, 0, 0, 0, 0]
  let sum = 0, count = 0
  for (const rating of ratings) if (Number.isInteger(rating) && rating >= 1 && rating <= 5) {
    distribution[rating - 1]++
    sum += rating
    count++
  }
  return { count, sum, average: count ? sum / count : null, distribution,
    percentages: distribution.map(value => count ? value / count * 100 : 0) }
}

function* ratings(rows: readonly Review[]) {
  for (const row of rows) yield row.rating
}

export class Reputation {
  private buckets: ReadonlyMap<string, Review[]>
  private summaries = new Map<string, ReturnType<typeof aggregate>>()
  private ordered = new Map<string, Review[]>()
  constructor(buckets: ReadonlyMap<string, Review[]>) { this.buckets = buckets }
  summary(party: Party) {
    const key = partyKey(party.side, party.id)
    let result = this.summaries.get(key)
    if (!result) {
      result = aggregate(ratings(this.buckets.get(key) ?? []))
      this.summaries.set(key, result)
    }
    return result
  }
  page(party: Party, visible: (row: Review) => boolean, page: number) {
    const key = partyKey(party.side, party.id)
    let rows = this.ordered.get(key)
    if (!rows) {
      rows = [...(this.buckets.get(key) ?? [])].sort((a, b) => b.publishedAt! - a.publishedAt! || a.id.localeCompare(b.id))
      this.ordered.set(key, rows)
    }
    const eligible = rows.filter(visible)
    const size = 5, pages = Math.max(1, Math.ceil(eligible.length / size))
    const current = Number.isSafeInteger(page) ? Math.min(pages, Math.max(1, page)) : 1
    return { page: current, pages, rows: eligible.slice((current - 1) * size, current * size).map(row => ({
      id: row.id, rating: row.rating, text: row.text, publishedAt: row.publishedAt!,
      author: { side: row.side, id: partyId(row.completion, row.side) } as Party
    })) }
  }
}
