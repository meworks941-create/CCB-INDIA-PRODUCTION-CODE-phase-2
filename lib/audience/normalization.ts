import { dayNumber } from '../growth/contracts.ts'
import {
  audienceConfig, availabilities, availabilityState, categoryIdentity, completenessValues, definitionVersion, dimensions, populationKind,
  populations, timeframes, type AudienceDataset, type CategoryKind, type Dimension, type State,
} from './contracts.ts'
export interface Category {
  id: string
  label: string
  rawLabels: string[]
  kind: CategoryKind
  recognized: boolean
  value: number
}
export type Meta = Omit<AudienceDataset, 'categories' | 'breakdown'> & {
  breakdown: Dimension[]
  key: string
  kind: 'snapshot' | 'period'
  /** Day numbers derived from the stated dates, or null. */
  startDay: number | null
  endDay: number | null
  collectedDay: number | null
}
export interface NormalizedDataset {
  state: State
  reason: string | null
  meta: Meta | null
  categories: Category[]
  /** Categories the provider named but whose values were suppressed. */
  withheld: { id: string; label: string }[]
  issues: { duplicates: number; unrecognized: string[] }
}
export const breakdownKey = (breakdown: readonly string[]) => breakdown.join('+')
const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max
const nullableText = (v: unknown) => v === null || isText(v)
const timestamp = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v))
export const sumTolerance = (n: number) => Math.max(audienceConfig.countSumTolerance.absolute, audienceConfig.countSumTolerance.relative * n)
/**
 * Validates one untrusted dataset. `expected` binds it to the account and provenance of the profile:
 * a mismatch is rejected outright so populations from different accounts or sources can never mix.
 */
export function normalizeDataset(input: unknown, expected: { account: string; provenance: 'measured' | 'simulated' }): NormalizedDataset {
  const fail = (state: State, reason: string, meta: Meta | null = null): NormalizedDataset =>
    ({ state, reason, meta, categories: [], withheld: [], issues: { duplicates: 0, unrecognized: [] } })
  if (!input || typeof input !== 'object' || Array.isArray(input)) return fail('invalid data', 'dataset is not an object')
  const d = input as Record<string, unknown>
  if (d.version !== definitionVersion) return fail('invalid data', 'unsupported definition version')
  if (!isText(d.account) || d.account !== expected.account) return fail('invalid data', 'account mismatch')
  if (d.provenance !== 'measured' && d.provenance !== 'derived' && d.provenance !== 'simulated') return fail('invalid data', 'invalid provenance')
  if ((d.provenance === 'simulated') !== (expected.provenance === 'simulated')) return fail('invalid data', 'provenance mismatch: simulated and measured records cannot be combined')
  if (!(populations as readonly unknown[]).includes(d.population)) return fail('invalid data', 'invalid population')
  const breakdown = d.breakdown
  if (!Array.isArray(breakdown) || breakdown.length < 1 || breakdown.length > 2 || new Set(breakdown).size !== breakdown.length ||
      !breakdown.every(b => (dimensions as readonly unknown[]).includes(b))) return fail('invalid data', 'invalid breakdown')
  const startDay = d.periodStart === null ? null : dayNumber(d.periodStart)
  const endDay = d.periodEnd === null ? null : dayNumber(d.periodEnd)
  const collected = d.collectedAt === null ? null : timestamp(d.collectedAt) ? Date.parse(d.collectedAt as string) : NaN
  const percent = d.unit === 'percentage'
  if ((d.unit !== 'count' && !percent) || (percent ? d.percentBase !== 'population' && d.percentBase !== 'reported-categories' : d.percentBase !== undefined) ||
      !(timeframes as readonly unknown[]).includes(d.timeframe) || !(availabilities as readonly unknown[]).includes(d.availability) ||
      !(completenessValues as readonly unknown[]).includes(d.completeness) || typeof d.suppressed !== 'boolean' ||
      !isText(d.provider) || !isText(d.metric) || !nullableText(d.apiVersion) || !nullableText(d.zone) ||
      !(d.truncationLimit === null || Number.isSafeInteger(d.truncationLimit) && (d.truncationLimit as number) > 0) ||
      !(d.populationTotal === null || Number.isSafeInteger(d.populationTotal) && (d.populationTotal as number) >= 0) ||
      !(d.reportedTotal === null || !percent && Number.isSafeInteger(d.reportedTotal) && (d.reportedTotal as number) >= 0) ||
      (startDay === null) !== (endDay === null) || Number.isNaN(startDay) || Number.isNaN(endDay) || (startDay !== null && endDay! <= startDay) ||
      Number.isNaN(collected) || !Array.isArray(d.categories) || d.categories.length > audienceConfig.maxCategories)
    return fail('invalid data', 'invalid reporting metadata')
  const { categories: _, ...rest } = d as unknown as AudienceDataset
  const meta: Meta = {
    ...rest, breakdown: breakdown as Dimension[], key: d.population + '|' + breakdownKey(breakdown as string[]),
    kind: populationKind[d.population as AudienceDataset['population']], startDay, endDay,
    // Calendar date in the timestamp's own stated offset, e.g. 2026-12-06T00:30+05:30 is 2026-12-06.
    collectedDay: collected === null ? null : dayNumber((d.collectedAt as string).slice(0, 10)),
  }
  if (meta.availability !== 'available') return (d.categories as unknown[]).length
    ? fail('invalid data', 'unavailable dataset contains categories', meta)
    : fail(availabilityState[meta.availability], meta.availability.replace('-', ' '), meta)
  const byId = new Map<string, Category>()
  const withheld = new Map<string, { id: string; label: string }>()
  const issues = { duplicates: 0, unrecognized: [] as string[] }
  for (const row of d.categories as unknown[]) {
    if (!row || typeof row !== 'object') return fail('invalid data', 'invalid category', meta)
    const { label, value, status = 'reported' } = row as Record<string, unknown>
    const labels = typeof label === 'string' && breakdown.length === 1 ? [label] : label
    if (!Array.isArray(labels) || labels.length !== breakdown.length || !labels.every(l => typeof l === 'string')) return fail('invalid data', 'category label does not match breakdown', meta)
    const parts = labels.map((l, i) => categoryIdentity(breakdown[i] as Dimension, l))
    if (parts.some(p => p === null)) return fail('invalid data', 'empty category label', meta)
    const identities = parts as NonNullable<typeof parts[number]>[]
    const id = identities.map(p => p.id).join('|')
    const kind: CategoryKind = identities.some(p => p.kind === 'unknown') ? 'unknown' : identities.some(p => p.kind === 'other') ? 'other' : 'known'
    const display = identities.map(p => p.label).join(' \u00b7 ')
    if (!identities.every(p => p.recognized)) issues.unrecognized.push(labels.join(' / '))
    if (status === 'withheld') {
      if (value !== null) return fail('invalid data', 'withheld category has a value', meta)
      if (byId.has(id)) return fail('invalid data', 'conflicting duplicate categories', meta)
      withheld.set(id, { id, label: display })
      continue
    }
    if (status !== 'reported' || value === null || value === undefined) return fail('invalid data', 'missing category value', meta)
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fail('invalid data', 'category values must be finite and nonnegative', meta)
    if (percent ? value > 100 : !Number.isSafeInteger(value)) return fail('invalid data', percent ? 'percentage above 100' : 'count values must be integers', meta)
    const previous = byId.get(id)
    if (withheld.has(id) || previous && previous.value !== value) return fail('invalid data', 'conflicting duplicate categories', meta)
    if (previous) { issues.duplicates++; continue }
    byId.set(id, { id, label: display, rawLabels: labels as string[], kind, recognized: identities.every(p => p.recognized), value })
  }
  const categories = [...byId.values()].sort((a, b) => a.id < b.id ? -1 : 1)
  const result: NormalizedDataset = { state: 'available', reason: null, meta, categories, withheld: [...withheld.values()], issues }
  const reported = categories.reduce((sum, c) => sum + c.value, 0)
  if (!categories.length) return { ...result, state: 'insufficient data', reason: 'no reported categories' }
  if (percent) {
    const tolerance = audienceConfig.percentRoundingPerCategory * categories.length + 1e-9
    const closed = meta.percentBase === 'reported-categories' || meta.completeness === 'exhaustive' && !meta.suppressed && !withheld.size
    if (closed ? Math.abs(reported - 100) > tolerance : reported > 100 + tolerance) return fail('invalid data', 'percentages do not match their stated base', meta)
  } else {
    if (meta.reportedTotal !== null && Math.abs(reported - meta.reportedTotal) > sumTolerance(meta.reportedTotal)) return fail('invalid data', 'reported total does not match the categories', meta)
    if (meta.populationTotal !== null && reported > meta.populationTotal + sumTolerance(meta.populationTotal)) return fail('invalid data', 'categories exceed the population total', meta)
  }
  return reported > 0 ? result : { ...result, state: 'insufficient data', reason: 'all reported categories are zero' }
}
