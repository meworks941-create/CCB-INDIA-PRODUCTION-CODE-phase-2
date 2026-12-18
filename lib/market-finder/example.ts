import { definitionVersion as audienceVersion, providerMetrics, type AudienceDataset } from '../audience/contracts.ts'
import { definitionVersion as contentVersion, type ContentMetadata, type ContentObservation } from '../content-intelligence/contracts.ts'
import { dayNumber, isoDay } from '../growth/contracts.ts'
import type { Campaign, CreatorProfile } from '../ccb-data.ts'
import { type Inputs } from './contracts.ts'

export function marketExample(ownerId: string, asOf: string, now: string): Inputs {
  const exampleAccount = 'ccb-market-finder-example:' + ownerId
  const identity = { ownerId, accountId: exampleAccount, mode: 'example' } as const
  const bind = <T>(value: T) => ({ ownerId, accountId: exampleAccount, value })
  const day = (offset: number) => isoDay(dayNumber(asOf) + offset)
  const ts = (offset: number) => day(offset) + 'T00:00:00Z'
  const dataset = (population: 'followers' | 'reached', dimension: 'city' | 'age', date: number, segment: number, total: number): AudienceDataset => ({
    version: audienceVersion, account: exampleAccount, provider: 'controlled-market-example', apiVersion: '1', population,
    metric: providerMetrics[population], breakdown: [dimension], unit: 'count', populationTotal: total, reportedTotal: total,
    timeframe: population === 'reached' ? 'custom' : 'lifetime', periodStart: population === 'reached' ? day(date - 7) : null,
    periodEnd: population === 'reached' ? day(date) : null, collectedAt: ts(date), zone: 'UTC', availability: 'available',
    provenance: 'simulated', completeness: 'exhaustive', truncationLimit: null, suppressed: false,
    categories: [{ label: dimension === 'city' ? 'Bengaluru, Karnataka' : '18-24', value: segment },
      { label: dimension === 'city' ? 'Pune, Maharashtra' : '25-34', value: total - segment }],
  })
  const metadata: ContentMetadata[] = []
  const observations: ContentObservation[] = []
  const posts = (topic: string, values: number[], date: number, format: ContentMetadata['format'] = 'reel') => {
    for (const value of values) {
      const mediaId = 'example-' + (metadata.length + 1)
      metadata.push({ version: contentVersion, scope: 'metadata', account: exampleAccount, mediaId, title: null, format,
        productType: null, publishedAt: ts(date), caption: null, durationSeconds: null, durationSource: null,
        permalink: null, category: topic, tags: [], provenance: 'simulated', collectedAt: ts(date + 7) })
      observations.push({ version: contentVersion, scope: 'observation', account: exampleAccount, mediaId, observation: 'fixed-age',
        ageHours: 168, intervalStart: null, intervalEnd: null, collectedAt: ts(date + 7), paidScope: 'organic',
        provider: 'controlled-market-example', apiVersion: '1', provenance: 'simulated',
        metrics: { reach: 100, views: 160, totalInteractions: value }, units: { watchTime: null, skipRate: null } })
    }
  }
  posts('Budget recipes', [4, 5, 6, 7, 100], -16)
  posts('Kitchen tips', [4, 4, 4, 4, 4], -44)
  posts('Kitchen tips', [4, 4, 4, 4, 4], -44, 'carousel')
  posts('Seasonal cooking', [20], -15)
  posts('Kitchen tips', Array(44).fill(4), -17)
  posts('Kitchen tips', [5, 5, 5, 5, 5], -16, 'carousel')
  const creator: CreatorProfile = { id: ownerId, name: 'Example creator', handle: '@market-example', city: 'Bengaluru',
    state: 'Karnataka', category: 'Food', language: 'English', followers: 0, engagement: 0, medianViews: 0, rate: 0, availability: 'Available' }
  const period = { start: day(-30), end: asOf }
  const campaign = (i: number): Campaign => ({ id: 'example-listing-' + i, title: 'Controlled listing', brand: 'Example brand',
    category: i < 5 ? 'Food' : 'Lifestyle', city: 'Bengaluru', budget: 100, creators: 1, status: 'Open', deadline: day(7), description: '' })
  return { identity, actorId: ownerId, role: 'creator', now, asOf, connected: true,
    audience: bind({ account: exampleAccount, label: 'Example account', provenance: 'simulated', datasets: [
      dataset('followers', 'city', -22, 1000, 10000), dataset('followers', 'city', -8, 900, 6000),
      dataset('reached', 'city', -7, 200, 1000), dataset('followers', 'age', -8, 2400, 6000),
    ] }),
    content: bind({ provider: 'controlled-market-example', apiVersion: '1', profile: { account: exampleAccount, label: 'Example account',
      provenance: 'simulated', zone: 'UTC', componentSemantics: 'partial', metadata, observations } }),
    interest: bind([{ dimension: 'topic', label: 'Budget recipes', definition: 'c04-primary-category', population: 'explicit-interest',
      window: period, observedAt: asOf + 'T00:00:00+05:30', provenance: 'simulated', scope: 'organic', format: 'reel', share: 0.30 }]),
    capabilities: bind({ topic: ['Budget recipes', 'Seasonal cooking', 'Kitchen tips'], format: ['reel', 'carousel'], language: ['English'] }),
    demand: bind({ scope: 'example-ccb', current: period, creator, records: Array.from({ length: 20 }, (_, i) => ({
      campaign: campaign(i), scope: 'example-ccb', period, observedOn: asOf, provenance: 'controlled-example', access: 'creator-visible',
    })) }),
  }
}
