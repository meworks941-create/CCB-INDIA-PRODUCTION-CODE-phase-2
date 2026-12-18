import {canonicalPair,partyOf,other,pairPolicy} from '../connections/participants.ts'
import {partyFor,currentActor, identityDirectory, localAuthority, readRelationships } from '../connections/local.ts'
import { permissions, type Actor, type Pair, type Side } from '../connections/model.ts'
import { creators } from '../ccb-data.ts'
import { currentDemoReviewer } from '../trust-access/admin-browser.ts'
import { subscribe, withAccessLock } from '../trust-access/browser.ts'
import { fixtureDirectory } from '../trust-access/fixtures.ts'
import { canReviewBrandAccessRequest } from '../trust-access/policy.ts'
import { messageEvidence } from '../messaging/local.ts'
import { conversationId } from '../messaging/model.ts'
import { currentPublishedReview, reportableReview } from '../reputation/local.ts'
import { DEMO_STORAGE_KEY } from '../portfolio-data.ts'
import { executionContext, indexExecution } from '../collaborations/execution-view.ts'
import { resolveExecutionAgreement } from '../collaborations/execution.ts'
import { demoBrandId } from '../campaigns/identity.ts'
import { normalizeTarget, type Action, type Category, type Evidence, type Party, type Target, type VerifiedTarget } from './model.ts'
import { freshModeration, readModeration, writeModeration } from './storage.ts'

export { subscribe as subscribeModeration }
const names = new Map(creators.map(row => [row.id, row.name]))
const denied = () => new Error('This report or evidence is unavailable.')
const counterpart = other
const counterpartPair = (actor:Actor,party:Party)=>canonicalPair(partyOf(actor),party)

export function partyName(party: Party) {
  return party.side !== 'creator' ? identityDirectory.organization(party.id)?.name ?? 'Brand organization' : names.get(party.id) ?? 'Creator'
}

function session(scope: Actor) {
  const actor = currentActor(scope.side, scope.participant)
  if (actor.user !== scope.user || actor.participant !== scope.participant ||
      !localAuthority().actor(actor.user, actor.side, actor.participant)) throw denied()
  return actor
}

function verifyTarget(actor: Actor, target: Target, now: number): VerifiedTarget {
  if (target.kind === 'profile') {
    const party = target.party
    const exists = party.side !== 'creator' ? !!identityDirectory.organization(party.id)&&partyFor(party.id).side===party.side : names.has(party.id)
    const relationship = readRelationships()?.get(counterpartPair(actor, party))
    if (!exists || !relationship || !pairPolicy(relationship).connect ||
        !(permissions(localAuthority(), actor, relationship).visible || relationship.revision > 0)) throw denied()
    return { party, evidence: [{ kind: 'profile', reference: party.id, fact: 'Canonical professional profile reference.' }] }
  }
  if (target.kind === 'message' || target.kind === 'conversation') {
    const ids = target.kind === 'message' ? [target.message] : target.messages
    const { pair, messages } = messageEvidence(actor, target.conversation, ids)
    if (messages.length !== ids.length) throw denied()
    return { party: counterpart(actor, pair), evidence: messages.map(message => ({
      kind: 'message', reference: message.id, excerpt: message.text, sourceTime: message.createdAt,
      fact: 'Selected message from the other participant in this conversation.'
    })) }
  }
  if (target.kind === 'review') {
    const review = reportableReview(actor, target.review, now)
    if (!review) throw denied()
    return { party: review.target, evidence: [{ kind: 'review', reference: target.review, excerpt: review.text,
      sourceTime: new Date(review.publishedAt).toISOString(), fact: 'Published collaboration review rated ' + review.rating + ' out of 5.' }] }
  }
  const state = JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY) ?? '{}')
  const index = indexExecution(state.campaigns ?? [], state.applications ?? [], state.professional?.deals ?? [])
  const identity = { role: actor.side==='agent'?'brand' as const:actor.side, id: actor.side === 'creator' ? actor.participant :
    identityDirectory.organization(actor.participant)?.legacyWorkspace ?? '' }
  const context = executionContext(index, target.collaboration, identity)
  const agreement = context && resolveExecutionAgreement(context)
  const org = context && demoBrandId(context.campaign.brand)
  if (!context || !agreement || !org) throw denied()
  const party = counterpart(actor, canonicalPair({side:'creator',id:agreement.creatorId},partyFor(org)))
  return { party, evidence: [{ kind: 'collaboration', reference: target.collaboration,
    fact: 'Verified participant in an agreed collaboration. Current execution state: ' + context.record.workflow!.lifecycle.replaceAll('-', ' ') + '.' }] }
}

export function participantReports(scope: Actor, clock: () => number = () => Date.now()) {
  return {
    list(page: number) { return readModeration().reporterList(session(scope), page) },
    detail(id: string) { return readModeration().reporterCase(session(scope), id) },
    notices() { return readModeration().notices(session(scope)) },
    historical() {
      const actor = session(scope)
      return readRelationships()?.forParticipant(actor.side, actor.participant).filter(row => row.revision > 0).map(row => ({
        target: counterpart(actor, row), conversation: conversationId(row),
      })) ?? []
    },
    selectedMessages(id: string, before?: number) {
      const actor = session(scope)
      try { return messageEvidence(actor, id, undefined, before).messages } catch { return [] }
    },
    submit(input: { operation: string; target: Target; category: Category; explanation: string }) {
      return withAccessLock(async () => {
        const reporter = session(scope), target = normalizeTarget(input.target), at = clock()
        if (!target) throw denied()
        const proof = verifyTarget(reporter, target, at)
        const journal = freshModeration()
        const result = journal.submit({ kind: 'submit', id: 'R-' + crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase(),
          operation: input.operation, reporter, target, category: input.category, explanation: input.explanation, proof, at })
        if (result.recorded) writeModeration(journal)
        return result
      })
    },
    respond(id: string, input: { operation: string; expected: number; kind: 'respond' | 'withdraw'; reason: string }) {
      return withAccessLock(async () => {
        const reporter = session(scope), journal = freshModeration()
        if (journal.change({ reporter }, { ...input, id, actor: reporter.user, at: clock() })) writeModeration(journal)
      })
    }
  }
}

function reviewerSession() {
  const reviewer = currentDemoReviewer()
  if (!reviewer || !canReviewBrandAccessRequest(fixtureDirectory(reviewer), reviewer).allowed) throw denied()
  return { reviewer }
}

type ReviewerFilter = Parameters<ReturnType<typeof readModeration>['queue']>[1]
type Decision = { operation: string; expected: number; kind: Exclude<Action, 'respond' | 'withdraw' | 'inspect'>; reason?: string; notice?: string; restriction?: string }
export const caseReviewer = {
  queue(filter: ReviewerFilter, page: number) { return readModeration().queue(reviewerSession(), filter, page) },
  detail(id: string, page?: number) { return readModeration().detail(reviewerSession(), id, page) },
  inspect(id: string, expected: number, operation: string): Promise<(Evidence & { capturedAt: number })[]> {
    return withAccessLock(async () => {
      const context = reviewerSession(), journal = freshModeration()
      const evidence = journal.inspect(context, { kind: 'inspect', id, expected, operation, actor: context.reviewer, at: Date.now() })
      writeModeration(journal)
      return evidence
    })
  },
  change(id: string, decision: Decision) {
    return withAccessLock(async () => {
      const context = reviewerSession(), journal = freshModeration()
      const at = Date.now()
      if (decision.kind === 'restrict-review') {
        const target = journal.detail(context, id).reference
        if (target.kind !== 'review' || !currentPublishedReview(target.review, at)) throw denied()
      }
      if (journal.change(context, { ...decision, id, actor: context.reviewer, at })) writeModeration(journal)
    })
  }
}

export function reportingScope(side: Side, participant: string) {
  try { return session(currentActor(side, participant)) } catch { return null }
}
