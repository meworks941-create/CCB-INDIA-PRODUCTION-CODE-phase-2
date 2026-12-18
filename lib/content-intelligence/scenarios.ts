// Deterministic, explicitly simulated content scenarios. Each uses its own fictional account and is never combined with
// the measured Wealthcrafter sample. Cumulative snapshots follow a simple saturating curve purely to exercise the engine.
import { dayNumber, dayStart, definitionVersion, isoDay, type ContentMetadata, type ContentObservation, type ContentProfile, type MediaFormat, type PaidScope } from './contracts.ts'
export const contentDemoAsOf = '2026-12-06'
export const contentScenarioNames = [
  'Balanced content performance', 'One highly dominant Reel', 'High discovery, weak attention', 'Strong attention, limited discovery', 'Duration-band differences',
  'Topic performance differences', 'Pareto-optimal alternatives', 'Continued view accumulation', 'Rapidly slowing accumulation', 'Missing duration or watch time',
  'Incompatible observation ages', 'Insufficient category samples', 'Missing or unclassified metadata',
] as const
export type ContentScenario = typeof contentScenarioNames[number]
const zone = 'Asia/Kolkata' as const, hour = 3600000
const stamp = (ms: number) => new Date(ms + 330 * 60000).toISOString().slice(0, 19) + '+05:30'
const topics = ['Investing basics', 'Budgeting', 'Tax planning', 'Market updates']
interface Post { format: MediaFormat; category: string | null; tags: string[]; duration: number | null; views: number; ratio: number | null; skip: number | null; rate: number; shares: number; saves: number; scope: PaidScope }
const jitter = (k: number, size: number) => ((k * 5) % 7 - 3) * size
function post(s: ContentScenario, k: number): Post {
  const reelDefault = !(k % 5 === 3 || k % 7 === 5)
  const p: Post = { format: k % 5 === 3 ? 'carousel' : k % 7 === 5 ? 'image' : 'reel', category: topics[k % 4], tags: k % 3 === 0 ? ['beginner'] : k % 3 === 1 ? ['beginner', 'checklist'] : ['deep dive'],
    duration: reelDefault ? 12 + (k * 7) % 50 : null, views: 2000 + (k * 137) % 900, ratio: 0.55 + jitter(k, 0.015), skip: 40 + jitter(k, 1), rate: 5 + ((k * 7) % 5 - 2) * 0.3,
    shares: 0.07, saves: 0.1, scope: 'organic' }
  const reel = (o: Partial<Post>) => Object.assign(p, { format: 'reel' as const, duration: p.duration ?? 12 + (k * 7) % 50 }, o)
  switch (s) {
    case 'One highly dominant Reel': if (k === 48) reel({ views: 80000 }); break
    case 'High discovery, weak attention': if (k % 5 === 0) reel({ views: 9000 + k * 10, ratio: 0.25 + jitter(k, 0.01), skip: 66 }); break
    case 'Strong attention, limited discovery': if (k % 5 === 2) reel({ views: 600 + k * 5, ratio: 0.95 + jitter(k, 0.01), skip: 21, shares: 0.2 }); break
    case 'Duration-band differences': reel({ duration: [10, 24, 45, 80][k % 4], ratio: [0.85, 0.62, 0.45, 0.3][k % 4] + jitter(k, 0.01), skip: [30, 38, 46, 55][k % 4] + jitter(k, 0.5) }); break
    case 'Topic performance differences': if (p.category === 'Tax planning') Object.assign(p, { shares: 0.22, views: Math.round(p.views * 1.4) }); break
    case 'Pareto-optimal alternatives': reel([{ views: 9000 + k * 7, ratio: 0.35 }, { views: 2000 + k * 7, ratio: 0.75 }, { views: 2500 + k * 7, ratio: 0.3 }][k % 3]); break
    case 'Missing duration or watch time': if (p.format === 'reel' && k % 3 === 0) p.duration = null; break
    case 'Incompatible observation ages': if (k % 6 === 0) p.scope = 'organic-and-paid'; break
    case 'Insufficient category samples': p.category = ['Investing basics', 'Budgeting', 'Tax planning', 'Market updates', 'Insurance', 'Retirement', 'Crypto explainers', 'Career money'][k % 8]; break
    case 'Missing or unclassified metadata': if (k % 3 === 0) Object.assign(p, { category: null, tags: [] }); break
  }
  return p
}
export function makeContentScenario(s: ContentScenario): ContentProfile {
  const account = 'synthetic-content-' + s.toLowerCase().replace(/[^a-z]+/g, '-')
  const end = dayNumber(contentDemoAsOf), cutoff = dayStart(end, zone), lifetimeAt = cutoff - hour
  const tau = s === 'Continued view accumulation' ? 20 : s === 'Rapidly slowing accumulation' ? 0.8 : 3
  const common = { version: definitionVersion, account, provenance: 'simulated' as const }
  const metadata: ContentMetadata[] = [], observations: ContentObservation[] = []
  for (let k = 0; k < 60; k++) {
    const p = post(s, k), id = 'demo-' + String(k + 1).padStart(2, '0'), published = dayStart(end - 60 + k, zone) + 18.5 * hour
    const undated = s === 'Missing or unclassified metadata' && k % 10 === 4
    const invalidDuration = s === 'Missing duration or watch time' && k === 37
    metadata.push({ ...common, scope: 'metadata', mediaId: id, title: 'Demo post ' + (k + 1), format: p.format, productType: p.format === 'reel' ? 'REELS' : 'FEED',
      publishedAt: undated ? null : stamp(published), caption: 'Demo caption ' + (k + 1) + ' #money' + (k % 2 ? ' #investing' : ''),
      durationSeconds: invalidDuration ? 0 : p.duration, durationSource: p.duration === null && !invalidDuration ? null : 'provider', permalink: 'https://www.instagram.com/p/demo' + (k + 1) + '/',
      category: p.category, tags: p.tags, collectedAt: stamp(lifetimeAt) })
    const video = p.format === 'reel', ms = s === 'Missing duration or watch time' && k % 2 === 0
    const snap = (hours: number) => {
      const views = Math.round(p.views * (1 - Math.exp(-hours / 24 / tau))), reach = Math.round(views * 0.72), i = Math.round(reach * p.rate / 100)
      const comments = Math.round(i * 0.08), shares = Math.round(i * p.shares), saves = video || p.format === 'carousel' ? Math.round(i * p.saves) : Math.round(i * p.saves), reposts = Math.round(i * 0.02)
      const likes = Math.max(0, i - comments - shares - saves - reposts)
      // Watch time is reported by the provider whether or not a duration was recorded, so it uses the Reel's actual length.
      const actualLength = p.duration ?? 12 + (k * 7) % 50
      const avg = video && p.ratio !== null ? Math.round(actualLength * p.ratio * 10) / 10 : null
      const noWatch = s === 'Missing duration or watch time' && k % 4 === 1, withheldSkip = s === 'Missing duration or watch time' && k % 5 === 2
      return { views, reach, totalInteractions: likes + comments + shares + saves + reposts, likes, comments, shares, saves, reposts, replies: 'unsupported' as const,
        avgWatchTime: !video ? 'unsupported' as const : noWatch || avg === null ? null : ms ? Math.round(avg * 1000) : avg,
        totalWatchTime: !video ? 'unsupported' as const : noWatch || avg === null ? null : ms ? Math.round(avg * views * 1000) : Math.round(avg * views),
        skipRate: !video ? 'unsupported' as const : withheldSkip ? 'withheld' as const : p.skip }
    }
    const units = { watchTime: ms ? 'milliseconds' as const : 'seconds' as const, skipRate: 'percent' as const }
    const base = { ...common, scope: 'observation' as const, mediaId: id, paidScope: p.scope, provider: 'synthetic-fixture', apiVersion: null, units, intervalStart: null, intervalEnd: null }
    const age = (lifetimeAt - published) / hour
    observations.push({ ...base, observation: 'lifetime', ageHours: null, collectedAt: stamp(lifetimeAt), metrics: snap(age) })
    if (s === 'Incompatible observation ages' || undated) continue
    for (const h of [24, 168, 336]) if (published + h * hour <= lifetimeAt)
      observations.push({ ...base, observation: 'fixed-age', ageHours: h, collectedAt: stamp(published + h * hour), metrics: snap(h) })
    if (s === 'Continued view accumulation') for (const days of [7, 30]) {
      const from = dayStart(end - days, zone), startAge = Math.max(0, (from - published) / hour)
      if (published < cutoff) observations.push({ ...base, observation: 'interval', ageHours: null, intervalStart: isoDay(end - days), intervalEnd: isoDay(end), collectedAt: stamp(lifetimeAt),
        metrics: { views: snap(age).views - (startAge > 0 ? snap(startAge).views : 0) } })
    }
  }
  if (s === 'Incompatible observation ages') observations.push({ ...observations[10], observation: 'fixed-age', ageHours: 24 })
  if (s === 'Missing duration or watch time') observations.push({ ...observations.find(o => o.mediaId === 'demo-12')!, units: { watchTime: null, skipRate: 'percent' }, collectedAt: stamp(lifetimeAt - hour) })
  if (s === 'Missing or unclassified metadata') {
    metadata.push({ ...metadata[2], account: 'another-account' }, { ...metadata[5], title: 'Conflicting title' })
    const image = metadata.find(m => m.format === 'image' && m.mediaId !== metadata[5].mediaId && m.account === account)!
    observations.push({ ...observations.find(o => o.mediaId === image.mediaId && o.observation === 'lifetime')!, collectedAt: stamp(lifetimeAt - 2 * hour), metrics: { views: 10, avgWatchTime: 4 } })
  }
  return { account, provenance: 'simulated', label: 'Demo · ' + s, zone, componentSemantics: 'exhaustive', metadata, observations }
}
