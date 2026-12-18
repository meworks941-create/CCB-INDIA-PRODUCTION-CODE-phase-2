import type { CampaignMoney } from '../ccb-data'

export type CollaborationLifecycle = 'awaiting-agreement' | 'confirmed' | 'in-progress' | 'completed' | 'cancelled'
export type DeliverableType = 'reel' | 'feed-post' | 'story' | 'carousel' | 'custom'
export type DeliverableState = 'pending' | 'in-progress' | 'submitted' | 'changes-requested' | 'resubmitted' | 'approved' | 'completed' | 'published' | 'cancelled'
export type DependencyRequirement = 'completed' | 'approved' | 'published'
export type C13Actor = { role: 'creator' | 'brand' | 'system'; id: string }

export type WorkflowEvent = {
  id: string
  operationId: string
  actor: C13Actor
  at: string
  action: string
  from?: CollaborationLifecycle | DeliverableState
  to?: CollaborationLifecycle | DeliverableState
  note?: string
}

export type DeliverableDependency = {
  deliverableId: string
  requires: DependencyRequirement
}

export type SubmissionState = 'submitted' | 'resubmitted' | 'changes-requested' | 'approved' | 'published' | 'completed'
export type SubmissionRecord = {
  id: string
  operationId: string
  url: string
  notes: string
  submittedAt: string
  version: number
  state: SubmissionState
  source: 'creator-submission' | 'brand-review' | 'manual-external-review' | 'manual-publication'
  reviewerNote?: string
  contentItemId?: string
  reviewedSubmissionId?: string
  previousSubmissionId?: string
  reviewerId?: string
}

export type DeliverableScopeRemoval = {
  removedAt: string
  creatorConfirmed: boolean
  brandConfirmed: boolean
  externalOwnerConfirmed?: boolean
}

export type CollaborationDeliverable = {
  id: string
  collaborationId: string
  type: DeliverableType
  title: string
  description: string
  requirements: string
  dueDate?: string
  plannedIntervals: Array<{ startAt: string; endAt: string; effortMinutes?: number; certainty: 'confirmed' | 'tentative' }>
  mandatory: boolean
  dependencies: DeliverableDependency[]
  requiresApproval: boolean
  requiresPublication: boolean
  state: DeliverableState
  submissionHistory: SubmissionRecord[]
  estimatedEffortMinutes?: number
  completedAt?: string
  scopeRemoval?: DeliverableScopeRemoval
}

export type ScheduledCommitment = {
  id: string
  collaborationId: string
  deliverableId?: string
  ownerCreatorId: string
  startAt: string
  endAt: string
  certainty: 'confirmed' | 'tentative'
  state: 'scheduled' | 'completed' | 'cancelled'
  allocatedMinutes?: number
  deadlineDate?: string
}

export type CollaborationWorkflow = {
  version: 1
  ownerCreatorId: string
  brandId?: string
  opportunityId?: string
  sourceKind: 'internal' | 'external'
  provenance: 'accepted-application' | 'manual-entry' | 'legacy-demo'
  lifecycle: CollaborationLifecycle
  scopeConfirmed: boolean
  createdAt: string
  updatedAt: string
  revision: number
  lastOperationId?: string
  /** B10 commercial workflow lives on the canonical C13 collaboration record. */
  negotiation?: CollaborationNegotiation
  executionVersion?: 1
  deliverables: CollaborationDeliverable[]
  commitments: ScheduledCommitment[]
  history: WorkflowEvent[]
}

export type NegotiationState = 'awaiting-offer' | 'offer-pending' | 'counteroffer-pending' | 'awaiting-confirmation' | 'agreed' | 'declined' | 'cancelled'
export type OfferDeliverable = {
  format: DeliverableType
  quantity: number
  requirements: string
  dueDate?: string
  requiresApproval: boolean
  requiresPublication: boolean
}
export type OfferPriceLine = { format: DeliverableType; quantity: number; unitAmount: CampaignMoney }
export type OfferTerms = {
  currency: string
  pricingBasis: 'itemized' | 'package'
  deliverables: OfferDeliverable[]
  itemizedPrices?: OfferPriceLine[]
  packageAmount?: CampaignMoney
  amount: CampaignMoney
  timezone: string
  revisionAllowance: number
  usageTerms?: string
  contentInstructions: string
  expiresAt: string
}
export type CollaborationOffer = {
  id: string
  negotiationId: string
  version: number
  proposer: C13Actor
  proposedAt: string
  supersedesOfferId?: string
  terms: OfferTerms
}
export type OfferAcceptance = {
  id: string
  operationId: string
  offerId: string
  actor: C13Actor
  acceptedAt: string
  availabilityConfirmed: boolean
  /** False/absent for legacy decisions; required for a Creator on unresolved campaign fit. */
  requirementsConfirmed?: boolean
}
export type AgreementSnapshot = {
  id: string
  negotiationId: string
  collaborationId: string
  offerId: string
  offerVersion: number
  acceptedAt: string
  brandId: string
  creatorId: string
  campaignId: string
  applicationId?: string
  campaignRevision: number
  requirementsRevision: number
  terms: OfferTerms
  state: 'confirmed-demo'
  legalSignature: false
  actualPayment: false
}
export type NegotiationEvent = {
  id: string
  operationId: string
  actor: C13Actor
  at: string
  action: 'offer-proposed' | 'offer-accepted' | 'negotiation-declined'
  offerId?: string
  revision: number
}
export type CollaborationNegotiation = {
  version: 1
  id: string
  revision: number
  state: NegotiationState
  offers: CollaborationOffer[]
  acceptances: OfferAcceptance[]
  events: NegotiationEvent[]
  agreement?: AgreementSnapshot
}


export type Weekday = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday'
export type LocalTimeInterval = { start: string; end: string }
export type AvailabilityException = {
  date: string
  state: 'available' | 'partially-available' | 'unavailable'
  intervals?: LocalTimeInterval[]
  privateReason?: string
}
export type ExplicitUnavailableInterval = { startAt: string; endAt: string; privateReason?: string }

export type CollaborationAvailability = {
  timezone?: string
  weeklyIntervals?: Partial<Record<Weekday, LocalTimeInterval[]>>
  dateExceptions?: AvailabilityException[]
  unavailableIntervals?: ExplicitUnavailableInterval[]
  bufferBeforeMinutes?: number
  bufferAfterMinutes?: number
  maxDailyWorkMinutes?: number
  maxWeeklyWorkMinutes?: number
}

export type TimeInterval = { startAt: string; endAt: string }
export type AvailabilityDay = {
  date: string
  state: 'available' | 'partially-available' | 'unavailable' | 'unknown'
  intervals: TimeInterval[]
  availableMinutes: number | null
  reasonCodes: string[]
}
export type AvailabilityResolution = {
  state: 'available' | 'partially-available' | 'unavailable' | 'unknown'
  days: AvailabilityDay[]
  intervals: TimeInterval[]
  knownAvailableMinutes: number | null
  reasonCodes: string[]
  limitations: string[]
}

export type SchedulingConflict = {
  id: string
  kind: 'commitment-overlap' | 'tentative-overlap' | 'unavailable-time' | 'outside-availability' | 'after-deadline' | 'dependency-order' | 'invalid-interval' | 'duplicate-commitment'
  commitmentIds: string[]
  collaborationIds: string[]
  startAt?: string
  endAt?: string
  severity: 'blocking' | 'warning'
  explanation: string
  limitation?: string
}

export type CapacityDimension = {
  capacityMinutes: number | null
  confirmedWorkMinutes: number
  tentativeWorkMinutes: number
  knownWorkMinutes: number
  unscheduledEstimateMinutes: number
  unknownEffortCount: number
  remainingMinutes: number | null
  overloadMinutes: number | null
  utilizationPercent: number | null
  state: 'within-capacity' | 'at-capacity' | 'over-capacity' | 'partially-assessable' | 'unknown'
}
export type CapacityAssessment = {
  range: { startDate: string; endDateInclusive: string; timezone: string }
  daily: CapacityDimension | null
  dailyByDate: Array<{ date: string; assessment: CapacityDimension }>
  weekly: CapacityDimension | null
  weeklyByWeek: Array<{ weekStartDate: string; weekEndInclusive: string; assessment: CapacityDimension }>
  activeCollaborations: { count: number; limit: number | null; excess: number | null; state: CapacityDimension['state'] }
  overlaps: SchedulingConflict[]
  limitations: string[]
}

export type DeadlinePriority = {
  collaborationId: string
  deliverableId: string
  title: string
  brand: string
  deadline?: string
  state: DeliverableState
  urgency: 'overdue' | 'due-today' | 'upcoming' | 'deadline-not-set' | 'awaiting-review' | 'blocked' | 'terminal'
  actionable: boolean
  blockedBy: string[]
}

export type CollaborationProgress = {
  assessable: boolean
  progressPercent: number | null
  requiredTotal: number
  requiredCompleted: number
  requiredPending: number
  requiredInProgress: number
  awaitingReview: number
  changesRequested: number
  overdueOutstanding: number
  optionalTotal: number
  optionalCompleted: number
  reason: string | null
}

export type DependencyValidation = {
  valid: boolean
  topologicalOrder: string[]
  errors: Array<{ code: 'duplicate-id' | 'missing-dependency' | 'cross-collaboration' | 'self-dependency' | 'duplicate-dependency' | 'cycle' | 'unresolved-prerequisite' | 'schedule-order'; deliverableId: string; dependencyId?: string }>
}

export type DomainResult<T> = { ok: true; value: T } | { ok: false; reason: string; failures?: string[] }
