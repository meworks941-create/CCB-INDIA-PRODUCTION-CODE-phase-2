import { evaluateTarget, deliverySummary, type MetricContext } from '../campaign-reporting/calculations.ts'
import { restoreTarget } from '../campaign-reporting/settings.ts'
import type { GeneratedReport } from '../campaign-reporting/report.ts'
import { calculateProgress, prioritizeDeadlines } from '../collaborations/workflow.ts'
import { localDateAt } from '../collaborations/scheduling.ts'
import { dayNumber } from '../growth/contracts.ts'
import { eventTime } from '../market-finder/evidence.ts'
import type { CollaborationRecord } from '../professional-data.ts'
import { finite, stable, validText, type Identity, type Observation, type SeriesDefinition, type Window } from './contracts.ts'

export type Context = { identity: Identity; asOf: string; now: string }
export const metric = (id: string, label: string, unit: SeriesDefinition['metric']['unit'], direction: 'higher' | 'lower',
  practical: number, absoluteScale: number): SeriesDefinition['metric'] => ({ id, label, unit, direction, practical, absoluteScale })
export const measured = (ctx: Context, definition: SeriesDefinition, window: Window, unitId: string, value: number | null,
  sample?: Observation['sample']): Observation => ({
  ownerId: ctx.identity.ownerId, accountId: ctx.identity.accountId,
  provenance: ctx.identity.mode === 'example' ? 'controlled-example'
    : ['C08', 'C11', 'C13', 'C15'].includes(definition.source) ? 'workflow' : 'measured',
  definition, window, unitId, observedAt: ctx.now, value, eligible: value !== null, sample,
})
const inWindow = (date: string, window: Window) => Number.isFinite(dayNumber(date)) && date >= window.start && date < window.end
function unique<T extends { id: string }>(rows: readonly T[], equal: (a: T, b: T) => boolean) {
  const index = new Map<string, T>()
  const conflicts = new Set<string>()
  for (const row of rows) {
    if (!validText(row?.id)) continue
    const prior = index.get(row.id)
    if (prior && !equal(prior, row)) conflicts.add(row.id)
    else index.set(row.id, row)
  }
  for (const id of conflicts) index.delete(id)
  return [...index.values()]
}

export type PublishingCommitment = { id: string; ownerId: string; accountId: string; due: string; state: 'confirmed' | 'cancelled' | 'draft';
  receipt?: { at: string; accountId: string; kind: 'provider-confirmed' | 'simulated' | 'controlled-example' } }
export function fulfillment(ctx: Context, window: Window, rows: readonly PublishingCommitment[]) {
  const scoped = rows.filter(row => row.ownerId === ctx.identity.ownerId && row.accountId === ctx.identity.accountId &&
    row.state === 'confirmed' && inWindow(row.due, window) && row.due <= ctx.asOf)
  const eligible = unique(scoped, (a, b) => a.due === b.due && a.receipt?.at === b.receipt?.at &&
    a.receipt?.kind === b.receipt?.kind && a.receipt?.accountId === b.receipt?.accountId)
  const fulfilled = eligible.filter(row => {
    const receipt = row.receipt
    return receipt?.accountId === ctx.identity.accountId && receipt.kind === (ctx.identity.mode === 'example' ? 'controlled-example' : 'provider-confirmed') &&
      eventTime(receipt.at) <= eventTime(ctx.now)
  }).length
  return { eligible: eligible.length, fulfilled, missing: eligible.length - fulfilled, rate: eligible.length ? 100 * fulfilled / eligible.length : null }
}

export function publishingObservations(ctx: Context, window: Window, rows: readonly PublishingCommitment[]) {
  const f = fulfillment(ctx, window, rows)
  const definition: SeriesDefinition = {
    family: 'publishing', source: 'C11', metric: metric('publishing-fulfillment', 'Publishing commitment fulfillment', '%', 'higher', 10, 40),
    cohort: 'confirmed-provider', label: 'Review publishing commitments', scope: 'confirmed-provider', unitOfAnalysis: 'commitment',
    aggregation: 'scalar', persistence: 'inapplicable', action: 'creator', target: { kind: 'reference', reference: { direction: 'higher', value: 100 } },
  }
  return f.eligible ? [measured(ctx, definition, window, 'fulfilled', f.rate, { known: f.eligible, applicable: f.eligible })] : []
}

export type RevisionUnit = { id: string; reviewed: boolean; revisionIds: readonly string[] }
export function revisionIncidence(rows: readonly RevisionUnit[]) {
  const eligible = unique(rows.map(row => ({ ...row, revisionIds: [...new Set(row.revisionIds.filter(id => validText(id)))].sort(stable) })),
    (a, b) => a.reviewed === b.reviewed && JSON.stringify(a.revisionIds) === JSON.stringify(b.revisionIds)).filter(r => r.reviewed)
  const revised = eligible.filter(r => r.revisionIds.length)
  return { reviewed: eligible.length, revised: revised.length, events: new Set(revised.flatMap(r => r.revisionIds.map(id => JSON.stringify([r.id, id])))).size,
    rate: eligible.length ? 100 * revised.length / eligible.length : null }
}

export function collaborationObservations(ctx: Context, window: Window, records: readonly CollaborationRecord[], timezone: string) {
  if (ctx.identity.mode === 'account' && ctx.identity.accountId !== ctx.identity.ownerId) return []
  const scope = [...new Map(records.filter(r => r.workflow?.ownerCreatorId === ctx.identity.ownerId && r.workflow.scopeConfirmed &&
    r.workflow.lifecycle !== 'cancelled' && (ctx.identity.mode === 'example' || r.workflow.provenance !== 'legacy-demo')).map(r => [r.id, r])).values()]
  const scopeRecords: CollaborationRecord[] = scope.map(record => ({ ...record, workflow: { ...record.workflow!,
    deliverables: record.workflow!.deliverables.filter(d => !!d.dueDate && inWindow(d.dueDate, window)) } }))
  const actionable = prioritizeDeadlines(scope, ctx.asOf, timezone, ctx.identity.ownerId)
    .filter(row => row.urgency === 'overdue' && row.actionable && !!row.deadline && inWindow(row.deadline, window))
  const delivery = scopeRecords.flatMap(record => {
    const result = deliverySummary(record, ctx.identity.ownerId, ctx.asOf, timezone)
    return result ? [result] : []
  })
  const reviewed = scope.flatMap(record => record.workflow!.deliverables.flatMap(d => {
    if (d.state === 'cancelled') return []
    const history = d.submissionHistory.filter(item => (item.source === 'brand-review' || item.source === 'manual-external-review') &&
      eventTime(item.submittedAt) <= eventTime(ctx.now) && inWindow(localDateAt(item.submittedAt, timezone) ?? '', window))
    return history.length ? [{ id: JSON.stringify([record.id, d.id]), reviewed: true,
      revisionIds: history.filter(h => h.state === 'changes-requested').map(h => h.operationId || h.id) }] : []
  }))
  const revisions = revisionIncidence(reviewed)
  const onTime = delivery.reduce((n, row) => n + row.onTime, 0)
  const onTimeEligible = delivery.reduce((n, row) => n + row.onTimeEligible, 0)
  const required = scopeRecords.reduce((n, record) => n + calculateProgress(record).requiredTotal, 0)
  const closed = scopeRecords.filter(record => record.workflow!.lifecycle === 'completed').map(record => calculateProgress(record))
  const completed = closed.reduce((n, result) => n + result.requiredCompleted, 0)
  const closedRequired = closed.reduce((n, result) => n + result.requiredTotal, 0)
  const make = (id: string, label: string, value: number, n: number, direction: 'higher' | 'lower', reference?: number) => measured(ctx,
    { family: 'collaboration', source: 'C13', metric: metric(id, label, '%', direction, 10, 40), cohort: 'confirmed-required',
      label, unitOfAnalysis: 'deliverable', scope: 'agreed-deliverables', aggregation: 'scalar', persistence: 'inapplicable', action: 'shared',
      ...(reference === undefined ? {} : { target: { kind: 'reference', reference: { direction, value: reference } } }) },
    window, id, value, { known: n, applicable: n })
  return [
    ...(onTimeEligible ? [make('on-time', 'Review on-time collaboration delivery', 100 * onTime / onTimeEligible, onTimeEligible, 'higher', 100)] : []),
    ...(required ? [make('actionable-overdue', 'Review overdue collaboration work', 100 * actionable.length / required, required, 'lower', 0)] : []),
    ...(closedRequired ? [make('required-completion', 'Review completion of agreed delivery', 100 * completed / closedRequired, closedRequired, 'higher', 100)] : []),
    ...(revisions.rate !== null ? [make('revision-incidence', 'Review collaboration revision patterns', revisions.rate, revisions.reviewed, 'lower')] : []),
  ]
}

export type Kpi = { id: string; ownerId: string; accountId: string; target: NonNullable<ReturnType<typeof restoreTarget>>;
  observed: (MetricContext & { value: number }) | null; final: boolean; assessment?: Pick<ReturnType<typeof evaluateTarget>, 'status'> }
export function campaignShortfalls(ctx: Context, rows: readonly Kpi[]) {
  const groups = new Map<string, { window: Window; comparable: number; assessed: number; missed: number; definition: string }>()
  const eligible = unique(rows.filter(row => row.ownerId === ctx.identity.ownerId && row.accountId === ctx.identity.accountId && row.final),
    (a, b) => JSON.stringify(a) === JSON.stringify(b))
  for (const row of eligible) {
    const target = restoreTarget(row.target)
    if (!target) continue
    const window = { start: target.windowStart, end: target.windowEnd }
    if (window.end > ctx.asOf || !(dayNumber(ctx.asOf) - dayNumber(window.start) <= 60)) continue
    const definition = JSON.stringify([target.metric, target.unit, target.direction, target.scope, target.basis,
      dayNumber(window.end) - dayNumber(window.start)])
    const key = JSON.stringify([definition, window.start, window.end])
    const group = groups.get(key) ?? { window, comparable: 0, assessed: 0, missed: 0, definition }
    const assessment = row.assessment ?? evaluateTarget(target, row.observed, true)
    group.comparable++
    if (assessment.status === 'achieved' || assessment.status === 'not-achieved') group.assessed++
    if (assessment.status === 'not-achieved') group.missed++
    groups.set(key, group)
  }
  return [...groups.values()].map(g => ({ ...g, incidence: g.assessed ? 100 * g.missed / g.assessed : null,
    coverage: g.assessed / g.comparable }))
}
export function campaignObservations(ctx: Context, rows: readonly Kpi[]) {
  return campaignShortfalls(ctx, rows).map(g => measured(ctx, {
    family: 'campaign', source: 'C15', metric: metric('campaign-assessed-shortfalls', 'Campaign targets missed', '%', 'lower', 10, 40),
    cohort: g.definition, label: 'Review comparable campaign KPI shortfalls', unitOfAnalysis: 'obligation', scope: g.definition,
    aggregation: 'scalar', persistence: 'inapplicable', action: 'shared', target: { kind: 'reference', reference: { direction: 'lower', value: 0 } },
  }, g.window, 'assessed-obligations', g.incidence, { known: g.assessed, applicable: g.comparable }))
}
export function reportObligations(report: GeneratedReport, identity: Identity): Kpi[] {
  if (report.settings.ownerId !== identity.ownerId || report.settings.accountId !== identity.accountId ||
    report.example !== (identity.mode === 'example')) return []
  const config = report.settings
  return report.targets.map(row => {
    const target = row.target
    return { id: JSON.stringify([config.collaborationId, target.metric, target.basis, target.scope, target.windowStart, target.windowEnd, target.direction]),
      ownerId: identity.ownerId, accountId: identity.accountId, target, final: report.final,
      observed: finite(row.observed) ? { metric: target.metric, unit: target.unit, scope: target.scope,
        windowStart: target.windowStart, windowEnd: target.windowEnd, value: row.observed } : null,
      assessment: { status: row.status } }
  })
}
