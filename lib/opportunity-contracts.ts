export type RequirementMode = 'required' | 'preferred'
export type AnalyticsProvenance = 'measured' | 'derived' | 'simulated'
export type AudienceDimension = 'country' | 'city' | 'age'
export type EvidenceDimension = 'country' | 'city' | 'age'
export type MeasurementWindowDays = 7 | 14 | 30 | 60

export interface AttributeCriteria {
  /** Alternative accepted values by default. */
  required?: readonly string[]
  /** Desired values use directional set coverage: matches / requested values. */
  preferred?: readonly string[]
  requiredMode?: 'any' | 'all'
}

export type AudienceTarget =
  | { mode: 'required'; targets: readonly string[]; minimumShare: number }
  | { mode: 'preferred'; targets: readonly string[]; minimumShare?: number }

export type LocationConstraint = {
  cities?: readonly string[]
  states?: readonly string[]
  countries?: readonly string[]
  /** remote-required needs an affirmative creator capability; on-site needs a location match. */
  workMode?: 'remote-required' | 'remote-allowed' | 'on-site'
}

export interface LocationCriteria {
  required?: LocationConstraint
  preferred?: LocationConstraint
}

export interface FollowerMinimum {
  minimum: number
  maximum?: number
  mode: RequirementMode
  maxAgeDays?: number
}

export interface WindowedMetricMinimum {
  minimum: number
  mode: RequirementMode
  windowDays: MeasurementWindowDays
  maxAgeDays?: number
  scope?: 'organic' | 'organic-and-paid' | 'unknown'
}

export interface PerformanceCriteria {
  followers?: FollowerMinimum
  reach?: WindowedMetricMinimum
  /** C03's canonical interactions-per-reach percentage; it may exceed 100%. */
  engagementPerReach?: WindowedMetricMinimum
}

export interface CompensationRange {
  currency: string
  basis: 'per-creator' | 'per-deliverable'
  minimum?: number
  maximum?: number
  mode: RequirementMode
}

export interface OpportunityCriteria {
  categories?: AttributeCriteria
  skills?: AttributeCriteria
  formats?: AttributeCriteria
  languages?: AttributeCriteria
  location?: LocationCriteria
  audience?: Partial<Record<AudienceDimension, AudienceTarget>>
  performance?: PerformanceCriteria
  compensation?: CompensationRange
}

export type AudienceEvidenceState = 'available' | 'not-collected' | 'withheld' | 'stale' | 'invalid'

export interface AudienceDimensionEvidence {
  state: AudienceEvidenceState
  observedOn: string | null
  complete: boolean
  /** Population shares in [0,1], keyed by canonical dimension identifiers. */
  shares: Readonly<Record<string, number>>
}

export interface CreatorAudienceEvidence {
  accountId: string
  provenance: AnalyticsProvenance
  population: 'followers'
  dimensions: Partial<Record<EvidenceDimension, AudienceDimensionEvidence>>
}

export interface FollowerMetricEvidence {
  metric: 'followers'
  accountId: string
  provenance: AnalyticsProvenance
  value: number | null
  observedOn: string | null
}

export interface WindowedMetricEvidence {
  metric: 'reach' | 'engagementPerReach'
  accountId: string
  provenance: AnalyticsProvenance
  value: number | null
  windowStart: string | null
  windowEndExclusive: string | null
  windowDays: MeasurementWindowDays | null
  observedOn: string | null
  scope: 'organic' | 'organic-and-paid' | 'unknown'
}

export type PerformanceMetricEvidence = FollowerMetricEvidence | WindowedMetricEvidence

export interface CreatorLocationEvidence {
  city?: string
  state?: string
  country?: string
  remoteAvailable?: boolean
  onSiteAvailable?: boolean
}

export interface CreatorCompensationPreference {
  currency: string
  basis: 'per-creator' | 'per-deliverable'
  minimum?: number
  maximum?: number
}

/** Optional, account-bound inputs assembled from declared profile fields and validated analytics adapters. */
export interface CreatorOpportunityEvidence {
  accountId: string
  categories?: readonly string[]
  skills?: readonly string[]
  supportedFormats?: readonly string[]
  languages?: readonly string[]
  location?: CreatorLocationEvidence
  audience?: CreatorAudienceEvidence
  performance?: readonly PerformanceMetricEvidence[]
  compensationPreference?: CreatorCompensationPreference
}

function safeNames(value: unknown): readonly string[] | null {
  if (!Array.isArray(value) || value.length > 40 || !value.every(item => typeof item === 'string' && item.trim().length > 0 && item.length <= 160)) return null
  return [...new Set(value.map(item => (item as string).normalize('NFC').trim().replace(/\s+/g, ' ')))]
}

function safeAttributes(value: unknown): AttributeCriteria | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const row = value as Record<string, unknown>
  if (Object.keys(row).some(key => !['required', 'preferred', 'requiredMode'].includes(key))) return null
  if (row.requiredMode !== undefined && row.requiredMode !== 'any' && row.requiredMode !== 'all') return null
  const result: AttributeCriteria = {}
  if (row.required !== undefined) { const list = safeNames(row.required); if (!list || !list.length) return null; result.required = list }
  if (row.preferred !== undefined) { const list = safeNames(row.preferred); if (!list) return null; result.preferred = list }
  if (row.requiredMode !== undefined) result.requiredMode = row.requiredMode
  if (!result.required?.length && !result.preferred?.length) return null
  return result
}

function safeLocationConstraint(value: unknown): LocationConstraint | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const row = value as Record<string, unknown>
  if (Object.keys(row).some(key => !['cities', 'states', 'countries', 'workMode'].includes(key))) return null
  const result: LocationConstraint = {}
  for (const key of ['cities', 'states', 'countries'] as const) {
    if (row[key] !== undefined) { const list = safeNames(row[key]); if (!list || !list.length) return null; result[key] = list }
  }
  if (row.workMode !== undefined) {
    if (!['remote-required', 'remote-allowed', 'on-site'].includes(row.workMode as string)) return null
    result.workMode = row.workMode as LocationConstraint['workMode']
  }
  if (!Object.keys(result).length) return null
  return result
}

function safeAudienceTarget(value: unknown): AudienceTarget | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const row = value as Record<string, unknown>
  if (Object.keys(row).some(key => !['mode', 'targets', 'minimumShare'].includes(key))) return null
  const targets = safeNames(row.targets)
  if (!targets || !targets.length || (row.mode !== 'required' && row.mode !== 'preferred')) return null
  if (row.minimumShare !== undefined && (typeof row.minimumShare !== 'number' || !Number.isFinite(row.minimumShare) || row.minimumShare <= 0 || row.minimumShare > 1)) return null
  if (row.mode === 'required' && row.minimumShare === undefined) return null
  return row.mode === 'required'
    ? { mode: 'required', targets, minimumShare: row.minimumShare as number }
    : { mode: 'preferred', targets, ...(row.minimumShare === undefined ? {} : { minimumShare: row.minimumShare as number }) }
}

function safeMinimum(value: unknown, windowed: boolean): FollowerMinimum | WindowedMetricMinimum | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const row = value as Record<string, unknown>
  const allowed = windowed ? ['minimum', 'mode', 'windowDays', 'maxAgeDays', 'scope'] : ['minimum', 'maximum', 'mode', 'maxAgeDays']
  if (Object.keys(row).some(key => !allowed.includes(key)) || typeof row.minimum !== 'number' || !Number.isFinite(row.minimum) || row.minimum <= 0
      || (row.maximum !== undefined && (!Number.isSafeInteger(row.maximum) || Number(row.maximum) < Number(row.minimum)))
      || (row.mode !== 'required' && row.mode !== 'preferred')
      || (row.maxAgeDays !== undefined && (!Number.isInteger(row.maxAgeDays) || Number(row.maxAgeDays) < 0 || Number(row.maxAgeDays) > 60))) return null
  if (!windowed) return { minimum: row.minimum, ...(row.maximum === undefined ? {} : { maximum: row.maximum as number }), mode: row.mode, ...(row.maxAgeDays === undefined ? {} : { maxAgeDays: row.maxAgeDays as number }) }
  if (![7, 14, 30, 60].includes(row.windowDays as number)
      || (row.scope !== undefined && !['organic', 'organic-and-paid', 'unknown'].includes(row.scope as string))) return null
  return { minimum: row.minimum, mode: row.mode, windowDays: row.windowDays as MeasurementWindowDays,
    ...(row.maxAgeDays === undefined ? {} : { maxAgeDays: row.maxAgeDays as number }),
    ...(row.scope === undefined ? {} : { scope: row.scope as WindowedMetricMinimum['scope'] }) }
}

function safeCompensation(value: unknown): CompensationRange | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const row = value as Record<string, unknown>
  if (Object.keys(row).some(key => !['currency', 'basis', 'minimum', 'maximum', 'mode'].includes(key))
      || typeof row.currency !== 'string' || !/^[A-Za-z]{3}$/.test(row.currency)
      || (row.basis !== 'per-creator' && row.basis !== 'per-deliverable')
      || (row.mode !== 'required' && row.mode !== 'preferred')
      || (row.minimum === undefined && row.maximum === undefined)
      || (row.minimum !== undefined && (typeof row.minimum !== 'number' || !Number.isFinite(row.minimum) || row.minimum < 0))
      || (row.maximum !== undefined && (typeof row.maximum !== 'number' || !Number.isFinite(row.maximum) || row.maximum < 0))
      || (row.minimum !== undefined && row.maximum !== undefined && row.minimum > row.maximum)) return null
  return { currency: row.currency.toUpperCase(), basis: row.basis, mode: row.mode,
    ...(row.minimum === undefined ? {} : { minimum: row.minimum as number }),
    ...(row.maximum === undefined ? {} : { maximum: row.maximum as number }) }
}

/** Runtime boundary for optional campaign criteria read from local workspace state or imported records. */
export function normalizeOpportunityCriteria(value: unknown): OpportunityCriteria | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const row = value as Record<string, unknown>
  if (Object.keys(row).some(key => !['categories', 'skills', 'formats', 'languages', 'location', 'audience', 'performance', 'compensation'].includes(key))) return null
  const result: OpportunityCriteria = {}
  for (const key of ['categories', 'skills', 'formats', 'languages'] as const) {
    if (row[key] !== undefined) { const parsed = safeAttributes(row[key]); if (!parsed) return null; result[key] = parsed }
  }
  if (row.location !== undefined) {
    if (!row.location || typeof row.location !== 'object' || Array.isArray(row.location)) return null
    const location = row.location as Record<string, unknown>
    if (Object.keys(location).some(key => !['required', 'preferred'].includes(key))) return null
    const parsed: LocationCriteria = {}
    if (location.required !== undefined) { const item = safeLocationConstraint(location.required); if (!item) return null; parsed.required = item }
    if (location.preferred !== undefined) { const item = safeLocationConstraint(location.preferred); if (!item) return null; parsed.preferred = item }
    if (!Object.keys(parsed).length) return null
    result.location = parsed
  }
  if (row.audience !== undefined) {
    if (!row.audience || typeof row.audience !== 'object' || Array.isArray(row.audience)) return null
    const audience = row.audience as Record<string, unknown>
    if (Object.keys(audience).some(key => !['country', 'city', 'age'].includes(key))) return null
    const parsed: Partial<Record<AudienceDimension, AudienceTarget>> = {}
    for (const dimension of ['country', 'city', 'age'] as const) {
      if (audience[dimension] !== undefined) { const item = safeAudienceTarget(audience[dimension]); if (!item) return null; parsed[dimension] = item }
    }
    result.audience = parsed
  }
  if (row.performance !== undefined) {
    if (!row.performance || typeof row.performance !== 'object' || Array.isArray(row.performance)) return null
    const performance = row.performance as Record<string, unknown>
    if (Object.keys(performance).some(key => !['followers', 'reach', 'engagementPerReach'].includes(key))) return null
    const parsed: PerformanceCriteria = {}
    if (performance.followers !== undefined) { const item = safeMinimum(performance.followers, false); if (!item) return null; parsed.followers = item as FollowerMinimum }
    if (performance.reach !== undefined) { const item = safeMinimum(performance.reach, true); if (!item) return null; parsed.reach = item as WindowedMetricMinimum }
    if (performance.engagementPerReach !== undefined) { const item = safeMinimum(performance.engagementPerReach, true); if (!item) return null; parsed.engagementPerReach = item as WindowedMetricMinimum }
    result.performance = parsed
  }
  if (row.compensation !== undefined) { const parsed = safeCompensation(row.compensation); if (!parsed) return null; result.compensation = parsed }
  return result
}

