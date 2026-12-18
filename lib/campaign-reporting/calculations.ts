import type { CollaborationRecord } from '../professional-data.ts'
import { calculateProgress, isDeliverableComplete } from '../collaborations/workflow.ts'
import { isDateOnly, localDateAt } from '../collaborations/scheduling.ts'
import { median } from '../content-intelligence/statistics.ts'

/** Campaign calculations are separate from the canonical C03/C13 engines. */
export function deliverySummary(record: CollaborationRecord, ownerId: string, today: string, timezone: string) {
  const workflow = record.workflow
  if (!workflow || workflow.ownerCreatorId !== ownerId || !workflow.scopeConfirmed) return null
  const progress = calculateProgress(record, today)
  let eligible = 0, onTime = 0
  for (const item of workflow.deliverables) {
    if (!item.mandatory || item.state === 'cancelled' || !isDeliverableComplete(item, workflow) || !item.dueDate || !isDateOnly(item.dueDate)) continue
    const approval = item.requiresApproval && !item.requiresPublication && item.state === 'approved' ?
      item.submissionHistory.findLast(s => s.state === 'approved' && (s.source === 'brand-review' || s.source === 'manual-external-review')) : undefined
    const completedAt = item.completedAt ?? approval?.submittedAt
    const completionDate = completedAt && localDateAt(completedAt, timezone)
    if (!completionDate || (isDateOnly(today) && completionDate > today)) continue
    eligible++
    if (completionDate <= item.dueDate) onTime++
  }
  return {
    ...progress,
    submitted: workflow.deliverables.filter(d => d.state === 'submitted' || d.state === 'resubmitted').length,
    approved: workflow.deliverables.filter(d => d.state === 'approved' || d.submissionHistory.some(s => s.state === 'approved')).length,
    published: workflow.deliverables.filter(d => d.state === 'published').length,
    onTimeEligible: eligible, onTime, onTimePercent: eligible ? onTime / eligible * 100 : null,
    limitations: ['On-time completion requires a valid completion timestamp, agreed deadline and timezone.'],
  }
}

/** Each pair must already have passed campaign evidence eligibility and share a measurement basis. */
export type InteractionPair = { contentId: string; interactions: number | null; reach: number | null }
export function interactionSummary(pairs: readonly InteractionPair[]) {
  const unique = new Map<string, InteractionPair>()
  for (const pair of pairs) {
    // Conflicting duplicates are excluded, never selected arbitrarily.
    if (!pair.contentId) continue
    const old = unique.get(pair.contentId)
    if (!old) unique.set(pair.contentId, pair)
    else if (old.interactions !== pair.interactions || old.reach !== pair.reach) unique.set(pair.contentId, { contentId: pair.contentId, interactions: null, reach: null })
  }
  const eligible = [...unique.values()].filter(p => Number.isSafeInteger(p.interactions) && p.interactions! >= 0 && Number.isSafeInteger(p.reach) && p.reach! > 0)
  const interactions = eligible.reduce((n, p) => n + p.interactions!, 0)
  const reach = eligible.reduce((n, p) => n + p.reach!, 0)
  const rates = eligible.map(p => p.interactions! / p.reach! * 100)
  const sumsSafe = Number.isSafeInteger(interactions) && Number.isSafeInteger(reach)
  return { eligibleCount: eligible.length, applicableCount: unique.size,
    pairedCoveragePercent: unique.size ? eligible.length / unique.size * 100 : null,
    weightedPercent: reach && sumsSafe ? interactions / reach * 100 : null,
    meanPercent: rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null,
    medianPercent: median(rates),
    limitation: 'Interactions per summed content reach; not unique engaged people or unique campaign reach.' }
}

export type MetricContext = { metric: string; unit: string; scope: string; windowStart: string; windowEnd: string }
export type Target = MetricContext & { direction: 'minimum' | 'maximum' | 'range'; value: number; upper?: number }
export function evaluateTarget(target: Target | null, observed: (MetricContext & { value: number }) | null, final: boolean) {
  if (!target) return { status: 'target-not-defined' as const, achievementPercent: null }
  if (!Number.isFinite(target.value) || target.value < 0 || !['minimum', 'maximum', 'range'].includes(target.direction) || (target.direction === 'range' && (!Number.isFinite(target.upper) || target.upper! < target.value))) return { status: 'not-assessable' as const, achievementPercent: null }
  if (!observed || !Number.isFinite(observed.value) || observed.value < 0 || (['metric', 'unit', 'scope', 'windowStart', 'windowEnd'] as const).some(k => !target[k] || target[k] !== observed[k])) return { status: 'not-assessable' as const, achievementPercent: null }
  const achieved = target.direction === 'minimum' ? observed.value >= target.value : target.direction === 'maximum' ? observed.value <= target.value : observed.value >= target.value && observed.value <= target.upper!
  return { status: final ? achieved ? 'achieved' as const : 'not-achieved' as const : achieved ? 'provisionally-achieved' as const : 'in-progress' as const,
    achievementPercent: target.direction === 'minimum' && target.value > 0 ? observed.value / target.value * 100 : null }
}

export function descriptiveComparison(value: number | null, baseline: number | null, percentage: boolean) {
  if (value === null || baseline === null || !Number.isFinite(value) || !Number.isFinite(baseline)) return null
  return { absolute: value - baseline, percentagePoints: percentage ? value - baseline : null,
    relativePercent: baseline > 0 ? (value - baseline) / baseline * 100 : null,
    limitation: 'Descriptive comparison; it does not establish causation.' }
}

export function evidenceCoverage(applicableIds: readonly string[], eligibleIds: readonly string[]) {
  const applicable = new Set(applicableIds.filter(Boolean)), eligible = new Set(eligibleIds)
  let count = 0
  for (const id of applicable) if (eligible.has(id)) count++
  return { applicable: applicable.size, eligible: count, percent: applicable.size ? count / applicable.size * 100 : null,
    limitation: 'Evidence coverage is not statistical confidence.' }
}


