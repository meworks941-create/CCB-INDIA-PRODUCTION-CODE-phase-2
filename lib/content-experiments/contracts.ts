import { dayNumber } from '../growth/contracts.ts'
import { attentionFormats, formatLabels, objectives, type MediaFormat, type ObjectiveId } from '../content-intelligence/contracts.ts'
import { mediaFormats } from '../engagement/contracts.ts'

export const dimensions = {
  format: 'Content format', category: 'Content category', duration: 'Content duration',
  timing: 'Publishing time', frequency: 'Posting frequency', sponsorship: 'Sponsored vs organic',
  purpose: 'Educational vs entertainment', series: 'Content series',
} as const
// Category and format are two choices within the first roadmap dimension.
export type Dimension = keyof typeof dimensions
export type Metric = ObjectiveId | 'pooledEngagement'
export const metrics = { ...objectives, pooledEngagement: { label: 'Interactions per reach (pooled)', unit: '%', direction: 'max', attention: false } } as const
export const groups = ['A', 'B'] as const
export type Group = typeof groups[number]
export type Variant = { label: string; lower?: number; upper?: number; format?: MediaFormat }
export type Assignment = { id: string; group: Group; classification?: string }
export interface Experiment {
  id: string; account: string; name: string; hypothesis: string; dimension: Dimension; metric: Metric
  start: string; end: string; age: 24 | 168; scope: 'organic' | 'organic-and-paid'
  target: number; variants: [Variant, Variant]; assignments: Assignment[]
  status: 'collecting' | 'completed' | 'archived'; revision: number; created: string; updated: string
}
export const allowedMetrics = (dimension: Dimension) => (Object.keys(metrics) as Metric[]).filter(metric =>
  dimension === 'frequency' ? metric === 'views' || metric === 'reach' : true)
export const rangeDimension = (dimension: Dimension) => dimension === 'duration' || dimension === 'timing' || dimension === 'frequency'
export const isLabel = (value: unknown, max = 80): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max
export const normalizedLabel = (label: string) => label.trim().toLowerCase()
export const postSponsorship = ['Sponsored', 'Not sponsored'] as const
export const postPurposes = ['Educational', 'Entertainment'] as const

function intervals(variant: Variant, wraps: boolean): [number, number][] {
  const start = variant.lower!, end = variant.upper!
  if (!wraps || start < end) return [[start, end]]
  return [[start, 1440], [0, end]]
}
export function inRange(value: number, variant: Variant, dimension: Dimension) {
  return intervals(variant, dimension === 'timing').some(([start, end]) => dimension === 'frequency'
    ? value >= start && value <= end : value >= start && value < end)
}
export function variantLabel(variant: Variant, dimension: Dimension) {
  if (dimension === 'format' && variant.format) return formatLabels[variant.format]
  return variant.label
}
export function validateExperiment(e: Experiment): string | null {
  if (!e || !isLabel(e.id) || !isLabel(e.account, 160) || !isLabel(e.name) ||
      typeof e.hypothesis !== 'string' || e.hypothesis.length > 500 || !Object.hasOwn(dimensions, e.dimension))
    return 'Enter a name and a valid comparison variable.'
  if (!allowedMetrics(e.dimension).includes(e.metric) || ![24, 168].includes(e.age) || !['organic', 'organic-and-paid'].includes(e.scope))
    return 'Choose a compatible metric and measurement window.'
  const start = dayNumber(e.start), end = dayNumber(e.end)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start)
    return 'Choose a valid date range.'
  if (!Number.isInteger(e.target) || e.target < 3 || e.target > 100)
    return 'Plan between 3 and 100 observations per variant.'
  if (!Array.isArray(e.variants) || e.variants.length !== 2 || !e.variants.every(v => v && isLabel(v.label)))
    return 'Define both variants.'
  const [a, b] = e.variants
  if (e.dimension === 'format') {
    if (!a.format || !b.format || !mediaFormats.includes(a.format) || !mediaFormats.includes(b.format) || a.format === b.format)
      return 'Select two different formats.'
    if (metrics[e.metric].attention && (!attentionFormats.includes(a.format) || !attentionFormats.includes(b.format)))
      return 'This metric needs video in both variants.'
  } else if (normalizedLabel(a.label) === normalizedLabel(b.label)) return 'Give the variants different names.'
  if (e.dimension === 'sponsorship' && (a.label !== postSponsorship[0] || b.label !== postSponsorship[1]) ||
      e.dimension === 'purpose' && (a.label !== postPurposes[0] || b.label !== postPurposes[1]))
    return 'Choose the supported classification.'
  if (rangeDimension(e.dimension)) {
    const max = e.dimension === 'timing' ? 1440 : e.dimension === 'frequency' ? 1000 : 10801
    const valid = e.variants.every(({ lower, upper }) => Number.isInteger(lower) && Number.isInteger(upper) &&
      lower! >= (e.dimension === 'duration' ? 1 : 0) && lower! < max && upper! >= 0 && upper! <= max &&
      (e.dimension === 'timing' ? lower !== upper : e.dimension === 'frequency' ? lower! <= upper! : lower! < upper!))
    if (!valid) return 'Enter valid limits for both variants.'
    const overlaps = intervals(a, e.dimension === 'timing').some(([x, y]) =>
      intervals(b, e.dimension === 'timing').some(([u, v]) => e.dimension === 'frequency'
        ? Math.max(x, u) <= Math.min(y, v) : Math.max(x, u) < Math.min(y, v)))
    if (overlaps) return 'The variant ranges must not overlap.'
  }
  if (!['collecting', 'completed', 'archived'].includes(e.status) || !Number.isSafeInteger(e.revision) || e.revision < 1 ||
      ![e.created, e.updated].every(value => typeof value === 'string' && Number.isFinite(Date.parse(value))))
    return 'This experiment configuration could not be read.'
  return null
}

export function readExperiments(raw: unknown): Experiment[] {
  if (!raw || typeof raw !== 'object') return []
  const state = raw as { version?: unknown; records?: unknown }
  if (state.version !== 1 || !Array.isArray(state.records)) return []
  const ids = new Set<string>()
  return state.records.slice(0, 200).flatMap((e: Experiment) => {
    if (validateExperiment(e) || ids.has(e.id)) return []
    ids.add(e.id)
    const assigned = new Set<string>()
    const assignments = (Array.isArray(e.assignments) ? e.assignments : []).slice(0, 500).filter(a => {
      if (!a || !isLabel(a.id, 160) || !groups.includes(a.group) || assigned.has(a.id) ||
          (a.classification !== undefined && !isLabel(a.classification))) return false
      assigned.add(a.id)
      return true
    })
    return [{ id: e.id, account: e.account, name: e.name, hypothesis: e.hypothesis, dimension: e.dimension,
      metric: e.metric, start: e.start, end: e.end, age: e.age, scope: e.scope, target: e.target,
      variants: e.variants.map(v => ({ label: v.label, ...(rangeDimension(e.dimension) ? { lower: v.lower, upper: v.upper } : {}),
        ...(e.dimension === 'format' ? { format: v.format } : {}) })) as Experiment['variants'],
      assignments: assignments.map(a => ({ id: a.id, group: a.group, ...(a.classification !== undefined ? { classification: a.classification } : {}) })),
      status: e.status, revision: e.revision, created: e.created, updated: e.updated }]
  })
}
export function assign(experiment: Experiment, assignment: Assignment): Experiment {
  if (experiment.status !== 'collecting' || !isLabel(assignment.id, 160) || !groups.includes(assignment.group) ||
      experiment.assignments.length >= 500 || experiment.assignments.some(a => a.id === assignment.id)) return experiment
  return { ...experiment, assignments: [...experiment.assignments, assignment] }
}
