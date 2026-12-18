import { attention, durationCorrelations } from './attention.ts'
import { contentConfig, dayNumber, dayStart, engagementConfig, paidScopes, periods, type Basis, type ContentProfile, type PaidScope, type Period, type State } from './contracts.ts'
import { longevity } from './longevity.ts'
import { normalizeContent, type NormalizedContent } from './normalization.ts'
import { durationBandsSummary, formats, portfolio } from './patterns.ts'
import { ageCompatibility, buildItems, cohortOf } from './performance.ts'
import { total } from './statistics.ts'
export interface Prepared {
  status: State
  profile: ContentProfile | null
  normalized: NormalizedContent | null
  asOf: string
  end: number
  cutoff: number
}
/** Validates and normalizes a profile once. Callers reuse the result across periods, bases and objectives. Cost O(R log R). */
export function prepareContent(input: unknown, asOf: string): Prepared {
  const p = input as ContentProfile, end = dayNumber(asOf)
  const ok = p && typeof p === 'object' && typeof p.account === 'string' && p.account.trim() && (p.provenance === 'measured' || p.provenance === 'simulated') &&
    (p.zone === 'UTC' || p.zone === 'Asia/Kolkata') && (p.componentSemantics === 'exhaustive' || p.componentSemantics === 'partial') &&
    Array.isArray(p.metadata) && Array.isArray(p.observations) && p.metadata.length + p.observations.length <= contentConfig.maxRecords && Number.isFinite(end)
  if (!ok) return { status: 'invalid data', profile: null, normalized: null, asOf, end, cutoff: NaN }
  const cutoff = dayStart(end, p.zone)
  return { status: 'available', profile: p, normalized: normalizeContent(p, end, cutoff), asOf, end, cutoff }
}
export interface ContentOptions { period: Period; basis: Basis; scope?: PaidScope }
/** Analysis for one period, basis and paid scope. Objective-specific ranking, benchmarks and patterns are computed on demand. */
export function analyzeContent(prep: Prepared, options: ContentOptions) {
  const valid = prep.profile && prep.normalized && periods.includes(options.period) && ['lifetime', 24, 168].includes(options.basis)
  if (!valid) return null
  const { profile, normalized: n, end } = prep as Required<Prepared> & { profile: ContentProfile; normalized: NormalizedContent }
  const all = [...n.byMedia.values()].flat()
  const scopeCounts = new Map<PaidScope, number>()
  for (const o of all) scopeCounts.set(o.paidScope, (scopeCounts.get(o.paidScope) ?? 0) + 1)
  const scopes = paidScopes.filter(s => scopeCounts.has(s))
  const scope = options.scope && scopes.includes(options.scope) ? options.scope
    : [...scopes].sort((a, b) => scopeCounts.get(b)! - scopeCounts.get(a)! || paidScopes.indexOf(a) - paidScopes.indexOf(b))[0] ?? 'organic'
  const pool = buildItems(n, options.basis, scope, profile.componentSemantics)
  const start = end - options.period
  const { items: published, undated } = cohortOf(pool, start, end, profile.zone)
  const cohort = published.filter(i => i.observed)
  const ages = new Map<number, Set<string>>()
  for (const o of all) if (o.kind === 'fixed-age' && o.paidScope === scope) ages.set(o.ageHours!, (ages.get(o.ageHours!) ?? new Set()).add(o.mediaId))
  const interval = all.filter(o => o.kind === 'interval' && o.paidScope === scope && o.start === start && o.end === end)
  const intervalViews = interval.map(o => o.counts.views).filter((v): v is number => typeof v === 'number')
  return {
    status: (cohort.length ? 'available' : n.metas.size ? 'insufficient data' : 'not collected') as State,
    account: profile.account, zone: profile.zone, provenance: profile.provenance, label: profile.label, options: { ...options, scope }, asOf: prep.asOf, start, end,
    rejected: n.rejected, issues: n.issues, scopes, scope, metadataCount: n.metas.size,
    fixedAge: [...ages].sort((a, b) => a[0] - b[0]).map(([hours, ids]) => ({ hours, items: ids.size })),
    pool, published, cohort, undated, unobserved: published.length - cohort.length,
    ages: ageCompatibility(cohort, options.basis, engagementConfig.equalAgeToleranceHours),
    attention: attention(cohort), correlations: durationCorrelations(cohort), durations: durationBandsSummary(cohort),
    formats: formats(cohort, { basis: options.basis, start, end, zone: profile.zone, scope }), portfolio: portfolio(published),
    longevity: longevity(n, cohort, scope),
    /** Period-specific activity exists only where interval observations cover exactly this window. */
    periodActivity: interval.length ? { items: interval.length, views: intervalViews.length === interval.length ? total(intervalViews) : null } : null,
    legacy: profile.legacy ?? [], reported: profile.reported ?? [],
  }
}
export type ContentAnalysis = NonNullable<ReturnType<typeof analyzeContent>>
