import type { AudienceProfile } from '../audience/contracts.ts'
import type { ContentProfile, MediaFormat } from '../content-intelligence/contracts.ts'
import type { MatchCampaign, MatchCreator } from '../opportunity-factors.ts'
import type { OpportunityEvaluationInput } from '../opportunity-intelligence.ts'

export const families = ['geography', 'audience', 'topic', 'format', 'language', 'commercial'] as const
export type Family = typeof families[number]
export const metrics = ['engagement', 'reach', 'views', 'saves', 'shares'] as const
export type Metric = typeof metrics[number]
export type Scope = 'organic' | 'organic-and-paid'
export type Mode = 'account' | 'example'
export type Selector = { family: Family; dimension: string; key: string; label: string }
export type Window = { start: string; end: string } // inclusive start, exclusive end
export type Identity = { ownerId: string; accountId: string; mode: Mode }
export type Bound<T> = { ownerId: string; accountId: string; value: T }
export type Classification = {
  mediaId: string
  // One explicit primary classification per dimension. C04 category and format are canonical.
  dimension: 'city' | 'country' | 'age' | 'gender' | 'language'
  label: string
  definition: string
}
export type Interest = {
  dimension: Classification['dimension'] | 'topic'
  label: string
  definition: string
  population: 'explicit-interest'
  window: Window
  observedAt: string
  provenance: 'measured' | 'simulated'
  share: number
  scope: Scope
  format: MediaFormat
}
export type Demand = {
  campaign: MatchCampaign
  provenance: 'verified-platform' | 'fictional' | 'controlled-example'
  access: 'creator-visible' | 'private'
  scope: string
  observedOn: string
  // An archived, explicit listing snapshot for a comparable earlier period.
  period: Window
}
export type Capabilities = Partial<Record<'topic' | 'language' | 'format', readonly string[]>>
export type Inputs = {
  identity: Identity
  actorId: string
  role: 'creator' | 'brand'
  now: string
  asOf: string
  connected: boolean
  audience?: Bound<AudienceProfile>
  content?: Bound<{ profile: ContentProfile; provider: string; apiVersion: string | null }>
  classifications?: Bound<readonly Classification[]>
  interest?: Bound<readonly Interest[]>
  capabilities?: Bound<Capabilities>
  interests?: readonly { family: 'topic' | 'language' | 'geography'; dimension: string; label: string }[]
  demand?: Bound<{ scope: string; current: Window; prior?: Window; records: readonly Demand[];
    priorComplete?: boolean; creator: MatchCreator; matching?: Omit<OpportunityEvaluationInput, 'today'> }>
  metric?: Metric
  scope?: Scope
  age?: 24 | 168
}
export const familyLabels: Record<Family, string> = {
  geography: 'Geography', audience: 'Audience segments', topic: 'Content topics', format: 'Content formats',
  language: 'Languages', commercial: 'CCB campaign demand',
}
export type EvidenceState = 'supported' | 'missing' | 'invalid' | 'stale' | 'inapplicable'
export type Grade = 'Supported opportunity' | 'Promising, limited evidence' | 'Exploratory hypothesis' | 'Insufficient evidence' | 'Incompatible opportunity'
export type Policy = { k: number; liftScale: number; minimumCoverage: number; limitedPosts: number; supportedPosts: number; baselinePosts: number }
export const policyVersion = 1
export const defaultPolicy: Policy = Object.freeze({ k: 5, liftScale: 0.50, minimumCoverage: 0.60, limitedPosts: 3, supportedPosts: 5, baselinePosts: 5 })
export const limits = { audienceDatasets: 200, observations: 10000, candidatesPerFamily: 24, demand: 2000, interactions: 150 } as const
export const stable = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0
export const clean = (x: unknown) => typeof x === 'string' && x.length <= 120 && !/[\p{Cc}\p{Cf}]/u.test(x)
  ? x.normalize('NFC').trim().replace(/\s+/g, ' ') : ''
export const normalized = (x: unknown) => clean(x).toLowerCase()
export const isFraction = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1
export const candidateId = (s: Selector) => JSON.stringify([s.family, s.dimension, s.key])
export const isOwner = (x: Identity, actorId: string, role: Inputs['role']) =>
  role === 'creator' && Boolean(clean(x?.ownerId) && clean(x?.accountId)) && x.ownerId === actorId
export const bound = <T>(x: Bound<T> | undefined, identity: Identity): T | undefined =>
  x?.ownerId === identity.ownerId && x.accountId === identity.accountId ? x.value : undefined
