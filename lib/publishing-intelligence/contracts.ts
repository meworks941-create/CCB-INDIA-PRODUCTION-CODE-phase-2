// CR06 publishing contracts. Audience activity observations, historical publications (C04 content records) and creator
// scheduling preferences are separate inputs. Activity counts are account-hour presence counts, never distinct followers.
import { dayNumber, isoDay, periods, retention, type Period } from '../growth/contracts.ts'
import type { State } from '../audience/contracts.ts'
import { basisLabels, formatLabels, mediaFormats, objectives, scopeLabels, type Basis, type ContentProfile, type MediaFormat, type ObjectiveId, type PaidScope } from '../content-intelligence/contracts.ts'
export { basisLabels, dayNumber, formatLabels, isoDay, mediaFormats, objectives, periods, retention, scopeLabels, type Basis, type ContentProfile, type MediaFormat, type ObjectiveId, type PaidScope, type Period, type State }
export const definitionVersion = 'cr06-publishing-v1' as const
export type Provenance = 'measured' | 'derived' | 'simulated'
/** Supported activity metric definitions. Other identifiers are rejected as unsupported. */
export const activityMetrics = ['online_followers'] as const
/** date-hour: one count per source-local date and hour. weekday-hour: provider aggregate per weekday and hour over a window.
 *  aggregate-hour: one 24-hour aggregate profile over a window. */
export const aggregations = ['date-hour', 'weekday-hour', 'aggregate-hour'] as const
export type Aggregation = typeof aggregations[number]
export interface ActivityObservation {
  version: typeof definitionVersion
  scope: 'activity'
  account: string
  metricId: string
  aggregation: Aggregation
  /** Source-local calendar date (date-hour only). */
  date: string | null
  /** 0 = Monday … 6 = Sunday (weekday-hour only). */
  weekday: number | null
  /** Source-local hour bucket [hour, hour + 1). */
  hour: number
  value: number | null
  availability: 'available' | 'provider-withheld' | 'not-collected'
  /** IANA zone of the source hours, or null when the provider timezone is unverified. Never inferred. */
  sourceZone: string | null
  /** Reporting window [periodStart, periodEnd) for aggregates. */
  periodStart: string | null
  periodEnd: string | null
  collectedAt: string | null
  provider: string
  apiVersion: string | null
  completeness: 'complete' | 'partial' | 'unknown'
  provenance: Provenance
}
export interface SchedulePreferences {
  /** Creator display and planning timezone (IANA). */
  zone: string
  postsPerWeek: number
  /** 0 = Monday … 6 = Sunday. */
  availableDays: number[]
  /** Permitted publishing start hours [startHour, endHour); endHour may be ≤ startHour to cross midnight. */
  startHour: number
  endHour: number
  minGapHours: number
  maxPerDay: number
  preferredFormat: MediaFormat | null
  objective: ObjectiveId
}
export interface PublishingProfile {
  account: string
  provenance: 'measured' | 'simulated'
  label: string
  activity: readonly unknown[]
  /** Historical publications and their performance, in the C04 content contract. */
  content: ContentProfile
  /** Local dates [start, end) over which the publication list is complete. Without it, gaps may include uncollected time. */
  publishingCoverage: { start: string; end: string } | null
  preferences: Partial<SchedulePreferences> | null
  /** Notes about data that exists only as previously reported figures. */
  notes?: readonly string[]
}
export const weekdayLabels = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
export const weekdayShort = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export const slotObjectives: ObjectiveId[] = ['views', 'reach', 'engagement', 'shares', 'saves', 'watchRatio', 'skipRate']
export const defaultPreferences: SchedulePreferences = {
  zone: 'Asia/Kolkata', postsPerWeek: 3, availableDays: [0, 1, 2, 3, 4, 5, 6], startHour: 7, endHour: 23, minGapHours: 20, maxPerDay: 1, preferredFormat: null, objective: 'views',
}
/** Product presentation and selection safeguards. None of these is a statistical significance threshold. */
export const publishingConfig = {
  slotHours: 2,
  shrinkageK: 5,
  insufficientBelow: 3,
  exploratoryBelow: 5,
  minDistinctDates: 3,
  baselineMin: 5,
  /** Minimum observed hours before activity windows are identified. */
  minHoursForWindows: 18,
  /** A smoothed profile whose (max − min) ÷ max is below this is treated as flat. */
  flatRelativeRange: 0.15,
  windowQuantile: 0.75,
  maxWindows: 3,
  strongPerformance: 1.05,
  weakPerformance: 0.95,
  /** Skip-rate improvement (percentage points below the baseline) treated as strong. */
  strongSkipPp: 2,
  weekdayMinDates: 2,
  frequencyMinWeeks: 4,
  frequencyCorrelationWeeks: 6,
  holdout: { trainShare: 2 / 3, minTrain: 10, minEval: 5 },
  maxRecords: 20000,
  maxPlanPosts: 14,
  maxInsights: 6,
} as const
export const evidenceLabels = {
  'supported-both': 'Supported by activity and historical performance',
  'activity-candidate': 'Activity-based candidate, limited performance evidence',
  'performance-candidate': 'Historical performance candidate, activity evidence missing or lower',
  experimental: 'Experimental candidate',
  insufficient: 'Insufficient evidence',
} as const
export type EvidenceClass = keyof typeof evidenceLabels
export const dayMs = 86400000
export const hourMs = 3600000
