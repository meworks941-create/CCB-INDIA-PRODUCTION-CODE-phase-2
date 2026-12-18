import { findCell, type AudienceAnalysis } from './audience/engine.ts'
import { dayNumber, isoDay, retention } from './growth/contracts.ts'
import type { GrowthResult } from './growth/engine.ts'
import type { EngagementAnalysis } from './engagement/engine.ts'
import type { AudienceDimensionEvidence, CreatorAudienceEvidence, PerformanceMetricEvidence } from './opportunity-contracts'

function validAsOf(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(dayNumber(value))
}

function emptyAudienceDimension(state: AudienceDimensionEvidence['state']): AudienceDimensionEvidence {
  return { state, observedOn: null, complete: false, shares: {} }
}

/**
 * Projects only fresh follower-population shares from the validated C02 engine result.
 * Account, provenance, completeness and collection date stay bound to C02's normalized dataset.
 */
export function audienceEvidenceFromAnalysis(analysis: AudienceAnalysis, creatorAccountId: string, asOf: string): CreatorAudienceEvidence | null {
  if (!analysis || typeof analysis.account !== 'string' || !analysis.account || analysis.account !== creatorAccountId || !creatorAccountId || !validAsOf(asOf)
      || (analysis.provenance !== 'measured' && analysis.provenance !== 'simulated')) return null
  const dimensions = {} as CreatorAudienceEvidence['dimensions']
  for (const dimension of ['country', 'city', 'age'] as const) {
    const cell = findCell(analysis, 'followers', dimension)
    if (!cell || cell.state !== 'available' || !cell.summary || !cell.current?.meta) {
      const state: AudienceDimensionEvidence['state'] = cell?.state === 'provider withheld' ? 'withheld'
        : cell?.state === 'invalid data' || cell?.state === 'incompatible comparison' ? 'invalid' : 'not-collected'
      dimensions[dimension] = emptyAudienceDimension(state)
      continue
    }
    const meta = cell.current.meta
    if (meta.kind !== 'snapshot' || meta.population !== 'followers' || meta.account !== analysis.account
      || (meta.provenance === 'simulated') !== (analysis.provenance === 'simulated')) {
      dimensions[dimension] = emptyAudienceDimension('invalid')
      continue
    }
    if (meta.collectedDay === null) {
      dimensions[dimension] = emptyAudienceDimension('not-collected')
      continue
    }
    const age = dayNumber(asOf) - meta.collectedDay
    if (age < 0) {
      dimensions[dimension] = emptyAudienceDimension('invalid')
      continue
    }
    if (age > retention) {
      dimensions[dimension] = emptyAudienceDimension('stale')
      continue
    }
    const shares: Record<string, number> = {}
    let invalid = false
    for (const share of cell.summary.shares) {
      if (share.populationShare === null) continue
      if (!Number.isFinite(share.populationShare) || share.populationShare < 0 || share.populationShare > 1) { invalid = true; break }
      shares[share.id.toLocaleLowerCase('en-IN')] = share.populationShare
    }
    dimensions[dimension] = invalid
      ? emptyAudienceDimension('invalid')
      : { state: 'available', observedOn: isoDay(meta.collectedDay), complete: cell.summary.basis === 'complete' && cell.summary.coverageState === 'available', shares }
  }
  return { accountId: analysis.account, provenance: analysis.provenance, population: 'followers', dimensions }
}

export interface AccountBoundGrowthResult {
  /** Account identity carried from the same normalized input/context used to produce result. */
  accountId: string
  result: GrowthResult
}

function validGrowthResult(result: GrowthResult): result is Extract<GrowthResult, { data: unknown }> & { status: 'available'; data: NonNullable<GrowthResult['data']> } {
  return Boolean(result && result.status === 'available' && result.data?.current)
}

/** Adapts dated C01 follower snapshots; it never reads the undated profile follower total. */
export function followerEvidenceFromGrowth(source: AccountBoundGrowthResult, creatorAccountId: string): PerformanceMetricEvidence[] {
  if (!source || source.accountId !== creatorAccountId || !creatorAccountId || !validGrowthResult(source.result)) return []
  const result = source.result
  const current = result.data.current
  const provenance = current.quality.provenance
  if (!['measured', 'derived', 'simulated'].includes(provenance)) return []
  const asOf = current.end
  const asOfDay = dayNumber(asOf)
  if (!Number.isFinite(asOfDay) || current.quality.daysSinceLastSnapshot === null || current.quality.daysSinceLastSnapshot > retention) return []
  const latest = [...current.series].reverse().find(point => Number.isSafeInteger(point.followers) && point.followers! >= 0 && validAsOf(point.date))
  if (!latest || dayNumber(latest.date) > asOfDay || asOfDay - dayNumber(latest.date) > retention) return []
  return [{ metric: 'followers', accountId: creatorAccountId, provenance, value: latest.followers, observedOn: latest.date }]
}

/**
 * Adapts only account-level C03 reach and interactions-per-reach values from one compatible window.
 * C03 validates account ownership, metric definitions, dates, paid scope and the rolling 60-day limit.
 */
export function performanceEvidenceFromEngagement(analysis: EngagementAnalysis, creatorAccountId: string): PerformanceMetricEvidence[] {
  if (!analysis || analysis.status !== 'available' || analysis.account !== creatorAccountId
      || !['measured', 'simulated'].includes(analysis.provenance ?? '')) return []
  const current = analysis.periodComparison.current
  if (!current || current.start === null || current.end === null || current.end <= current.start) return []
  const start = isoDay(current.start), endExclusive = isoDay(current.end), observedOn = isoDay(current.end - 1)
  const period = analysis.options.period
  if (!validAsOf(analysis.options.asOf) || ![7, 14, 30, 60].includes(period)
      || current.end - current.start !== period || dayNumber(endExclusive) > dayNumber(analysis.options.asOf)
      || dayNumber(start) < dayNumber(analysis.options.asOf) - retention) return []
  const output: PerformanceMetricEvidence[] = []
  const reach = current.values.reach
  if (reach?.availability === 'available' && Number.isSafeInteger(reach.value) && reach.value! >= 0) {
    output.push({ metric: 'reach', accountId: creatorAccountId, provenance: analysis.provenance!, value: reach.value,
      windowStart: start, windowEndExclusive: endExclusive, windowDays: period, observedOn, scope: current.paidScope })
  }
  if (current.intensity.value !== null && Number.isFinite(current.intensity.value) && current.intensity.value >= 0) {
    output.push({ metric: 'engagementPerReach', accountId: creatorAccountId, provenance: analysis.provenance!, value: current.intensity.value,
      windowStart: start, windowEndExclusive: endExclusive, windowDays: period, observedOn, scope: current.paidScope })
  }
  return output
}

