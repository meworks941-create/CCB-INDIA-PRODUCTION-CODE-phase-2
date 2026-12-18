import type { PortfolioProfile } from '../portfolio-data'
import {demoBrandId} from '../campaigns/identity.ts'
import {agentOrg} from '../trust-access/fixtures.ts'
import { allowsDisclosure, safeMetricCombination, type SafeMetric } from '../portfolio-disclosure.ts'
import { resolveCampaignEvidence, type EvidenceRequest } from '../campaign-reporting/evidence.ts'
import { interactionSummary } from '../campaign-reporting/calculations.ts'
import { grossViewEfficiency } from '../planning/efficiency.ts'
import { localDateAt } from './scheduling.ts'
import { executionInstant, resolveExecutionAgreement, resolveExecutionUnits, type ExecutionContext } from './execution.ts'

/** Supplied by a current authorization source. A Creator URL is never an ownership receipt. */
export type ExecutionEvidenceGrant = {
  ownerId: string; brandId: string; collaborationId: string; accountId: string
  publicationRevision: number; expiresAt: string
  metrics: readonly ('views' | 'reach' | 'interactions')[]
}
export type ExecutionEvidence = {
  grant: ExecutionEvidenceGrant
  publication: Pick<PortfolioProfile, 'published' | 'publishedSnapshot' | 'disclosure'>
  request: Omit<EvidenceRequest, 'record' | 'asOf'>
}

export function projectExecutionPerformance(context: ExecutionContext, now: string, input?: ExecutionEvidence) {
  if (!input || demoBrandId(context.campaign.brand)===agentOrg || context.actor.role !== 'brand' || !executionInstant(now)) return null
  const agreement = resolveExecutionAgreement(context)
  const { grant, publication, request } = input
  const snapshot = publication.publishedSnapshot
  const policy = publication.disclosure
  if (!agreement || request.fixture || !snapshot || !allowsDisclosure(grant.ownerId, 'brand', 'brand-profile', publication.published)
    || !executionInstant(grant.expiresAt) || Date.parse(now) >= Date.parse(grant.expiresAt)
    || grant.ownerId !== agreement.creatorId || snapshot.ownerId !== grant.ownerId || snapshot.revision !== grant.publicationRevision
    || grant.brandId !== agreement.brandId || grant.collaborationId !== agreement.collaborationId
    || grant.accountId !== request.accountId || grant.ownerId !== request.ownerId || policy?.ownerId !== grant.ownerId
    || !policy.selectedSections.includes('analytics')) return null
  const released = [...new Set(grant.metrics)].filter(metric => policy.selectedMetrics.includes(metric))
  if (!released.length) return null
  const asOf = localDateAt(now, request.profile.zone)
  if (!asOf) return null
  const units = resolveExecutionUnits(context.record, agreement)
  if (!units) return null
  const evidence = resolveCampaignEvidence({ ...request, record: context.record, asOf })
  if (!evidence) return null
  const rows = evidence.content.filter(row => !row.overlaps)
  // Keep C14's inference protection when the same scope has several explicitly released measures.
  const permitted = new Set(safeMetricCombination(released.map(id => ({
    id, label: id, value: 0, unit: id, observedOn: asOf, context: 'Shared execution window',
  } satisfies SafeMetric))).map(metric => metric.id))
  const canView = permitted.has('views')
  const withViews = canView ? rows.filter(row => row.counts.views !== undefined) : []
  const views = withViews.reduce((sum, row) => sum + row.counts.views!, 0)
  const grossViews = withViews.length && Number.isSafeInteger(views) ? views : null
  const engagement = permitted.has('reach') && permitted.has('interactions') ? interactionSummary(rows.map(row => ({
    contentId: row.mediaId, reach: row.counts.reach ?? null, interactions: row.counts.totalInteractions ?? null,
  }))) : null
  const allCostCovered = evidence.oneToOnePublicationCoverage && units.every(unit => unit.requiresPublication && unit.state === 'published')
    && evidence.candidates.length === units.length && withViews.length === units.length && !evidence.diagnostics['unmapped-publication']
    && !evidence.diagnostics['unconfirmed-publication-link'] && !evidence.diagnostics['conflicting-association']
  return { grossViews, withViews: withViews.length, eligibleMedia: evidence.candidates.length,
    weightedEngagement: engagement?.weightedPercent ?? null, engagementPairs: engagement?.eligibleCount ?? 0,
    efficiency: grossViewEfficiency(agreement.terms.amount.minorUnits, allCostCovered ? grossViews : null), currency: agreement.terms.currency,
    context: evidence.context }
}
