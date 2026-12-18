import { categoryIdentity } from './audience/contracts.ts'
import { dayNumber, isoDay, retention } from './growth/contracts.ts'
import type { Campaign, CreatorProfile } from './ccb-data'
export type MatchCampaign = Omit<Campaign,'budget'> & {budget?:number}
export type MatchCreator = Pick<CreatorProfile,'id'|'category'|'city'|'state'|'language'|'opportunityEvidence'>
import type {
  AudienceDimension, AudienceTarget, CompensationRange, CreatorCompensationPreference, CreatorOpportunityEvidence,
  FollowerMinimum, LocationConstraint, LocationCriteria, MeasurementWindowDays, OpportunityCriteria,
  PerformanceMetricEvidence, RequirementMode, WindowedMetricMinimum,
} from './opportunity-contracts'

export type FactorEligibility = 'eligible' | 'unconfirmed' | 'ineligible'
export type FactorEvidenceState = 'available' | 'not-applicable' | 'missing' | 'invalid' | 'stale' | 'incompatible'
export interface MatchFactorResult {
  applicable: boolean
  state: FactorEvidenceState
  score: number | null
  eligibility: FactorEligibility
  reasons: string[]
  eligibilityReasons: string[]
}

const pass = (score: number, reasons: string[] = []): MatchFactorResult => ({ applicable: true, state: 'available', score, eligibility: 'eligible', reasons, eligibilityReasons: [] })
const missing = (reason: string, required = false, state: FactorEvidenceState = 'missing'): MatchFactorResult => ({
  applicable: true, state, score: null, eligibility: required ? 'unconfirmed' : 'eligible', reasons: [], eligibilityReasons: required ? [reason] : [],
})
const noFactor = (): MatchFactorResult => ({ applicable: false, state: 'not-applicable', score: null, eligibility: 'eligible', reasons: [], eligibilityReasons: [] })
const fail = (reason: string, eligibility: FactorEligibility = 'unconfirmed', state: FactorEvidenceState = 'invalid'): MatchFactorResult => ({
  applicable: true, state, score: null, eligibility, reasons: [], eligibilityReasons: [reason],
})
const incompatible = (reason: string): MatchFactorResult => ({ applicable: true, state: 'incompatible', score: null, eligibility: 'unconfirmed', reasons: [], eligibilityReasons: [reason] })

function norm(value: unknown): string {
  return typeof value === 'string' && value.trim().length <= 160
    ? value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-IN')
    : ''
}

type ParsedNames = { valid: true; values: string[] } | { valid: false; values: string[] }
function names(value: unknown, optional = false): ParsedNames {
  if (value === undefined && optional) return { valid: true, values: [] }
  if (!Array.isArray(value) || value.length > 40) return { valid: false, values: [] }
  const values: string[] = []
  for (const item of value) {
    if (typeof item !== 'string' || !item.trim() || item.length > 160) return { valid: false, values: [] }
    const key = norm(item)
    if (!key) return { valid: false, values: [] }
    if (!values.includes(key)) values.push(key)
  }
  return { valid: true, values }
}

function hasList(value: unknown): boolean { return value !== undefined && value !== null }
function scoreCoverage(required: readonly string[], available: ReadonlySet<string>): number {
  return required.length ? required.filter(value => available.has(value)).length / required.length : 1
}
function numeric(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}
function validDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(dayNumber(value))
}
function withinFreshness(observedOn: unknown, asOf: string, maxAgeDays: number): 'fresh' | 'stale' | 'invalid' {
  if (!validDate(observedOn)) return 'invalid'
  const age = dayNumber(asOf) - dayNumber(observedOn)
  if (age < 0) return 'invalid'
  return age > maxAgeDays ? 'stale' : 'fresh'
}
function maxAge(value: unknown): number | null {
  return value === undefined ? retention : Number.isInteger(value) && Number(value) >= 0 && Number(value) <= retention ? Number(value) : null
}
function criterionObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}
function evidenceForCreator(evidence: CreatorOpportunityEvidence | undefined, creatorId: string): CreatorOpportunityEvidence | undefined {
  return evidence?.accountId === creatorId ? evidence : undefined
}

export interface AttributeFactorInput {
  criteria?: OpportunityCriteria['categories'] | OpportunityCriteria['skills'] | OpportunityCriteria['formats'] | OpportunityCriteria['languages']
  requested?: readonly string[]
  creatorValues?: readonly string[]
  legacyLabel?: string
  fieldName: string
  requiredMode?: 'any' | 'all'
  missingRequiredIsUnconfirmed?: boolean
  mismatchIsIneligible?: boolean
}

function attributeFactor(input: AttributeFactorInput): MatchFactorResult {
  if (input.criteria !== undefined && (!criterionObject(input.criteria)
      || Object.keys(input.criteria).some(key => !['required', 'preferred', 'requiredMode'].includes(key))))
    return fail(`The ${input.fieldName} requirements could not be validated.`)
  const hasCriteria = input.criteria !== undefined
  let requiredRaw: unknown = input.criteria?.required
  let preferredRaw: unknown = input.criteria?.preferred
  if (!hasCriteria && input.requested !== undefined) preferredRaw = input.requested
  if (!hasCriteria && input.requested === undefined && input.legacyLabel?.trim()) preferredRaw = [input.legacyLabel]
  if (!hasList(requiredRaw) && !hasList(preferredRaw)) {
    if (input.criteria && (Object.hasOwn(input.criteria, 'required') || Object.hasOwn(input.criteria, 'preferred'))) return fail(`The ${input.fieldName} requirements could not be validated.`)
    return noFactor()
  }
  const required = names(requiredRaw, true), preferred = names(preferredRaw, true)
  const criteriaMode = input.criteria?.requiredMode
  if (!required.valid || !preferred.valid || (criteriaMode !== undefined && criteriaMode !== 'any' && criteriaMode !== 'all'))
    return fail(`The ${input.fieldName} requirements could not be validated.`)
  if (hasList(requiredRaw) && required.values.length === 0) return fail(`The required ${input.fieldName} list is empty.`)
  const creator = names(input.creatorValues, input.creatorValues === undefined)
  if (!creator.valid) return fail(`Your declared ${input.fieldName} could not be validated.`)
  if (!creator.values.length && input.creatorValues === undefined) {
    return missing(`Your ${input.fieldName} are not available to confirm this requirement.`, required.values.length > 0 && input.missingRequiredIsUnconfirmed !== false)
  }
  const declared = new Set(creator.values)
  const mode = input.criteria?.requiredMode ?? input.requiredMode ?? 'any'
  const requiredMatches = required.values.filter(value => declared.has(value)).length
  const requiredScore = required.values.length
    ? (mode === 'all' ? Number(requiredMatches === required.values.length) : Number(requiredMatches > 0))
    : null
  const preferredScore = preferred.values.length ? scoreCoverage(preferred.values, declared) : null
  const pieces = [requiredScore, preferredScore].filter((value): value is number => value !== null)
  if (!pieces.length) return noFactor()
  const mismatch = required.values.length > 0 && requiredScore === 0
  const explanations: string[] = []
  if (requiredScore === 1) explanations.push(`Meets the required ${input.fieldName} criteria.`)
  if (preferredScore !== null && preferredScore > 0) {
    const matched = preferred.values.filter(value => declared.has(value))
    const displayMatches = (input.creatorValues ?? []).filter(value => matched.includes(norm(value)))
    if (input.fieldName === 'creator category' && input.legacyLabel && matched.length === 1)
      explanations.push(`Matches your ${displayMatches[0] ?? input.legacyLabel} creator category.`)
    else if (input.fieldName === 'content format' && input.requested && matched.length === 1)
      explanations.push(`Includes your preferred ${displayMatches[0] ?? matched[0]} format.`)
    else explanations.push(`Matches ${matched.length} of ${preferred.values.length} preferred ${input.fieldName} value${preferred.values.length === 1 ? '' : 's'}${input.fieldName === 'creator category' ? ` (${displayMatches.join(', ')})` : '.'}`)
  } else if (preferredScore === 0 && input.legacyLabel) {
    explanations.push(`This opportunity is in ${input.legacyLabel}; your profile lists ${input.creatorValues?.[0] ?? 'a different category'}.`)
  }
  const result = pass(pieces.reduce((sum, value) => sum + value, 0) / pieces.length, explanations)
  if (mismatch) {
    result.eligibility = input.mismatchIsIneligible === false ? 'eligible' : 'ineligible'
    if (result.eligibility === 'ineligible') {
      result.score = 0
      result.eligibilityReasons.push(`The required ${input.fieldName} criteria do not match your declared profile.`)
    }
  }
  return result
}

export function calculateCategoryCompatibility(campaign: MatchCampaign, creator: MatchCreator, evidence?: CreatorOpportunityEvidence): MatchFactorResult {
  const criteria = campaign.opportunityCriteria?.categories
  const creatorEvidence = evidenceForCreator(evidence, creator.id)
  if (creatorEvidence?.categories !== undefined && !Array.isArray(creatorEvidence.categories)) return fail('Your declared creator categories could not be validated.')
  const categoryNames = [creator.category, ...(creatorEvidence?.categories ?? [])].filter(Boolean)
  const preferred = !criteria && campaign.category ? [campaign.category] : undefined
  return attributeFactor({ criteria, requested: preferred, creatorValues: categoryNames.length ? categoryNames : undefined, fieldName: 'creator category', legacyLabel: campaign.category })
}

function usableSupportedFormats(evidence?: CreatorOpportunityEvidence): readonly string[] | undefined {
  return evidence?.supportedFormats
}

export function calculateSkillsAndFormatCompatibility(campaign: MatchCampaign, creatorId: string, evidence: CreatorOpportunityEvidence | undefined, preferredFormats?: readonly string[]): MatchFactorResult {
  evidence = evidenceForCreator(evidence, creatorId)
  if (campaign.requiredFormats !== undefined && !Array.isArray(campaign.requiredFormats)) return fail('The required content formats could not be validated.')
  const skillCriteria = campaign.opportunityCriteria?.skills
  const formatCriteria = campaign.opportunityCriteria?.formats
  const hasLegacyFormats = !formatCriteria && campaign.requiredFormats !== undefined && campaign.requiredFormats.length > 0
  if (!skillCriteria && !formatCriteria && !hasLegacyFormats) return noFactor()

  const parts: number[] = []
  const reasons: string[] = []
  const eligibilityReasons: string[] = []
  let eligibility: FactorEligibility = 'eligible'
  let sawInvalid = false
  let sawStale = false
  let sawMissing = false
  let ineligible = false
  const matchGroup = (criterion: AttributeFactorInput['criteria'], requested: readonly string[] | undefined, available: readonly string[] | undefined, label: string, requiredMissingIsUnconfirmed: boolean) => {
    const result = attributeFactor({ criteria: criterion, requested, creatorValues: available, fieldName: label, missingRequiredIsUnconfirmed: requiredMissingIsUnconfirmed })
    if (!result.applicable) return
    if (result.state === 'invalid') sawInvalid = true
    else if (result.state === 'stale') sawStale = true
    else if (result.state !== 'available') sawMissing = true
    if (result.score !== null) parts.push(result.score)
    reasons.push(...result.reasons)
    eligibilityReasons.push(...result.eligibilityReasons)
    if (result.eligibility === 'ineligible') { eligibility = 'ineligible'; ineligible = true }
    else if (result.eligibility === 'unconfirmed' && eligibility === 'eligible') eligibility = 'unconfirmed'
  }

  if (skillCriteria) matchGroup(skillCriteria, undefined, evidence?.skills, 'skills', true)
  if (formatCriteria) {
    const criteria = formatCriteria
    const requiredCount = criteria.required?.length ?? 0
    if (requiredCount && !usableSupportedFormats(evidence) && preferredFormats !== undefined) {
      // Preferences indicate interest, not capability. They inform ordering but cannot verify a hard requirement.
      const preferenceMatch = attributeFactor({ criteria: { preferred: [...(criteria.preferred ?? []), ...criteria.required!] }, creatorValues: preferredFormats, fieldName: 'preferred format' })
      if (preferenceMatch.score !== null) parts.push(preferenceMatch.score)
      reasons.push(...preferenceMatch.reasons)
      eligibility = 'unconfirmed'
      eligibilityReasons.push('Required content formats are not fully confirmed by supported creator evidence; saved preferences do not confirm delivery capability.')
    } else {
      matchGroup(criteria, undefined, usableSupportedFormats(evidence) ?? (criteria.required?.length ? undefined : preferredFormats), 'content format', true)
    }
  } else if (hasLegacyFormats) {
    const availableFormats = usableSupportedFormats(evidence) ?? preferredFormats
    const result = attributeFactor({ requested: campaign.requiredFormats, creatorValues: availableFormats, fieldName: 'content format', missingRequiredIsUnconfirmed: true })
    if (result.state === 'invalid') sawInvalid = true
    if (result.state === 'missing') sawMissing = true
    if (result.score !== null) parts.push(result.score)
    reasons.push(...result.reasons)
    eligibilityReasons.push(...result.eligibilityReasons)
    if (result.state === 'missing') {
      eligibility = 'unconfirmed'
      eligibilityReasons.push('Required content formats are not fully confirmed by your saved preferences or supported-format profile.')
    } else if (!evidence?.supportedFormats) {
      eligibility = 'unconfirmed'
      eligibilityReasons.push('Required content formats are not fully confirmed; preferences inform ordering, while delivery capability remains unconfirmed.')
    } else if (result.eligibility === 'unconfirmed') eligibility = 'unconfirmed'
  }

  if (ineligible) return { ...pass(0, [...new Set(reasons)]), eligibility: 'ineligible', eligibilityReasons: [...new Set(eligibilityReasons)] }
  if (sawInvalid) return fail(`The opportunity's skills or format criteria could not be validated.`)
  if (sawStale) return missing('The skills or format evidence is stale.', eligibility === 'unconfirmed', 'stale')
  if (sawMissing) return { ...missing('Skills or format evidence is incomplete.', eligibility === 'unconfirmed'), reasons, eligibilityReasons: [...new Set(eligibilityReasons)] }
  if (!parts.length) return noFactor()
  return { ...pass(parts.reduce((sum, value) => sum + value, 0) / parts.length, [...new Set(reasons)]), eligibility, eligibilityReasons: [...new Set(eligibilityReasons)] }
}

const anyLanguage = (value: string) => ['any language', 'any'].includes(norm(value))

export function calculateLanguageCompatibility(campaign: MatchCampaign, creator: MatchCreator, evidence?: CreatorOpportunityEvidence): MatchFactorResult {
  evidence = evidenceForCreator(evidence, creator.id)
  if (campaign.requiredLanguages !== undefined && !Array.isArray(campaign.requiredLanguages)) return fail('The required languages could not be validated.')
  const typed = campaign.opportunityCriteria?.languages
  const legacy = !typed && campaign.requiredLanguages?.length ? campaign.requiredLanguages.filter(value => !anyLanguage(value)) : undefined
  if (evidence?.languages !== undefined && !Array.isArray(evidence.languages)) return fail('Your declared languages could not be validated.')
  const creatorLanguages = [creator.language, ...(evidence?.languages ?? [])].filter(Boolean)
  const result = attributeFactor({
    criteria: typed ?? (legacy?.length ? { required: legacy } : undefined),
    creatorValues: creatorLanguages.length ? creatorLanguages : undefined,
    fieldName: 'language',
    requiredMode: 'any',
  })
  if (result.score === 0 && result.eligibility === 'ineligible') {
    result.eligibilityReasons = [`The listing requires ${legacy?.join(' or ') ?? typed?.required?.join(' or ') ?? 'a different language'}; your profile lists ${creatorLanguages[0] ?? 'no language'}.`]
  }
  return result
}

function normalizeLocation(value: string, dimension: 'country' | 'city' | 'state'): string | null {
  const raw = norm(value)
  if (!raw) return null
  if (dimension === 'country') {
    const identity = categoryIdentity('country', value)
    return identity?.recognized && identity.kind === 'known' ? identity.id : null
  }
  return dimension + ':' + raw
}

function scoreLocationConstraint(constraint: LocationConstraint, requirementMode: RequirementMode, creator: MatchCreator, evidence?: CreatorOpportunityEvidence): MatchFactorResult {
  if (!criterionObject(constraint)) return fail('The location requirements could not be validated.')
  if (Object.keys(constraint).some(key => !['cities', 'states', 'countries', 'workMode'].includes(key))) return fail('The location requirements contain unsupported fields.')
  if (!Object.keys(constraint).length) return fail('The location requirements are empty.')
  const location = evidence?.location
  const inputs = [
    ['cities', [creator.city, ...(location?.city ? [location.city] : [])], 'city'],
    ['states', [creator.state, ...(location?.state ? [location.state] : [])], 'state'],
    ['countries', location?.country ? [location.country] : [], 'country'],
  ] as const
  const scores: number[] = []
  const reasons: string[] = []
  const eligibilityReasons: string[] = []
  let eligibility: FactorEligibility = 'eligible'
  let hasMissingEvidence = false
  for (const [key, profileValues, dimension] of inputs) {
    if (!Object.hasOwn(constraint, key)) continue
    const wanted = names(constraint[key])
    if (!wanted.valid || !wanted.values.length) return fail(`The requested ${dimension} could not be validated.`)
    const actual = names(profileValues)
    if (!actual.valid || !actual.values.length) {
      hasMissingEvidence = true
      if (requirementMode === 'required') {
        eligibility = 'unconfirmed'
        eligibilityReasons.push(`Your ${dimension} is not available to confirm this location requirement.`)
      }
      continue
    }
    const actualSet = new Set(actual.values.map(value => normalizeLocation(value, dimension)).filter((value): value is string => value !== null))
    const wantedSet = new Set(wanted.values.map(value => normalizeLocation(value, dimension)).filter((value): value is string => value !== null))
    if (actualSet.size === 0 || wantedSet.size === 0) return fail(`The requested ${dimension} could not be normalized.`)
    const matched = [...wantedSet].filter(value => actualSet.has(value)).length
    const coverage = requirementMode === 'required' ? Number(matched > 0) : matched / wantedSet.size
    scores.push(coverage)
    if (coverage > 0) reasons.push(`Matches the opportunity's ${dimension} requirements.`)
    else if (eligibility !== 'ineligible') eligibilityReasons.push(`The opportunity's ${dimension} requirements do not match your profile.`)
    if (coverage === 0 && requirementMode === 'required') eligibility = 'ineligible'
    // All fields in a required constraint are mandatory; alternatives within one field remain acceptable.
  }
  if (Object.hasOwn(constraint, 'workMode')) {
    const mode = constraint.workMode
    if (!['remote-required', 'remote-allowed', 'on-site'].includes(mode as string)) return fail('The opportunity work mode could not be validated.')
    if (mode === 'remote-allowed') {
      reasons.push('The opportunity accepts remote work.')
    } else if (mode === 'remote-required') {
      if (typeof location?.remoteAvailable !== 'boolean') {
        hasMissingEvidence = true
        if (requirementMode === 'required') {
          eligibility = 'unconfirmed'
          eligibilityReasons.push('Your remote-work capability is not stated.')
        }
      } else {
        scores.push(Number(location.remoteAvailable))
        if (location.remoteAvailable) reasons.push('Your profile confirms remote-work availability.')
        else {
          if (requirementMode === 'required') eligibility = 'ineligible'
          eligibilityReasons.push('The opportunity requires remote work, which your profile does not list.')
        }
      }
    } else if (mode === 'on-site') {
      if (typeof location?.onSiteAvailable === 'boolean') {
        scores.push(Number(location.onSiteAvailable))
        if (location.onSiteAvailable) reasons.push('Your profile confirms on-site availability.')
        else {
          if (requirementMode === 'required') eligibility = 'ineligible'
          eligibilityReasons.push('The opportunity requires on-site work, which your profile does not list.')
        }
      } else {
        hasMissingEvidence = true
        if (requirementMode === 'required') {
          eligibility = 'unconfirmed'
          eligibilityReasons.push('Your on-site availability is not stated.')
        }
      }
    }
  }
  if (scores.some(score => score === 0) && requirementMode === 'required') eligibility = 'ineligible'
  if (eligibility === 'ineligible') return { ...pass(0, reasons), eligibility, eligibilityReasons: [...new Set(eligibilityReasons)] }
  if (hasMissingEvidence) return { ...missing(eligibilityReasons[0] ?? 'Location evidence is incomplete.', requirementMode === 'required'), reasons, eligibilityReasons: [...new Set(eligibilityReasons)] }
  if (!scores.length) return noFactor()
  return { ...pass(scores.reduce((sum, value) => sum + value, 0) / scores.length, [...new Set(reasons)]), eligibility,
    eligibilityReasons: [...new Set(eligibilityReasons)] }
}

export function calculateLocationCompatibility(campaign: MatchCampaign, creator: MatchCreator, evidence?: CreatorOpportunityEvidence): MatchFactorResult {
  evidence = evidenceForCreator(evidence, creator.id)
  const criteria = campaign.opportunityCriteria?.location
  if (criteria) {
    if (!criterionObject(criteria)) return fail('The opportunity location requirements could not be validated.')
    if (Object.keys(criteria).some(key => !['required', 'preferred'].includes(key))) return fail('The opportunity location requirements contain unsupported fields.')
    const typed = criteria as LocationCriteria
    const parts: MatchFactorResult[] = []
    if (Object.hasOwn(criteria, 'required')) {
      if (!criterionObject(typed.required)) return fail('The required location criteria could not be validated.')
      parts.push(scoreLocationConstraint(typed.required, 'required', creator, evidence))
    }
    if (Object.hasOwn(criteria, 'preferred')) {
      if (!criterionObject(typed.preferred)) return fail('The preferred location criteria could not be validated.')
      parts.push(scoreLocationConstraint(typed.preferred, 'preferred', creator, evidence))
    }
    const applicableParts = parts.filter(part => part.applicable)
    if (!applicableParts.length) return noFactor()
    const reasons = applicableParts.flatMap(part => part.reasons)
    const eligibilityReasons = applicableParts.flatMap(part => part.eligibilityReasons)
    const ineligible = applicableParts.some(part => part.eligibility === 'ineligible')
    const unconfirmed = applicableParts.some(part => part.eligibility === 'unconfirmed')
    if (applicableParts.some(part => part.state === 'invalid')) return fail('The opportunity location requirements or creator location evidence could not be validated.')
    if (ineligible) return { ...pass(0, reasons), eligibility: 'ineligible', eligibilityReasons: [...new Set(eligibilityReasons)] }
    if (applicableParts.some(part => part.score === null)) return { ...missing(eligibilityReasons[0] ?? 'Location evidence is incomplete.', unconfirmed), reasons, eligibilityReasons: [...new Set(eligibilityReasons)] }
    const validScores = applicableParts.filter(part => part.score !== null).map(part => part.score!)
    if (unconfirmed || !validScores.length) return { ...missing(eligibilityReasons[0] ?? 'Location evidence is incomplete.', true), reasons, eligibilityReasons: [...new Set(eligibilityReasons)] }
    return { ...pass(validScores.reduce((a, b) => a + b, 0) / validScores.length, reasons), eligibilityReasons }
  }

  const city = norm(campaign.city)
  if (!city) return noFactor()
  const creatorCity = norm(creator.city)
  if (creatorCity && creatorCity === city) return pass(1, [`Located in your selected city, ${campaign.city}.`])
  // Legacy city listings contain no remote or geographic exclusion rule. Preserve this as unknown.
  return missing('The listing has no rule for remote work or cross-city eligibility.')
}

function audienceKey(dimension: AudienceDimension, raw: string): string | null {
  const identity = categoryIdentity(dimension, raw)
  if (!identity || !identity.recognized || identity.kind !== 'known') return null
  return identity.id.toLocaleLowerCase('en-IN')
}

export function calculateAudienceCompatibility(input: {
  criteria?: OpportunityCriteria['audience']
  legacyCountry?: string
  legacyAgeGroups?: readonly string[]
  evidence?: CreatorOpportunityEvidence['audience']
  creatorId: string
  asOf: string
  allowSimulatedEvidence?: boolean
  analyticsProvenanceConflict?: boolean
}): MatchFactorResult {
  if (input.criteria !== undefined && (!criterionObject(input.criteria)
      || Object.keys(input.criteria).some(key => !['country', 'city', 'age'].includes(key)))) return fail('Audience targeting requirements could not be validated.')
  if (input.legacyCountry !== undefined && typeof input.legacyCountry !== 'string') return fail('The legacy target country could not be validated.')
  if (input.legacyAgeGroups !== undefined && !Array.isArray(input.legacyAgeGroups)) return fail('The legacy age targets could not be validated.')
  const targets: Partial<Record<AudienceDimension, AudienceTarget>> = { ...(input.criteria ?? {}) }
  if (!targets.country && input.legacyCountry?.trim()) targets.country = { mode: 'preferred', targets: [input.legacyCountry] }
  if (!targets.age && input.legacyAgeGroups?.length) targets.age = { mode: 'preferred', targets: input.legacyAgeGroups }
  const dimensions = (['country', 'city', 'age'] as const).filter(dimension => targets[dimension] !== undefined)
  if (!dimensions.length) return noFactor()
  if (input.analyticsProvenanceConflict) return incompatible('Audience evidence cannot be combined with another analytics provenance in the same match.')
  const evidence = input.evidence
  if (!evidence) return missing('No permitted audience breakdown is available for the requested audience criteria.', dimensions.some(d => targets[d]?.mode === 'required'))
  if (!criterionObject(evidence) || typeof evidence.accountId !== 'string' || evidence.accountId !== input.creatorId
      || evidence.population !== 'followers' || !criterionObject(evidence.dimensions)
      || !['measured', 'derived', 'simulated'].includes(evidence.provenance)) return fail('Audience evidence belongs to a different account or population, or its data contract is invalid.')
  if (evidence.provenance === 'simulated' && !input.allowSimulatedEvidence) return missing('Simulated audience evidence is not used for this Creator account.', dimensions.some(d => targets[d]?.mode === 'required'))
  const asOfDay = dayNumber(input.asOf)
  if (!Number.isFinite(asOfDay)) return fail('The audience comparison date is invalid.')
  const scores: number[] = []
  const reasons: string[] = []
  const eligibilityReasons: string[] = []
  let missingState: FactorEvidenceState = 'missing'
  let eligibility: FactorEligibility = 'eligible'
  for (const dimension of dimensions) {
    const target = targets[dimension]!
    if (!criterionObject(target) || !['required', 'preferred'].includes(target.mode)) return fail('Audience targeting requirements could not be validated.')
    const requested = names(target.targets)
    if (!requested.valid || !requested.values.length) return fail('Audience target groups could not be validated.')
    if (target.mode === 'required' && !numeric(target.minimumShare, Number.EPSILON, 1)) return fail('A required audience target needs a minimum share between zero and one.')
    if (target.minimumShare !== undefined && !numeric(target.minimumShare, Number.EPSILON, 1)) return fail('An audience minimum share is invalid.')
    const rows = evidence.dimensions[dimension]
    if (!rows || !criterionObject(rows) || rows.state !== 'available') {
      const rowState = rows && criterionObject(rows) ? rows.state : 'invalid'
      missingState = rowState === 'stale' ? 'stale' : rowState === 'invalid' || !['not-collected', 'withheld', 'stale', 'invalid'].includes(rowState as string) ? 'invalid' : 'missing'
      if (target.mode === 'required') eligibility = 'unconfirmed'
      eligibilityReasons.push(rowState === 'stale'
        ? 'The available audience breakdown is older than the rolling 60-day evidence window.'
        : 'Fresh audience evidence is unavailable for one or more required target groups.')
      continue
    }
    if (typeof rows.complete !== 'boolean' || !criterionObject(rows.shares)) return fail('Audience completeness or share metadata could not be validated.')
    const freshness = withinFreshness(rows.observedOn, input.asOf, retention)
    if (freshness !== 'fresh') {
      missingState = freshness === 'stale' ? 'stale' : 'invalid'
      if (target.mode === 'required') eligibility = 'unconfirmed'
      eligibilityReasons.push(freshness === 'stale' ? 'The audience breakdown is stale.' : 'The audience breakdown date is invalid or in the future.')
      continue
    }
    const targetIds = requested.values.map(value => audienceKey(dimension, value))
    if (targetIds.some(value => value === null)) return fail(`The requested audience ${dimension} could not be normalized.`)
    const shares = rows.shares
    if (!shares || typeof shares !== 'object' || Object.keys(shares).length > 200) return fail('Audience share evidence could not be validated or exceeds the supported category limit.')
    let totalShare = 0
    for (const [id, share] of Object.entries(shares)) {
      const canonicalId = audienceKey(dimension, id.startsWith(`${dimension}:`) ? id.slice(dimension.length + 1) : '')
      if (!id || id.length > 160 || canonicalId !== id.toLocaleLowerCase('en-IN') || !numeric(share, 0, 1)) return fail('Audience share evidence must contain canonical identifiers and finite shares between zero and one.')
      totalShare += share
    }
    if (totalShare > 1.000001) return fail('Audience shares exceed the follower population total.')
    let selected = 0
    let unknownTarget = false
    for (const id of targetIds as string[]) {
      const value = shares[id]
      if (value === undefined) {
        if (!rows.complete) unknownTarget = true
      } else if (!numeric(value, 0, 1)) return fail('Audience share evidence must be finite and between zero and one.')
      else selected += value
    }
    if (unknownTarget) {
      missingState = 'missing'
      if (target.mode === 'required') eligibility = 'unconfirmed'
      eligibilityReasons.push('The audience report is partial, so an unlisted target group cannot be treated as zero.')
      continue
    }
    const observedShare = Math.min(1, selected)
    const belowRequiredMinimum = target.mode === 'required' && observedShare < target.minimumShare!
    const score = belowRequiredMinimum ? 0 : target.minimumShare === undefined ? observedShare : Math.min(1, observedShare / target.minimumShare)
    scores.push(score)
    reasons.push(`${dimension[0].toUpperCase()}${dimension.slice(1)} target groups account for ${(observedShare * 100).toFixed(1)}% of the reported follower audience.`)
    if (belowRequiredMinimum) {
      eligibility = 'ineligible'
      eligibilityReasons.push(`The required ${dimension} audience share is below ${(target.minimumShare! * 100).toFixed(1)}%.`)
    }
  }
  if (eligibility === 'ineligible') return { ...pass(0, reasons), eligibility, eligibilityReasons }
  if (scores.length !== dimensions.length) return { ...missing('One or more requested audience dimensions have insufficient compatible evidence.', eligibility === 'unconfirmed', missingState), reasons, eligibilityReasons: [...new Set(eligibilityReasons)] }
  return { ...pass(scores.reduce((a, b) => a + b, 0) / scores.length, reasons), eligibilityReasons }
}

function evidenceForMetric(records: readonly PerformanceMetricEvidence[], metric: PerformanceMetricEvidence['metric'], creatorId: string,
  criterion: FollowerMinimum | WindowedMetricMinimum, asOf: string): { evidence: PerformanceMetricEvidence | null; state: FactorEvidenceState; reason?: string } {
  if (!Array.isArray(records) || records.length > 128) return { evidence: null, state: 'invalid', reason: 'Performance evidence could not be validated or exceeds the supported record limit.' }
  if (!validDate(asOf)) return { evidence: null, state: 'invalid', reason: 'The performance comparison date is invalid.' }
  const matching = records.filter(record => record && typeof record === 'object' && record.metric === metric && record.accountId === creatorId)
  if (!matching.length) return { evidence: null, state: 'missing', reason: `No compatible ${metric} observation is available.` }
  const windowed = metric !== 'followers'
  const expectedScope = windowed ? (criterion as WindowedMetricMinimum).scope : undefined
  const exact = matching.filter(record => {
    if (!windowed) return record.metric === 'followers'
    if (record.metric === 'followers') return false
    const windowDays = (criterion as WindowedMetricMinimum).windowDays
    return record.windowDays === windowDays && (expectedScope === undefined || record.scope === expectedScope)
  })
  if (!exact.length) return { evidence: null, state: 'incompatible', reason: `No ${metric} observation matches the requested measurement window or scope.` }
  const valid = exact.flatMap(record => {
    const valueValid = numeric(record.value) && (metric === 'engagementPerReach' || Number.isSafeInteger(record.value))
    if (!valueValid) return []
    if (!validDate(record.observedOn)) return []
    if (record.provenance === 'simulated' || record.provenance === 'measured' || record.provenance === 'derived') {
      if (windowed) {
        if (record.metric === 'followers' || !validDate(record.windowStart) || !validDate(record.windowEndExclusive)
          || ![7, 14, 30, 60].includes(record.windowDays as number)
          || dayNumber(record.windowEndExclusive) - dayNumber(record.windowStart) !== record.windowDays
          || record.windowDays !== (criterion as WindowedMetricMinimum).windowDays
          || !['organic', 'organic-and-paid', 'unknown'].includes(record.scope)) return []
        const asOfDay = dayNumber(asOf)
        const start = dayNumber(record.windowStart), end = dayNumber(record.windowEndExclusive), observed = dayNumber(record.observedOn)
        if (end > asOfDay || start < asOfDay - retention || observed < start || observed >= end) return []
      }
      return [record]
    }
    return []
  })
  if (!valid.length) return { evidence: null, state: 'invalid', reason: `${metric} evidence has invalid values, dates, scope or measurement-window metadata.` }
  const maxAgeDays = maxAge(criterion.maxAgeDays)
  if (maxAgeDays === null) return { evidence: null, state: 'invalid', reason: `${metric} freshness limit must be from zero to 60 days.` }
  const fresh = valid.filter(record => withinFreshness(record.observedOn, asOf, maxAgeDays) === 'fresh')
  if (!fresh.length) return { evidence: null, state: valid.some(record => withinFreshness(record.observedOn, asOf, maxAgeDays) === 'stale') ? 'stale' : 'invalid', reason: `${metric} evidence is stale or dated after the comparison date.` }
  const newestDay = Math.max(...fresh.map(record => dayNumber(record.observedOn!)))
  const newest = fresh.filter(record => dayNumber(record.observedOn!) === newestDay)
  if (newest.some(record => record.value !== newest[0].value)) return { evidence: null, state: 'invalid', reason: `Conflicting ${metric} observations share the same date and window.` }
  return { evidence: newest[0], state: 'available' }
}

export function calculatePerformanceCompatibility(input: {
  criteria?: OpportunityCriteria['performance']
  evidence?: readonly PerformanceMetricEvidence[]
  creatorId: string
  asOf: string
  allowSimulatedEvidence?: boolean
  analyticsProvenanceConflict?: boolean
}): MatchFactorResult {
  const criteria = input.criteria
  if (criteria === undefined) return noFactor()
  if (!criterionObject(criteria) || Object.keys(criteria).some(key => !['followers', 'reach', 'engagementPerReach'].includes(key))) return fail('Performance requirements could not be validated.')
  if (!Object.keys(criteria).length) return noFactor()
  if (input.analyticsProvenanceConflict) return incompatible('Performance evidence cannot be combined with another analytics provenance in the same match.')
  const requirements: { metric: 'followers' | 'reach' | 'engagementPerReach'; value: FollowerMinimum | WindowedMetricMinimum }[] = []
  for (const metric of ['followers', 'reach', 'engagementPerReach'] as const) {
    const value = criteria[metric]
    if (value === undefined) continue
    if (!criterionObject(value) || !numeric(value.minimum, Number.EPSILON) || (value.mode !== 'required' && value.mode !== 'preferred')) return fail(`The ${metric} minimum is invalid.`)
    const followerMaximum = metric === 'followers' ? (value as unknown as FollowerMinimum).maximum : undefined
    if (metric === 'followers' && followerMaximum !== undefined && (!Number.isSafeInteger(followerMaximum) || followerMaximum < value.minimum)) return fail('The follower maximum must be a whole-number count at or above the minimum.')
    if (maxAge(value.maxAgeDays) === null) return fail(`The ${metric} freshness limit must be from zero to 60 days.`)
    if (metric === 'followers' && !Number.isSafeInteger(value.minimum)) return fail('The follower minimum must be a safe integer count.')
    if (metric !== 'followers' && value.scope !== undefined && !['organic', 'organic-and-paid', 'unknown'].includes(value.scope as string)) return fail(`The ${metric} paid-scope requirement is invalid.`)
    if (metric !== 'followers' && ![7, 14, 30, 60].includes((value as unknown as WindowedMetricMinimum).windowDays)) return fail(`The ${metric} measurement window is invalid.`)
    requirements.push({ metric, value: value as unknown as FollowerMinimum | WindowedMetricMinimum })
  }
  if (!requirements.length) return noFactor()
  const scores: number[] = []
  const reasons: string[] = []
  const eligibilityReasons: string[] = []
  let eligibility: FactorEligibility = 'eligible'
  let missingState: FactorEvidenceState = 'missing'
  let expectedProvenance: string | null = null
  for (const requirement of requirements) {
    const found = evidenceForMetric(input.evidence ?? [], requirement.metric, input.creatorId, requirement.value, input.asOf)
    if (!found.evidence) {
      missingState = found.state
      if (requirement.value.mode === 'required') eligibility = 'unconfirmed'
      eligibilityReasons.push(found.reason ?? `A fresh compatible ${requirement.metric} observation is unavailable.`)
      continue
    }
    const evidence = found.evidence
    if (evidence.provenance === 'simulated' && !input.allowSimulatedEvidence) {
      missingState = 'missing'
      if (requirement.value.mode === 'required') eligibility = 'unconfirmed'
      eligibilityReasons.push('Simulated performance evidence is not used for this Creator account.')
      continue
    }
    const mode = evidence.provenance === 'simulated' ? 'simulated' : 'measured'
    if (expectedProvenance && expectedProvenance !== mode) return incompatible('Performance records mix simulated and measured analytics.')
    expectedProvenance = mode
    const followerMaximum = requirement.metric === 'followers' ? (requirement.value as FollowerMinimum).maximum : undefined
    const aboveMaximum = requirement.metric === 'followers' && followerMaximum !== undefined && evidence.value! > followerMaximum
    const fit = aboveMaximum ? 0 : Math.min(1, evidence.value! / requirement.value.minimum)
    scores.push(fit)
    const evidenceWindow = evidence.metric === 'followers' ? null : evidence.windowDays
    const valueText = requirement.metric === 'followers' ? `${evidence.value!.toLocaleString('en-IN')} followers`
      : requirement.metric === 'reach' ? `${evidence.value!.toLocaleString('en-IN')} accounts reached over ${evidenceWindow} days`
        : `${evidence.value!.toFixed(1)}% interactions per reach over ${evidenceWindow} days`
    reasons.push(aboveMaximum ? `Current follower evidence exceeds the requested maximum (${valueText}).`
      : fit >= 1 ? `Meets the requested ${requirement.metric} minimum with ${valueText}.` : `Current ${requirement.metric} evidence is ${Math.round(fit * 100)}% of the requested minimum (${valueText}).`)
    if (requirement.value.mode === 'required' && (fit < 1 || aboveMaximum)) {
      eligibility = 'ineligible'
      eligibilityReasons.push(`The required ${requirement.metric} minimum is not met.`)
    }
  }
  if (eligibility === 'ineligible') return { ...pass(0, reasons), eligibility, eligibilityReasons }
  if (scores.length !== requirements.length) return { ...missing('Fresh, account-matched performance evidence is incomplete.', eligibility === 'unconfirmed', missingState), reasons, eligibilityReasons: [...new Set(eligibilityReasons)] }
  return { ...pass(scores.reduce((sum, value) => sum + value, 0) / scores.length, reasons), eligibilityReasons }
}

function validRange(value: unknown): value is CompensationRange | CreatorCompensationPreference {
  if (!criterionObject(value)) return false
  const row = value as Record<string, unknown>
  return typeof row.currency === 'string' && /^[A-Za-z]{3}$/.test(row.currency)
    && (row.basis === 'per-creator' || row.basis === 'per-deliverable')
    && (row.minimum === undefined || numeric(row.minimum))
    && (row.maximum === undefined || numeric(row.maximum))
    && (row.minimum !== undefined || row.maximum !== undefined)
    && !(row.minimum !== undefined && row.maximum !== undefined && Number(row.minimum) > Number(row.maximum))
    && (!('mode' in row) || row.mode === 'required' || row.mode === 'preferred')
}

function compensationFit(offer: CompensationRange, preference: CreatorCompensationPreference): number | null {
  const offerMin = offer.minimum ?? 0
  const offerMax = offer.maximum ?? Number.POSITIVE_INFINITY
  const creatorMin = preference.minimum ?? 0
  const creatorMax = preference.maximum ?? Number.POSITIVE_INFINITY
  if (offerMax < creatorMin || offerMin > creatorMax) return 0
  if (offerMin >= creatorMin && offerMax <= creatorMax) return 1
  if (offerMin === offerMax) return 1
  if (!Number.isFinite(offerMax)) return null
  const overlap = Math.max(0, Math.min(offerMax, creatorMax) - Math.max(offerMin, creatorMin))
  return Math.min(1, overlap / (offerMax - offerMin))
}

export function calculateBudgetCompatibility(campaign: MatchCampaign, creatorId: string, evidence?: CreatorOpportunityEvidence): MatchFactorResult {
  evidence = evidenceForCreator(evidence, creatorId)
  const offer = campaign.opportunityCriteria?.compensation
  if (offer === undefined) {
    if (campaign.opportunityCriteria && Object.hasOwn(campaign.opportunityCriteria, 'compensation')) return fail('The per-creator compensation requirements could not be validated.')
    // A total campaign budget does not reveal creator-level compensation; keep the factor unknown.
    return numeric(campaign.budget, Number.EPSILON) ? missing('The listing does not state a per-creator compensation range.') : noFactor()
  }
  if (!validRange(offer)) return fail('The per-creator compensation range could not be validated.')
  const preference = evidence?.compensationPreference
  if (!preference) return missing('Your compensation preference is not available for comparison.', offer.mode === 'required')
  if (!validRange(preference)) return fail('Your compensation preference could not be validated.')
  if (norm(offer.currency) !== norm(preference.currency) || offer.basis !== preference.basis) return incompatible('Compensation currency or payment basis differs, so the ranges cannot be compared.')
  const fit = compensationFit(offer, preference)
  if (fit === null) return missing('The per-creator compensation range is too open-ended to estimate a reliable overlap.', offer.mode === 'required')
  if (fit === 0 && offer.mode === 'required') return { ...pass(0), eligibility: 'ineligible', eligibilityReasons: ['The creator compensation range does not overlap your required preference.'] }
  return pass(fit, [fit === 1
    ? `The ${offer.currency.toUpperCase()} ${offer.basis === 'per-creator' ? 'per-creator' : 'per-deliverable'} compensation range fits your stated preference.`
    : `Part of the ${offer.currency.toUpperCase()} compensation range overlaps your stated preference.`])
}

