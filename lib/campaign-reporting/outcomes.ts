import { evaluateMetric, type MetricEvidence } from '../portfolio-disclosure.ts'
import { dayNumber, retention } from '../content-intelligence/contracts.ts'

export type OutcomeContext = {
  ownerId: string; accountId: string; collaborationId: string; campaignId?: string
  start: string; end: string; asOf: string
}
type ScopedResult = Omit<OutcomeContext, 'asOf'> & {
  provenance: 'verified-provider' | 'controlled-fixture'
  observedOn: string; source: string; value: number
}
export type UniqueReachEvidence = ScopedResult & { definition: 'deduplicated-campaign-accounts' }
export type AttributionDefinition = { source: string; event: 'conversion' | 'campaign-follow'; rule: string; lookbackDays: number }
export type AttributionEvent = Omit<ScopedResult, 'value' | 'observedOn'> & {
  id: string; event: AttributionDefinition['event']; rule: string; touchOn: string; eventOn: string
}
export type OutcomeSources = {
  growth?: readonly MetricEvidence[]
  uniqueReach?: readonly UniqueReachEvidence[]
  attribution?: readonly AttributionEvent[]
  definitions?: readonly AttributionDefinition[]
}
const matches = (row: Omit<OutcomeContext, 'asOf'>, context: OutcomeContext) =>
  row.ownerId === context.ownerId && row.accountId === context.accountId && row.collaborationId === context.collaborationId &&
  row.campaignId === context.campaignId && row.start === context.start && row.end === context.end

export function evaluateOutcomes(context: OutcomeContext, sources: OutcomeSources, fixture = false) {
  const start = dayNumber(context.start), end = dayNumber(context.end), asOf = dayNumber(context.asOf)
  const provenance = fixture ? 'controlled-fixture' : 'verified-provider'
  const current = Number.isFinite(start) && Number.isFinite(end) && Number.isFinite(asOf) && start < end && start >= asOf - retention && end <= asOf
  const reach = new Set<number>()
  if (current) for (const row of sources.uniqueReach ?? []) {
    const observed = dayNumber(row.observedOn)
    if (matches(row, context) && row.provenance === provenance && row.source.trim() && row.definition === 'deduplicated-campaign-accounts' &&
      observed >= end && observed <= asOf && Number.isSafeInteger(row.value) && row.value >= 0) reach.add(row.value)
  }
  const growth = (metric: 'netGrowth' | 'growthPercent') => {
    const values = new Set<number>()
    if (current && !fixture) for (const row of sources.growth ?? []) {
      if (row.metric !== metric || row.windowStart !== context.start || row.windowEndExclusive !== context.end) continue
      const eligible = evaluateMetric(row, context.accountId, context.asOf).metric
      if (eligible) values.add(eligible.value)
    }
    return values.size === 1 ? [...values][0] : null
  }
  const definitions = new Map<string, AttributionDefinition>()
  for (const d of sources.definitions ?? []) {
    if (d.source.trim() && d.rule.trim() && Number.isInteger(d.lookbackDays) && d.lookbackDays > 0 && d.lookbackDays <= retention)
      definitions.set(JSON.stringify([d.source, d.event, d.rule, d.lookbackDays]), d)
  }
  const byEvent = new Map<string, AttributionDefinition>()
  const ambiguous = new Set<string>()
  for (const d of definitions.values()) {
    if (byEvent.has(d.event)) ambiguous.add(d.event)
    byEvent.set(d.event, d)
  }
  const events = new Map<string, AttributionEvent | null>()
  if (current) for (const row of sources.attribution ?? []) {
    const d = byEvent.get(row.event)
    if (!d || ambiguous.has(row.event) || !matches(row, context) || row.provenance !== provenance ||
      row.rule !== d.rule || row.source !== d.source || !row.id?.trim()) continue
    const touch = dayNumber(row.touchOn), event = dayNumber(row.eventOn)
    if (!(touch >= start && event >= touch && event < end && event - touch <= d.lookbackDays)) continue
    const key = JSON.stringify([d.event, row.id])
    const previous = events.get(key)
    if (!events.has(key)) events.set(key, row)
    else if (previous && (previous.touchOn !== row.touchOn || previous.eventOn !== row.eventOn)) events.set(key, null)
  }
  let conversions = 0, follows = 0
  for (const row of events.values()) {
    if (row?.event === 'conversion') conversions++
    if (row?.event === 'campaign-follow') follows++
  }
  return {
    uniqueReach: reach.size === 1 ? [...reach][0] : null,
    contextualGrowth: { followers: growth('netGrowth'), percent: growth('growthPercent') },
    conversions: conversions || null,
    campaignAttributedGrowth: follows || null,
    attributionDefinitions: [...byEvent.values()].filter(d => !ambiguous.has(d.event)),
  }
}
