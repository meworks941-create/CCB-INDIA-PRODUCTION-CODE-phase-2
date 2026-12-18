import { safeMetricCombination, type PortfolioMetricId, type SafeMetric } from '../portfolio-disclosure.ts'
import { localDateAt } from '../collaborations/scheduling.ts'
import { deliverySummary } from './calculations.ts'
import { resolveCampaignEvidence, type EvidenceRequest } from './evidence.ts'

export type ReportDisclosure = { ownerId: string; collaborationId: string; authorized: boolean; confidential: boolean; includeDelivery: boolean; metric: 'views' | 'reach' | 'interactions' | null }
export const allowsReportDisclosure = (ownerId: string, expectedOwnerId: string, authorized: boolean, confidential: boolean) =>
  !!ownerId && ownerId === expectedOwnerId && authorized === true && confidential === false

/** C14's inference gate applies to the already scoped, authorized campaign metrics. */
export const safeReportMetrics = (metrics: readonly SafeMetric[]) => safeMetricCombination(metrics)
/** Rebuild a minimal shareable model from current sources and current authorization. */
export function composeSharedReport(request: EvidenceRequest, policy: ReportDisclosure, now: string) {
  if (request.fixture || !policy || !allowsReportDisclosure(policy.ownerId, request.ownerId, policy.authorized, policy.confidential) ||
    policy.collaborationId !== request.record.id || !request.record.workflow?.scopeConfirmed) return null
  const asOf = localDateAt(now, request.profile.zone)
  if (!asOf) return null
  const evidence = resolveCampaignEvidence({ ...request, asOf })
  if (!evidence) return null
  const source = policy.metric === 'views' ? evidence.totals.views : policy.metric === 'reach' ? evidence.totals.reach : policy.metric === 'interactions' ? evidence.totals.totalInteractions : null
  const chosen: SafeMetric[] = source && policy.metric ? [{ id: policy.metric as PortfolioMetricId, label: policy.metric === 'reach' ? 'Summed content reach' : policy.metric === 'views' ? 'Content views' : 'Content interactions', value: source.value,
    unit: policy.metric === 'reach' ? 'accounts (not unique)' : policy.metric, observedOn: asOf, context: `${evidence.context.start} to ${evidence.context.end} (exclusive) · ${evidence.context.scope} · ${source.count} content items` }] : []
  const metrics = safeReportMetrics(chosen)
  const delivery = policy.includeDelivery ? deliverySummary(request.record, request.ownerId, asOf, request.profile.zone) : null
  return { title: 'Campaign report', generatedAt: new Date(now).toISOString(), lifecycle: request.record.workflow.lifecycle, metrics,
    ...(delivery ? { delivery: { requiredTotal: delivery.requiredTotal, requiredCompleted: delivery.requiredCompleted, progressPercent: delivery.progressPercent } } : {}),
    limitations: ['Campaign content reach is not unique campaign reach.', 'This report does not establish conversion attribution.'] }
}
