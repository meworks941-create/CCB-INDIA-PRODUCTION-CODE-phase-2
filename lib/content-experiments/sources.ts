import { initialContent, verifiedContentPerformance, verifiedCreatorProfile } from '../ccb-data.ts'
import { dayNumber, isoDay, retention } from '../growth/contracts.ts'
import { prepareContent } from '../content-intelligence/engine.ts'
import { buildItems } from '../content-intelligence/performance.ts'
import { legacyContentProfile } from '../content-intelligence/adapters.ts'
import { makeContentScenario, contentDemoAsOf } from '../content-intelligence/scenarios.ts'
import { analyzeEngagement } from '../engagement/engine.ts'
import { definitionVersion, type AccountObservation, type EngagementProfile } from '../engagement/contracts.ts'
import type { ContentProfile } from '../content-intelligence/contracts.ts'
import { frequency } from '../publishing-intelligence/frequency.ts'
import { makePublishingScenario, publishingDemoAsOf } from '../publishing-intelligence/scenarios.ts'
import { weekId, type Dataset, type PeriodObservation } from './analysis.ts'
import type { Experiment } from './contracts.ts'

type Coverage = { start: string; end: string } | null
export function buildSource(profile: ContentProfile, asOf: string, coverage: Coverage, engagement: EngagementProfile | null) {
  const prepared = prepareContent(profile, asOf)
  const end = dayNumber(asOf)
  const published = [...(prepared.normalized?.metas.values() ?? [])].flatMap(meta =>
    meta.published === null ? [] : [{ id: meta.mediaId, at: meta.published, format: meta.format }])
  const compatibleCoverage = coverage && prepared.normalized && prepared.normalized.rejected.every(record => record.scope !== 'metadata')
    ? { start: Math.max(end - retention, dayNumber(coverage.start)), end: Math.min(end, dayNumber(coverage.end)) } : null
  const weeks = compatibleCoverage && compatibleCoverage.start < compatibleCoverage.end
    ? frequency({ published, coverage: compatibleCoverage, zone: profile.zone, end, period: 60, target: null, normalized: [] }).weeks : []
  const windows = engagement && engagement.account === profile.account && engagement.provenance === profile.provenance && engagement.zone === profile.zone
    ? analyzeEngagement(engagement, { asOf, period: 7, basis: 168, definition: 'reach' }).windows : []
  const index = new Map(windows.map(window => [window.start + ':' + window.end + ':' + window.paidScope, window]))
  const cache = new Map<string, Dataset>()
  function dataset(age: Experiment['age'], scope: Experiment['scope']): Dataset {
    const key = age + ':' + scope
    const cached = cache.get(key)
    if (cached) return cached
    const posts = prepared.normalized ? buildItems(prepared.normalized, age, scope, profile.componentSemantics) : []
    const periods = weeks.map((week): PeriodObservation => {
      const window = index.get(week.start + ':' + week.end + ':' + scope)
      const views = window?.values.views, reach = window?.values.reach
      return { id: weekId(week.start), start: week.start, end: week.end, posts: week.posts, complete: true, scope,
        views: views?.value ?? null, reach: reach?.value ?? null, definitions: { views: views?.metricId, reach: reach?.metricId } }
    })
    const result = { account: profile.account, zone: profile.zone, asOf, age, scope,
      posts: new Map(posts.map(post => [post.id, post])), periods: new Map(periods.map(period => [period.id, period])) }
    cache.set(key, result)
    return result
  }
  return { account: profile.account, asOf, legacy: profile.legacy ?? [], dataset }
}

export function experimentSource(source: '' | 'posts' | 'weeks', today: string) {
  if (source === 'posts') return buildSource(makeContentScenario('Balanced content performance'), contentDemoAsOf, null, null)
  if (source === 'weeks') {
    const profile = makePublishingScenario('Irregular publishing frequency')
    const end = dayNumber(publishingDemoAsOf)
    // Fictional account totals, independent of the per-post data.
    const reach = [390, 120, 530, 250, 460, 280, 490, 440]
    const views = [590, 200, 830, 405, 680, 430, 740, 665]
    const accountObservations = reach.flatMap((_, i): AccountObservation[] => {
      const close = end - 7 * (7 - i)
      return (['reach', 'views'] as const).map(metric => ({
        version: definitionVersion, scope: 'account', metric, metricId: metric, account: profile.account,
        value: (metric === 'reach' ? reach : views)[i], availability: 'available',
        periodStart: isoDay(close - 7), periodEnd: isoDay(close), zone: 'Asia/Kolkata', batch: null,
        collectedAt: isoDay(close) + 'T00:00:00+05:30', provider: 'synthetic-fixture', apiVersion: null,
        paidScope: 'organic', provenance: 'simulated',
      }))
    })
    return buildSource(profile.content, publishingDemoAsOf, profile.publishingCoverage, {
      account: profile.account, label: profile.label, provenance: 'simulated', zone: 'Asia/Kolkata',
      componentSemantics: { account: 'partial', media: 'partial' }, accountObservations, media: [],
    })
  }
  const legacy = verifiedContentPerformance.map(post => ({
    id: post.id, title: post.title, format: post.format, date: initialContent.find(item => item.id === post.id)?.date ?? null,
    caption: null, views: post.views, reach: post.reach, suppliedRate: post.interactionRate,
  }))
  const profile = legacyContentProfile({ account: verifiedCreatorProfile.id, label: 'Your account', legacy, reported: [] })
  return buildSource(profile, today, null, null)
}
