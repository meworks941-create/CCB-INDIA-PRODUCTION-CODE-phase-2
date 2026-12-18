import { followerEvidenceFromGrowth, audienceEvidenceFromAnalysis, type AccountBoundGrowthResult } from './opportunity-adapters.ts'
import { analyzeAudience, findCell, type AudienceAnalysis } from './audience/engine.ts'
import { legacyProfile } from './audience/adapters.ts'
import { analyzeEngagement, type EngagementAnalysis } from './engagement/engine.ts'
import { legacyEngagementProfile } from './engagement/adapters.ts'
import { type ContentAnalysis } from './content-intelligence/engine.ts'
import { formatLabels, localDay, type Zone } from './content-intelligence/contracts.ts'
import { isoDay, dayNumber } from './growth/contracts.ts'
import { followerDemographics, verifiedCreatorProfile, verifiedMetrics } from './ccb-data.ts'
import type { MetricEvidence } from './portfolio-disclosure.ts'

export type PortfolioAnalyticsSources = {
  growth?: AccountBoundGrowthResult
  audience?: AudienceAnalysis
  engagement?: EngagementAnalysis
  content?: ContentAnalysis
  contentZone?: Zone
}

/** C01–C04 outputs are adapted without recomputing their metrics. */
export function portfolioEvidence(sources: PortfolioAnalyticsSources, accountId: string, asOf: string): MetricEvidence[] {
  const rows: MetricEvidence[] = []
  const growth = sources.growth
  if (growth?.accountId === accountId && growth.result.status === 'available' && growth.result.data) {
    rows.push(...followerEvidenceFromGrowth(growth, accountId))
    const current = growth.result.data.current
    const window = { accountId, provenance: current.quality.provenance, observedOn: current.end, windowStart: current.start, windowEndExclusive: current.end, windowDays: current.period, zone: growth.result.data.zone }
    rows.push({ ...window, metric: 'netGrowth', value: current.net }, { ...window, metric: 'growthPercent', value: current.percent, denominator: current.opening })
  }
  const audience = sources.audience
  const audienceEvidence = audience && audienceEvidenceFromAnalysis(audience, accountId, asOf)
  if (audience && audienceEvidence?.provenance === 'measured') {
    for (const [dimension, metric] of [['country', 'audienceCountries'], ['city', 'audienceCities'], ['age', 'audienceAges']] as const) {
      const result = audienceEvidence.dimensions[dimension]
      const cell = findCell(audience, 'followers', dimension)
      if (result?.state !== 'available' || !result.complete || !cell?.summary) continue
      const distribution = cell.summary.shares.flatMap(item => item.populationShare === null ? [] : [{ label: item.label, share: item.populationShare }])
      if (distribution.length !== cell.summary.shares.length) continue
      rows.push({ metric, accountId, provenance: 'measured', value: null, observedOn: result.observedOn, complete: true, distribution })
    }
  }
  const engagement = sources.engagement
  if (engagement?.status === 'available' && engagement.account === accountId && engagement.provenance === 'measured') {
    const mapping = [['reach', 'reach'], ['views', 'views'], ['likes', 'likes'], ['comments', 'comments'], ['shares', 'shares'], ['saves', 'saves']] as const
    for (const window of engagement.windows) {
      if (window.start === null || window.end === null) continue
      const scope = window.paidScope
      const shared = { accountId, provenance: 'measured' as const, observedOn: isoDay(window.end - 1), windowStart: isoDay(window.start), windowEndExclusive: isoDay(window.end), windowDays: window.end - window.start, scope, zone: engagement.zone }
      for (const [source, metric] of mapping) {
        const reading = window.values[source]
        if (reading?.availability === 'available') rows.push({ ...shared, metric, value: reading.value })
      }
      rows.push({ ...shared, metric: 'interactions', value: window.interactions.value })
      const denominator = window.values.reach
      if (denominator?.availability === 'available' && !window.intensity.reason) rows.push({ ...shared, metric: 'engagementPerReach', denominator: denominator.value, value: window.intensity.value })
    }
  }
  const content = sources.content
  if (content?.status === 'available' && content.account === accountId && content.provenance === 'measured' && content.options.basis === 168) {
    for (const item of content.cohort) {
      if (!item.observed || item.published === null || item.collected === null || item.ageHours !== 168) continue
      const start = localDay(item.published, sources.contentZone ?? content.zone)
      const end = localDay(item.collected, sources.contentZone ?? content.zone)
      rows.push({ metric: 'contentViews', value: item.views, accountId, provenance: 'measured', scope: content.scope, mediaId: item.id,
        observedOn: isoDay(end), windowStart: isoDay(start), windowEndExclusive: isoDay(end), windowDays: end - start, zone: sources.contentZone ?? content.zone })
    }
    const formatCounts = new Map<string, number>()
    for (const item of content.cohort) {
      if (item.observed && item.views !== null) formatCounts.set(item.format, (formatCounts.get(item.format) ?? 0) + 1)
    }
    for (const group of content.formats) {
      rows.push({ metric: 'formatViews', value: group.viewsMedian, accountId, provenance: 'measured', scope: content.scope, format: formatLabels[group.format],
        evidenceCount: formatCounts.get(group.format), zone: content.zone, observedOn: isoDay(content.end - 1),
        windowStart: isoDay(content.start), windowEndExclusive: isoDay(content.end), windowDays: content.options.period })
    }
  }
  return rows
}

const localAccountId = verifiedCreatorProfile.id
const supplied = (label: string) => {
  const row = verifiedMetrics.find(metric => metric.label === label)
  return row ? Number(row.value.replace(/,/g, '')) : undefined
}
const audienceProfile = legacyProfile({ account: localAccountId, label: 'Your account', provider: 'Meta Instagram sample', sources: { followers: followerDemographics } })
const engagementProfile = legacyEngagementProfile({ account: localAccountId, label: 'Your account',
  snapshot: { followers: verifiedCreatorProfile.followers, reach: supplied('Reach'), views: supplied('Views'), totalInteractions: supplied('Interactions') },
  interactionTypes: {}, content: [] })

// The local bundle only supplies undated account observations. Reuse the canonical adapters and
// cache their bounded output for the reporting date. A production repository can supply dated sources.
let local: { asOf: string; evidence: readonly MetricEvidence[] } | undefined
export function localPortfolioEvidence(accountId: string, asOf: string): readonly MetricEvidence[] {
  if (accountId !== localAccountId || !Number.isFinite(dayNumber(asOf))) return []
  if (local?.asOf !== asOf) local = { asOf, evidence: portfolioEvidence({
    audience: analyzeAudience(audienceProfile, { asOf }),
    engagement: analyzeEngagement(engagementProfile, { asOf, period: 30, basis: 168, definition: 'reach' }),
  }, accountId, asOf) }
  return local.evidence
}

export function portfolioDay(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export function nextPortfolioDayMs(now = new Date()) {
  const shifted = now.valueOf() + 330 * 60000
  return 86400000 - (shifted % 86400000) + 50
}
