import { ownsBrandPreview } from '../connections/projection.ts'
import { readModeration } from '../moderation/storage.ts'
import { currentActor, identityDirectory, localAuthority, readRelationships, relationshipKey } from '../connections/local.ts'
import { permissions, type Actor } from '../connections/model.ts'
import { subscribe, withAccessLock } from '../trust-access/browser.ts'
import { DEMO_STORAGE_KEY } from '../portfolio-data.ts'
import {reviewedSide} from './model.ts'
import {canonicalPair,partyOf} from '../connections/participants.ts'
import {partyFor} from '../connections/local.ts'
import { creators } from '../ccb-data.ts'
import { indexExecution } from '../collaborations/execution-view.ts'
import { reviewCompletion, type Completion } from './eligibility.ts'
import { ownsCompletion, ReviewIndex, type Eligibility, type Feedback, type Party } from './model.ts'

export const reviewKey = 'ccb:reviews:v1'
const workspaceChanged = 'ccb:review-completion-changed'
const unavailable = () => new Error('Reviews are unavailable.')
const knownCreators = new Map(creators.map(row => [row.id, row.name]))
const knownActor = (actor: Actor) => actor.side === 'creator'
  ? identityDirectory.user(actor.user)?.creatorId === actor.participant
  : partyFor(actor.participant).side===actor.side && identityDirectory.membership(actor.user, actor.participant)?.orgId === actor.participant

export function notifyReviewCompletion() { window.dispatchEvent(new Event(workspaceChanged)) }

export function subscribeReviews(update: () => void) {
  const unsubscribe = subscribe(update)
  const storage = (event: StorageEvent) => {
    if (!event.key || [reviewKey, relationshipKey, DEMO_STORAGE_KEY].includes(event.key)) update()
  }
  window.addEventListener('storage', storage)
  window.addEventListener(workspaceChanged, update)
  return () => {
    unsubscribe()
    window.removeEventListener('storage', storage)
    window.removeEventListener(workspaceChanged, update)
  }
}

let storedWorkspace: string | null | undefined
let resolver: Eligibility
function currentCompletions(): Eligibility {
  const raw = localStorage.getItem(DEMO_STORAGE_KEY)
  if (storedWorkspace === raw && resolver) return resolver
  const state = JSON.parse(raw ?? '{}')
  const drafts = [state.campaigns, state.applications, state.professional?.deals] as const
  const index = indexExecution(
    Array.isArray(drafts[0]) ? drafts[0].filter(hasId) : [],
    Array.isArray(drafts[1]) ? drafts[1].filter(hasId) : [],
    Array.isArray(drafts[2]) ? drafts[2].filter(hasId) : [])
  const cache = new Map<string, Completion | null>()
  resolver = id => {
    if (!cache.has(id)) {
      const completion = reviewCompletion(index, id)
      cache.set(id, completion && identityDirectory.organization(completion.org) && knownCreators.has(completion.creator) ? completion : null)
    }
    return cache.get(id) ?? null
  }
  storedWorkspace = raw
  return resolver
}

function hasId(value: unknown) {
  return !!value && typeof value === 'object' && 'id' in value && typeof value.id === 'string'
}

function readIndex() { return ReviewIndex.decode(localStorage.getItem(reviewKey), knownActor) }

export function reportableReview(scope: Actor, id: string, now: number) {
  const actor = currentActor(scope.side, scope.participant), authority = localAuthority()
  if (actor.user !== scope.user || actor.participant !== scope.participant || !authority.actor(actor.user, actor.side, actor.participant)) return null
  const policy = readModeration()
  const journal = readIndex(), resolve = currentCompletions()
  const restricted = (key: string) => policy.reviewRestricted(key)
  journal.release(resolve, now, undefined, restricted)
  const review = journal.publishedEvidence(id, resolve, now, restricted)
  if (!review) return null
  const target = review.side === 'creator' ? review.completion.creator : review.completion.org
  if (review.side === actor.side && target === actor.participant) return null
  const subjectSide = reviewedSide(review.side,review.completion)
  const subject = subjectSide === 'creator' ? review.completion.creator : review.completion.org
  if (actor.side !== subjectSide || actor.participant !== subject) {
    const relationships = readRelationships()
    if (!relationships) return null
    const viewerPair = canonicalPair(partyOf(actor),{side:subjectSide,id:subject})
    const origin = relationships.get(review.completion)
    if (!permissions(authority, actor, relationships.get(viewerPair)).visible || origin.creatorBlock || origin.brandBlock) return null
  }
  return { target: { side: review.side, id: target }, rating: review.rating, text: review.text, publishedAt: review.publishedAt! }
}

export function currentPublishedReview(id: string, now: number) {
  return !!readIndex().publishedEvidence(id, currentCompletions(), now, () => false)
}
export function localReviewEvents(now:number){
  return currentReputation(now).index.internalEvents()
}

let cached: { resolve: Eligibility; raw: string | null; policy: ReturnType<typeof readModeration>; index: ReviewIndex; reputation: ReturnType<ReviewIndex['reputation']>; now: number } | undefined
function currentReputation(now: number) {
  const resolve = currentCompletions()
  const raw = localStorage.getItem(reviewKey)
  const policy = readModeration()
  const restricted = (id: string) => policy.reviewRestricted(id)
  if (!cached || cached.resolve !== resolve || cached.raw !== raw || cached.policy !== policy || now < cached.now) {
    const index = ReviewIndex.decode(raw, knownActor)
    index.release(resolve, now, undefined, restricted)
    cached = { resolve, raw, policy, index, reputation: index.reputation(resolve, now, restricted), now }
  } else if (cached.index.release(resolve, now, undefined, restricted)) {
    cached.reputation = cached.index.reputation(resolve, now, restricted)
  }
  return { index: cached.index, reputation: cached.reputation, resolve }
}

function displayParty(party: Party) {
  return party.side !== 'creator' ? identityDirectory.organization(party.id)?.name ?? 'Brand organization' :
    knownCreators.get(party.id) ?? 'Creator'
}

function reputationProfile(reputation: ReturnType<ReviewIndex['reputation']>,
  relationships: ReturnType<typeof readRelationships>, party: Party, page?: number) {
  const history = page === undefined ? null : reputation.page(party, row => {
    if (!relationships) return false
    const pair = relationships.get(row.completion)
    return !pair.brandBlock && !pair.creatorBlock
  }, page)
  return { summary: reputation.summary(party), history: history && {
    ...history, rows: history.rows.map(({ author, ...row }) => ({ ...row, authorName: displayParty(author) }))
  } }
}

export type ProfileReputation = ReturnType<typeof reputationProfile>

export function ownerPreviewReputation(expected: Actor, creator: string, page: number, now = Date.now()) {
  const actor = currentActor('creator', '')
  if (expected.side !== 'creator' || expected.user !== actor.user || expected.participant !== actor.participant ||
      !ownsBrandPreview(actor, localAuthority(), creator)) return null
  return reputationProfile(currentReputation(now).reputation, readRelationships(), { side: 'creator', id: creator }, page)
}

export function authorizedReviews(scope: Actor, clock: () => number = () => Date.now()) {
  function session() {
    const actor = currentActor(scope.side, scope.participant)
    const authority = localAuthority()
    if (actor.user !== scope.user || actor.participant !== scope.participant ||
        !authority.actor(actor.user, actor.side, actor.participant)) throw unavailable()
    return { actor, authority }
  }

  function read() {
    const { actor, authority } = session()
    const relationships = readRelationships()
    const now = clock()
    const { resolve, index, reputation } = currentReputation(now)
    return {
      collaboration(id: string) {
        const proof = resolve(id)
        if (!proof || proof.completedAt > now || !ownsCompletion(authority, actor, proof)) return null
        const side = reviewedSide(actor.side,proof)
        const target = { side, id: side === 'creator' ? proof.creator : proof.org }
        return { target: displayParty(target), own: index.own(authority, actor, proof) }
      },
      profile(party: Party, page?: number) {
        if (party.side !== actor.side || party.id !== actor.participant) {
          const pair = canonicalPair(partyOf(actor),party)
          if (!relationships || !permissions(authority, actor, relationships.get(pair)).visible) return null
        }
        return reputationProfile(reputation, relationships, party, page)
      },
      submitted(page: number) {
        const listed = index.author({ side: actor.side, id: actor.participant }).flatMap(row => {
          const proof = resolve(row.completion.collaboration)
          const own = proof && index.own(authority, actor, proof)
          if (!own) return []
          return [{ id: row.id, target: displayParty({ side: reviewedSide(actor.side,proof), id: actor.side !== 'creator' ? proof.creator : proof.org }), ...own }]
        }).sort((a, b) => b.submittedAt - a.submittedAt || a.id.localeCompare(b.id))
        const pages = Math.max(1, Math.ceil(listed.length / 5))
        const current = Math.max(1, Math.min(page, pages))
        return { page: current, pages, rows: listed.slice((current - 1) * 5, current * 5) }
      }
    }
  }

  return {
    read,
    submit(id: string, input: Feedback & { operation: string }) {
      return withAccessLock(async () => {
        const { actor, authority } = session()
        const resolve = currentCompletions(), journal = readIndex()
        if (journal.submit(authority, actor, resolve, id, input, clock())) localStorage.setItem(reviewKey, journal.encode())
      })
    },
    async release() {
      session()
      if (!readIndex().release(currentCompletions(), clock(), undefined, id => readModeration().reviewRestricted(id))) return
      return withAccessLock(async () => {
        session()
        const journal = readIndex()
        if (journal.release(currentCompletions(), clock(), undefined, id => readModeration().reviewRestricted(id))) localStorage.setItem(reviewKey, journal.encode())
      })
    }
  }
}
