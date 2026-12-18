// Deterministic, explicitly simulated audience-quality scenarios on separate fictional accounts. They test statistical
// behaviour; none represents confirmed fake followers, because no validated ground truth exists.
import { definitions, isoDay, type Metric, type Observation } from '../growth/contracts.ts'
import { makeAudienceScenario, type AudienceScenario } from '../audience/scenarios.ts'
import { makeEngagementScenario, type EngagementScenario } from '../engagement/scenarios.ts'
import { makeContentScenario, type ContentScenario } from '../content-intelligence/scenarios.ts'
import { dayNumber, type ContextEvent, type QualityProfile } from './contracts.ts'
export const qualityDemoAsOf = '2026-12-06'
export const qualityScenarioNames = [
  'Stable organic growth', 'One isolated growth spike', 'Repeated unusual growth observations', 'Growth spike with a high-performing post', 'Constant growth with zero MAD',
  'Follower-flow reconciliation discrepancy', 'Different follower and reached compositions', 'Concentrated engagement', 'Low engagement with stable observations',
  'Incomplete data', 'Incompatible demographic reporting windows', 'Mixed-provenance rejection',
] as const
export type QualityScenario = typeof qualityScenarioNames[number]
const end = dayNumber(qualityDemoAsOf), start = end - 60
const relabel = <T extends { account: string }>(rows: readonly T[], account: string) => rows.map(r => ({ ...r, account }))
function growth(account: string, change: (i: number) => number, o: { flows?: boolean; flowResidual?: (i: number) => number; every?: number; provenanceAt?: number } = {}) {
  const context = { account, zone: 'UTC' as const, source: 'deterministic-example', provenance: 'simulated' as const }
  const records: Observation[] = []
  const add = (metric: Metric, a: number, b: number, value: number, provenance: 'simulated' | 'measured' = 'simulated') => {
    const [unit, aggregation] = definitions[metric]
    records.push({ ...context, provenance, metric, unit, aggregation, scope: 'account', version: 1, start: isoDay(a), end: isoDay(b), observedAt: isoDay(b) + 'T00:00:00Z', availability: 'available', value } as Observation)
  }
  let total = 2400
  for (let i = 0; i <= 60; i++) {
    const day = start + i
    if (i) total += change(i - 1)
    if (!o.every || i % o.every === 0) add('followers', day, day, total, o.provenanceAt === i ? 'measured' : 'simulated')
    if (i < 60 && o.flows !== false && !o.every) {
      const c = change(i), unfollows = 3 + (i * 5) % 4, follows = c + unfollows - (o.flowResidual?.(i) ?? 0)
      add('follows', day, day + 1, Math.max(0, follows)); add('unfollows', day, day + 1, unfollows + Math.max(0, -follows))
      add('dailyReach', day, day + 1, 900 + (i * 37) % 300 + Math.max(0, c) * 12)
    }
  }
  return { context, records }
}
const stable = (i: number) => 6 + ((i * 7) % 5) - 2
export function makeQualityScenario(s: QualityScenario): QualityProfile {
  const account = 'synthetic-quality-' + s.toLowerCase().replace(/[^a-z]+/g, '-')
  const audienceName: AudienceScenario = s === 'Different follower and reached compositions' ? 'Different follower and reached distributions'
    : s === 'Incompatible demographic reporting windows' ? 'Incompatible reporting periods' : s === 'Incomplete data' ? 'Unknown population total' : 'Composition change over time'
  const engagementName: EngagementScenario = s === 'Concentrated engagement' ? 'Highly concentrated interactions' : 'Stable engagement'
  const contentName: ContentScenario = s === 'Growth spike with a high-performing post' ? 'One highly dominant Reel' : 'Balanced content performance'
  const a = makeAudienceScenario(audienceName), e = makeEngagementScenario(engagementName), c = makeContentScenario(contentName)
  let engagement = { ...e, account, accountObservations: relabel(e.accountObservations as { account: string }[], account), media: relabel(e.media as { account: string }[], account) }
  if (s === 'Low engagement with stable observations') {
    // Interactions scaled down to a fifth; reach unchanged. Low engagement must not become an authenticity penalty.
    const scale = (v: unknown) => typeof v === 'number' ? Math.floor(v / 5) : v
    const interaction = ['totalInteractions', 'likes', 'comments', 'shares', 'saves', 'replies', 'reposts']
    engagement = { ...engagement, accountObservations: engagement.accountObservations.map(r => { const x = r as unknown as { metric: string; value: unknown }; return interaction.includes(x.metric) ? { ...r, value: scale(x.value) } : r }),
      media: engagement.media.map(m => { const x = m as unknown as { metrics: Record<string, unknown> }; return { ...m, metrics: Object.fromEntries(Object.entries(x.metrics).map(([k, v]) => [k, interaction.includes(k) ? scale(v) : v])) } }) }
  }
  const spikeDay = 48, events: ContextEvent[] = []
  let g: ReturnType<typeof growth> | null
  switch (s) {
    case 'One isolated growth spike': g = growth(account, i => i === 52 ? 120 : stable(i)); break
    case 'Repeated unusual growth observations': g = growth(account, i => [33, 41, 55].includes(i) ? 95 + i : i === 47 ? -70 : stable(i)); break
    case 'Growth spike with a high-performing post': g = growth(account, i => i === spikeDay ? 150 : i === spikeDay + 1 ? 40 : stable(i))
      events.push({ date: isoDay(start + spikeDay), kind: 'sponsored', note: 'Paid partnership Reel, boosted for 48 hours', source: 'creator-provided' }); break
    case 'Constant growth with zero MAD': g = growth(account, i => i === 55 ? 9 : 5); break
    case 'Follower-flow reconciliation discrepancy': g = growth(account, stable, { flowResidual: i => i >= 40 && i % 3 === 0 ? 3 : 0 }); break
    case 'Incomplete data': g = growth(account, stable, { every: 3 }); break
    case 'Mixed-provenance rejection': g = growth(account, stable, { provenanceAt: 20 }); break
    default: g = growth(account, stable)
  }
  const incomplete = s === 'Incomplete data'
  return { account, provenance: 'simulated', label: 'Demo · ' + s, growth: g,
    audience: { ...a, account, provenance: s === 'Mixed-provenance rejection' ? 'measured' : 'simulated', datasets: incomplete ? relabel(a.datasets as { account: string }[], account).filter(d => (d as unknown as { population: string }).population === 'followers') : relabel(a.datasets as { account: string }[], account) },
    engagement: incomplete ? null : engagement,
    content: incomplete ? null : { ...c, account, metadata: relabel(c.metadata as { account: string }[], account), observations: relabel(c.observations as { account: string }[], account) },
    events }
}
