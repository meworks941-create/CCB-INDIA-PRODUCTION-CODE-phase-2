import { definitionVersion, type AccountMetric, type AccountObservation, type EngagementProfile } from './contracts.ts'
interface LegacyInput {
  account: string
  label: string
  /** Account snapshot as supplied. Its reporting window and collection time were not recorded. */
  snapshot: Partial<Record<AccountMetric, number>>
  /** Interaction-type breakdown supplied separately; its window is not known to match the snapshot. */
  interactionTypes: Partial<Record<AccountMetric, number>>
  content: NonNullable<EngagementProfile['legacyMedia']>
}
/**
 * Wraps the undated local Wealthcrafter sample without inventing metadata. Each source keeps its own batch, so rates are
 * computed only within one batch and never across sources whose windows may differ. Metrics absent from the sample are
 * recorded as not collected. Media rows lack counts and timestamps, so they are shown but not analyzed.
 */
export function legacyEngagementProfile(input: LegacyInput): EngagementProfile {
  const rows: AccountObservation[] = []
  const add = (batch: string, metric: AccountMetric, value: number | undefined) => rows.push({
    version: definitionVersion, account: input.account, scope: 'account', metric, metricId: metric, value: value ?? null,
    availability: value === undefined ? 'not-collected' : 'available', periodStart: null, periodEnd: null, batch, zone: 'Asia/Kolkata',
    collectedAt: null, provider: 'meta-instagram (local authorized sample)', apiVersion: null, provenance: 'measured', paidScope: 'unknown',
  })
  for (const metric of ['reach', 'views', 'accountsEngaged', 'totalInteractions', 'profileVisits', 'followers'] as const) add('account-snapshot', metric, input.snapshot[metric])
  for (const metric of ['likes', 'comments', 'shares', 'saves', 'replies', 'reposts'] as const) add('interaction-types', metric, input.interactionTypes[metric])
  return { account: input.account, provenance: 'measured', label: input.label, zone: 'Asia/Kolkata', componentSemantics: { account: 'partial', media: 'partial' },
    accountObservations: rows, media: [], legacyMedia: input.content }
}
