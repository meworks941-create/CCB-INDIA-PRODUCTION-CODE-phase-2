import { isDateOnly } from '../collaborations/scheduling.ts'
import { paidScopes, type PaidScope } from '../content-intelligence/contracts.ts'
import { measurementBases, type MeasurementBasis } from './evidence.ts'
import type { Target } from './calculations.ts'

export const sections = ['delivery', 'performance', 'targets', 'comparisons', 'outcomes', 'commentary'] as const
export const targetUnits = { views: 'views', 'summed-content-reach': 'accounts', 'total-interactions': 'interactions',
  'unique-reach': 'accounts', 'interaction-rate': '%', conversions: 'events' } as const
export const shareMetrics = ['views', 'reach', 'interactions'] as const
export type ReportTarget = Target & { basis: MeasurementBasis; objective: string }
export type ReportSettings = {
  version: 1; id: string; ownerId: string; accountId: string; collaborationId: string; title: string
  start: string; end: string; scope: PaidScope; basis: MeasurementBasis; contentIds: string[] | null
  objective: string; commentary: string; sections: (typeof sections[number])[]; targets: ReportTarget[]
  shared: boolean; confidential: boolean; shareDelivery: boolean; shareCommentary: boolean
  shareMetric: (typeof shareMetrics[number]) | null; updatedAt: string
}
export const settingsKey = (ownerId: string, accountId: string) => 'ccb-india-demo-v1:campaign-reports:v1:' + JSON.stringify([ownerId, accountId])
const object = (v: unknown): Record<string, unknown> | null => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null
const clean = (v: unknown, max: number) => typeof v === 'string' ? v.trim().slice(0, max) : ''
const isDay = (v: unknown): v is string => typeof v === 'string' && isDateOnly(v)
const id = (v: unknown): v is string => typeof v === 'string' && v.length <= 200 && !!v.trim()
const oneOf = <T extends string>(options: readonly T[], v: unknown): v is T => options.some(option => option === v)

export function restoreTarget(input: unknown): ReportTarget | null {
  const row = object(input)
  if (!row || !id(row.metric) || !Object.hasOwn(targetUnits, row.metric) || !oneOf(paidScopes, row.scope) ||
      !oneOf(measurementBases, row.basis) || !isDay(row.windowStart) || !isDay(row.windowEnd) || row.windowEnd <= row.windowStart ||
      !oneOf(['minimum', 'maximum', 'range'] as const, row.direction) || typeof row.value !== 'number' ||
      !Number.isFinite(row.value) || row.value < 0) return null
  const unit = targetUnits[row.metric as keyof typeof targetUnits]
  if (row.unit !== unit || (unit !== '%' && !Number.isSafeInteger(row.value))) return null
  const upper = row.upper
  if (row.direction === 'range' && (typeof upper !== 'number' || !Number.isFinite(upper) || upper < row.value ||
    (unit !== '%' && !Number.isSafeInteger(upper)))) return null
  return { metric: row.metric, unit, scope: row.scope, basis: row.basis, objective: clean(row.objective, 160),
    windowStart: row.windowStart, windowEnd: row.windowEnd, direction: row.direction, value: row.value,
    ...(row.direction === 'range' && typeof upper === 'number' ? { upper } : {}) }
}

export function restoreReport(input: unknown, ownerId: string, accountId: string): ReportSettings | null {
  const row = object(input)
  if (!row || row.version !== 1 || !id(ownerId) || !id(accountId) || row.ownerId !== ownerId || row.accountId !== accountId ||
      !id(row.id) || !id(row.collaborationId) || !isDay(row.start) || !isDay(row.end) || row.end <= row.start ||
      !oneOf(paidScopes, row.scope) || !oneOf(measurementBases, row.basis) || !clean(row.title, 120) ||
      typeof row.updatedAt !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(row.updatedAt) || !Number.isFinite(Date.parse(row.updatedAt))) return null
  const validTargets = Array.isArray(row.targets) ? row.targets.slice(0, 24).map(restoreTarget).filter((target): target is ReportTarget => target !== null) : []
  return {
    version: 1, ownerId, accountId, id: row.id, collaborationId: row.collaborationId, title: clean(row.title, 120),
    start: row.start, end: row.end, scope: row.scope, basis: row.basis,
    contentIds: row.contentIds === null ? null : Array.isArray(row.contentIds) ? [...new Set(row.contentIds.slice(0, 10000).filter(id))] : [],
    objective: clean(row.objective, 1000), commentary: clean(row.commentary, 6000),
    sections: Array.isArray(row.sections) ? sections.filter(section => (row.sections as unknown[]).includes(section)) : [],
    targets: validTargets, confidential: row.confidential !== false, shared: row.shared === true && row.confidential === false,
    shareDelivery: row.shareDelivery === true, shareCommentary: row.shareCommentary === true,
    shareMetric: oneOf(shareMetrics, row.shareMetric) ? row.shareMetric : null,
    updatedAt: new Date(row.updatedAt).toISOString(),
  }
}

export function restoreReports(raw: string | null, ownerId: string, accountId: string) {
  try {
    const data: unknown = JSON.parse(raw ?? '[]')
    if (!Array.isArray(data)) return []
    const reports = new Map<string, ReportSettings | null>()
    for (const row of data.slice(0, 100)) {
      const report = restoreReport(row, ownerId, accountId)
      if (report) reports.set(report.id, reports.has(report.id) ? null : report)
    }
    return [...reports.values()].filter((row): row is ReportSettings => row !== null)
  } catch { return [] }
}
