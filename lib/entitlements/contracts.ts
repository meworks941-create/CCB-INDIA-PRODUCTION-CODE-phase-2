import type {Feature,PlanId} from './catalog.ts'
import type {Owner,Subscription} from './engine.ts'

// Provider integration supplies these only after independent verification.
export interface VerifiedLifecycleInput {
  readonly owner: Owner
  readonly subscriptionId: string
  readonly providerSubscriptionRef: string
  readonly providerPlanRef?: string
  readonly verifiedPaymentRef?: string
  readonly evidenceId: string
  readonly expectedRevision: number
  readonly normalized: Subscription
}
export type ProviderPlanReferences = Partial<Record<PlanId,string>>
export interface UsageReservation {
  owner: Owner
  feature: Feature
  units: number
  period: {start:number;end:number}
  expectedLimitRevision: number
  operationId: string
}
