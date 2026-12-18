import { accountWindows, periodAvailability, periodComparison, type AccountWindow, type PeriodComparison } from './account.ts'
import { dayNumber, dayStart, engagementConfig, paidScopes, periods, type Basis, type EngagementProfile, type PaidScope, type Period, type RateDefinition, type State } from './contracts.ts'
import { cohort, compareCohorts, mediaItems, type Cohort, type CohortComparison, type MediaItem } from './media.ts'
import { normalizeAccount, normalizeMedia, type MediaRecord, type Rejection } from './normalization.ts'
export interface EngagementOptions {
  /** Exclusive local date after the last completed reporting day, as in C01. */
  asOf: string
  period: Period
  definition: RateDefinition
  basis: Basis
  scope?: PaidScope
}
export interface EngagementAnalysis {
  zone?: EngagementProfile['zone']
  status: State
  account: string | null
  provenance: 'measured' | 'simulated' | null
  label: string | null
  options: EngagementOptions
  rejected: Rejection[]
  issues: { accountConflicts: number; mediaConflicts: number; inconsistentItems: number; duplicates: number; superseded: number }
  windows: AccountWindow[]
  undated: AccountWindow[]
  followers: { value: number | null; dated: boolean } | null
  periodAvailable: Record<Period, boolean>
  periodComparison: PeriodComparison
  scope: PaidScope
  scopes: PaidScope[]
  fixedAge: { hours: number; items: number }[]
  pool: MediaItem[]
  current: Cohort | null
  previous: Cohort | null
  cohortComparison: CohortComparison | null
  legacyMedia: NonNullable<EngagementProfile['legacyMedia']>
}
const emptyComparison = (period: Period): PeriodComparison => ({ state: 'invalid data', reason: 'invalid input', period, current: null, previous: null, changes: {}, notes: [] })
/**
 * Analyzes one creator. All records must belong to the profile's account and provenance. Lifetime media snapshots are
 * deduplicated to the latest per item; fixed-age snapshots are used only for their nominal age.
 * Cost: O(R) normalization plus O(P log P) cohort statistics for P posts.
 */
export function analyzeEngagement(input: unknown, options: EngagementOptions): EngagementAnalysis {
  const profile = input as EngagementProfile
  const end = dayNumber(options.asOf)
  const ok = profile && typeof profile === 'object' && typeof profile.account === 'string' && profile.account.trim() &&
    (profile.provenance === 'measured' || profile.provenance === 'simulated') && (profile.zone === 'UTC' || profile.zone === 'Asia/Kolkata') &&
    Array.isArray(profile.accountObservations) && Array.isArray(profile.media) && profile.accountObservations.length + profile.media.length <= engagementConfig.maxObservations &&
    ['exhaustive', 'partial'].includes(profile.componentSemantics?.account) && ['exhaustive', 'partial'].includes(profile.componentSemantics?.media) &&
    Number.isFinite(end) && periods.includes(options.period) && ['reach', 'views', 'followers'].includes(options.definition) && ['lifetime', 24, 168].includes(options.basis)
  const base = { options, rejected: [], issues: { accountConflicts: 0, mediaConflicts: 0, inconsistentItems: 0, duplicates: 0, superseded: 0 }, windows: [], undated: [],
    followers: null, periodAvailable: { 7: false, 14: false, 30: false, 60: false }, scope: 'organic' as PaidScope, scopes: [], fixedAge: [], pool: [], current: null, previous: null,
    cohortComparison: null, legacyMedia: [] }
  if (!ok) return { ...base, status: 'invalid data', account: null, provenance: null, label: null, periodComparison: emptyComparison(options.period) }
  const zone = profile.zone, cutoff = dayStart(end, zone)
  const acc = normalizeAccount(profile.accountObservations, profile, end)
  const media = normalizeMedia(profile.media, profile, end, cutoff)
  const { windows: all, followers } = accountWindows(acc.records, profile.componentSemantics.account)
  const windows = all.filter(w => w.start !== null), undated = all.filter(w => w.start === null)
  const records: MediaRecord[] = options.basis === 'lifetime' ? media.lifetime : media.fixedAge.filter(r => r.ageHours === options.basis)
  const pool = mediaItems(records, options.definition, profile.componentSemantics.media)
  const counts = new Map<PaidScope, number>()
  for (const i of pool) counts.set(i.paidScope, (counts.get(i.paidScope) ?? 0) + 1)
  const scopes = paidScopes.filter(s => counts.has(s))
  const scope = options.scope && scopes.includes(options.scope) ? options.scope
    : [...scopes].sort((a, b) => (counts.get(b)! - counts.get(a)!) || paidScopes.indexOf(a) - paidScopes.indexOf(b))[0] ?? 'organic'
  const make = (start: number) => cohort(pool, { basis: options.basis, definition: options.definition, start, end: start + options.period, zone, scope })
  const current = pool.length ? make(end - options.period) : null
  const previous = current && options.period !== 60 ? make(end - 2 * options.period) : null
  const ages = new Map<number, Set<string>>()
  for (const r of media.fixedAge) ages.set(r.ageHours!, (ages.get(r.ageHours!) ?? new Set()).add(r.mediaId))
  const available = windows.length || undated.length || pool.length
  return {
    ...base, status: available ? 'available' : acc.rejected.length + media.rejected.length ? 'invalid data' : 'not collected',
    account: profile.account, zone, provenance: profile.provenance, label: typeof profile.label === 'string' ? profile.label : profile.account,
    rejected: [...acc.rejected, ...media.rejected],
    issues: { accountConflicts: acc.conflicts.length, mediaConflicts: media.conflicts, inconsistentItems: media.inconsistentItems, duplicates: acc.duplicates + media.duplicates, superseded: media.superseded },
    windows, undated, followers: followers ? { value: followers.value, dated: followers.start !== null } : null,
    periodAvailable: periodAvailability(windows, end), periodComparison: periodComparison(windows, end, options.period),
    scope, scopes, fixedAge: [...ages].sort((a, b) => a[0] - b[0]).map(([hours, ids]) => ({ hours, items: ids.size })),
    pool, current, previous, cohortComparison: current && current.state === 'available' ? compareCohorts(current, previous) : null,
    legacyMedia: Array.isArray(profile.legacyMedia) ? profile.legacyMedia : [],
  }
}
