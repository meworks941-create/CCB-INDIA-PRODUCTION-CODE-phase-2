import { releaseDetails } from './creator-evaluation/disclosure.ts'
import { verifiedCreatorProfile } from './ccb-data.ts'
import { readStudio } from './content-studio/storage.ts'
import { localPortfolioEvidence, portfolioDay, portfolioEvidence, type PortfolioAnalyticsSources } from './portfolio-analytics.ts'
import { composeMediaKit, projectPortfolio, restorePortfolio, type PortfolioProjection } from './portfolio-projection.ts'
import { measuredContentReferences, studioContentReferences } from './portfolio-references.ts'
import type { PortfolioProfile } from './portfolio-data'
import type { CollaborationRecord } from './professional-data'

export const portfolioOwner = { id: verifiedCreatorProfile.id, handle: verifiedCreatorProfile.handle }
export type PortfolioStateSource = { portfolio: PortfolioProfile; collaborations: readonly CollaborationRecord[]; studio: unknown; analytics?: PortfolioAnalyticsSources }

export function portfolioSources(collaborations: readonly CollaborationRecord[], studio: unknown, now = new Date(), analytics?: PortfolioAnalyticsSources) {
  const asOf = portfolioDay(now)
  return { asOf, evidence: analytics ? portfolioEvidence(analytics, portfolioOwner.id, asOf) : localPortfolioEvidence(portfolioOwner.id, asOf), collaborations,
    content: [...studioContentReferences(readStudio(studio).history, portfolioOwner.id),
      ...measuredContentReferences(analytics?.content, portfolioOwner.id, analytics?.contentZone ?? analytics?.content?.zone)] }
}

/** Read current inputs per view. The route, Brand workspace, and exporter share this pipeline. */
export function currentPortfolio(input: PortfolioStateSource, surface: 'portfolio' | 'brand-profile' | 'media-kit', now = new Date(), evaluationAllowed = true) {
  const { portfolio } = input
  const policy = portfolio.disclosure
  if (!policy || policy.ownerId !== portfolioOwner.id || portfolio.publishedSnapshot?.ownerId !== portfolioOwner.id ||
      portfolio.publishedSnapshot.handle !== portfolioOwner.handle) return null
  const projection = projectPortfolio({ ...portfolioSources(input.collaborations, input.studio, now, input.analytics), profile: portfolio, policy,
    expectedOwnerId: portfolioOwner.id, viewerRole: 'brand', surface })
  if (projection && evaluationAllowed && surface==='brand-profile') {
    const detail=releaseDetails(portfolio,projection,portfolioOwner.id,portfolioDay(now),input.analytics)
    if (detail) return {...projection,evaluationDetail:detail}
  }
  return projection
}

export function currentMediaKit(input: PortfolioStateSource, now = new Date()) {
  const projection = currentPortfolio(input, 'media-kit', now)
  const settings = input.portfolio.disclosure
  return projection && settings ? composeMediaKit(projection, settings.kitSections, settings.kitMetrics, {
    title: settings.kitTitle, layout: settings.kitLayout, generatedAt: now.toISOString(),
  }) : null
}

export function recoverPortfolioState(raw: string | null): PortfolioStateSource {
  try {
    const data = JSON.parse(raw ?? '{}')
    return { portfolio: restorePortfolio(data?.portfolio, portfolioOwner), studio: data?.studio,
      collaborations: Array.isArray(data?.professional?.deals) ? data.professional.deals : [] }
  } catch {
    return { portfolio: restorePortfolio(null, portfolioOwner), studio: null, collaborations: [] }
  }
}

export function brandPortfolioSearch(profile: PortfolioProjection) {
  return [profile.name, profile.handle, profile.location, ...profile.categories, ...profile.languages, ...profile.skills].filter(Boolean).join(' ').toLowerCase()
}
