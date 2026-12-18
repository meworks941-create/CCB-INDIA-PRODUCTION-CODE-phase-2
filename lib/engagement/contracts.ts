// CR04 engagement contracts. Account-level period metrics and media-level snapshots are separate
// record types: they answer different questions and their denominators are not interchangeable.
import { dayMs, dayNumber, isoDay, periods, retention, type Period, type Zone } from '../growth/contracts.ts'
import type { State } from '../audience/contracts.ts'
export { dayMs, dayNumber, isoDay, periods, retention, type Period, type State, type Zone }
export const definitionVersion = 'cr04-engagement-v1' as const
export const components = ['likes', 'comments', 'shares', 'saves', 'replies', 'reposts'] as const
export type Component = typeof components[number]
export const accountMetrics = ['reach', 'views', 'accountsEngaged', 'totalInteractions', ...components, 'followers', 'profileVisits'] as const
export type AccountMetric = typeof accountMetrics[number]
type Aggregation = 'period unique' | 'period total' | 'snapshot'
const period = (label: string, unit: 'accounts' | 'actions' | 'views' | 'visits', aggregation: Aggregation = 'period total') => ({ label, unit, aggregation })
/** Unique-account metrics are never summed across days, windows or posts. */
export const accountDefinitions: Record<AccountMetric, { label: string; unit: string; aggregation: Aggregation }> = {
  reach: period('Accounts reached', 'accounts', 'period unique'), views: period('Views', 'views'),
  accountsEngaged: period('Accounts engaged', 'accounts', 'period unique'), totalInteractions: period('Total interactions', 'actions'),
  likes: period('Likes', 'actions'), comments: period('Comments', 'actions'), shares: period('Shares', 'actions'), saves: period('Saves', 'actions'),
  replies: period('Replies', 'actions'), reposts: period('Reposts', 'actions'),
  followers: { label: 'Followers', unit: 'accounts', aggregation: 'snapshot' }, profileVisits: period('Profile visits', 'visits'),
}
export const componentLabels: Record<Component, string> = { likes: 'Likes', comments: 'Comments', shares: 'Shares', saves: 'Saves', replies: 'Replies', reposts: 'Reposts' }
export const mediaMetrics = ['reach', 'views', 'totalInteractions', ...components] as const
export type MediaMetric = typeof mediaMetrics[number]
export const mediaFormats = ['reel', 'image', 'carousel', 'video', 'story'] as const
export type MediaFormat = typeof mediaFormats[number]
export const formatLabels: Record<MediaFormat, string> = { reel: 'Reels', image: 'Images', carousel: 'Carousels', video: 'Videos', story: 'Stories' }
export const paidScopes = ['organic', 'organic-and-paid', 'unknown'] as const
export type PaidScope = typeof paidScopes[number]
export const scopeLabels: Record<PaidScope, string> = { organic: 'Organic only', 'organic-and-paid': 'Organic and paid', unknown: 'Scope not stated' }
export type Availability = 'available' | 'provider-withheld' | 'not-collected' | 'unsupported'
export type Provenance = 'measured' | 'derived' | 'simulated'
export interface AccountObservation {
  version: typeof definitionVersion
  account: string
  scope: 'account'
  metric: AccountMetric
  /** Provider metric identifier, e.g. total_interactions. Different identifiers are different definitions. */
  metricId: string
  value: number | null
  availability: Availability
  /** Window [periodStart, periodEnd) as local dates; a follower snapshot uses periodStart === periodEnd. Null when not recorded. */
  periodStart: string | null
  periodEnd: string | null
  /** Records from one provider response share a batch and therefore a window, even when the window is unrecorded. */
  batch: string | null
  zone: Zone
  collectedAt: string | null
  provider: string
  apiVersion: string | null
  provenance: Provenance
  paidScope: PaidScope
}
/** number = observed value (0 is a genuine zero); null = not collected; or an explicit provider state. */
export type MetricValue = number | null | 'unsupported' | 'withheld'
export interface MediaObservation {
  version: typeof definitionVersion
  account: string
  scope: 'media'
  mediaId: string
  title?: string | null
  format: MediaFormat
  publishedAt: string | null
  collectedAt: string | null
  /** lifetime: cumulative to collectedAt. fixed-age: cumulative to a nominal age after publication. */
  observation: 'lifetime' | 'fixed-age'
  ageHours: number | null
  paidScope: PaidScope
  provider: string
  apiVersion: string | null
  provenance: Provenance
  metrics: Partial<Record<MediaMetric, MetricValue>>
  /** Follower count with explicit temporal semantics; only at-observation counts are used as denominators. */
  followers: number | null
  followersBasis: 'at-observation' | 'current-snapshot' | null
}
export interface EngagementProfile {
  lifetimeThrough?: number
  account: string
  provenance: 'measured' | 'simulated'
  label: string
  zone: Zone
  /** exhaustive: the provider documents the six components as complete and mutually exclusive, so they may form a total. */
  componentSemantics: { account: 'exhaustive' | 'partial'; media: 'exhaustive' | 'partial' }
  accountObservations: readonly unknown[]
  media: readonly unknown[]
  /** Raw supplied rows shown for transparency when they cannot be analyzed. */
  legacyMedia?: readonly { id: string; title: string; format: string; views: number; reach: number; suppliedRate: number }[]
}
export type RateDefinition = 'reach' | 'views' | 'followers'
export const rateDefinitions: Record<RateDefinition, { label: string; short: string; formula: string; denominator: string; summed: string; note: string }> = {
  reach: { label: 'Interactions per reach', short: 'per reach', formula: '100 × interactions ÷ accounts reached', denominator: 'accounts reached',
    summed: 'summed post-level reach (reach exposures, not unique accounts)', note: 'Can exceed 100% because one account can interact several times.' },
  views: { label: 'Interactions per 100 views', short: 'per 100 views', formula: '100 × interactions ÷ views', denominator: 'views',
    summed: 'summed views', note: 'Views include repeat views, so this is not a share of people.' },
  followers: { label: 'Interactions per follower', short: 'per follower', formula: '100 × interactions ÷ follower count at observation', denominator: 'followers at observation',
    summed: 'summed follower counts at observation', note: 'Interactions also come from non-followers. Posts without a follower count recorded at observation are excluded.' },
}
export type Basis = 'lifetime' | 24 | 168
export const basisLabels: Record<string, string> = { lifetime: 'Lifetime to date', 24: 'First 24 hours', 168: 'First 7 days' }
/** Product presentation safeguards. None of these is a significance threshold. */
export const engagementConfig = {
  descriptiveMax: 4,
  provisionalMax: 9,
  percentileMinBaseline: 5,
  fixedAgeTolerance: { absoluteHours: 1, relative: 0.05 },
  /** Lifetime cohorts are labeled age-compatible only when publication ages differ by at most this much. */
  equalAgeToleranceHours: 24,
  viralMinRemaining: 3,
  concentrationNotable: 0.5,
  concentrationMinPosts: 3,
  formatMinPosts: 5,
  comparisonMinPosts: 5,
  intensityRelativeChange: 0.2,
  maxObservations: 5000,
  maxInsights: 6,
} as const
export const zoneOffsetMinutes: Record<Zone, number> = { UTC: 0, 'Asia/Kolkata': 330 }
/** Local calendar day number of an instant in the reporting zone. */
export const localDay = (ms: number, zone: Zone) => Math.floor((ms + zoneOffsetMinutes[zone] * 60000) / dayMs)
// A complete-day cohort may have a newer lifetime reading. It must belong to
// the as-of date and precede the verified sync finish. Never move the cohort.
export function lifetimeCutoff(profile:{lifetimeThrough?:number;zone:Zone;provenance:string},end:number,cutoff:number){
 const finish=profile.lifetimeThrough
 return profile.provenance==='measured'&&finish!=null&&Number.isFinite(finish)&&finish>=cutoff&&
  localDay(finish,profile.zone)===end?finish:cutoff
}
/** Instant of local midnight starting the given day number. */
export const dayStart = (day: number, zone: Zone) => day * dayMs - zoneOffsetMinutes[zone] * 60000
