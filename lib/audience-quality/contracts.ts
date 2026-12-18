// CR07 audience-quality contracts. A thin composition layer over C01 (growth), C02 (audience), C03 (engagement) and
// C04 (content) results. It assesses evidence; it never classifies followers as genuine, automated or purchased.
import type { Context as GrowthContext } from '../growth/contracts.ts'
import type { AudienceProfile } from '../audience/contracts.ts'
import type { EngagementProfile } from '../engagement/contracts.ts'
import type { ContentProfile } from '../content-intelligence/contracts.ts'
import { dayNumber, isoDay, periods, retention, type Period } from '../growth/contracts.ts'
export { dayNumber, isoDay, periods, retention, type Period }
export const definitionVersion = 'cr07-quality-v1' as const
export const authenticityStatus = 'Not independently assessable from available aggregate data.'
export type Provenance = 'measured' | 'simulated'
/** Creator-supplied context. A statement by the creator, not independent verification. */
export interface ContextEvent { date: string; kind: 'sponsored' | 'collaboration' | 'promotion' | 'media-coverage' | 'other'; note: string; source: 'creator-provided' }
export interface QualityProfile {
  account: string
  provenance: Provenance
  label: string
  growth: { context: GrowthContext; records: readonly unknown[] } | null
  audience: AudienceProfile | null
  engagement: EngagementProfile | null
  content: ContentProfile | null
  events: readonly unknown[]
  /** Previously reported figures without source records; shown as notes only. */
  notes?: readonly string[]
}
export const dimensions = ['growth', 'composition', 'engagement', 'data'] as const
export type Dimension = typeof dimensions[number]
export const dimensionLabels: Record<Dimension, string> = { growth: 'Growth consistency', composition: 'Audience composition', engagement: 'Engagement distribution', data: 'Data completeness and compatibility' }
export const states = ['available', 'no-unusual', 'investigate', 'insufficient', 'incompatible', 'unavailable', 'invalid'] as const
export type IndicatorState = typeof states[number]
export const stateLabels: Record<IndicatorState, string> = {
  available: 'Available', 'no-unusual': 'No unusual pattern detected within evaluated observations', investigate: 'Observation worth investigating',
  insufficient: 'Insufficient data', incompatible: 'Incompatible observations', unavailable: 'Unavailable', invalid: 'Invalid input',
}
/** check: a screening rule that can flag an observation. descriptive: context only, never a flag. coverage: data completeness. */
export type IndicatorKind = 'check' | 'descriptive' | 'coverage'
export interface Indicator {
  id: string
  version: typeof definitionVersion
  dimension: Dimension
  /** Correlated indicators share a family; summaries count families, not indicators. */
  family: string
  kind: IndicatorKind
  account: string
  metric: string
  definition: string
  algorithm: string
  window: string
  baseline: string | null
  evidence: { label: string; value: string }[]
  values: Record<string, number | null>
  sampleCount: number | null
  coverage: number | null
  provenance: string
  collectedAt: string | null
  state: IndicatorState
  /** Descriptive context that is worth a creator's attention but is not an investigation flag. */
  notable: boolean
  interpretation: string
  alternatives: string[]
  limitations: string[]
  action: string
}
/** Product screening settings. None of these is a calibrated probability or significance threshold. */
export const qualityConfig = {
  zConstant: 0.67448975,
  zThreshold: 3.5,
  minBaseline: 10,
  maxBaseline: 28,
  reconciliationTolerance: { absolute: 2, relative: 0.01 },
  compositionNotableTv: 0.25,
  compositionChangeTv: 0.15,
  concentrationNotable: 0.5,
  highPerformingPercentile: 75,
  maxFindings: 4,
  maxRecords: 20000,
} as const
export const eventKinds = ['sponsored', 'collaboration', 'promotion', 'media-coverage', 'other'] as const
