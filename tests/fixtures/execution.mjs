import {demoBrandId} from '../../lib/campaigns/identity.ts'
import assert from 'node:assert/strict'
import { initialCampaigns } from '../../lib/ccb-data.ts'
import { acceptCurrentOffer, submitOffer } from '../../lib/collaborations/negotiation.ts'
import { syncAcceptedApplication } from '../../lib/collaborations/workflow.ts'
import { applyExecution } from '../../lib/collaborations/execution.ts'

export const brand = { role: 'brand', id: 'FinEdge India' }
export const creator = { role: 'creator', id: 'creator-owner' }
export const agreementAt = '2026-11-10T09:00:00.000Z'
export const now = '2026-12-10T10:00:00.000Z'
export const url = (suffix) => 'https://example.com/controlled-b11/' + suffix

export function executionFixture({ id = 'b11-controlled', single = false, publication = false, quantity = 1, campaignId = id, participant = creator, commercialActor = brand, reelDue = '2026-11-29', endDate = '2026-12-08' } = {}) {
  const campaign = { ...initialCampaigns.find(row => row.brand === brand.id), id: campaignId, title: 'Controlled B11 ' + campaignId, brand: commercialActor.id, ownerBrandId: demoBrandId(commercialActor.id),
    budget: 100_000, totalBudget: { currency: 'INR', minorUnits: 10_000_000 }, maximumPerCreator: undefined, perDeliverableRate: undefined,
    status: 'Open', revision: 2, requirementsRevision: 1, timezone: 'Asia/Kolkata', deadline: '2026-11-12', startDate: '2026-11-13', endDate,
    requiredFormats: single ? ['Reel'] : ['Reel', 'Story'], deliverableCount: single ? quantity : 5,
    deliverableRequirements: [{ id: 'reel', format: 'reel', quantityPerCreator: single ? quantity : 2, dueDate: reelDue },
      ...(single ? [] : [{ id: 'story', format: 'story', quantityPerCreator: 3, dueDate: '2026-12-01' }])] }
  const application = { id: id + '-application', brand: commercialActor.id, ownerBrandId: demoBrandId(commercialActor.id), campaignId, campaign: campaign.title, creator: 'Controlled Creator',
    creatorId: participant.id, rate: 0, status: 'Accepted', stageHistory: [] }
  const [record] = syncAcceptedApplication([], application, campaign, participant.id, agreementAt)
  const terms = { currency: 'INR', pricingBasis: 'package', packageAmount: { currency: 'INR', minorUnits: 2_000_000 },
    deliverables: campaign.deliverableRequirements.map(line => ({ format: line.format, quantity: line.quantityPerCreator, dueDate: line.dueDate,
      requirements: 'Follow the controlled brief', requiresApproval: true, requiresPublication: publication })),
    timezone: campaign.timezone, revisionAllowance: 2, contentInstructions: 'Use the controlled brief.', expiresAt: '2026-11-12T09:00:00.000Z' }
  const proposed = submitOffer({ record, application, campaign, actor: commercialActor, operationId: id + '-offer', offerId: id + '-v1', expectedRevision: 0, terms, now: agreementAt })
  assert.ok(proposed.ok, proposed.reason)
  const accepted = (row, actor, revision) => acceptCurrentOffer({ record: row, application, campaign, records: [], actor,
    expectedRevision: revision, operationId: id + '-accept-' + actor.role, now: agreementAt, creatorAvailabilityConfirmed: true, creatorRequirementsConfirmed: true })
  const first = accepted(proposed.value, participant, 1)
  assert.ok(first.ok, first.reason)
  const agreed = accepted(first.value, commercialActor, 2)
  assert.ok(agreed.ok, agreed.reason)
  return { campaign, application, record: agreed.value, pending: proposed.value, actor: participant }
}

export function step(context, action, operationId, actor = creator, at = now) {
  const outcome = applyExecution({ ...context, actor }, action, { operationId, revision: context.record.workflow.revision, now: at })
  assert.ok(outcome.ok, outcome.reason)
  return { ...context, ...outcome.value, actor }
}

export function submitUnit(context, index, version = 1, at = now) {
  const unit = context.record.workflow.deliverables[index]
  return step(context, { kind: 'submit', unitId: unit.id, reference: url(`${index}-${version}`), description: `Caption ${version}`, format: unit.type }, `submit-${index}-${version}`, creator, at)
}

export function reviewUnit(context, index, decision = 'approved', operationId = 'approve-' + index, at = now) {
  const unit = context.record.workflow.deliverables[index]
  const submission = unit.submissionHistory.findLast(row => row.source === 'creator-submission')
  return step(context, { kind: 'review', unitId: unit.id, submissionId: submission.id, decision, feedback: 'Controlled review feedback' }, operationId, {role:'brand',id:context.campaign.brand}, at)
}
