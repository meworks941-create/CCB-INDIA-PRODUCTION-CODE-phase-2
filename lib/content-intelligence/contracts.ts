// CR05 content contracts. Content metadata (what was published) and performance observations (cumulative
// snapshots, fixed-age snapshots or interval totals) are separate records. Engagement fields reuse C03 semantics.
import { basisLabels, components, dayNumber, dayStart, engagementConfig, formatLabels, isoDay, localDay, mediaFormats, paidScopes, periods, retention, scopeLabels,
  type Basis, type MediaFormat, type MetricValue, type PaidScope, type Period, type State, type Zone } from '../engagement/contracts.ts'
export { basisLabels, components, dayNumber, dayStart, engagementConfig, formatLabels, isoDay, localDay, mediaFormats, paidScopes, periods, retention, scopeLabels,
  type Basis, type MediaFormat, type MetricValue, type PaidScope, type Period, type State, type Zone }
export const definitionVersion = 'cr05-content-v1' as const
export type Provenance = 'measured' | 'derived' | 'simulated'
export const countMetrics = ['views', 'reach', 'totalInteractions', ...components] as const
export type CountMetric = typeof countMetrics[number]
export const attentionMetrics = ['avgWatchTime', 'totalWatchTime', 'skipRate'] as const
export type AttentionMetric = typeof attentionMetrics[number]
/** Formats that can carry watch-time and skip-rate metrics. A number for any other format is rejected. */
export const attentionFormats: readonly MediaFormat[] = ['reel', 'video']
export interface ContentMetadata {
  version: typeof definitionVersion
  scope: 'metadata'
  account: string
  mediaId: string
  title: string | null
  format: MediaFormat
  /** Provider product type as supplied, e.g. REELS, FEED, STORY. Preserved, not interpreted. */
  productType: string | null
  publishedAt: string | null
  caption: string | null
  durationSeconds: number | null
  durationSource: 'provider' | 'creator' | null
  /** Authorized permalink reference only; media is never fetched or stored. */
  permalink: string | null
  category: string | null
  tags: readonly string[]
  provenance: Provenance
  collectedAt: string | null
}
export interface ContentObservation {
  version: typeof definitionVersion
  scope: 'observation'
  account: string
  mediaId: string
  /** lifetime: cumulative to collectedAt. fixed-age: cumulative to ageHours. interval: totals within [intervalStart, intervalEnd). */
  observation: 'lifetime' | 'fixed-age' | 'interval'
  ageHours: number | null
  intervalStart: string | null
  intervalEnd: string | null
  collectedAt: string
  paidScope: PaidScope
  provider: string
  apiVersion: string | null
  provenance: Provenance
  metrics: Partial<Record<CountMetric | AttentionMetric, MetricValue | number>>
  /** Explicit units: watch time in seconds or milliseconds; skip rate as percent (0–100) or fraction (0–1). */
  units: { watchTime: 'seconds' | 'milliseconds' | null; skipRate: 'percent' | 'fraction' | null }
}
export interface ContentProfile {
  lifetimeThrough?: number
  account: string
  provenance: 'measured' | 'simulated'
  label: string
  zone: Zone
  componentSemantics: 'exhaustive' | 'partial'
  metadata: readonly unknown[]
  observations: readonly unknown[]
  /** Supplied rows without timestamps or counts, shown for transparency but never analyzed. */
  legacy?: readonly { id: string; title: string; format: string; date: string | null; caption: string | null; views: number; reach: number; suppliedRate: number }[]
  /** Summary figures reported elsewhere whose individual records are not available. */
  reported?: readonly { label: string; value: string }[]
}
export type ObjectiveId = 'reach' | 'views' | 'avgWatchTime' | 'watchRatio' | 'skipRate' | 'engagement' | 'shares' | 'saves'
export interface Objective { id: ObjectiveId; group: string; label: string; unit: string; direction: 'max' | 'min'; definition: string; attention: boolean }
export const objectives: Record<ObjectiveId, Objective> = {
  reach: { id: 'reach', group: 'Discovery', label: 'Accounts reached', unit: 'accounts', direction: 'max', definition: 'Unique accounts reached by the post (absolute)', attention: false },
  views: { id: 'views', group: 'Discovery', label: 'Views', unit: 'views', direction: 'max', definition: 'Times the post was played or displayed, including repeats (absolute)', attention: false },
  avgWatchTime: { id: 'avgWatchTime', group: 'Attention', label: 'Average watch time', unit: 's', direction: 'max', definition: 'Provider-supplied average watch time per play, in seconds', attention: true },
  watchRatio: { id: 'watchRatio', group: 'Attention', label: 'Watch-time ratio', unit: '%', direction: 'max', definition: '100 × average watch time ÷ actual duration. An average duration-relative measure, not a completion rate; replays can push it above 100%', attention: true },
  skipRate: { id: 'skipRate', group: 'Attention', label: 'Skip rate', unit: '%', direction: 'min', definition: 'Provider-defined skip rate in percent; lower means less observed skipping', attention: true },
  engagement: { id: 'engagement', group: 'Engagement', label: 'Interactions per reach', unit: '%', direction: 'max', definition: '100 × interactions ÷ accounts reached (C03 definition; can exceed 100%)', attention: false },
  shares: { id: 'shares', group: 'Amplification', label: 'Shares per 1,000 reached', unit: 'per 1,000', direction: 'max', definition: '1,000 × shares ÷ accounts reached (C03 action intensity)', attention: false },
  saves: { id: 'saves', group: 'Save efficiency', label: 'Saves per 1,000 reached', unit: 'per 1,000', direction: 'max', definition: '1,000 × saves ÷ accounts reached (C03 action intensity)', attention: false },
}
export const objectiveIds = Object.keys(objectives) as ObjectiveId[]
/** Analytical grouping choices, not optimal lengths. Upper bounds are inclusive: (previous, upper]. */
export const durationBands = [
  { id: 'd15', label: 'Up to 15 s', upper: 15 }, { id: 'd30', label: 'Over 15 to 30 s', upper: 30 },
  { id: 'd60', label: 'Over 30 to 60 s', upper: 60 }, { id: 'd60plus', label: 'Over 60 s', upper: Infinity },
] as const
export type DurationBandId = typeof durationBands[number]['id']
/** Product presentation safeguards. None of these is a statistical significance threshold. */
export const contentConfig = {
  descriptiveBelow: 5,
  limitedBelow: 10,
  correlationMinPairs: 10,
  patternMinGroup: 5,
  durationMinPerBand: 5,
  maxPatternGroups: 24,
  maxParetoItems: 500,
  maxDurationSeconds: 3 * 3600,
  attentionMinCohort: 5,
  concentrationNotable: 0.5,
  categoryConcentrationNotable: 0.6,
  longevityWeekHours: 168,
  longevityMinGainShare: 0.2,
  longevityMinItems: 3,
  maxRecords: 10000,
  maxInsights: 6,
} as const
export const unclassified = 'Unclassified'
