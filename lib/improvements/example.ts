import { definitionVersion, type ContentMetadata, type ContentObservation, type ContentProfile } from '../content-intelligence/contracts.ts'
import { dayNumber, isoDay } from '../growth/contracts.ts'
import { analysisWindows, contentDiagnostics } from './analytics.ts'
import { campaignObservations, measured, metric, publishingObservations, type Context, type Kpi, type PublishingCommitment } from './operations.ts'
import { improvementExampleAccount } from './workflow.ts'
import type { DiagnosticInput, SeriesDefinition } from './contracts.ts'

export function improvementExample(ownerId: string, asOf: string, now: string, followup = false) {
  const accountId = improvementExampleAccount(ownerId)
  const identity = { ownerId, accountId, mode: 'example' } as const
  const ctx: Context = { identity, asOf, now }
  const day = (offset: number) => isoDay(dayNumber(asOf) + offset)
  const at = (offset: number) => day(offset) + 'T00:00:00Z'
  const metadata: ContentMetadata[] = [], observations: ContentObservation[] = []
  const provider = 'controlled-improvement-example'
  for (const [offset, format, reach, interactions, saves] of [
    [-47, 'reel', 1500, 78, 35], [-17, 'reel', 1000, 34, 10],
    [-46, 'carousel', 1000, 55, 25], [-16, 'carousel', 950, 52, 24],
  ] as const) {
    for (let i = 0; i < 6; i++) {
      const mediaId = 'improvement-example-' + (metadata.length + 1)
      metadata.push({ version: definitionVersion, scope: 'metadata', account: accountId, mediaId,
        title: 'Controlled ' + format + ' ' + (i + 1), format, productType: null, publishedAt: at(offset), caption: null,
        durationSeconds: null, durationSource: null, permalink: null, category: i < 5 ? 'Tutorial' : 'Reference',
        tags: [], provenance: 'simulated', collectedAt: at(offset + 7) })
      observations.push({ version: definitionVersion, scope: 'observation', account: accountId, mediaId, observation: 'fixed-age',
        ageHours: 168, intervalStart: null, intervalEnd: null, collectedAt: at(offset + 7), paidScope: 'organic',
        provider, apiVersion: '1', provenance: 'simulated',
        metrics: { reach, views: reach * 2, totalInteractions: interactions, saves }, units: { watchTime: null, skipRate: null } })
    }
  }
  const profile: ContentProfile = { account: accountId, label: 'Controlled improvements example', provenance: 'simulated', zone: 'UTC',
    componentSemantics: 'partial', metadata, observations }
  const content = { ownerId, profile, provider, apiVersion: '1', scope: 'organic', age: 168, intent: { maxTopicShare: .65 } } as const
  const analytical = contentDiagnostics(ctx, content)
  const [previous, recent] = analysisWindows(asOf)
  const commitments: PublishingCommitment[] = Array.from({ length: 12 }, (_, i) => ({
    id: 'planned-' + i, ownerId, accountId, due: day(-14 + i), state: 'confirmed',
    ...(i < 7 ? { receipt: { at: at(-14 + i), accountId, kind: 'controlled-example' as const } } : {}),
  }))
  const target = { direction: 'minimum', metric: 'views', unit: 'views', scope: 'organic', basis: 'interval',
    objective: 'Example measured views', windowStart: recent.start, windowEnd: recent.end, value: 100 } as const
  const obligations: Kpi[] = [120, 150, 100, 50, null].map((value, i) => ({
    id: 'obligation-' + i, ownerId, accountId, target, observed: value === null ? null : { ...target, value }, final: true,
  }))
  const growth: SeriesDefinition = { family: 'growth', source: 'C07', metric: metric('weekly-follower-change', 'Weekly follower change', 'count', 'higher', 2, 16),
    cohort: 'covered-example-weeks', label: 'Review a sustained growth slowdown', scope: 'weekly-follower-change',
    unitOfAnalysis: 'period', aggregation: 'scalar', persistence: 'applicable', action: 'creator' }
  const growthRows = [58, 56, 59, 51, 47, 42, 39, 34].map((value, i) => measured(ctx, growth,
    { start: day(-56 + i * 7), end: day(-49 + i * 7) }, 'growth-change', value))
  const followupDefinition: SeriesDefinition = { family: 'engagement', source: 'C03',
    metric: metric('tracked-engagement', 'Interactions per reach', '%', 'higher', .25, 5), cohort: 'tracked-reels',
    label: 'Review your tracked Reel interaction rate', scope: '7-day-interval-equal-age',
    unitOfAnalysis: 'post', aggregation: 'scalar', persistence: 'inapplicable', action: 'creator' }
  const tracking = [5.2, 3.4, ...(followup ? [4.2] : [])].map((value, i) => measured(ctx, followupDefinition,
    { start: day(-21 + i * 7), end: day(-14 + i * 7) }, 'paired-rate', value, { known: 6, applicable: 6 }))
  const revisions: SeriesDefinition = {
    family: 'collaboration', source: 'C13', metric: metric('revision-incidence', 'Deliverables requiring revision', '%', 'lower', 10, 40),
    cohort: 'reviewed-example-deliverables', label: 'Review collaboration revision patterns', scope: 'reviewed-deliverables',
    unitOfAnalysis: 'deliverable', aggregation: 'scalar', persistence: 'inapplicable', action: 'shared',
  }
  const alignment: SeriesDefinition = {
    family: 'alignment', source: 'C17', metric: metric('matched-allocation', 'Content allocation for tutorial interests', '%', 'higher', 5, 25),
    cohort: 'example-explicit-tutorial-interests', label: 'Review the allocation for tutorial interests', scope: 'explicitly-classified-topic-interest',
    unitOfAnalysis: 'post', aggregation: 'scalar', persistence: 'inapplicable', action: 'creator',
    target: { kind: 'reference', reference: { direction: 'higher', value: 30 } },
  }
  const input: DiagnosticInput = { identity, actorId: ownerId, role: 'creator', connected: true, asOf, now,
    observations: [...analytical.observations, ...publishingObservations(ctx, recent, commitments), ...campaignObservations(ctx, obligations),
      ...growthRows, ...tracking, measured(ctx, revisions, previous, 'reviewed', 10, { known: 10, applicable: 10 }),
      measured(ctx, revisions, recent, 'reviewed', 30, { known: 10, applicable: 10 }),
      measured(ctx, alignment, recent, 'classified-allocation', 10, { known: 10, applicable: 10 })] }
  return { input, profile, patterns: analytical.patterns }
}
