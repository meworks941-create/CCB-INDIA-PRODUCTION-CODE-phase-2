import type { Application, Campaign, CampaignInvitation, CampaignMoney } from '../ccb-data'
import { campaignBudgetMinorUnits, isCampaignMoney, parseMoneyMinorUnits, totalBudgetMoney } from '../campaigns/money.ts'
import { campaignOwnerMatches } from '../campaigns/identity.ts'
import type { CollaborationRecord } from '../professional-data'
import { isDateOnly, validTimezone } from './scheduling.ts'
import type { AgreementSnapshot, C13Actor, CollaborationDeliverable, CollaborationNegotiation, CollaborationOffer, CollaborationWorkflow, NegotiationEvent, NegotiationState, OfferAcceptance, OfferDeliverable, OfferPriceLine, OfferTerms } from './contracts'

export type NegotiationResult<T> = { ok: true; value: T; changed: boolean } | { ok: false; reason: string; details?: string[] }
const fail = <T>(reason: string, details?: string[]): NegotiationResult<T> => ({ ok: false, reason, ...(details?.length ? { details } : {}) })
const pass = <T>(value: T, changed = true): NegotiationResult<T> => ({ ok: true, value, changed })
const currencies = new Set(['INR', 'USD', 'EUR', 'GBP', 'AED'])
const formats = new Set(['reel', 'feed-post', 'story', 'carousel', 'custom'])
const negotiationStates = new Set<NegotiationState>(['awaiting-offer', 'offer-pending', 'counteroffer-pending', 'awaiting-confirmation', 'agreed', 'declined', 'cancelled'])
const instantPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/i

/** Allowlisted campaign context for the negotiation UI. Monetary limits stay in the owner-side domain service. */
export type NegotiationCampaignContext = Pick<Campaign, 'id' | 'title' | 'brand' | 'status' | 'startDate' | 'endDate' | 'deadline' | 'timezone' | 'requiredFormats' | 'deliverableCount' | 'revision' | 'requirementsRevision' | 'deliverableRequirements'> & { offerCurrency: string }

export type CampaignApplicationIndex = {
  byRelationship: ReadonlyMap<string, Application | null>
  byId: ReadonlyMap<string, Application | null>
  occupiedCreatorIdsByCampaign: ReadonlyMap<string, ReadonlySet<string>>
}

export type CampaignRecordIndex = ReadonlyMap<string, readonly CollaborationRecord[]>
export type ApplicationRecordIndex = ReadonlyMap<string, CollaborationRecord | null>

const applicationRelationshipKey = (campaignId: string, creatorId: string) => `${campaignId}\u0000${creatorId}`

export function indexCampaignApplications(applications: readonly Application[]): CampaignApplicationIndex {
  const byRelationship = new Map<string, Application | null>()
  const byId = new Map<string, Application | null>()
  const occupied = new Map<string, Set<string>>()
  for (const application of applications) {
    const key = applicationRelationshipKey(application.campaignId, application.creatorId)
    byRelationship.set(key, byRelationship.has(key) ? null : application)
    byId.set(application.id, byId.has(application.id) ? null : application)
    if (['Accepted', 'Negotiating', 'Agreement sent', 'In progress', 'Submitted', 'Revision requested', 'Approved', 'Published', 'Completed'].includes(application.status)) {
      const creators = occupied.get(application.campaignId) ?? new Set<string>()
      creators.add(application.creatorId)
      occupied.set(application.campaignId, creators)
    }
  }
  return { byRelationship, byId, occupiedCreatorIdsByCampaign: occupied }
}

export function indexCampaignRecords(records: readonly CollaborationRecord[]): CampaignRecordIndex {
  const index = new Map<string, CollaborationRecord[]>()
  for (const record of records) {
    if (!record.campaignId) continue
    const bucket = index.get(record.campaignId)
    if (bucket) bucket.push(record)
    else index.set(record.campaignId, [record])
  }
  return index
}

export function indexRecordsByApplication(records: readonly CollaborationRecord[]): ApplicationRecordIndex {
  const index = new Map<string, CollaborationRecord | null>()
  for (const record of records) if (record.applicationId) index.set(record.applicationId, index.has(record.applicationId) ? null : record)
  return index
}

export function projectNegotiationCampaign(campaign: Campaign): NegotiationCampaignContext {
  return {
    id: campaign.id,
    title: campaign.title,
    brand: campaign.brand,
    status: campaign.status,
    ...(campaign.startDate ? { startDate: campaign.startDate } : {}),
    ...(campaign.endDate ? { endDate: campaign.endDate } : {}),
    deadline: campaign.deadline,
    ...(campaign.timezone ? { timezone: campaign.timezone } : {}),
    ...(campaign.requiredFormats ? { requiredFormats: [...campaign.requiredFormats] } : {}),
    ...(campaign.deliverableCount !== undefined ? { deliverableCount: campaign.deliverableCount } : {}),
    ...(campaign.revision !== undefined ? { revision: campaign.revision } : {}),
    ...(campaign.requirementsRevision !== undefined ? { requirementsRevision: campaign.requirementsRevision } : {}),
    ...(campaign.deliverableRequirements ? { deliverableRequirements: campaign.deliverableRequirements.map((requirement) => ({ ...requirement })) } : {}),
    offerCurrency: campaign.totalBudget?.currency ?? campaign.maximumPerCreator?.currency ?? campaign.perDeliverableRate?.currency ?? 'INR',
  }
}

export function emptyNegotiation(id: string): CollaborationNegotiation {
  return { version: 1, id, revision: 0, state: 'awaiting-offer', offers: [], acceptances: [], events: [] }
}

function validInstant(value: unknown): value is string {
  return typeof value === 'string' && instantPattern.test(value) && Number.isFinite(Date.parse(value)) && isDateOnly(value.slice(0, 10))
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function validActor(value: unknown): value is C13Actor {
  const row = asRecord(value)
  return !!row && ['brand', 'creator'].includes(String(row.role)) && typeof row.id === 'string' && !!row.id.trim()
}

function validParticipantActor(value: unknown): value is Exclude<C13Actor, { role: 'system' }> {
  return validActor(value) && (value.role === 'brand' || value.role === 'creator')
}

function validMoney(value: unknown, currency?: string, positive = false): value is CampaignMoney {
  return isCampaignMoney(value) && currencies.has(value.currency) && (!currency || value.currency === currency) && (!positive || value.minorUnits > 0)
}

function supportedFormat(value: unknown): value is OfferDeliverable['format'] {
  return typeof value === 'string' && formats.has(value)
}

function cloneTerms(terms: OfferTerms): OfferTerms {
  return {
    ...terms,
    amount: { ...terms.amount },
    ...(terms.packageAmount ? { packageAmount: { ...terms.packageAmount } } : {}),
    deliverables: terms.deliverables.map((item) => ({ ...item })),
    ...(terms.itemizedPrices ? { itemizedPrices: terms.itemizedPrices.map((line) => ({ ...line, unitAmount: { ...line.unitAmount } })) } : {}),
  }
}

/** Normalize explicit terms and compute their total using bounded integer minor units. */
export function normalizeOfferTerms(input: unknown): NegotiationResult<OfferTerms> {
  const row = asRecord(input)
  if (!row || typeof row.currency !== 'string' || !currencies.has(row.currency)) return fail('unsupported-currency')
  if (!['itemized', 'package'].includes(String(row.pricingBasis))) return fail('invalid-pricing-basis')
  if (typeof row.timezone !== 'string' || !validTimezone(row.timezone)) return fail('invalid-timezone')
  if (!Number.isInteger(row.revisionAllowance) || Number(row.revisionAllowance) < 0 || Number(row.revisionAllowance) > 20) return fail('invalid-revision-allowance')
  if (!validInstant(row.expiresAt)) return fail('invalid-offer-expiry')
  if (typeof row.contentInstructions !== 'string' || !row.contentInstructions.trim() || row.contentInstructions.trim().length > 2_000) return fail('content-instructions-required')
  if (row.usageTerms !== undefined && (typeof row.usageTerms !== 'string' || row.usageTerms.trim().length > 500)) return fail('invalid-usage-terms')
  if (!Array.isArray(row.deliverables) || row.deliverables.length < 1 || row.deliverables.length > 30) return fail('deliverables-required')
  const deliverables: OfferDeliverable[] = []
  const formatCounts = new Map<string, number>()
  for (const candidate of row.deliverables) {
    const item = asRecord(candidate)
    if (!item || !supportedFormat(item.format) || !Number.isInteger(item.quantity) || Number(item.quantity) < 1 || Number(item.quantity) > 1_000
      || typeof item.requirements !== 'string' || !item.requirements.trim() || item.requirements.trim().length > 1_000
      || typeof item.requiresApproval !== 'boolean' || typeof item.requiresPublication !== 'boolean'
      || (item.dueDate !== undefined && (typeof item.dueDate !== 'string' || !isDateOnly(item.dueDate)))) return fail('invalid-deliverable-terms')
    formatCounts.set(item.format, (formatCounts.get(item.format) ?? 0) + Number(item.quantity))
    if ((formatCounts.get(item.format) ?? 0) > 1_000) return fail('invalid-deliverable-quantity')
    deliverables.push({ format: item.format, quantity: Number(item.quantity), requirements: item.requirements.trim(), ...(typeof item.dueDate === 'string' ? { dueDate: item.dueDate } : {}), requiresApproval: item.requiresApproval, requiresPublication: item.requiresPublication })
  }

  let amountMinorUnits = 0
  let itemizedPrices: OfferPriceLine[] | undefined
  let packageAmount: CampaignMoney | undefined
  if (row.pricingBasis === 'itemized') {
    if (!Array.isArray(row.itemizedPrices) || row.itemizedPrices.length !== deliverables.length || row.packageAmount !== undefined) return fail('itemized-prices-required')
    itemizedPrices = []
    const linesByFormat = new Map<string, OfferPriceLine>()
    let total = BigInt(0)
    for (const candidate of row.itemizedPrices) {
      const line = asRecord(candidate)
      if (!line || !supportedFormat(line.format) || !Number.isInteger(line.quantity) || Number(line.quantity) < 1
        || !validMoney(line.unitAmount, row.currency, true)) return fail('invalid-price-line')
      const scope = deliverables.find((item) => item.format === line.format)
      if (!scope || scope.quantity !== line.quantity || linesByFormat.has(line.format)) return fail('price-scope-mismatch')
      const product = BigInt(line.unitAmount.minorUnits) * BigInt(Number(line.quantity))
      total += product
      if (product > BigInt(Number.MAX_SAFE_INTEGER) || total > BigInt(Number.MAX_SAFE_INTEGER)) return fail('money-overflow')
      const normalized = { format: line.format, quantity: Number(line.quantity), unitAmount: { currency: row.currency, minorUnits: line.unitAmount.minorUnits } }
      itemizedPrices.push(normalized)
      linesByFormat.set(line.format, normalized)
    }
    if (linesByFormat.size !== deliverables.length) return fail('price-scope-mismatch')
    amountMinorUnits = Number(total)
  } else {
    if (row.itemizedPrices !== undefined || !validMoney(row.packageAmount, row.currency, true)) return fail('package-amount-required')
    packageAmount = { currency: row.currency, minorUnits: row.packageAmount.minorUnits }
    amountMinorUnits = packageAmount.minorUnits
  }
  if (amountMinorUnits <= 0) return fail('positive-offer-required')
  if (row.amount !== undefined && (!validMoney(row.amount, row.currency) || row.amount.minorUnits !== amountMinorUnits)) return fail('offer-total-mismatch')
  const value: OfferTerms = {
    currency: row.currency,
    pricingBasis: row.pricingBasis as OfferTerms['pricingBasis'],
    deliverables,
    ...(itemizedPrices ? { itemizedPrices } : {}),
    ...(packageAmount ? { packageAmount } : {}),
    amount: { currency: row.currency, minorUnits: amountMinorUnits },
    timezone: row.timezone as string,
    revisionAllowance: Number(row.revisionAllowance),
    ...(typeof row.usageTerms === 'string' && row.usageTerms.trim() ? { usageTerms: row.usageTerms.trim() } : {}),
    contentInstructions: row.contentInstructions.trim(),
    expiresAt: row.expiresAt,
  }
  return pass(value)
}

export function validateCampaignDeliverables(terms: OfferTerms, campaign: Campaign): NegotiationResult<true> {
  const quantities = new Map<string, number>()
  for (const item of terms.deliverables) quantities.set(item.format, (quantities.get(item.format) ?? 0) + item.quantity)
  if (campaign.deliverableRequirements?.length) {
    for (const requirement of campaign.deliverableRequirements) {
      const offered = quantities.get(requirement.format) ?? 0
      if (offered < requirement.quantityPerCreator) return fail('mandatory-deliverable-reduced', [`${requirement.format}: required ${requirement.quantityPerCreator}, proposed ${offered}`])
      if (requirement.dueDate) {
        const due = terms.deliverables.filter((item) => item.format === requirement.format).map((item) => item.dueDate)
        if (due.some((date) => !date || date > requirement.dueDate!)) return fail('mandatory-deadline-changed', [`${requirement.format} must meet ${requirement.dueDate}`])
      }
    }
  } else if (campaign.requiredFormats?.length) {
    for (const raw of campaign.requiredFormats) {
      const normalized = normalizeFormatLabel(raw)
      if (!normalized || (quantities.get(normalized) ?? 0) === 0) return fail('mandatory-format-missing', [raw])
    }
    if (campaign.deliverableCount !== undefined && [...quantities.values()].reduce((sum, count) => sum + count, 0) < campaign.deliverableCount) return fail('mandatory-deliverable-reduced')
  } else {
    return fail('campaign-requirements-unavailable')
  }
  for (const item of terms.deliverables) {
    if (campaign.startDate && item.dueDate && item.dueDate < campaign.startDate) return fail('delivery-before-campaign')
    if (campaign.endDate && item.dueDate && item.dueDate > campaign.endDate) return fail('delivery-after-campaign')
  }
  return pass(true, false)
}

function normalizeFormatLabel(raw: string): OfferDeliverable['format'] | null {
  const value = raw.trim().toLowerCase().replaceAll('_', '-').replaceAll(' ', '-')
  if (value === 'reel' || value === 'reels' || value === 'instagram-reel') return 'reel'
  if (value === 'feed-post' || value === 'post' || value === 'instagram-feed-post') return 'feed-post'
  if (value === 'story' || value === 'stories' || value === 'story-set') return 'story'
  if (value === 'carousel') return 'carousel'
  if (value === 'custom') return 'custom'
  return null
}

export type InvitationResult = { ok: true; value: Application; changed: boolean } | { ok: false; reason: string }

export function createCampaignInvitation(input: {
  brandId: string; campaign: Campaign; creator: { id: string; name: string }; applications: readonly Application[];
  applicationIndex?: CampaignApplicationIndex; now: string; expiresAt: string; discoverable: boolean; incompatibleRequirements?: boolean; requirementsNeedConfirmation?: boolean
}): InvitationResult {
  const { brandId, campaign, creator } = input
  if (!brandId.trim() || !campaignOwnerMatches(campaign, brandId) || campaign.brand !== brandId) return { ok: false, reason: 'campaign-owner-mismatch' }
  if (!['Open', 'Active'].includes(campaign.status)) return { ok: false, reason: 'campaign-not-invitable' }
  if (!creator.id.trim() || !creator.name.trim()) return { ok: false, reason: 'creator-identity-required' }
  if (!input.discoverable) return { ok: false, reason: 'creator-not-discoverable' }
  if (input.incompatibleRequirements) return { ok: false, reason: 'mandatory-requirement-conflict' }
  if (!validInstant(input.now) || !validInstant(input.expiresAt) || Date.parse(input.expiresAt) <= Date.parse(input.now)) return { ok: false, reason: 'invalid-invitation-expiry' }
  const relationshipKey = applicationRelationshipKey(campaign.id, creator.id)
  const relationshipIsIndexed = input.applicationIndex?.byRelationship.has(relationshipKey) ?? false
  const existing = relationshipIsIndexed ? input.applicationIndex!.byRelationship.get(relationshipKey) ?? undefined : input.applications.find((row) => row.campaignId === campaign.id && row.creatorId === creator.id)
  if (relationshipIsIndexed && !existing) return { ok: false, reason: 'ambiguous-application-relationship' }
  if (existing) return existing.invitation?.state === 'pending' && Date.parse(existing.invitation.expiresAt) > Date.parse(input.now)
    ? { ok: true, value: existing, changed: false }
    : { ok: false, reason: 'relationship-already-exists' }
  const id = `application-${encodeURIComponent(creator.id)}-${encodeURIComponent(campaign.id)}`
  const idIsIndexed = input.applicationIndex?.byId.has(id) ?? false
  const duplicateId = idIsIndexed ? input.applicationIndex!.byId.get(id) ?? undefined : input.applications.find((row) => row.id === id)
  if (idIsIndexed && !duplicateId || duplicateId) return { ok: false, reason: 'ambiguous-application-id' }
  const invitation: CampaignInvitation = { version: 1, state: 'pending', eligibility: input.requirementsNeedConfirmation ? 'confirmation-required' : 'eligible', invitedAt: input.now, expiresAt: input.expiresAt, campaignRevision: campaign.revision ?? 1, requirementsRevision: campaign.requirementsRevision ?? 1 }
  return { ok: true, value: { id, campaignId: campaign.id, campaign: campaign.title, brand: brandId, creatorId: creator.id, creator: creator.name, rate: 0, status: 'Invited', invitation, stageHistory: [{ status: 'Invited', at: input.now, note: 'Brand invitation created. No message was sent outside this demo.' }] }, changed: true }
}

export function resolveInvitationState(invitation: CampaignInvitation | undefined, now: string): 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'expired' | 'unavailable' {
  if (!invitation || !validInstant(now)) return 'unavailable'
  if (invitation.state === 'pending' && (!validInstant(invitation.expiresAt) || Date.parse(now) >= Date.parse(invitation.expiresAt))) return 'expired'
  return invitation.state
}

export function respondToInvitation(input: { application: Application; applications: readonly Application[]; applicationIndex?: CampaignApplicationIndex; campaign: Campaign; actor: C13Actor; decision: 'accept' | 'decline'; now: string; expectedCampaignRevision: number; expectedRequirementsRevision: number }): InvitationResult {
  const { application, campaign, actor } = input
  const invitation = application.invitation
  if (!invitation || actor.role !== 'creator' || actor.id !== application.creatorId || campaign.id !== application.campaignId || campaign.brand !== application.brand || !campaignOwnerMatches(campaign, application.brand)) return { ok: false, reason: 'invitation-participant-required' }
  if (!validInstant(input.now)) return { ok: false, reason: 'invalid-timestamp' }
  if (invitation.campaignRevision !== input.expectedCampaignRevision) return { ok: false, reason: 'stale-campaign-revision' }
  if (invitation.requirementsRevision !== input.expectedRequirementsRevision) return { ok: false, reason: 'stale-requirements-revision' }
  if (!['Open', 'Active'].includes(campaign.status)) return { ok: false, reason: 'campaign-not-active' }
  if (invitation.state === (input.decision === 'accept' ? 'accepted' : 'declined')) return { ok: true, value: application, changed: false }
  if (invitation.state !== 'pending' || application.status !== 'Invited') return { ok: false, reason: 'invitation-not-pending' }
  if (Date.parse(input.now) >= Date.parse(invitation.expiresAt)) return { ok: false, reason: 'invitation-expired' }
  if (input.decision === 'accept' && Number.isInteger(campaign.creators) && campaign.creators >= 0) {
    const occupiedCreatorIds = input.applicationIndex?.occupiedCreatorIdsByCampaign.get(campaign.id) ?? new Set(input.applications.filter((item) => item.campaignId === campaign.id && item.id !== application.id
      && ['Accepted', 'Negotiating', 'Agreement sent', 'In progress', 'Submitted', 'Revision requested', 'Approved', 'Published', 'Completed'].includes(item.status)).map((item) => item.creatorId))
    if (occupiedCreatorIds.size >= campaign.creators) return { ok: false, reason: 'campaign-slots-full' }
  }
  const nextState = input.decision === 'accept' ? 'accepted' : 'declined'
  const nextStatus: Application['status'] = input.decision === 'accept' ? 'Accepted' : 'Withdrawn'
  return { ok: true, changed: true, value: { ...application, status: nextStatus, invitation: { ...invitation, state: nextState, respondedAt: input.now }, stageHistory: [...(application.stageHistory ?? []), { status: nextStatus, at: input.now, note: input.decision === 'accept' ? 'Creator accepted the invitation; commercial terms remain unconfirmed.' : 'Creator declined the invitation.' }].slice(-100) } }
}

export function withdrawCampaignInvitation(input: { application: Application; campaign: Campaign; actor: C13Actor; now: string; expectedCampaignRevision: number; expectedRequirementsRevision: number }): InvitationResult {
  const { application, campaign, actor } = input
  const invitation = application.invitation
  if (!invitation || actor.role !== 'brand' || actor.id !== application.brand || !campaignOwnerMatches(campaign, actor.id) || campaign.id !== application.campaignId) return { ok: false, reason: 'invitation-participant-required' }
  if (!validInstant(input.now)) return { ok: false, reason: 'invalid-timestamp' }
  if (invitation.state === 'withdrawn') return { ok: true, value: application, changed: false }
  if (invitation.state !== 'pending' || application.status !== 'Invited') return { ok: false, reason: 'invitation-not-pending' }
  if (invitation.campaignRevision !== input.expectedCampaignRevision || invitation.requirementsRevision !== input.expectedRequirementsRevision) return { ok: false, reason: 'stale-campaign-revision' }
  if (Date.parse(input.now) >= Date.parse(invitation.expiresAt)) return { ok: false, reason: 'invitation-expired' }
  const nextInvitation: CampaignInvitation = { ...invitation, state: 'withdrawn', respondedAt: input.now }
  const next: Application = { ...application, status: 'Withdrawn' as const, invitation: nextInvitation, stageHistory: [...(application.stageHistory ?? []), { status: 'Withdrawn' as const, at: input.now, note: 'Brand withdrew the pending invitation.' }].slice(-100) }
  return { ok: true, value: next, changed: true }
}

function participant(record: CollaborationRecord, application: Application, campaign: Campaign, actor: C13Actor): boolean {
  const workflow = record.workflow
  return !!workflow && record.source === 'CCB India' && record.id.trim() !== '' && record.applicationId === application.id
    && record.campaignId === campaign.id && application.campaignId === campaign.id
    && workflow.sourceKind === 'internal' && workflow.ownerCreatorId === application.creatorId && workflow.brandId === application.brand
    && campaign.brand === application.brand && campaignOwnerMatches(campaign, application.brand)
    && ((actor.role === 'brand' && actor.id === workflow.brandId) || (actor.role === 'creator' && actor.id === workflow.ownerCreatorId))
}

function negotiationOf(workflow: CollaborationWorkflow, record: CollaborationRecord): CollaborationNegotiation {
  return workflow.negotiation ?? emptyNegotiation(`negotiation-${record.id}`)
}

function applyEvent(record: CollaborationRecord, negotiation: CollaborationNegotiation, event: NegotiationEvent): CollaborationRecord {
  const workflow = record.workflow!
  const nextNegotiation = { ...negotiation, revision: negotiation.revision + 1, events: [...negotiation.events, { ...event, revision: negotiation.revision + 1 }].slice(-2_000) }
  const workflowEvent = { id: `event-${event.operationId}`, operationId: event.operationId, actor: event.actor, at: event.at, action: `b10-${event.action}`, note: event.offerId ? `Offer revision ${nextNegotiation.offers.find((offer) => offer.id === event.offerId)?.version ?? ''}` : undefined }
  return { ...record, workflow: { ...workflow, negotiation: nextNegotiation, revision: workflow.revision + 1, updatedAt: event.at, lastOperationId: event.operationId, history: [...workflow.history, workflowEvent].slice(-5_000) } }
}

function eventFor(negotiation: CollaborationNegotiation, operationId: string): NegotiationEvent | undefined {
  return negotiation.events.find((item) => item.operationId === operationId)
}

function campaignTermsValid(terms: OfferTerms, campaign: Campaign): NegotiationResult<true> {
  const scope = validateCampaignDeliverables(terms, campaign)
  if (!scope.ok) return scope
  if (campaign.maximumPerCreator && terms.amount.currency === campaign.maximumPerCreator.currency && terms.amount.minorUnits > campaign.maximumPerCreator.minorUnits) return fail('per-creator-cap-exceeded')
  if (campaign.maximumPerCreator && terms.amount.currency !== campaign.maximumPerCreator.currency) return fail('campaign-currency-conflict')
  if (campaign.perDeliverableRate) {
    if (terms.currency !== campaign.perDeliverableRate.currency) return fail('campaign-currency-conflict')
    if (!terms.itemizedPrices) return fail('per-deliverable-price-unavailable')
    if (terms.itemizedPrices.some((line) => line.unitAmount.minorUnits > campaign.perDeliverableRate!.minorUnits)) return fail('per-deliverable-cap-exceeded')
  }
  return pass(true, false)
}

/** Counts each confirmed business obligation once; application proposal and agreement snapshots never double-count. */
export type CampaignCommitmentAssessment = { ok: boolean; budgetMinorUnits: number | null; committedMinorUnits: number | null; remainingMinorUnits: number | null; proposedMinorUnits: number; replacingMinorUnits: number; incrementalMinorUnits: number | null; overByMinorUnits: number; reason?: string }

export function campaignCommitmentAssessment(input: { campaign: Campaign; terms: OfferTerms; records: readonly CollaborationRecord[]; recordsByCampaign?: CampaignRecordIndex; currentApplicationId?: string }): CampaignCommitmentAssessment {
  const proposedMinorUnits = input.terms?.amount?.minorUnits ?? 0
  const failure = (reason: string, budgetMinorUnits: number | null = null): CampaignCommitmentAssessment => ({ ok: false, budgetMinorUnits, committedMinorUnits: null, remainingMinorUnits: null, proposedMinorUnits, replacingMinorUnits: 0, incrementalMinorUnits: null, overByMinorUnits: 0, reason })
  if (!input.terms || !validMoney(input.terms.amount, input.terms.currency, true)) return failure('invalid-proposed-amount')
  const budgetMinorUnits = campaignBudgetMinorUnits(input.campaign)
  if (budgetMinorUnits === null) return failure('campaign-budget-unavailable')
  const budget = totalBudgetMoney(input.campaign)
  if (!budget || input.terms.amount.currency !== budget.currency) return failure('campaign-currency-conflict', budgetMinorUnits)
  const byApplication = new Set<string>()
  const byRecord = new Set<string>()
  let total = BigInt(0)
  let replacingMinorUnits = 0
  for (const record of input.recordsByCampaign?.get(input.campaign.id) ?? input.records) {
    if (record.campaignId !== input.campaign.id || record.brand !== input.campaign.brand || byRecord.has(record.id)) continue
    byRecord.add(record.id)
    const relationship = record.applicationId ?? `legacy:${record.id}`
    if (byApplication.has(relationship)) return failure('ambiguous-existing-commitment', budgetMinorUnits)
    byApplication.add(relationship)
    const amount = record.workflow?.negotiation?.agreement?.terms.amount
    let minorUnits: number | null = amount?.minorUnits ?? null
    if (!amount && Number.isFinite(record.agreed) && record.agreed > 0) {
      minorUnits = parseMoneyMinorUnits(String(record.agreed))
      if (minorUnits === null) return failure('invalid-existing-commitment', budgetMinorUnits)
    }
    if (minorUnits === null) continue
    if (!Number.isSafeInteger(minorUnits) || minorUnits < 0) return failure('invalid-existing-commitment', budgetMinorUnits)
    if (amount && amount.currency !== input.terms.currency) return failure('campaign-currency-conflict', budgetMinorUnits)
    if (record.applicationId === input.currentApplicationId) {
      replacingMinorUnits = minorUnits
      continue
    }
    total += BigInt(minorUnits)
    if (total > BigInt(Number.MAX_SAFE_INTEGER)) return failure('commitment-overflow', budgetMinorUnits)
  }
  const committedMinorUnits = Number(total)
  const remainingMinorUnits = Math.max(0, budgetMinorUnits - committedMinorUnits)
  const overByMinorUnits = Math.max(0, input.terms.amount.minorUnits - remainingMinorUnits)
  return { ok: overByMinorUnits === 0, budgetMinorUnits, committedMinorUnits, remainingMinorUnits, proposedMinorUnits: input.terms.amount.minorUnits, replacingMinorUnits, incrementalMinorUnits: input.terms.amount.minorUnits - replacingMinorUnits, overByMinorUnits, ...(overByMinorUnits ? { reason: 'budget-exceeded' } : {}) }
}

export function submitOffer(input: { record: CollaborationRecord; application: Application; campaign: Campaign; actor: C13Actor; expectedRevision: number; operationId: string; offerId: string; terms: unknown; now: string }): NegotiationResult<CollaborationRecord> {
  const workflow = input.record.workflow
  if (!participant(input.record, input.application, input.campaign, input.actor)) return fail('negotiation-participant-required')
  const negotiation = negotiationOf(workflow!, input.record)
  if (eventFor(negotiation, input.operationId)) return pass(input.record, false)
  if (!input.operationId.trim() || !input.offerId.trim()) return fail('operation-id-required')
  if (!validInstant(input.now)) return fail('invalid-timestamp')
  if (input.expectedRevision !== negotiation.revision) return fail('stale-negotiation-revision')
  if (negotiation.state === 'agreed') return fail('agreed-terms-immutable')
  if (['declined', 'cancelled'].includes(negotiation.state)) return fail('terminal-negotiation')
  if (!['Open', 'Active'].includes(input.campaign.status)) return fail('campaign-not-active')
  if (!['Accepted', 'Negotiating'].includes(input.application.status)) return fail('application-not-selected')
  if (input.application.invitation && input.application.invitation.state !== 'accepted') return fail('invitation-not-accepted')
  const existing = negotiation.offers[negotiation.offers.length - 1]
  const existingIsExpired = !!existing && Date.parse(input.now) >= Date.parse(existing.terms.expiresAt)
  const existingWasAnswered = !!existing && negotiation.acceptances.some((item) => item.offerId === existing.id && item.actor.role !== existing.proposer.role)
  if (existing && !existingIsExpired && existing.proposer.role === input.actor.role && !existingWasAnswered) return fail('counterparty-response-required')
  const normalized = normalizeOfferTerms(input.terms)
  if (!normalized.ok) return normalized
  if (Date.parse(normalized.value.expiresAt) <= Date.parse(input.now)) return fail('offer-expired')
  const compatible = campaignTermsValid(normalized.value, input.campaign)
  if (!compatible.ok) return compatible
  if (negotiation.offers.some((item) => item.id === input.offerId)) return fail('duplicate-offer-id')
  const offer: CollaborationOffer = { id: input.offerId, negotiationId: negotiation.id, version: negotiation.offers.length + 1, proposer: { ...input.actor }, proposedAt: input.now, ...(existing ? { supersedesOfferId: existing.id } : {}), terms: cloneTerms(normalized.value) }
  const next: CollaborationNegotiation = { ...negotiation, offers: [...negotiation.offers, offer], acceptances: negotiation.acceptances, state: existing ? 'counteroffer-pending' : 'offer-pending' }
  return pass(applyEvent(input.record, next, { id: `b10:${input.operationId}`, operationId: input.operationId, actor: { ...input.actor }, at: input.now, action: 'offer-proposed', offerId: offer.id, revision: negotiation.revision + 1 }))
}

function agreementDeliverables(record: CollaborationRecord, offer: CollaborationOffer): CollaborationDeliverable[] {
  return offer.terms.deliverables.map((item, index) => ({
    id: `${record.id}:agreement:${offer.version}:${index + 1}`,
    collaborationId: record.id,
    type: item.format,
    title: `${item.quantity} ${item.format}${item.quantity === 1 ? '' : 's'}`,
    description: offer.terms.contentInstructions,
    requirements: item.requirements,
    ...(item.dueDate ? { dueDate: item.dueDate } : {}),
    plannedIntervals: [],
    mandatory: true,
    dependencies: [],
    requiresApproval: item.requiresApproval,
    requiresPublication: item.requiresPublication,
    state: 'pending',
    submissionHistory: [],
    estimatedEffortMinutes: undefined,
  }))
}

export function acceptCurrentOffer(input: { record: CollaborationRecord; application: Application; campaign: Campaign; records: readonly CollaborationRecord[]; recordsByCampaign?: CampaignRecordIndex; actor: C13Actor; expectedRevision: number; operationId: string; now: string; creatorAvailabilityConfirmed: boolean; creatorRequirementsConfirmed: boolean }): NegotiationResult<CollaborationRecord> {
  const workflow = input.record.workflow
  if (!participant(input.record, input.application, input.campaign, input.actor)) return fail('negotiation-participant-required')
  const negotiation = negotiationOf(workflow!, input.record)
  if (eventFor(negotiation, input.operationId)) return pass(input.record, false)
  if (!validInstant(input.now) || !input.operationId.trim()) return fail('invalid-action')
  if (input.expectedRevision !== negotiation.revision) return fail('stale-negotiation-revision')
  if (negotiation.state === 'agreed') return pass(input.record, false)
  if (['declined', 'cancelled'].includes(negotiation.state)) return fail('terminal-negotiation')
  const offer = negotiation.offers[negotiation.offers.length - 1]
  if (!offer || !['offer-pending', 'counteroffer-pending', 'awaiting-confirmation'].includes(negotiation.state)) return fail('no-current-offer')
  if (Date.parse(input.now) >= Date.parse(offer.terms.expiresAt)) return fail('offer-expired')
  if (!['Accepted', 'Negotiating', 'Agreement sent'].includes(input.application.status)) return fail('application-not-selected')
  if (input.actor.role === 'creator' && input.application.invitation?.eligibility === 'confirmation-required' && !input.creatorRequirementsConfirmed) return fail('creator-requirement-confirmation-required')
  if (offer.terms.deliverables.some((item) => item.dueDate) && input.actor.role === 'creator' && !input.creatorAvailabilityConfirmed) return fail('creator-capacity-confirmation-required')
  const already = negotiation.acceptances.find((item) => item.offerId === offer.id && item.actor.role === input.actor.role && item.actor.id === input.actor.id)
  if (already) return pass(input.record, false)
  const acceptance: OfferAcceptance = { id: `acceptance:${offer.id}:${input.actor.role}:${encodeURIComponent(input.actor.id)}`, operationId: input.operationId, offerId: offer.id, actor: { ...input.actor }, acceptedAt: input.now, availabilityConfirmed: input.actor.role === 'creator' && input.creatorAvailabilityConfirmed, requirementsConfirmed: input.actor.role === 'creator' && input.creatorRequirementsConfirmed }
  const acceptances = [...negotiation.acceptances, acceptance]
  const brandAccepted = acceptances.some((item) => item.offerId === offer.id && item.actor.role === 'brand' && item.actor.id === input.campaign.brand)
  const creatorAccepted = acceptances.some((item) => item.offerId === offer.id && item.actor.role === 'creator' && item.actor.id === workflow!.ownerCreatorId)
  let nextRecord = applyEvent(input.record, { ...negotiation, acceptances, state: brandAccepted && creatorAccepted ? 'agreed' : 'awaiting-confirmation' }, { id: `b10:${input.operationId}`, operationId: input.operationId, actor: { ...input.actor }, at: input.now, action: 'offer-accepted', offerId: offer.id, revision: negotiation.revision + 1 })
  if (!(brandAccepted && creatorAccepted)) return pass(nextRecord)
  if (!['Open', 'Active'].includes(input.campaign.status)) return fail('campaign-not-active')
  const compatible = campaignTermsValid(offer.terms, input.campaign)
  if (!compatible.ok) return compatible
  const budget = campaignCommitmentAssessment({ campaign: input.campaign, terms: offer.terms, records: input.records, recordsByCampaign: input.recordsByCampaign, currentApplicationId: input.application.id })
  if (!budget.ok) return fail(budget.reason ?? 'budget-exceeded', [`Remaining ${budget.remainingMinorUnits ?? 'unavailable'} ${offer.terms.currency} minor units; proposed ${budget.proposedMinorUnits}.`])
  const creatorCapacityAccepted = acceptances.some((item) => item.offerId === offer.id && item.actor.role === 'creator' && item.actor.id === workflow!.ownerCreatorId && item.availabilityConfirmed)
  if (offer.terms.deliverables.some((item) => item.dueDate) && !creatorCapacityAccepted) return fail('creator-capacity-confirmation-required')
  const creatorRequirementsAccepted = acceptances.some((item) => item.offerId === offer.id && item.actor.role === 'creator' && item.actor.id === workflow!.ownerCreatorId && item.requirementsConfirmed === true)
  if (input.application.invitation?.eligibility === 'confirmation-required' && !creatorRequirementsAccepted) return fail('creator-requirement-confirmation-required')
  const agreement: AgreementSnapshot = {
    id: `agreement-${input.record.id}-${offer.version}`,
    negotiationId: negotiation.id,
    collaborationId: input.record.id,
    offerId: offer.id,
    offerVersion: offer.version,
    acceptedAt: input.now,
    brandId: input.campaign.brand,
    creatorId: workflow!.ownerCreatorId,
    campaignId: input.campaign.id,
    applicationId: input.application.id,
    campaignRevision: input.campaign.revision ?? 1,
    requirementsRevision: input.campaign.requirementsRevision ?? 1,
    terms: cloneTerms(offer.terms),
    state: 'confirmed-demo',
    legalSignature: false,
    actualPayment: false,
  }
  const updatedNegotiation = { ...nextRecord.workflow!.negotiation!, agreement }
  const deliverables = agreementDeliverables(input.record, offer)
  const summary = offer.terms.deliverables.map((item) => `${item.quantity} ${item.format}`).join(' + ')
  nextRecord = {
    ...nextRecord,
    proposed: input.record.proposed,
    negotiated: offer.terms.amount.minorUnits / 100,
    agreed: offer.terms.amount.minorUnits / 100,
    deliverables: summary,
    paymentTerms: 'Commercial amount agreed in the current demo offer; no payment is processed.',
    workflow: { ...nextRecord.workflow!, negotiation: updatedNegotiation, scopeConfirmed: true, deliverables, revision: nextRecord.workflow!.revision + 1 },
  }
  return pass(nextRecord)
}

export function declineNegotiation(input: { record: CollaborationRecord; application: Application; campaign: Campaign; actor: C13Actor; expectedRevision: number; operationId: string; now: string }): NegotiationResult<CollaborationRecord> {
  const workflow = input.record.workflow
  if (!participant(input.record, input.application, input.campaign, input.actor)) return fail('negotiation-participant-required')
  const negotiation = negotiationOf(workflow!, input.record)
  if (eventFor(negotiation, input.operationId)) return pass(input.record, false)
  if (input.expectedRevision !== negotiation.revision) return fail('stale-negotiation-revision')
  if (!validInstant(input.now) || !input.operationId.trim()) return fail('invalid-action')
  if (['agreed', 'declined', 'cancelled'].includes(negotiation.state)) return fail('terminal-negotiation')
  return pass(applyEvent(input.record, { ...negotiation, state: 'declined' }, { id: `b10:${input.operationId}`, operationId: input.operationId, actor: { ...input.actor }, at: input.now, action: 'negotiation-declined', revision: negotiation.revision + 1 }))
}

export function negotiationStateAt(negotiation: { state: CollaborationNegotiation['state']; offers: readonly {terms:{expiresAt:string}}[] } | undefined, now: string): NegotiationState | 'expired' {
  if (!negotiation) return 'awaiting-offer'
  const current = negotiation.offers[negotiation.offers.length - 1]
  if (current && !['agreed', 'declined', 'cancelled'].includes(negotiation.state) && validInstant(now) && Date.parse(now) >= Date.parse(current.terms.expiresAt)) return 'expired'
  return negotiation.state
}

export type NegotiationSummary = {
  relationshipCount: number
  pendingInvitations: number
  activeNegotiations: number
  offersAwaitingResponse: number
  agreementsAwaitingConfirmation: number
  confirmedCollaborations: number
  upcomingDeadlines: number
  committedByCurrency: CampaignMoney[]
  commitmentsUnavailable: boolean
}

/** Builds a participant-scoped summary from unique application→campaign→C13 joins. */
export function summarizeNegotiations(input: {
  role: 'brand' | 'creator'
  accountId: string
  applications: readonly Application[]
  campaigns: readonly Campaign[]
  records: readonly CollaborationRecord[]
  now: string
}): NegotiationSummary {
  const empty: NegotiationSummary = { relationshipCount: 0, pendingInvitations: 0, activeNegotiations: 0, offersAwaitingResponse: 0, agreementsAwaitingConfirmation: 0, confirmedCollaborations: 0, upcomingDeadlines: 0, committedByCurrency: [], commitmentsUnavailable: false }
  if (!input.accountId.trim() || !validInstant(input.now)) return empty
  const campaignsById = new Map<string, Campaign[]>()
  for (const campaign of input.campaigns) {
    const bucket = campaignsById.get(campaign.id)
    if (bucket) bucket.push(campaign)
    else campaignsById.set(campaign.id, [campaign])
  }
  const recordsByApplication = new Map<string, CollaborationRecord[]>()
  for (const record of input.records) if (record.applicationId) {
    const bucket = recordsByApplication.get(record.applicationId)
    if (bucket) bucket.push(record)
    else recordsByApplication.set(record.applicationId, [record])
  }
  const seenApplications = new Set<string>()
  const commitments = new Map<string, bigint>()
  let commitmentsUnavailable = false
  let pendingInvitations = 0, activeNegotiations = 0, offersAwaitingResponse = 0, agreementsAwaitingConfirmation = 0, confirmedCollaborations = 0, upcomingDeadlines = 0
  const nowMs = Date.parse(input.now), horizon = nowMs + 7 * 24 * 60 * 60 * 1000

  for (const application of input.applications) {
    if (seenApplications.has(application.id) || (input.role === 'brand' ? application.brand !== input.accountId : application.creatorId !== input.accountId)) continue
    const matchingCampaigns = campaignsById.get(application.campaignId) ?? []
    if (matchingCampaigns.length !== 1 || matchingCampaigns[0].brand !== application.brand || (input.role === 'brand' && !campaignOwnerMatches(matchingCampaigns[0], input.accountId))) continue
    seenApplications.add(application.id)
    const applicationRecords = recordsByApplication.get(application.id) ?? []
    const candidate = applicationRecords.length === 1 ? applicationRecords[0] : undefined
    const candidateWorkflow = candidate?.workflow
    const record = candidate && candidate.source === 'CCB India' && candidate.campaignId === application.campaignId && candidate.brand === application.brand
      && candidateWorkflow?.sourceKind === 'internal' && candidateWorkflow.ownerCreatorId === application.creatorId && candidateWorkflow.brandId === application.brand
      && candidateWorkflow.opportunityId === application.campaignId
      && (input.role === 'brand' ? candidateWorkflow.brandId === input.accountId : candidateWorkflow.ownerCreatorId === input.accountId)
      ? candidate : undefined
    if (applicationRecords.length > 1 || candidate && !record
      || !record && ['Accepted', 'Negotiating', 'Agreement sent', 'In progress', 'Submitted', 'Revision requested', 'Approved', 'Published', 'Completed'].includes(application.status)) commitmentsUnavailable = true
    const workflow = record?.workflow
    const negotiation = workflow?.negotiation
    const actorRole = input.role
    let deadline: string | undefined

    if (application.invitation?.state === 'pending' && Date.parse(application.invitation.expiresAt) > nowMs) {
      pendingInvitations++
      deadline = application.invitation.expiresAt
    }
    if (negotiation) {
      const state = negotiationStateAt(negotiation, input.now)
      if (negotiation.agreement) {
        confirmedCollaborations++
        const amount = negotiation.agreement.terms.amount
        if (amount.minorUnits < 0 || !Number.isSafeInteger(amount.minorUnits)) commitmentsUnavailable = true
        else commitments.set(amount.currency, (commitments.get(amount.currency) ?? BigInt(0)) + BigInt(amount.minorUnits))
      } else if (!['declined', 'cancelled', 'expired'].includes(state)) {
        activeNegotiations++
        const offer = negotiation.offers.at(-1)
        if (state === 'awaiting-confirmation') agreementsAwaitingConfirmation++
        if (offer && !negotiation.acceptances.some((acceptance) => acceptance.offerId === offer.id && acceptance.actor.role === (actorRole === 'brand' ? 'creator' : 'brand'))) {
          offersAwaitingResponse++
          deadline = offer.terms.expiresAt
        } else if (offer && state === 'awaiting-confirmation') {
          deadline = offer.terms.expiresAt
        }
      }
    }
    if (deadline) {
      const at = Date.parse(deadline)
      if (at >= nowMs && at <= horizon) upcomingDeadlines++
    }
  }
  const committedByCurrency: CampaignMoney[] = []
  for (const [currency, value] of commitments) {
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) { commitmentsUnavailable = true; continue }
    committedByCurrency.push({ currency, minorUnits: Number(value) })
  }
  committedByCurrency.sort((a, b) => a.currency.localeCompare(b.currency))
  return { relationshipCount: seenApplications.size, pendingInvitations, activeNegotiations, offersAwaitingResponse, agreementsAwaitingConfirmation, confirmedCollaborations, upcomingDeadlines, committedByCurrency, commitmentsUnavailable }
}

export function projectNegotiationRecord(record: CollaborationRecord, role: C13Actor['role'], accountId: string): CollaborationRecord | null {
  const workflow = record.workflow
  if (!workflow?.negotiation || workflow.sourceKind !== 'internal') return null
  const authorized = role === 'creator' ? workflow.ownerCreatorId === accountId : role === 'brand' && workflow.brandId === accountId
  if (!authorized) return null
  const negotiationOnlyWorkflow: CollaborationWorkflow = {
    ...workflow,
    negotiation: {
      ...workflow.negotiation,
      offers: workflow.negotiation.offers.map((offer) => ({ ...offer, proposer: { ...offer.proposer }, terms: cloneTerms(offer.terms) })),
      acceptances: workflow.negotiation.acceptances.map((item) => ({ ...item, actor: { ...item.actor } })),
      events: workflow.negotiation.events.map((event) => ({ ...event, actor: { ...event.actor } })),
      ...(workflow.negotiation.agreement ? { agreement: { ...workflow.negotiation.agreement, terms: cloneTerms(workflow.negotiation.agreement.terms) } } : {}),
    },
    deliverables: [],
    commitments: [],
    history: [],
    scopeConfirmed: false,
  }
  return {
    id: record.id,
    applicationId: record.applicationId,
    campaignId: record.campaignId,
    title: record.title,
    brand: record.brand,
    contact: '',
    contactEmail: '',
    category: record.category,
    deliverables: record.deliverables,
    format: record.format,
    source: 'CCB India',
    status: record.status,
    proposed: 0,
    negotiated: workflow.negotiation.agreement?.terms.amount.minorUnits ? workflow.negotiation.agreement.terms.amount.minorUnits / 100 : 0,
    agreed: workflow.negotiation.agreement?.terms.amount.minorUnits ? workflow.negotiation.agreement.terms.amount.minorUnits / 100 : 0,
    paid: 0,
    expenses: 0,
    hours: 0,
    paymentTerms: workflow.negotiation.agreement ? 'Mutually accepted demo terms; no payment processed.' : '',
    startDate: '', endDate: '', draftDue: '', publishDue: '', reportingDue: '', usageRights: '', exclusivity: '', revisionLimit: 0,
    notes: '', creatorReported: false,
    workflow: negotiationOnlyWorkflow,
  }
}

/** Controlled migration adds only an empty B10 state; it never invents offer history. */
export function restoreNegotiation(value: unknown, fallbackId: string): CollaborationNegotiation | undefined {
  if (value === undefined) return emptyNegotiation(fallbackId)
  const row = asRecord(value)
  if (!row || row.version !== 1 || typeof row.id !== 'string' || !row.id.trim() || !Number.isInteger(row.revision) || Number(row.revision) < 0 || typeof row.state !== 'string' || !negotiationStates.has(row.state as NegotiationState) || !Array.isArray(row.offers) || !Array.isArray(row.acceptances) || !Array.isArray(row.events)) return undefined
  if (row.offers.length > 500 || row.acceptances.length > 2_000 || row.events.length > 2_000) return undefined
  const offers: CollaborationOffer[] = []
  const offerIds = new Set<string>()
  for (const candidate of row.offers) {
    const offer = asRecord(candidate)
    if (!offer || typeof offer.id !== 'string' || !offer.id.trim() || offerIds.has(offer.id) || offer.negotiationId !== row.id || offer.version !== offers.length + 1 || !validParticipantActor(offer.proposer) || !validInstant(offer.proposedAt)) return undefined
    const priorOffer = offers[offers.length - 1]
    if ((offers.length === 0 && offer.supersedesOfferId !== undefined) || (offers.length > 0 && offer.supersedesOfferId !== priorOffer.id)) return undefined
    if (priorOffer && Date.parse(offer.proposedAt) < Date.parse(priorOffer.proposedAt)) return undefined
    const terms = normalizeOfferTerms(offer.terms)
    if (!terms.ok) return undefined
    offers.push({ id: offer.id, negotiationId: String(row.id), version: Number(offer.version), proposer: { ...offer.proposer }, proposedAt: String(offer.proposedAt), ...(typeof offer.supersedesOfferId === 'string' ? { supersedesOfferId: offer.supersedesOfferId } : {}), terms: terms.value })
    offerIds.add(offer.id)
  }
  const acceptances: OfferAcceptance[] = []
  const acceptanceIds = new Set<string>()
  for (const candidate of row.acceptances) {
    const item = asRecord(candidate)
    if (!item || typeof item.id !== 'string' || acceptanceIds.has(item.id) || typeof item.operationId !== 'string' || !offerIds.has(String(item.offerId)) || !validParticipantActor(item.actor) || !validInstant(item.acceptedAt) || typeof item.availabilityConfirmed !== 'boolean' || (item.requirementsConfirmed !== undefined && typeof item.requirementsConfirmed !== 'boolean') || (item.actor.role !== 'creator' && (item.availabilityConfirmed || item.requirementsConfirmed === true))) return undefined
    const acceptedOffer = offers.find((offer) => offer.id === item.offerId)
    if (!acceptedOffer || Date.parse(item.acceptedAt) < Date.parse(acceptedOffer.proposedAt) || Date.parse(item.acceptedAt) >= Date.parse(acceptedOffer.terms.expiresAt)) return undefined
    if (acceptances.some((prior) => prior.offerId === item.offerId && prior.actor.role === (item.actor as C13Actor).role && prior.actor.id === (item.actor as C13Actor).id)) return undefined
    acceptances.push({ id: item.id, operationId: item.operationId, offerId: String(item.offerId), actor: { ...item.actor }, acceptedAt: String(item.acceptedAt), availabilityConfirmed: item.availabilityConfirmed, ...(typeof item.requirementsConfirmed === 'boolean' ? { requirementsConfirmed: item.requirementsConfirmed } : {}) })
    acceptanceIds.add(item.id)
  }
  const events: NegotiationEvent[] = []
  const eventOperations = new Set<string>()
  for (const candidate of row.events) {
    const event = asRecord(candidate)
    if (!event || typeof event.id !== 'string' || typeof event.operationId !== 'string' || eventOperations.has(event.operationId) || !validParticipantActor(event.actor) || !validInstant(event.at) || !['offer-proposed', 'offer-accepted', 'negotiation-declined'].includes(String(event.action)) || !Number.isInteger(event.revision) || Number(event.revision) < 1 || (event.offerId !== undefined && !offerIds.has(String(event.offerId)))) return undefined
    events.push({ id: event.id, operationId: event.operationId, actor: { ...event.actor }, at: String(event.at), action: event.action as NegotiationEvent['action'], ...(typeof event.offerId === 'string' ? { offerId: event.offerId } : {}), revision: Number(event.revision) })
    eventOperations.add(event.operationId)
  }
  const eventByOperation = new Map(events.map((event) => [event.operationId, event]))
  if ((events.at(-1)?.revision ?? 0) !== Number(row.revision) || events.some((event, index) => index > 0 && event.revision <= events[index - 1].revision)) return undefined
  if (events.filter((event) => event.action === 'offer-proposed').length !== offers.length) return undefined
  for (const offer of offers) {
    const matchingEvents = events.filter((item) => item.action === 'offer-proposed' && item.offerId === offer.id)
    const event = matchingEvents.length === 1 ? matchingEvents[0] : undefined
    if (!event || event.at !== offer.proposedAt || event.actor.role !== offer.proposer.role || event.actor.id !== offer.proposer.id) return undefined
  }
  for (const acceptance of acceptances) {
    const event = eventByOperation.get(acceptance.operationId)
    if (!event || event.action !== 'offer-accepted' || event.offerId !== acceptance.offerId || event.actor.role !== acceptance.actor.role || event.actor.id !== acceptance.actor.id || event.at !== acceptance.acceptedAt) return undefined
  }
  if (row.state === 'awaiting-offer' && offers.length !== 0) return undefined
  if (['offer-pending', 'counteroffer-pending', 'awaiting-confirmation', 'agreed'].includes(String(row.state)) && offers.length === 0) return undefined
  if (row.state === 'declined' && events.at(-1)?.action !== 'negotiation-declined') return undefined
  let agreement: AgreementSnapshot | undefined
  if (row.agreement !== undefined) {
    const item = asRecord(row.agreement)
    const offer = offers[offers.length - 1]
    const agreed = item && acceptances.some((entry) => entry.offerId === item.offerId && entry.actor.role === 'brand') && acceptances.some((entry) => entry.offerId === item.offerId && entry.actor.role === 'creator')
    if (!item || !offer || !agreed || item.negotiationId !== row.id || item.offerId !== offer.id || item.offerVersion !== offer.version || item.legalSignature !== false || item.actualPayment !== false || item.state !== 'confirmed-demo' || !validInstant(item.acceptedAt) || typeof item.id !== 'string' || typeof item.collaborationId !== 'string' || typeof item.brandId !== 'string' || typeof item.creatorId !== 'string' || typeof item.campaignId !== 'string' || !Number.isInteger(item.campaignRevision) || !Number.isInteger(item.requirementsRevision)) return undefined
    const terms = normalizeOfferTerms(item.terms)
    if (!terms.ok || JSON.stringify(terms.value) !== JSON.stringify(offer.terms)) return undefined
    const lastAcceptanceAt = acceptances.filter((entry) => entry.offerId === offer.id).sort((a, b) => Date.parse(b.acceptedAt) - Date.parse(a.acceptedAt))[0]?.acceptedAt
    if (item.acceptedAt !== lastAcceptanceAt) return undefined
    agreement = { id: item.id, negotiationId: String(item.negotiationId), collaborationId: item.collaborationId, offerId: offer.id, offerVersion: offer.version, acceptedAt: String(item.acceptedAt), brandId: item.brandId, creatorId: item.creatorId, campaignId: item.campaignId, ...(typeof item.applicationId === 'string' ? { applicationId: item.applicationId } : {}), campaignRevision: Number(item.campaignRevision), requirementsRevision: Number(item.requirementsRevision), terms: terms.value, state: 'confirmed-demo', legalSignature: false, actualPayment: false }
  }
  if ((row.state === 'agreed') !== !!agreement) return undefined
  return { version: 1, id: row.id, revision: Number(row.revision), state: row.state as NegotiationState, offers, acceptances, events, ...(agreement ? { agreement } : {}) }
}
