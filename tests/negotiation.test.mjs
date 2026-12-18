import assert from 'node:assert/strict'
import test from 'node:test'
import { initialCampaigns } from '../lib/ccb-data.ts'
import { emptyWorkflow } from '../lib/collaborations/workflow.ts'
import { detectSchedulingConflicts } from '../lib/collaborations/scheduling.ts'
import {
  acceptCurrentOffer, campaignCommitmentAssessment, createCampaignInvitation, declineNegotiation,
  emptyNegotiation, indexCampaignApplications, indexCampaignRecords, negotiationStateAt, normalizeOfferTerms, projectNegotiationCampaign, projectNegotiationRecord, resolveInvitationState,
  respondToInvitation, restoreNegotiation, submitOffer, summarizeNegotiations, withdrawCampaignInvitation,
} from '../lib/collaborations/negotiation.ts'
import { restoreApplicationRecords } from '../lib/opportunity-persistence.ts'

const now = '2026-12-10T09:00:00.000Z'
const later = '2026-12-11T09:00:00.000Z'
const brand = 'FinEdge India'
const campaign = {
  id: 'b10-campaign', title: 'B10 exact offer fixture', brand, category: 'Finance', city: 'Hyderabad',
  budget: 100_000, totalBudget: { currency: 'INR', minorUnits: 10_000_000 }, creators: 4,
  status: 'Open', deadline: '2026-12-30', startDate: '2026-12-10', endDate: '2026-12-30', timezone: 'Asia/Kolkata',
  revision: 4, requirementsRevision: 3,
  maximumPerCreator: { currency: 'INR', minorUnits: 5_000_000 },
  perDeliverableRate: { currency: 'INR', minorUnits: 2_000_000 },
  deliverableRequirements: [
    { id: 'reels', format: 'reel', quantityPerCreator: 2, dueDate: '2026-12-20', description: 'Two educational Reels' },
    { id: 'stories', format: 'story', quantityPerCreator: 3, dueDate: '2026-12-22', description: 'Three supporting Stories' },
  ],
}
const actorBrand = { role: 'brand', id: brand }
const actorCreator = { role: 'creator', id: 'creator-owner' }
const app = (extra = {}) => ({ id: 'app-b10', campaignId: campaign.id, campaign: campaign.title, brand, creatorId: actorCreator.id, creator: 'Anil Kumar Reddy', rate: 22000, status: 'Accepted', stageHistory: [], ...extra })
function deal(application = app(), source = campaign) {
  return {
    id: 'deal-app-b10', applicationId: application.id, campaignId: source.id, title: source.title, brand: source.brand, contact: '', contactEmail: '', category: source.category,
    deliverables: '', format: 'Reel + Story', source: 'CCB India', status: 'Negotiating', proposed: application.rate, negotiated: 0, agreed: 0, paid: 0, expenses: 0, hours: 0,
    paymentTerms: 'To be agreed', startDate: '', endDate: '', draftDue: '', publishDue: '', reportingDue: '', usageRights: '', exclusivity: '', revisionLimit: 1, notes: '', creatorReported: false,
    workflow: emptyWorkflow({ ownerCreatorId: application.creatorId, sourceKind: 'internal', brandId: application.brand, opportunityId: source.id, provenance: 'accepted-application', at: now }),
  }
}
function terms(options = {}) {
  return {
    currency: 'INR', pricingBasis: 'itemized',
    deliverables: [
      { format: 'reel', quantity: 2, dueDate: '2026-12-20', requirements: 'Two clearly identified concepts', requiresApproval: true, requiresPublication: false },
      { format: 'story', quantity: 3, dueDate: '2026-12-22', requirements: 'Three story frames', requiresApproval: true, requiresPublication: false },
    ],
    itemizedPrices: [
      { format: 'reel', quantity: 2, unitAmount: { currency: 'INR', minorUnits: 1_250_000 } },
      { format: 'story', quantity: 3, unitAmount: { currency: 'INR', minorUnits: 200_000 } },
    ],
    timezone: 'Asia/Kolkata', revisionAllowance: 2, contentInstructions: 'Use the approved educational brief.',
    expiresAt: later, ...options,
  }
}
function propose(record = deal(), actor = actorBrand, offerTerms = terms(), expectedRevision = 0, application = app(), c = campaign, operationId = 'propose-1') {
  return submitOffer({ record, application, campaign: c, actor, expectedRevision, operationId, offerId: `offer-${operationId}`, terms: offerTerms, now })
}
function accept(record, actor, expectedRevision, application = app(), c = campaign, capacity = true, operationId = `accept-${actor.role}`) {
  return acceptCurrentOffer({ record, application, campaign: c, records: [record], actor, expectedRevision, operationId, now, creatorAvailabilityConfirmed: capacity })
}
function acceptedPair(record = deal(), application = app(), c = campaign, creatorCapacity = true) {
  const first = propose(record, actorBrand, terms(), 0, application, c, 'brand-v1')
  assert.equal(first.ok, true)
  const creator = accept(first.value, actorCreator, 1, application, c, creatorCapacity, 'creator-accept-v1')
  assert.equal(creator.ok, true)
  const brand = accept(creator.value, actorBrand, 2, application, c, true, 'brand-accept-v1')
  return { first, creator, brand }
}

test('B10 A01–A03 invitation identity, explicit eligibility, deduplication, response, expiry and withdrawal', () => {
  const invite = createCampaignInvitation({ brandId: brand, campaign, creator: { id: actorCreator.id, name: 'Anil Kumar Reddy' }, applications: [], now, expiresAt: later, discoverable: true })
  assert.equal(invite.ok, true)
  assert.equal(invite.value.rate, 0)
  assert.equal(createCampaignInvitation({ brandId: brand, campaign, creator: { id: actorCreator.id, name: 'Anil Kumar Reddy' }, applications: [invite.value], now, expiresAt: later, discoverable: true }).changed, false)
  assert.equal(createCampaignInvitation({ brandId: 'UrbanLeaf Studio', campaign, creator: { id: 'x', name: 'X' }, applications: [], now, expiresAt: later, discoverable: true }).ok, false)
  assert.equal(createCampaignInvitation({ brandId: brand, campaign, creator: { id: 'x', name: 'X' }, applications: [], now, expiresAt: later, discoverable: false }).reason, 'creator-not-discoverable')
  const accepted = respondToInvitation({ application: invite.value, applications: [invite.value], campaign, actor: actorCreator, decision: 'accept', now: '2026-12-10T10:00:00.000Z', expectedCampaignRevision: 4, expectedRequirementsRevision: 3 })
  assert.equal(accepted.ok, true)
  assert.equal(accepted.value.status, 'Accepted')
  assert.equal(accepted.value.invitation.state, 'accepted')
  const acceptedAgain = respondToInvitation({ application: accepted.value, applications: [accepted.value], campaign, actor: actorCreator, decision: 'accept', now: '2026-12-10T10:00:00.000Z', expectedCampaignRevision: 4, expectedRequirementsRevision: 3 })
  assert.equal(acceptedAgain.ok, true)
  assert.equal(acceptedAgain.changed, false)
  assert.equal(acceptedAgain.value.stageHistory.length, accepted.value.stageHistory.length)
  assert.equal(respondToInvitation({ application: invite.value, applications: [invite.value], campaign, actor: { ...actorCreator, id: 'intruder' }, decision: 'accept', now, expectedCampaignRevision: 4, expectedRequirementsRevision: 3 }).ok, false)
  assert.equal(respondToInvitation({ application: invite.value, applications: [invite.value], campaign, actor: actorCreator, decision: 'accept', now, expectedCampaignRevision: 5, expectedRequirementsRevision: 3 }).reason, 'stale-campaign-revision')
  assert.equal(respondToInvitation({ application: invite.value, applications: [invite.value], campaign, actor: actorCreator, decision: 'accept', now, expectedCampaignRevision: 4, expectedRequirementsRevision: 9 }).reason, 'stale-requirements-revision')
  assert.equal(respondToInvitation({ application: invite.value, applications: [invite.value], campaign: { ...campaign, status: 'Completed' }, actor: actorCreator, decision: 'accept', now, expectedCampaignRevision: 4, expectedRequirementsRevision: 3 }).reason, 'campaign-not-active')
  assert.equal(resolveInvitationState(invite.value.invitation, later), 'expired')
  const oneSlotCampaign = { ...campaign, creators: 1 }
  const competing = app({ id: 'occupied-slot', creatorId: 'creator-other', status: 'Accepted' })
  const oneSlotInvite = createCampaignInvitation({ brandId: brand, campaign: oneSlotCampaign, creator: { id: actorCreator.id, name: 'Anil Kumar Reddy' }, applications: [competing], now, expiresAt: later, discoverable: true })
  assert.equal(respondToInvitation({ application: oneSlotInvite.value, applications: [competing, oneSlotInvite.value], campaign: oneSlotCampaign, actor: actorCreator, decision: 'accept', now, expectedCampaignRevision: 4, expectedRequirementsRevision: 3 }).reason, 'campaign-slots-full')
  assert.equal(respondToInvitation({ application: invite.value, applications: [invite.value], campaign, actor: actorCreator, decision: 'accept', now: later, expectedCampaignRevision: 4, expectedRequirementsRevision: 3 }).reason, 'invitation-expired')
  const withdrawn = withdrawCampaignInvitation({ application: invite.value, applications: [invite.value], campaign, actor: actorBrand, now, expectedCampaignRevision: 4, expectedRequirementsRevision: 3 })
  assert.equal(withdrawn.value.invitation.state, 'withdrawn')
  assert.equal(withdrawCampaignInvitation({ application: invite.value, applications: [invite.value], campaign, actor: { ...actorBrand, id: 'UrbanLeaf Studio' }, now, expectedCampaignRevision: 4, expectedRequirementsRevision: 3 }).ok, false)
  assert.equal(withdrawCampaignInvitation({ application: invite.value, applications: [invite.value], campaign, actor: actorBrand, now: later, expectedCampaignRevision: 4, expectedRequirementsRevision: 3 }).reason, 'invitation-expired')
})

test('B10 A04–A07 exact offer normalization, immutable versions, compatible counters and stale guards', () => {
  const normalized = normalizeOfferTerms(terms())
  assert.equal(normalized.ok, true)
  assert.deepEqual(normalized.value.amount, { currency: 'INR', minorUnits: 3_100_000 })
  assert.equal(normalizeOfferTerms(terms({ pricingBasis: 'package', itemizedPrices: undefined, packageAmount: { currency: 'INR', minorUnits: 3_100_000 } })).value.amount.minorUnits, 3_100_000)
  assert.equal(normalizeOfferTerms(terms({ pricingBasis: 'package', packageAmount: { currency: 'INR', minorUnits: 3_100_000 } })).ok, false)
  assert.equal(normalizeOfferTerms(terms({ itemizedPrices: [{ format: 'reel', quantity: 2, unitAmount: { currency: 'USD', minorUnits: 1 } }, ...terms().itemizedPrices.slice(1)] })).reason, 'invalid-price-line')
  assert.equal(normalizeOfferTerms(terms({ itemizedPrices: [{ format: 'reel', quantity: 2, unitAmount: { currency: 'INR', minorUnits: -1 } }, ...terms().itemizedPrices.slice(1)] })).ok, false)
  assert.equal(normalizeOfferTerms(terms({ itemizedPrices: undefined })).ok, false)
  assert.equal(normalizeOfferTerms(terms({ deliverables: [{ ...terms().deliverables[0], quantity: 0 }] })).ok, false)
  assert.equal(normalizeOfferTerms(terms({ pricingBasis: 'package', itemizedPrices: undefined, packageAmount: { currency: 'INR', minorUnits: 0 } })).ok, false)
  const first = propose()
  assert.equal(first.ok, true)
  const counterTerms = terms({ itemizedPrices: [{ format: 'reel', quantity: 2, unitAmount: { currency: 'INR', minorUnits: 1_500_000 } }, { format: 'story', quantity: 3, unitAmount: { currency: 'INR', minorUnits: 200_000 } }] })
  const second = propose(first.value, actorCreator, counterTerms, 1, app(), campaign, 'creator-v2')
  assert.equal(second.ok, true)
  assert.deepEqual(second.value.workflow.negotiation.offers.map((item) => item.version), [1, 2])
  assert.equal(second.value.workflow.negotiation.offers[1].supersedesOfferId, first.value.workflow.negotiation.offers[0].id)
  assert.equal(first.value.workflow.negotiation.offers.length, 1)
  assert.equal(propose(first.value, actorCreator, counterTerms, 0, app(), campaign, 'stale-counter').reason, 'stale-negotiation-revision')
  assert.equal(propose(first.value, actorBrand, counterTerms, 1, app(), campaign, 'same-side').reason, 'counterparty-response-required')
  assert.equal(propose(first.value, { ...actorBrand, id: 'UrbanLeaf Studio' }, counterTerms, 1, app(), campaign, 'foreign').reason, 'negotiation-participant-required')
  assert.equal(propose(first.value, actorCreator, terms({ itemizedPrices: [{ format: 'reel', quantity: 2, unitAmount: { currency: 'INR', minorUnits: 2_000_001 } }, { format: 'story', quantity: 3, unitAmount: { currency: 'INR', minorUnits: 100_000 } }] }), 1, app(), campaign, 'reduce').reason, 'per-deliverable-cap-exceeded')
})

test('B10 A08–A09 mutual acceptance, exact budget accounting, one-minor-unit rejection and commitment de-duplication', () => {
  const { brand: result } = acceptedPair()
  assert.equal(result.ok, true)
  assert.equal(result.value.workflow.negotiation.state, 'agreed')
  assert.equal(result.value.workflow.negotiation.agreement.terms.amount.minorUnits, 3_100_000)
  assert.equal(result.value.agreed, 31_000)
  assert.equal(result.value.paid, 0)
  assert.equal(result.value.workflow.negotiation.agreement.legalSignature, false)
  assert.equal(result.value.workflow.negotiation.agreement.actualPayment, false)

  const incumbent = { ...deal(app({ id: 'existing-app' })), id: 'deal-existing', agreed: 70_000, paid: 10_000 }
  const budget = { ...campaign, totalBudget: { currency: 'INR', minorUnits: 10_000_000 }, maximumPerCreator: { currency: 'INR', minorUnits: 5_000_000 } }
  const thirtyFive = normalizeOfferTerms(terms({ pricingBasis: 'package', itemizedPrices: undefined, packageAmount: { currency: 'INR', minorUnits: 3_500_000 }, deliverables: terms().deliverables }))
  const remaining = campaignCommitmentAssessment({ campaign: budget, terms: thirtyFive.value, records: [incumbent, incumbent] })
  assert.equal(remaining.committedMinorUnits, 7_000_000)
  assert.equal(remaining.remainingMinorUnits, 3_000_000)
  assert.equal(remaining.overByMinorUnits, 500_000)
  assert.equal(remaining.ok, false)
  const exact = normalizeOfferTerms(terms({ pricingBasis: 'package', itemizedPrices: undefined, packageAmount: { currency: 'INR', minorUnits: 3_000_000 } }))
  assert.equal(campaignCommitmentAssessment({ campaign: budget, terms: exact.value, records: [incumbent] }).ok, true)
  const oneMinor = normalizeOfferTerms(terms({ pricingBasis: 'package', itemizedPrices: undefined, packageAmount: { currency: 'INR', minorUnits: 3_000_001 } }))
  assert.equal(campaignCommitmentAssessment({ campaign: budget, terms: oneMinor.value, records: [incumbent] }).ok, false)
  const replacing = { ...deal(app({ id: 'replace-app' })), id: 'deal-replacing', agreed: 20_000, workflow: { negotiation: { agreement: { terms: { amount: { currency: 'INR', minorUnits: 2_000_000 } } } } } }
  const replacementTerms = normalizeOfferTerms(terms({ pricingBasis: 'package', itemizedPrices: undefined, packageAmount: { currency: 'INR', minorUnits: 2_500_000 } }))
  const replacement = campaignCommitmentAssessment({ campaign: budget, terms: replacementTerms.value, records: [incumbent, replacing], currentApplicationId: 'replace-app' })
  assert.equal(replacement.committedMinorUnits, 7_000_000)
  assert.equal(replacement.replacingMinorUnits, 2_000_000)
  assert.equal(replacement.incrementalMinorUnits, 500_000)
  assert.equal(replacement.ok, true)
  const replacementApplication = app({ id: 'replace-app' })
  const legacyRecord = { ...deal(replacementApplication), id: 'deal-replacing', agreed: 20_000 }
  const replacementItemizedTerms = normalizeOfferTerms(terms({ itemizedPrices: [{ format: 'reel', quantity: 2, unitAmount: { currency: 'INR', minorUnits: 950_000 } }, { format: 'story', quantity: 3, unitAmount: { currency: 'INR', minorUnits: 200_000 } }] }))
  assert.equal(replacementItemizedTerms.value.amount.minorUnits, 2_500_000)
  const replacementOffer = submitOffer({ record: legacyRecord, application: replacementApplication, campaign: budget, actor: actorBrand, expectedRevision: 0, operationId: 'legacy-replacement-offer', offerId: 'legacy-replacement-v1', terms: replacementItemizedTerms.value, now })
  assert.equal(replacementOffer.ok, true)
  const replacementCreatorAcceptance = acceptCurrentOffer({ record: replacementOffer.value, application: replacementApplication, campaign: budget, records: [incumbent, replacementOffer.value], actor: actorCreator, expectedRevision: 1, operationId: 'legacy-replacement-creator', now, creatorAvailabilityConfirmed: true, creatorRequirementsConfirmed: false })
  assert.equal(replacementCreatorAcceptance.ok, true)
  const replacementBrandAcceptance = acceptCurrentOffer({ record: replacementCreatorAcceptance.value, application: replacementApplication, campaign: budget, records: [incumbent, replacementCreatorAcceptance.value], actor: actorBrand, expectedRevision: 2, operationId: 'legacy-replacement-brand', now, creatorAvailabilityConfirmed: false, creatorRequirementsConfirmed: false })
  assert.equal(replacementBrandAcceptance.ok, true)
  assert.equal(replacementBrandAcceptance.value.workflow.negotiation.agreement.terms.amount.minorUnits, 2_500_000)
  assert.equal(replacementBrandAcceptance.value.agreed, 25_000)
  const offered = propose().value
  const creatorAccepted = acceptCurrentOffer({ record: offered, application: app(), campaign: budget, records: [incumbent], actor: actorCreator, expectedRevision: 1, operationId: 'creator-before-budget-block', now, creatorAvailabilityConfirmed: true })
  const conflict = acceptCurrentOffer({ record: creatorAccepted.value, application: app(), campaign: budget, records: [incumbent], actor: actorBrand, expectedRevision: 2, operationId: 'budget-block', now, creatorAvailabilityConfirmed: true })
  assert.equal(conflict.ok, false)
  assert.equal(conflict.reason, 'budget-exceeded')
  assert.equal(conflict.value, undefined)
  assert.equal(campaignCommitmentAssessment({ campaign: { ...budget, totalBudget: { currency: 'EUR', minorUnits: 10_000_000 } }, terms: normalizeOfferTerms(terms()).value, records: [] }).reason, 'campaign-currency-conflict')
  const packageTerms = normalizeOfferTerms(terms({ pricingBasis: 'package', itemizedPrices: undefined, packageAmount: { currency: 'INR', minorUnits: 3_100_000 } })).value
  assert.equal(submitOffer({ record: deal(), application: app(), campaign: budget, actor: actorBrand, expectedRevision: 0, operationId: 'package-with-unit-cap', offerId: 'package-cap', terms: { ...packageTerms, pricingBasis: 'package' }, now }).reason, 'per-deliverable-price-unavailable')
})

test('B10 A10–A13 deadline, declared availability, current offer expiry and exact shared-version acceptance', () => {
  const first = propose()
  assert.equal(first.ok, true)
  assert.equal(negotiationStateAt(first.value.workflow.negotiation, later), 'expired')
  const restoredNegotiation = restoreNegotiation(JSON.parse(JSON.stringify(first.value.workflow.negotiation)), first.value.id)
  const restoredRecord = { ...first.value, workflow: { ...first.value.workflow, negotiation: restoredNegotiation } }
  assert.equal(acceptCurrentOffer({ record: restoredRecord, application: app(), campaign, records: [restoredRecord], actor: actorCreator, expectedRevision: restoredNegotiation.revision, operationId: 'restored-expired-offer', now: later, creatorAvailabilityConfirmed: true, creatorRequirementsConfirmed: true }).reason, 'offer-expired')
  assert.equal(accept(first.value, actorCreator, 1, app(), campaign, false, 'no-capacity-confirmation').reason, 'creator-capacity-confirmation-required')
  const staleAccept = acceptCurrentOffer({ record: first.value, application: app(), campaign, records: [first.value], actor: actorCreator, expectedRevision: 0, operationId: 'stale-accept', now, creatorAvailabilityConfirmed: true })
  assert.equal(staleAccept.reason, 'stale-negotiation-revision')
  assert.equal(acceptCurrentOffer({ record: first.value, application: app(), campaign, records: [first.value], actor: actorCreator, expectedRevision: 1, operationId: 'at-expiry', now: later, creatorAvailabilityConfirmed: true }).reason, 'offer-expired')
  const creator = accept(first.value, actorCreator, 1, app(), campaign, true, 'creator-v1')
  assert.equal(creator.ok, true)
  assert.equal(creator.value.workflow.negotiation.agreement, undefined)
  const repeatedCreatorAcceptance = accept(creator.value, actorCreator, 2, app(), campaign, true, 'creator-v1')
  assert.equal(repeatedCreatorAcceptance.ok, true)
  assert.equal(repeatedCreatorAcceptance.changed, false)
  assert.equal(repeatedCreatorAcceptance.value.workflow.negotiation.acceptances.length, 1)
  const counter = propose(creator.value, actorBrand, terms({ itemizedPrices: terms().itemizedPrices.map(line => ({ ...line, unitAmount: { currency: 'INR', minorUnits: line.unitAmount.minorUnits + 1 } })) }), 2, app(), campaign, 'brand-v2')
  assert.equal(counter.ok, true)
  assert.equal(counter.value.workflow.negotiation.acceptances.length, 1)
  assert.equal(counter.value.workflow.negotiation.state, 'counteroffer-pending')
  assert.equal(counter.value.workflow.negotiation.acceptances[0].offerId, 'offer-propose-1')
  assert.equal(accept(counter.value, actorBrand, 2, app(), campaign, true, 'accept-different-offer').reason, 'stale-negotiation-revision')
  assert.equal(accept(counter.value, actorBrand, 3, app(), campaign, true, 'brand-v2-accept').value.workflow.negotiation.agreement, undefined)
  const declined = declineNegotiation({ record: first.value, application: app(), campaign, actor: actorCreator, expectedRevision: 1, operationId: 'decline', now })
  assert.equal(declined.value.workflow.negotiation.state, 'declined')
  assert.equal(submitOffer({ record: declined.value, application: app(), campaign, actor: actorBrand, expectedRevision: 2, operationId: 'reopen', offerId: 'reopen', terms: terms(), now }).reason, 'terminal-negotiation')
})

test('B10 A14–A16 durable snapshots, restore validation, participant projections, business retention and summaries', () => {
  const mutableCampaign = structuredClone(campaign)
  const selectedApplication = app()
  const { brand: agreement } = acceptedPair(deal(selectedApplication, mutableCampaign), selectedApplication, mutableCampaign)
  assert.equal(agreement.ok, true)
  const snapshot = agreement.value.workflow.negotiation.agreement
  const acceptedTerms = structuredClone(snapshot.terms)
  assert.equal(snapshot.offerId, agreement.value.workflow.negotiation.offers[0].id)
  assert.equal(snapshot.offerVersion, 1)
  mutableCampaign.title = 'Mutable campaign draft changed'
  mutableCampaign.deliverableRequirements[0].quantityPerCreator = 9
  assert.deepEqual(snapshot.terms, acceptedTerms)
  assert.equal(snapshot.terms.deliverables[0].quantity, 2)
  const invalidAgreementChange = submitOffer({ record: agreement.value, application: selectedApplication, campaign: mutableCampaign, actor: actorBrand, expectedRevision: 3, operationId: 'post-agreement-change', offerId: 'post-agreement-offer', terms: terms(), now })
  assert.equal(invalidAgreementChange.reason, 'agreed-terms-immutable')
  assert.equal(invalidAgreementChange.value, undefined)
  assert.equal(accept(agreement.value, actorBrand, 3).changed, false)
  const serialized = JSON.parse(JSON.stringify(agreement.value.workflow.negotiation))
  assert.equal(restoreNegotiation(serialized, 'fallback').agreement.terms.amount.minorUnits, 3_100_000)
  assert.equal(restoreNegotiation({ ...serialized, agreement: { ...serialized.agreement, actualPayment: true } }, 'fallback'), undefined)
  const otherBrand = projectNegotiationRecord(agreement.value, 'brand', 'UrbanLeaf Studio')
  assert.equal(otherBrand, null)
  const creatorView = projectNegotiationRecord(agreement.value, 'creator', actorCreator.id)
  assert.equal(creatorView.notes, '')
  assert.equal(creatorView.contactEmail, '')
  assert.equal(creatorView.workflow.commitments.length, 0)
  assert.equal(creatorView.workflow.history.length, 0)
  assert.equal(projectNegotiationRecord(agreement.value, 'creator', 'foreign-creator'), null)
  assert.equal(mutableCampaign.totalBudget.minorUnits, campaign.totalBudget.minorUnits)
  assert.equal(snapshot.actualPayment, false)
  assert.equal(snapshot.legalSignature, false)
  const legacy = restoreNegotiation(undefined, 'negotiation-deal')
  assert.equal(legacy.state, 'awaiting-offer')
  assert.equal(legacy.offers.length, 0)
  const restoredApps = restoreApplicationRecords([{
    id: 'invitation-restored', campaignId: campaign.id, campaign: campaign.title, brand, creatorId: actorCreator.id, creator: 'Anil Kumar Reddy', rate: 0, status: 'Invited',
    invitation: { version: 1, state: 'pending', eligibility: 'eligible', invitedAt: now, expiresAt: later, campaignRevision: 4, requirementsRevision: 3 },
  }])
  assert.equal(restoredApps[0].invitation.state, 'pending')
  assert.equal(restoreApplicationRecords([{ ...restoredApps[0], invitation: { ...restoredApps[0].invitation, state: 'accepted' } }])[0].invitation, undefined)
  assert.equal(resolveInvitationState(restoredApps[0].invitation, later), 'expired')
})

test('B10 source and demo mappings stay explicit for B09, B01, C13 and campaign compatibility', () => {
  const b09 = initialCampaigns.find((item) => item.brand === brand)
  assert.ok(b09)
  const record = deal(app({ campaignId: b09.id, campaign: b09.title, brand: b09.brand }), b09)
  const foreignApp = app({ brand: 'UrbanLeaf Studio' })
  assert.equal(submitOffer({ record, application: foreignApp, campaign: b09, actor: actorBrand, expectedRevision: 0, operationId: 'foreign-app', offerId: 'foreign', terms: terms(), now }).ok, false)
  assert.equal(emptyNegotiation('canonical-c13-record').offers.length, 0)
  assert.equal(projectNegotiationRecord({ ...record, workflow: { ...record.workflow, sourceKind: 'external' } }, 'brand', brand), null)
  assert.equal(resolveInvitationState(undefined, now), 'unavailable')
})

test('B10 A10 reuses C13 half-open scheduling conflicts only for explicit creator work intervals', () => {
  const interval = (id, startAt, endAt, certainty = 'confirmed') => ({ id, collaborationId: `collaboration-${id}`, ownerCreatorId: actorCreator.id, startAt, endAt, certainty, state: 'scheduled' })
  const first = interval('first', '2026-12-10T10:00:00+05:30', '2026-12-10T12:00:00+05:30')
  const overlap = interval('overlap', '2026-12-10T11:30:00+05:30', '2026-12-10T13:00:00+05:30')
  const adjacent = interval('adjacent', '2026-12-10T12:00:00+05:30', '2026-12-10T14:00:00+05:30')
  assert.equal(detectSchedulingConflicts({ commitments: [first, adjacent] }).length, 0)
  assert.equal(detectSchedulingConflicts({ commitments: [first, overlap] }).some((item) => item.kind === 'commitment-overlap' && item.severity === 'blocking'), true)
  assert.equal(detectSchedulingConflicts({ commitments: [first, { ...overlap, certainty: 'tentative' }] }).some((item) => item.severity === 'warning'), true)
  // Campaign date ranges alone are not supplied as exclusive resource reservations.
  const proposed = propose()
  assert.equal(proposed.ok, true)
  assert.equal(accept(proposed.value, actorCreator, 1, app(), campaign, false, 'unknown-capacity').reason, 'creator-capacity-confirmation-required')
})

test('B10 requires explicit Creator acknowledgement for unresolved invitation requirements before agreement', () => {
  const invite = createCampaignInvitation({ brandId: brand, campaign, creator: { id: actorCreator.id, name: 'Anil Kumar Reddy' }, applications: [], now, expiresAt: later, discoverable: true, requirementsNeedConfirmation: true })
  assert.equal(invite.ok, true)
  const accepted = respondToInvitation({ application: invite.value, applications: [invite.value], campaign, actor: actorCreator, decision: 'accept', now, expectedCampaignRevision: 4, expectedRequirementsRevision: 3 })
  assert.equal(accepted.ok, true)
  const invitedRecord = deal(accepted.value)
  const proposedTerms = propose(invitedRecord, actorBrand, terms(), 0, accepted.value, campaign, 'unknown-fit-offer')
  assert.equal(proposedTerms.ok, true)
  assert.equal(acceptCurrentOffer({ record: proposedTerms.value, application: accepted.value, campaign, records: [proposedTerms.value], actor: actorCreator, expectedRevision: 1, operationId: 'unknown-fit-no-ack', now, creatorAvailabilityConfirmed: true, creatorRequirementsConfirmed: false }).reason, 'creator-requirement-confirmation-required')
  const creator = acceptCurrentOffer({ record: proposedTerms.value, application: accepted.value, campaign, records: [proposedTerms.value], actor: actorCreator, expectedRevision: 1, operationId: 'unknown-fit-ack', now, creatorAvailabilityConfirmed: true, creatorRequirementsConfirmed: true })
  assert.equal(creator.ok, true)
  assert.equal(creator.value.workflow.negotiation.acceptances[0].requirementsConfirmed, true)
  const mutual = acceptCurrentOffer({ record: creator.value, application: accepted.value, campaign, records: [creator.value], actor: actorBrand, expectedRevision: 2, operationId: 'unknown-fit-brand', now, creatorAvailabilityConfirmed: false, creatorRequirementsConfirmed: false })
  assert.equal(mutual.ok, true)
  assert.equal(mutual.value.workflow.negotiation.agreement.state, 'confirmed-demo')
})

test('B10 A16/B01 summaries deduplicate canonical relationships, count only agreed commitments and scope owners', () => {
  const agreed = acceptedPair().brand.value
  const duplicateApplication = app({ stageHistory: [] })
  const summary = summarizeNegotiations({ role: 'brand', accountId: brand, applications: [duplicateApplication, duplicateApplication], campaigns: [campaign], records: [agreed], now })
  assert.equal(summary.relationshipCount, 1)
  assert.equal(summary.confirmedCollaborations, 1)
  assert.deepEqual(summary.committedByCurrency, [{ currency: 'INR', minorUnits: 3_100_000 }])
  assert.equal(summary.offersAwaitingResponse, 0)
  assert.equal(summary.agreementsAwaitingConfirmation, 0)
  assert.equal(summary.upcomingDeadlines, 0)

  const invitation = createCampaignInvitation({ brandId: brand, campaign, creator: { id: 'creator-other', name: 'Other Creator' }, applications: [], now, expiresAt: later, discoverable: true })
  assert.equal(invitation.ok, true)
  const withInvitation = summarizeNegotiations({ role: 'brand', accountId: brand, applications: [duplicateApplication, invitation.value], campaigns: [campaign], records: [agreed], now })
  assert.equal(withInvitation.relationshipCount, 2)
  assert.equal(withInvitation.pendingInvitations, 1)
  assert.equal(withInvitation.confirmedCollaborations, 1)
  assert.deepEqual(withInvitation.committedByCurrency, [{ currency: 'INR', minorUnits: 3_100_000 }])
  assert.equal(summarizeNegotiations({ role: 'brand', accountId: 'UrbanLeaf Studio', applications: [duplicateApplication, invitation.value], campaigns: [campaign], records: [agreed], now }).relationshipCount, 0)
  const ambiguous = summarizeNegotiations({ role: 'brand', accountId: brand, applications: [duplicateApplication], campaigns: [campaign], records: [agreed, { ...agreed, id: 'duplicate-record' }], now })
  assert.equal(ambiguous.confirmedCollaborations, 0)
  assert.equal(ambiguous.commitmentsUnavailable, true)
})

test('B10 campaign context is allowlisted and excludes confidential budget amounts', () => {
  const context = projectNegotiationCampaign(campaign)
  assert.equal(context.id, campaign.id)
  assert.equal(context.offerCurrency, 'INR')
  assert.equal(context.deliverableRequirements[0].description, campaign.deliverableRequirements[0].description)
  for (const key of ['budget', 'totalBudget', 'maximumPerCreator', 'perDeliverableRate']) assert.equal(Object.hasOwn(context, key), false)
  assert.equal(JSON.stringify(context).includes('10000000'), false)
  context.deliverableRequirements[0].description = 'Changed projection only'
  assert.equal(campaign.deliverableRequirements[0].description, 'Two educational Reels')
})

test('B10 prepared indexes preserve relationship ambiguity and scoped budget totals', () => {
  const invited = createCampaignInvitation({ brandId: brand, campaign, creator: { id: actorCreator.id, name: 'Anil Kumar Reddy' }, applications: [], now, expiresAt: later, discoverable: true })
  const duplicateRelationship = indexCampaignApplications([invited.value, { ...invited.value, id: 'duplicate-relationship' }])
  assert.equal(createCampaignInvitation({ brandId: brand, campaign, creator: { id: actorCreator.id, name: 'Anil Kumar Reddy' }, applications: [invited.value, { ...invited.value, id: 'duplicate-relationship' }], applicationIndex: duplicateRelationship, now, expiresAt: later, discoverable: true }).reason, 'ambiguous-application-relationship')
  const agreed = acceptedPair().brand.value
  const recordsByCampaign = indexCampaignRecords([agreed])
  assert.deepEqual(campaignCommitmentAssessment({ campaign, terms: agreed.workflow.negotiation.agreement.terms, records: [agreed], recordsByCampaign, currentApplicationId: agreed.applicationId }), campaignCommitmentAssessment({ campaign, terms: agreed.workflow.negotiation.agreement.terms, records: [agreed], currentApplicationId: agreed.applicationId }))
})

test('C13 scheduling handles 10,000 independent creator intervals without cross-creator comparisons', () => {
  const commitments = Array.from({ length: 10_000 }, (_, index) => ({
    id: `interval-${index}`, collaborationId: `collaboration-${index}`, ownerCreatorId: `creator-${index}`,
    startAt: '2027-01-02T10:00:00.000Z', endAt: '2027-01-02T11:00:00.000Z', certainty: 'confirmed', state: 'scheduled',
  }))
  assert.deepEqual(detectSchedulingConflicts({ commitments }), [])
})
