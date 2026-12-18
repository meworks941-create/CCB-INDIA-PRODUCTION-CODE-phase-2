import { analyzeContent, prepareContent } from '../content-intelligence/engine.ts'
import { analyzeActivity, validateActivity } from './activity.ts'
import { dayNumber, defaultPreferences, mediaFormats, objectives, periods, publishingConfig, slotObjectives, type Basis, type MediaFormat, type ObjectiveId, type PaidScope, type Period, type PublishingProfile,
  type SchedulePreferences, type State } from './contracts.ts'
import { frequency } from './frequency.ts'
import { buildPlan, type Candidate } from './plan.ts'
import { classKeys, evidenceRank, holdout, normalizePosts, recommend, slotCount, slotEvidence, slotFrontier, summarize } from './slots.ts'
import { isValidZone } from './timezone.ts'
/** Validates creator scheduling preferences; invalid fields fall back to defaults and are reported. */
export function normalizePreferences(input: unknown): { prefs: SchedulePreferences; issues: string[] } {
  const p = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>, issues: string[] = []
  const pick = <K extends keyof SchedulePreferences>(k: K, ok: (v: unknown) => boolean): SchedulePreferences[K] => {
    if (p[k] === undefined) return defaultPreferences[k]
    if (ok(p[k])) return p[k] as SchedulePreferences[K]
    issues.push('invalid ' + k + '; default used'); return defaultPreferences[k]
  }
  const int = (lo: number, hi: number) => (v: unknown) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
  const days = pick('availableDays', v => Array.isArray(v) && v.length > 0 && v.length <= 7 && v.every(int(0, 6)) && new Set(v).size === v.length)
  return { issues, prefs: {
    zone: pick('zone', isValidZone), postsPerWeek: pick('postsPerWeek', int(1, publishingConfig.maxPlanPosts)), availableDays: [...days].sort((a, b) => a - b),
    startHour: pick('startHour', int(0, 23)), endHour: pick('endHour', int(0, 23)), minGapHours: pick('minGapHours', int(0, 168)), maxPerDay: pick('maxPerDay', int(1, 3)),
    preferredFormat: pick('preferredFormat', v => v === null || (mediaFormats as readonly unknown[]).includes(v)), objective: pick('objective', v => (slotObjectives as unknown[]).includes(v)),
  } }
}
/** Validates a profile once; analysis then runs per period, basis, objective, scope and preferences. */
export function preparePublishing(input: unknown, asOf: string) {
  const p = input as PublishingProfile, end = dayNumber(asOf)
  const covOk = (c: unknown) => c === null || !!c && typeof c === 'object' && Number.isFinite(dayNumber((c as { start: unknown }).start)) && dayNumber((c as { end: unknown }).end) > dayNumber((c as { start: unknown }).start)
  const ok = p && typeof p === 'object' && typeof p.account === 'string' && p.account.trim() && (p.provenance === 'measured' || p.provenance === 'simulated') && Array.isArray(p.activity) &&
    p.activity.length <= publishingConfig.maxRecords && p.content && p.content.account === p.account && p.content.provenance === p.provenance && covOk(p.publishingCoverage) && Number.isFinite(end)
  if (!ok) return null
  return { profile: p, asOf, end, activity: validateActivity(p.activity, p, end), content: prepareContent(p.content, asOf) }
}
export type PreparedPublishing = NonNullable<ReturnType<typeof preparePublishing>>
export interface PublishingOptions { period: Period; basis: Basis; objective: ObjectiveId; scope?: PaidScope; preferences?: unknown }
export function analyzePublishing(prep: PreparedPublishing, options: PublishingOptions) {
  if (!periods.includes(options.period) || !['lifetime', 24, 168].includes(options.basis) || !slotObjectives.includes(options.objective)) return null
  const { prefs, issues: preferenceIssues } = normalizePreferences(options.preferences ?? prep.profile.preferences)
  const zone = prefs.zone, end = prep.end, objective = options.objective
  const activity = analyzeActivity(prep.activity.selected, zone, end, options.period)
  const local = activity.frame?.kind === 'local', phase = local ? activity.frame!.phase : 0
  const content = analyzeContent(prep.content, { period: options.period, basis: options.basis, scope: options.scope })
  const pool = content?.pool ?? []
  const formatOk = (f: MediaFormat) => !prefs.preferredFormat || f === prefs.preferredFormat
  const all = normalizePosts(pool, pool.filter(i => formatOk(i.format)), objective, zone, phase)
  const posts = all.filter(p => p.local.day >= end - options.period && p.local.day < end)
  const slots = slotEvidence(posts, activity.state === 'available' ? activity : null, phase, objective)
  const weekdays = Array.from({ length: 7 }, (_, d) => summarize('weekday-' + d, posts.filter(p => p.local.weekday === d)))
  const weekdaySlots = Array.from({ length: 7 }, (_, d) => Array.from({ length: slotCount }, (_, k) => ({ weekday: d, slot: k, ...summarize('wd-' + d + '-' + k, posts.filter(p => p.local.weekday === d && p.slot === k)) })))
    .flat().filter(g => g.n >= publishingConfig.insufficientBelow)
  const rec = recommend(slots)
  const activityTop = slots.filter(s => s.activity !== null).sort((a, b) => b.activity! - a.activity! || a.slot - b.slot)[0]?.slot ?? null
  // Weekday-specific activity per slot, only from genuine weekday-hour observations in the local frame.
  const cells = local && activity.weekly?.state === 'available' ? activity.weekly.cells : null
  const cellMax = cells ? Math.max(0, ...cells.flat().map(c => c.median ?? 0)) : 0
  const weekdayScore = (d: number, startMinutes: number) => {
    if (!cells || !(cellMax > 0)) return null
    const v = Array.from({ length: publishingConfig.slotHours }, (_, i) => cells[d][(Math.floor(startMinutes / 60) + i) % 24].median).filter((x): x is number => x !== null)
    return v.length ? 100 * v.reduce((a, b) => a + b, 0) / v.length / cellMax : null
  }
  const candidates: Candidate[] = slots.filter(s => s.evidence !== 'insufficient').flatMap(s => Array.from({ length: 7 }, (_, d) => ({
    weekday: d, startMinutes: s.startMinutes, durationMinutes: publishingConfig.slotHours * 60, evidence: s.evidence, rank: evidenceRank[s.evidence],
    primary: classKeys(s)[0], secondary: classKeys(s)[1], weekdayScore: weekdayScore(d, s.startMinutes) })))
  const coverage = prep.profile.publishingCoverage ? { start: dayNumber(prep.profile.publishingCoverage.start), end: dayNumber(prep.profile.publishingCoverage.end) } : null
  const published = [...(prep.content.normalized?.metas.values() ?? [])].filter(m => m.published !== null && formatOk(m.format)).map(m => ({ id: m.mediaId, at: m.published!, format: m.format })).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
  return {
    account: prep.profile.account, provenance: prep.profile.provenance, label: prep.profile.label, asOf: prep.asOf, end, options: { ...options, scope: content?.scope ?? 'organic' },
    prefs, preferenceIssues, zone, objective, objectiveDef: objectives[objective], phase, activity, activityValidation: prep.activity,
    scopes: content?.scopes ?? [], contentRejected: content?.rejected ?? [], posts, slots, weekdays, weekdaySlots, frontier: slotFrontier(slots), recommendation: rec,
    holdout: holdout(all, activityTop), frequency: frequency({ published, coverage, zone, end, period: options.period, target: prefs.postsPerWeek, normalized: all }),
    plan: buildPlan(candidates, prefs), notes: prep.profile.notes ?? [], legacy: prep.profile.content.legacy ?? [],
    status: (activity.state === 'available' || posts.length ? 'available' : 'not collected') as State,
  }
}
export type PublishingAnalysis = NonNullable<ReturnType<typeof analyzePublishing>>
