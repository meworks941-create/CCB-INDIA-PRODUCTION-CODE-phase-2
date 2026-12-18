// Deterministic, explicitly simulated publishing scenarios, each on its own fictional account. They are never combined with the
// measured Wealthcrafter sample. Activity values are presence counts per hour; the same follower can appear in many hours.
import { dayStart } from '../engagement/contracts.ts'
import { definitionVersion as contentVersion, type ContentMetadata, type ContentObservation } from '../content-intelligence/contracts.ts'
import { dayNumber, definitionVersion, isoDay, type ActivityObservation, type MediaFormat, type PublishingProfile, type SchedulePreferences } from './contracts.ts'
export const publishingDemoAsOf = '2026-12-06'
export const publishingScenarioNames = [
  'Clear morning activity peak', 'Clear evening activity peak', 'Two activity peaks', 'Midnight-crossing peak', 'Flat activity profile', 'Missing hourly activity',
  'Unknown timezone', 'Weekday and weekend differences', 'Strong historical performance slot', 'One high-performing post with limited support',
  'Conflicting activity and performance signals', 'Irregular publishing frequency', 'Restrictive scheduling constraints', 'Insufficient historical evidence',
] as const
export type PublishingScenario = typeof publishingScenarioNames[number]
const hour = 3600000
const bump = (h: number, centre: number, width: number) => { const d = Math.min(Math.abs(h - centre), 24 - Math.abs(h - centre)); return Math.exp(-(d * d) / (2 * width * width)) }
const shapes: Record<string, (h: number, weekday: number) => number> = {
  morning: h => 0.25 + bump(h, 8, 1.6),
  evening: h => 0.25 + bump(h, 20, 1.8),
  two: h => 0.2 + 0.9 * bump(h, 8, 1.3) + bump(h, 20, 1.5),
  utcEvening: h => 0.2 + bump(h, 18.5, 1.4),
  flat: h => 1 + 0.02 * Math.sin(h),
  split: (h, wd) => 0.25 + (wd >= 5 ? bump(h, 11, 1.8) : bump(h, 20, 1.6)),
}
const activityFor: Record<PublishingScenario, { shape: keyof typeof shapes; zone: string | null }> = {
  'Clear morning activity peak': { shape: 'morning', zone: 'Asia/Kolkata' }, 'Clear evening activity peak': { shape: 'evening', zone: 'Asia/Kolkata' },
  'Two activity peaks': { shape: 'two', zone: 'Asia/Kolkata' }, 'Midnight-crossing peak': { shape: 'utcEvening', zone: 'UTC' }, 'Flat activity profile': { shape: 'flat', zone: 'Asia/Kolkata' },
  'Missing hourly activity': { shape: 'evening', zone: 'Asia/Kolkata' }, 'Unknown timezone': { shape: 'evening', zone: null },
  'Weekday and weekend differences': { shape: 'split', zone: 'Asia/Kolkata' }, 'Strong historical performance slot': { shape: 'evening', zone: 'Asia/Kolkata' },
  'One high-performing post with limited support': { shape: 'evening', zone: 'Asia/Kolkata' }, 'Conflicting activity and performance signals': { shape: 'morning', zone: 'Asia/Kolkata' },
  'Irregular publishing frequency': { shape: 'evening', zone: 'Asia/Kolkata' }, 'Restrictive scheduling constraints': { shape: 'evening', zone: 'Asia/Kolkata' },
  'Insufficient historical evidence': { shape: 'evening', zone: 'Asia/Kolkata' },
}
/** Local publication hours cycle; performance multipliers by local hour. */
const performance: Partial<Record<PublishingScenario, (h: number) => number>> = {
  'Clear evening activity peak': h => h >= 19 ? 1.15 : 1,
  'Strong historical performance slot': h => h === 19 ? 1.6 : 1,
  'Conflicting activity and performance signals': h => h === 21 ? 1.5 : h === 8 ? 0.8 : 1,
  'Weekday and weekend differences': h => h === 19 ? 1.1 : 1,
}
export function makePublishingScenario(s: PublishingScenario): PublishingProfile {
  const account = 'synthetic-publishing-' + s.toLowerCase().replace(/[^a-z]+/g, '-')
  const end = dayNumber(publishingDemoAsOf), zone = 'Asia/Kolkata' as const, cutoff = dayStart(end, zone), lifetimeAt = cutoff - hour
  const stamp = (ms: number) => new Date(ms + 330 * 60000).toISOString().slice(0, 19) + '+05:30'
  const a = activityFor[s], shape = shapes[a.shape]
  const activity: ActivityObservation[] = []
  for (let d = end - 42; d < end; d++) for (let h = 0; h < 24; h++) {
    const wd = ((d + 3) % 7 + 7) % 7
    const missing = s === 'Missing hourly activity' && (h >= 2 && h <= 6 || (d * 7 + h) % 11 === 0)
    if (missing && h >= 2 && h <= 6) continue
    const value = Math.round(60 * shape(h, wd) * (1 + (((d * 13 + h * 7) % 9) - 4) * 0.01))
    activity.push({ version: definitionVersion, scope: 'activity', account, metricId: 'online_followers', aggregation: 'date-hour', date: isoDay(d), weekday: null, hour: h,
      value: missing ? null : value, availability: missing ? 'not-collected' : 'available', sourceZone: a.zone, periodStart: null, periodEnd: null,
      collectedAt: isoDay(d + 1) + 'T06:00:00Z', provider: 'synthetic-fixture', apiVersion: null, completeness: 'complete', provenance: 'simulated' })
  }
  // Publication history: about 1.2 posts a day over 60 days across four local hours, unless the scenario says otherwise.
  const hours = s === 'Conflicting activity and performance signals' ? [8, 13, 21, 21] : [8, 13, 19, 21]
  const schedule: { day: number; hour: number; boost: number }[] = []
  const count = s === 'Insufficient historical evidence' ? 6 : 72
  for (let k = 0; k < count; k++) {
    const dayOffset = s === 'Irregular publishing frequency' ? [0, 0, 1, 1, 1, 9, 10, 10, 18, 19, 19, 19, 20, 31, 32, 33, 33, 45, 46, 46, 47, 58, 59, 59][k % 24] : Math.floor(k * 60 / count)
    if (s === 'Irregular publishing frequency' && k >= 24) break
    schedule.push({ day: end - 60 + dayOffset, hour: hours[k % 4], boost: performance[s]?.(hours[k % 4]) ?? 1 })
  }
  if (s === 'One high-performing post with limited support') schedule.push({ day: end - 20, hour: 5, boost: 6 })
  const metadata: ContentMetadata[] = [], observations: ContentObservation[] = []
  schedule.forEach((p, k) => {
    const id = 'demo-' + String(k + 1).padStart(2, '0'), published = dayStart(p.day, zone) + p.hour * hour + 15 * 60000
    const format: MediaFormat = k % 3 === 2 ? 'carousel' : 'reel', video = format === 'reel'
    metadata.push({ version: contentVersion, scope: 'metadata', account, mediaId: id, title: 'Demo post ' + (k + 1), format, productType: video ? 'REELS' : 'FEED', publishedAt: stamp(published),
      caption: null, durationSeconds: video ? 30 : null, durationSource: video ? 'provider' : null, permalink: null, category: ['Budgeting', 'Investing basics', 'Tax planning'][k % 3], tags: [],
      provenance: 'simulated', collectedAt: stamp(lifetimeAt) })
    const views = Math.round((2000 + ((k * 137) % 400)) * p.boost)
    const snap = (share: number) => {
      const v = Math.round(views * share), reach = Math.round(v * 0.72), i = Math.round(reach * 0.05 * (p.boost > 1 ? 1.1 : 1))
      const shares = Math.round(i * 0.08), saves = Math.round(i * 0.1), comments = Math.round(i * 0.08), likes = i - shares - saves - comments
      return { views: v, reach, totalInteractions: i, likes, comments, shares, saves, reposts: 0, replies: 'unsupported' as const,
        avgWatchTime: video ? Math.round(30 * (0.5 + 0.1 * (p.boost - 1)) * 10) / 10 : 'unsupported' as const, totalWatchTime: video ? null : 'unsupported' as const,
        skipRate: video ? Math.round((42 - 6 * (p.boost - 1)) * 10) / 10 : 'unsupported' as const }
    }
    const base = { version: contentVersion, scope: 'observation' as const, account, mediaId: id, intervalStart: null, intervalEnd: null, paidScope: 'organic' as const,
      provider: 'synthetic-fixture', apiVersion: null, provenance: 'simulated' as const, units: { watchTime: 'seconds' as const, skipRate: 'percent' as const } }
    for (const [h, share] of [[24, 0.55], [168, 0.9]] as const) if (published + h * hour <= lifetimeAt)
      observations.push({ ...base, observation: 'fixed-age', ageHours: h, collectedAt: stamp(published + h * hour), metrics: snap(share) })
    observations.push({ ...base, observation: 'lifetime', ageHours: null, collectedAt: stamp(lifetimeAt), metrics: snap(1) })
  })
  const preferences: Partial<SchedulePreferences> | null = s === 'Restrictive scheduling constraints'
    ? { zone: 'Asia/Kolkata', postsPerWeek: 4, availableDays: [5, 6], startHour: 18, endHour: 22, minGapHours: 48, maxPerDay: 1, preferredFormat: null, objective: 'views' }
    : { zone: 'Asia/Kolkata', postsPerWeek: s === 'Irregular publishing frequency' ? 5 : 3 }
  return { account, provenance: 'simulated', label: 'Demo · ' + s, activity,
    content: { account, provenance: 'simulated', label: 'Demo · ' + s, zone, componentSemantics: 'exhaustive', metadata, observations },
    publishingCoverage: { start: isoDay(end - 60), end: isoDay(end) }, preferences }
}
