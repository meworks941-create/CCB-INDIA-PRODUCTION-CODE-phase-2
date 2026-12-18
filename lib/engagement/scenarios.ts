// Deterministic, explicitly simulated engagement scenarios. Each scenario uses its own synthetic account and is
// never combined with the measured Wealthcrafter sample. Account-level unique reach is generated per window,
// never by summing post reach.
import { dayNumber, dayStart, definitionVersion, isoDay, periods, type AccountMetric, type AccountObservation, type EngagementProfile, type MediaFormat, type MediaMetric, type MediaObservation, type MetricValue, type PaidScope } from './contracts.ts'
export const engagementDemoAsOf = '2026-12-06'
export const engagementScenarioNames = [
  'Stable engagement', 'Highly concentrated interactions', 'Strong save and share intensity', 'Different content formats', 'Unequal content ages',
  'Improving engagement', 'Declining engagement', 'Zero denominators', 'Missing and incompatible observations', 'Interactions exceeding reach', 'Unsupported media metrics',
] as const
export type EngagementScenario = typeof engagementScenarioNames[number]
const zone = 'Asia/Kolkata' as const
const hour = 3600000
const stamp = (ms: number) => new Date(ms + 330 * 60000).toISOString().slice(0, 19) + '+05:30'
interface Mix { comments: number; shares: number; saves: number }
interface Spec {
  rate: (k: number) => number
  reach: (k: number) => number
  format?: (k: number) => MediaFormat
  mix?: (k: number) => Mix
  account: { reach: [number, number]; rate: [number, number]; engaged?: number }
  ageDecay?: number
  fixedAge?: boolean
}
const jitter = (k: number, size: number) => ((k * 7) % 5 - 2) * size
const baseMix: Mix = { comments: 0.08, shares: 0.07, saves: 0.1 }
const specs: Record<EngagementScenario, Spec> = {
  'Stable engagement': { rate: k => 5 + jitter(k, 0.3), reach: k => 1200 + (k * 37) % 400, account: { reach: [1, 1], rate: [5, 5] } },
  'Highly concentrated interactions': { rate: k => k === 17 ? 9 : 3.2 + jitter(k, 0.2), reach: k => k === 17 ? 30000 : 700 + (k * 29) % 200, account: { reach: [1.3, 1], rate: [5.5, 4] } },
  'Strong save and share intensity': { rate: k => 5.5 + jitter(k, 0.3), reach: k => 1300 + (k * 41) % 300, account: { reach: [1, 1], rate: [6, 5] },
    mix: k => k >= 12 ? { comments: 0.06, shares: 0.2, saves: 0.26 } : { comments: 0.08, shares: 0.06, saves: 0.08 } },
  'Different content formats': { format: k => (['reel', 'carousel', 'image'] as const)[k % 3], rate: k => [4, 6.5, 3][k % 3] + jitter(k, 0.2),
    reach: k => [2200, 1300, 900][k % 3] + (k * 23) % 200, mix: k => k % 3 === 1 ? { comments: 0.06, shares: 0.08, saves: 0.22 } : baseMix, account: { reach: [1, 1], rate: [4.8, 4.6] } },
  'Unequal content ages': { rate: k => 5 + jitter(k, 0.2), reach: k => 1400 + (k * 31) % 300, ageDecay: 0.85, fixedAge: false, account: { reach: [1, 1], rate: [5, 5] } },
  'Improving engagement': { rate: k => 3 + 0.15 * k, reach: k => 1500 - 20 * k, account: { reach: [0.85, 1], rate: [6, 4] } },
  'Declining engagement': { rate: k => 7 - 0.15 * k, reach: k => 900 + 60 * k, account: { reach: [1.5, 1], rate: [3.5, 4.5] } },
  'Zero denominators': { rate: k => k >= 22 ? 0 : 4.5 + jitter(k, 0.3), reach: k => k >= 22 ? 0 : 1000 + (k * 19) % 300, account: { reach: [1, 1], rate: [4.5, 4.5] } },
  'Missing and incompatible observations': { rate: k => 4.5 + jitter(k, 0.3), reach: k => 1100 + (k * 17) % 300, account: { reach: [1, 1], rate: [4.6, 4.2] } },
  'Interactions exceeding reach': { rate: k => 150 + (k * 13) % 40, reach: k => 100 + k * 3, account: { reach: [1, 1], rate: [180, 150], engaged: 0.6 } },
  'Unsupported media metrics': { format: k => (['story', 'image', 'reel'] as const)[k % 3], rate: k => 5 + jitter(k, 0.3), reach: k => 900 + (k * 43) % 300, account: { reach: [1, 1], rate: [5, 5] } },
}
function counts(reach: number, interactions: number, mix: Mix, format: MediaFormat, unsupportedViews: boolean): Partial<Record<MediaMetric, MetricValue>> {
  const story = format === 'story'
  const comments = Math.round(interactions * mix.comments), reposts = Math.round(interactions * 0.02)
  const shares = story ? 0 : Math.round(interactions * mix.shares), saves = story ? 0 : Math.round(interactions * mix.saves), replies = story ? Math.round(interactions * 0.1) : 0
  const likes = Math.max(0, interactions - comments - shares - saves - reposts - replies)
  return { reach, views: unsupportedViews ? 'unsupported' : Math.round(reach * 1.6), totalInteractions: likes + comments + shares + saves + reposts + replies, likes, comments, reposts,
    shares: story ? 'unsupported' : shares, saves: story ? 'unsupported' : saves, replies: story ? replies : 'unsupported' }
}
export function makeEngagementScenario(scenario: EngagementScenario): EngagementProfile {
  const account = 'synthetic-engagement-' + scenario.toLowerCase().replace(/[^a-z]+/g, '-')
  const spec = specs[scenario], end = dayNumber(engagementDemoAsOf), cutoff = dayStart(end, zone)
  const missing = scenario === 'Missing and incompatible observations', unsupported = scenario === 'Unsupported media metrics'
  const common = { version: definitionVersion, account, provider: 'synthetic-fixture', apiVersion: null, provenance: 'simulated' as const }
  const media: MediaObservation[] = []
  const lifetimeAt = cutoff - hour
  for (let k = 0; k < 24; k++) {
    const day = end - 59 + Math.floor(k * 2.5), published = dayStart(day, zone) + 18.5 * hour
    const format = spec.format?.(k) ?? 'reel', mix = spec.mix?.(k) ?? baseMix
    const reach = Math.round(spec.reach(k)), interactions = Math.round(reach * spec.rate(k) / 100)
    const paidScope: PaidScope = missing && k === 20 ? 'organic-and-paid' : 'organic'
    const item = { ...common, scope: 'media' as const, mediaId: 'demo-' + String(k + 1).padStart(2, '0'), title: 'Demo post ' + (k + 1), format, publishedAt: stamp(published), paidScope }
    const followersAt = (ms: number) => 2000 + Math.round((ms - (cutoff - 60 * 24 * hour)) / (24 * hour)) * 4
    const metrics = (r: number, i: number) => missing && k % 4 === 1
      ? { reach: r, views: Math.round(r * 1.6), totalInteractions: null } : counts(r, i, mix, format, unsupported && format === 'image')
    const age = (lifetimeAt - published) / (24 * hour), g = 1 - (spec.ageDecay ?? 0.55) * Math.exp(-age / (spec.ageDecay ? 6 : 3))
    media.push({ ...item, collectedAt: stamp(lifetimeAt), observation: 'lifetime', ageHours: null, metrics: metrics(Math.round(reach * g), Math.round(interactions * g)),
      followers: followersAt(lifetimeAt), followersBasis: 'at-observation' })
    if (spec.fixedAge === false) continue
    for (const [hours, fr, fi] of [[24, 0.55, 0.5], [168, 0.9, 0.88]] as const) {
      const at = published + hours * hour
      if (at > lifetimeAt) continue
      media.push({ ...item, collectedAt: stamp(at), observation: 'fixed-age', ageHours: hours, metrics: metrics(Math.round(reach * fr), Math.round(interactions * fi)),
        followers: followersAt(at), followersBasis: 'at-observation' })
    }
  }
  const rows: AccountObservation[] = []
  const add = (metric: AccountMetric, start: number, stop: number, value: number, paidScope: PaidScope = 'organic') => rows.push({ ...common, scope: 'account', metric, metricId: metric,
    value, availability: 'available', periodStart: isoDay(start), periodEnd: isoDay(stop), batch: null, zone, collectedAt: stamp(cutoff + 6 * hour - 24 * hour * (end - stop)), paidScope })
  for (const p of periods) for (const w of p === 60 ? [0] : [0, 1]) {
    const stop = end - w * p, start = stop - p
    const zero = scenario === 'Zero denominators' && p === 7 && w === 0
    const reach = zero ? 0 : Math.round(4200 * (p / 30) ** 0.75 * spec.account.reach[w])
    const interactions = Math.round(reach * spec.account.rate[w] / 100)
    const c = counts(reach, interactions, spec.mix?.(w ? 0 : 23) ?? baseMix, 'reel', false)
    const scope: PaidScope = missing && p === 30 && w === 1 ? 'organic-and-paid' : 'organic'
    add('reach', start, stop, reach, scope); add('views', start, stop, Math.round(reach * 1.7), scope); add('totalInteractions', start, stop, c.totalInteractions as number, scope)
    add('accountsEngaged', start, stop, Math.round(reach * (spec.account.engaged ?? 0.08)), scope); add('profileVisits', start, stop, Math.round(reach * 0.06), scope)
    for (const m of ['likes', 'comments', 'shares', 'saves', 'reposts'] as const) add(m, start, stop, c[m] as number, scope)
    add('replies', start, stop, 0, scope)
  }
  add('followers', end, end, 2240)
  if (missing) {
    // A conflicting duplicate, a record from another account and a mistimed fixed-age snapshot, all excluded by validation.
    rows.push({ ...rows.find(r => r.metric === 'reach' && r.periodStart === isoDay(end - 14))!, value: 1 })
    media.push({ ...media[0], account: 'another-account' })
    media.push({ ...media.find(m => m.observation === 'fixed-age')!, ageHours: 48 })
  }
  return { account, provenance: 'simulated', label: 'Demo · ' + scenario, zone, componentSemantics: { account: 'exhaustive', media: 'exhaustive' }, accountObservations: rows, media }
}
