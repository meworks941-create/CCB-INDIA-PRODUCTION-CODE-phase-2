import type { Campaign, CampaignStatus, CreatorProfile } from './ccb-data'
import {
  calculateAudienceCompatibility, calculateBudgetCompatibility, calculateCategoryCompatibility,
  calculateLanguageCompatibility, calculateLocationCompatibility, calculatePerformanceCompatibility,
  calculateSkillsAndFormatCompatibility, type MatchFactorResult, type MatchCampaign, type MatchCreator,
} from './opportunity-factors.ts'
import type { CreatorOpportunityEvidence } from './opportunity-contracts.ts'

export const OPPORTUNITY_MATCH_WEIGHTS = {
  category: 0.25,
  skillsAndFormat: 0.20,
  audience: 0.15,
  performance: 0.15,
  location: 0.10,
  language: 0.10,
  budget: 0.05,
} as const

export type OpportunityFactor = keyof typeof OPPORTUNITY_MATCH_WEIGHTS
export type FactorInputs = Partial<Record<OpportunityFactor, number | null>>
export type Eligibility = 'eligible' | 'unconfirmed' | 'ineligible'
export type MatchLabel = 'Strong match' | 'Relevant opportunity' | 'Explore opportunity' | 'Requirements not met'

export type OpportunityEvaluationInput = {
  today: string
  preferredFormats?: readonly string[]
  creatorEvidence?: CreatorOpportunityEvidence
  allowSimulatedEvidence?: boolean
}

export type OpportunityMatch<T extends MatchCampaign = Campaign> = {
  campaign: T
  eligibility: Eligibility
  eligibilityReasons: string[]
  score: number | null
  evidenceCoverage: number | null
  knownFactors: number
  label: MatchLabel
  reasons: string[]
  factors: FactorInputs
  factorResults: Record<OpportunityFactor, MatchFactorResult>
  deadlineValid: boolean
  applicationOpen: boolean
}

export type OpportunityFilters = {
  query?: string
  category?: string
  city?: string
  format?: string
  savedOnly?: boolean
  savedIds?: readonly string[]
}

const statusSet = new Set<CampaignStatus>(['Open', 'Draft', 'Active', 'Completed', 'Cancelled', 'Archived'])

export function normalizeOpportunityText(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 200).toLocaleLowerCase('en-IN') : ''
}

export function isValidDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function isOpportunityOpenForApplications(campaign: MatchCampaign, today: string): boolean {
  return campaign.status === 'Open' && isValidDateOnly(campaign.deadline) && isValidDateOnly(today) && campaign.deadline >= today
}

export function scoreOpportunityFactors(factors: FactorInputs): { score: number | null; evidenceCoverage: number | null; knownFactors: number } {
  let requestedWeight = 0
  let knownWeight = 0
  let weightedScore = 0
  let knownFactors = 0

  for (const [factor, weight] of Object.entries(OPPORTUNITY_MATCH_WEIGHTS) as [OpportunityFactor, number][]) {
    if (!Object.hasOwn(factors, factor)) continue
    requestedWeight += weight
    const value = factors[factor]
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) continue
    knownWeight += weight
    weightedScore += weight * value
    knownFactors += 1
  }

  return {
    score: knownWeight > 0 ? weightedScore / knownWeight : null,
    evidenceCoverage: requestedWeight > 0 ? knownWeight / requestedWeight : null,
    knownFactors,
  }
}

export function validOpportunityList(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  return [...new Set(values.filter((value): value is string => typeof value === 'string' && value.trim().length > 0).map((value) => value.trim()))]
}

export function evaluateOpportunity<T extends MatchCampaign>(campaign: T, creator: MatchCreator, input: OpportunityEvaluationInput): OpportunityMatch<T> {
  const deadlineValid = isValidDateOnly(campaign.deadline)

  const suppliedEvidence = input.creatorEvidence ?? creator.opportunityEvidence
  const evidenceAccountValid = !suppliedEvidence || suppliedEvidence.accountId === creator.id
  const evidence = evidenceAccountValid ? suppliedEvidence : undefined
  const hasAudienceRequirement = Boolean(campaign.opportunityCriteria?.audience && Object.keys(campaign.opportunityCriteria.audience).length)
    || Boolean(normalizeOpportunityText(campaign.targetCountry) || validOpportunityList(campaign.targetAgeGroups).length)
  const performanceRequirements = campaign.opportunityCriteria?.performance
  const requestedPerformanceMetrics = new Set(Object.keys(performanceRequirements ?? {}))
  const provenanceSet = new Set<string>()
  if (hasAudienceRequirement && evidence?.audience && evidence.audience.accountId === creator.id) provenanceSet.add(evidence.audience.provenance)
  if (Array.isArray(evidence?.performance) && requestedPerformanceMetrics.size) {
    for (const metric of evidence.performance) {
      if (metric && requestedPerformanceMetrics.has(metric.metric) && metric.accountId === creator.id) provenanceSet.add(metric.provenance)
    }
  }
  const hasSimulated = provenanceSet.has('simulated')
  const hasMeasured = provenanceSet.has('measured') || provenanceSet.has('derived')
  const analyticsProvenanceConflict = hasSimulated && hasMeasured

  const factorResults: Record<OpportunityFactor, MatchFactorResult> = {
    category: calculateCategoryCompatibility(campaign, creator, evidence),
    skillsAndFormat: calculateSkillsAndFormatCompatibility(campaign, creator.id, evidence, input.preferredFormats),
    audience: calculateAudienceCompatibility({
      criteria: campaign.opportunityCriteria?.audience,
      legacyCountry: campaign.targetCountry,
      legacyAgeGroups: campaign.targetAgeGroups,
      evidence: evidence?.audience,
      creatorId: creator.id,
      asOf: input.today,
      allowSimulatedEvidence: input.allowSimulatedEvidence,
      analyticsProvenanceConflict,
    }),
    performance: calculatePerformanceCompatibility({
      criteria: performanceRequirements,
      evidence: evidence?.performance,
      creatorId: creator.id,
      asOf: input.today,
      allowSimulatedEvidence: input.allowSimulatedEvidence,
      analyticsProvenanceConflict,
    }),
    location: calculateLocationCompatibility(campaign, creator, evidence),
    language: calculateLanguageCompatibility(campaign, creator, evidence),
    budget: calculateBudgetCompatibility(campaign, creator.id, evidence),
  }
  const factors: FactorInputs = {}
  for (const factor of Object.keys(factorResults) as OpportunityFactor[]) {
    const result = factorResults[factor]
    if (result.applicable) factors[factor] = result.score
  }
  const reasons = Object.values(factorResults).flatMap(result => result.reasons)
  const eligibilityReasons = Object.values(factorResults).flatMap(result => result.eligibilityReasons)
  if (suppliedEvidence && !evidenceAccountValid) eligibilityReasons.push('Creator match evidence belongs to a different account and was excluded.')
  let eligibility: Eligibility = 'eligible'
  if (campaign.status !== 'Open') {
    eligibility = 'ineligible'
    eligibilityReasons.unshift('This listing is not published as open for applications.')
  } else if (deadlineValid && campaign.deadline < input.today) {
    eligibility = 'ineligible'
    eligibilityReasons.unshift('The application deadline has passed.')
  } else if (!deadlineValid || !isValidDateOnly(input.today)) {
    eligibility = 'unconfirmed'
    eligibilityReasons.unshift('The application deadline is missing or cannot be verified.')
  }
  for (const result of Object.values(factorResults)) {
    if (result.eligibility === 'ineligible') eligibility = 'ineligible'
    else if (result.eligibility === 'unconfirmed' && eligibility === 'eligible') eligibility = 'unconfirmed'
  }
  if (suppliedEvidence && !evidenceAccountValid && eligibility === 'eligible') eligibility = 'unconfirmed'

  const scored = scoreOpportunityFactors(factors)
  const applicationOpen = isOpportunityOpenForApplications(campaign, input.today)
  if (!applicationOpen && eligibility === 'eligible') {
    eligibility = 'unconfirmed'
    if (!deadlineValid) eligibilityReasons.push('Applications are paused until a valid deadline is provided.')
  }

  const strongMatch = eligibility === 'eligible'
    && scored.score !== null && scored.score >= 0.8
    && scored.evidenceCoverage !== null && scored.evidenceCoverage >= 0.6
    && scored.knownFactors >= 2
  const label: MatchLabel = eligibility === 'ineligible'
    ? 'Requirements not met'
    : strongMatch
      ? 'Strong match'
      : scored.score !== null && scored.score >= 0.6 && scored.knownFactors >= 2
        ? 'Relevant opportunity'
        : 'Explore opportunity'

  if (!reasons.length) reasons.push('There is not enough profile information to explain a compatibility signal yet.')
  if (hasAudienceRequirement && factorResults.audience.state !== 'available') reasons.push('Audience fit needs fresh, permitted audience evidence for the requested groups.')
  return {
    campaign,
    eligibility,
    eligibilityReasons: [...new Set(eligibilityReasons)],
    score: scored.score === null ? null : scored.score * 100,
    evidenceCoverage: scored.evidenceCoverage === null ? null : scored.evidenceCoverage * 100,
    knownFactors: scored.knownFactors,
    label,
    reasons: [...new Set(reasons)].slice(0, 3),
    factors,
    factorResults,
    deadlineValid,
    applicationOpen,
  }
}

const eligibilityOrder: Record<Eligibility, number> = { eligible: 0, unconfirmed: 1, ineligible: 2 }

export function rankOpenOpportunities(campaigns: readonly Campaign[], creator: CreatorProfile, input: OpportunityEvaluationInput): OpportunityMatch[] {
  const uniqueCampaigns = new Map<string, Campaign>()
  for (const campaign of campaigns) {
    if (!campaign || typeof campaign.id !== 'string' || !campaign.id.trim() || uniqueCampaigns.has(campaign.id)) continue
    if (campaign.status !== 'Open' || (isValidDateOnly(campaign.deadline) && campaign.deadline < input.today)) continue
    uniqueCampaigns.set(campaign.id, campaign)
  }

  return [...uniqueCampaigns.values()]
    .map((campaign) => evaluateOpportunity(campaign, creator, input))
    .sort((a, b) => {
      const stateDifference = eligibilityOrder[a.eligibility] - eligibilityOrder[b.eligibility]
      if (stateDifference) return stateDifference
      const scoreDifference = (b.score ?? -1) - (a.score ?? -1)
      if (scoreDifference) return scoreDifference
      const coverageDifference = (b.evidenceCoverage ?? -1) - (a.evidenceCoverage ?? -1)
      if (coverageDifference) return coverageDifference
      if (a.deadlineValid && b.deadlineValid && a.campaign.deadline !== b.campaign.deadline) return a.campaign.deadline.localeCompare(b.campaign.deadline)
      return a.campaign.id < b.campaign.id ? -1 : a.campaign.id > b.campaign.id ? 1 : 0
    })
}

export function filterOpportunityMatches(matches: readonly OpportunityMatch[], filters: OpportunityFilters): OpportunityMatch[] {
  const validCategories = new Set(matches.map((match) => normalizeOpportunityText(match.campaign.category)).filter(Boolean))
  const validCities = new Set(matches.map((match) => normalizeOpportunityText(match.campaign.city)).filter(Boolean))
  const validFormats = new Set(matches.flatMap((match) => validOpportunityList(match.campaign.requiredFormats).map(normalizeOpportunityText)))
  const category = normalizeOpportunityText(filters.category)
  const city = normalizeOpportunityText(filters.city)
  const format = normalizeOpportunityText(filters.format)
  const query = normalizeOpportunityText(filters.query)
  const searchTerms = query.split(' ').filter(Boolean)
  const savedIds = new Set(filters.savedIds ?? [])

  return matches.filter(({ campaign }) => {
    if (filters.savedOnly && !savedIds.has(campaign.id)) return false
    if (category && category !== 'all' && validCategories.has(category) && normalizeOpportunityText(campaign.category) !== category) return false
    if (city && city !== 'all' && validCities.has(city) && normalizeOpportunityText(campaign.city) !== city) return false
    if (format && format !== 'all' && validFormats.has(format) && !validOpportunityList(campaign.requiredFormats).some((value) => normalizeOpportunityText(value) === format)) return false
    const searchable = normalizeOpportunityText([
      campaign.title,
      campaign.brand,
      campaign.category,
      validOpportunityList(campaign.requiredFormats).join(' '),
      campaign.description,
      campaign.city,
    ].join(' '))
    return searchTerms.every((term) => searchable.includes(term))
  })
}

export function isCampaignStatus(value: unknown): value is CampaignStatus {
  return typeof value === 'string' && statusSet.has(value as CampaignStatus)
}
