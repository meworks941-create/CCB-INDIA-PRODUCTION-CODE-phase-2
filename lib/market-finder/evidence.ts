import { categoryIdentity, dimensions, providerMetrics, type Dimension } from '../audience/contracts.ts'
import { normalizeDataset, type NormalizedDataset } from '../audience/normalization.ts'
import { summarize, type DistributionSummary } from '../audience/distribution.ts'
import { historyTiming, populationTiming } from '../audience/comparison.ts'
import { prepareContent } from '../content-intelligence/engine.ts'
import { buildItems } from '../content-intelligence/performance.ts'
import { formatLabels, localDay, type MediaFormat } from '../content-intelligence/contracts.ts'
import { dayNumber, isoDay, retention } from '../growth/contracts.ts'
import { bound, candidateId, clean, isFraction, limits, normalized, stable, type Classification, type Inputs, type Selector, type Window } from './contracts.ts'

export function selector(dimension: string, raw: string): Selector | null {
  const label = clean(raw)
  if (!label || ['unknown', 'unclassified', 'other', 'unspecified'].includes(normalized(label))) return null
  if ((dimensions as readonly string[]).includes(dimension)) {
    const canonical = categoryIdentity(dimension as Dimension, label)
    if (!canonical?.recognized || canonical.kind !== 'known') return null
    return { family: dimension === 'city' || dimension === 'country' ? 'geography' : 'audience',
      dimension, key: canonical.id.toLowerCase(), label: canonical.label }
  }
  if (dimension === 'format') {
    if (!Object.hasOwn(formatLabels, label)) return null
    return { family: 'format', dimension, key: label, label: formatLabels[label as MediaFormat] }
  }
  if (dimension === 'topic' || dimension === 'language' || dimension === 'commercial')
    return { family: dimension, dimension, key: normalized(label), label }
  return null
}

export function days(window: Window, asOf: number): [number, number] | null {
  const start = dayNumber(window?.start), end = dayNumber(window?.end)
  return start >= asOf - retention && end <= asOf && end > start ? [start, end] : null
}

type Side = { meta: NonNullable<NormalizedDataset['meta']>; summary: DistributionSummary; date: number; rows: Map<string, DistributionSummary['shares'][number]> }
export type AudienceGroups = Map<string, Side[]>
const eventTime = (x: unknown) => typeof x === 'string' &&
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(x) &&
  Number.isFinite(dayNumber(x.slice(0, 10))) ? Date.parse(x) : NaN
export { eventTime }

export function resolveAudience(input: Inputs, excluded: Map<string, number>): AudienceGroups {
  const note = (reason: string) => excluded.set(reason, (excluded.get(reason) ?? 0) + 1)
  const groups: AudienceGroups = new Map()
  const profile = bound(input.audience, input.identity)
  const expected = input.identity.mode === 'example' ? 'simulated' : 'measured'
  if (profile?.account !== input.identity.accountId || profile.provenance !== expected || !Array.isArray(profile.datasets) ||
      profile.datasets.length > limits.audienceDatasets) {
    if (input.audience) note('audience-source-mismatch-or-limit')
    return groups
  }
  const asOf = dayNumber(input.asOf), now = eventTime(input.now)
  const unique = new Map<string, { normalized: NormalizedDataset; signature: string; date: number }>()
  const conflicted = new Set<string>()
  const blocked = new Map<string, number>()
  const block = (key: string, date: number) => blocked.set(key, Math.max(blocked.get(key) ?? -Infinity, date))
  for (const raw of profile.datasets) {
    const dataset = normalizeDataset(raw, profile)
    const m = dataset.meta
    if (!m) { note(dataset.reason ?? 'invalid-audience'); continue }
    if (m.metric !== providerMetrics[m.population]) { note('audience-definition-mismatch'); continue }
    const date = m.kind === 'snapshot' ? m.collectedDay : m.endDay === null ? null : m.endDay - 1
    if (date === null || m.collectedDay === null || (m.kind === 'period' && (m.startDay === null || m.endDay === null))) { note('undated-audience'); continue }
    const collected = eventTime(m.collectedAt)
    if (!Number.isFinite(collected) || !Number.isFinite(date)) { note('invalid-audience-date'); continue }
    if (date > asOf || m.collectedDay > asOf || collected > now || (m.endDay !== null && m.endDay > asOf + 1)) { note('future-audience'); continue }
    if (m.kind === 'period' && m.collectedDay < date) { note('audience-collected-before-period-end'); continue }
    if (Math.min(date, m.startDay ?? date, m.collectedDay) < asOf - retention) { note('stale-audience'); continue }
    const key = JSON.stringify([m.key, date])
    const signature = JSON.stringify([dataset.state, m, [...dataset.categories].map(c => [c.id, c.value]).sort((a, b) => stable(String(a[0]), String(b[0]))),
      dataset.withheld.map(x => x.id).sort(stable)])
    const previous = unique.get(key)
    if (previous) {
      if (previous.signature !== signature) conflicted.add(key)
      else note('duplicate-audience')
    } else unique.set(key, { normalized: dataset, signature, date })
  }
  for (const [key, x] of unique) {
    if (conflicted.has(key)) { note('conflicting-audience'); block(x.normalized.meta!.key, x.date); continue }
    const summary = summarize(x.normalized)
    const meta = x.normalized.meta!
    if (!summary) { note(x.normalized.reason ?? 'unavailable-audience'); block(meta.key, x.date); continue }
    const eligibleRows = summary.shares.filter(s => s.recognized && s.kind === 'known')
    const rows = new Map(eligibleRows.map(s => [s.id.toLowerCase(), s]))
    if (rows.size !== eligibleRows.length) { note('ambiguous-audience-category'); block(meta.key, x.date); continue }
    const list = groups.get(meta.key) ?? []
    list.push({ meta, summary, date: x.date, rows })
    groups.set(meta.key, list)
  }
  for (const [key, list] of groups) {
    list.sort((a, b) => a.date - b.date)
    if ((blocked.get(key) ?? -Infinity) >= list.at(-1)!.date) groups.delete(key)
  }
  return groups
}

export const audienceSelector = (side: Side, key: string): Selector | null => {
  const x = side.rows.get(key)
  if (!x) return null
  const breakdown = side.meta.breakdown
  if (breakdown.length === 1) return { family: ['country', 'city'].includes(breakdown[0]) ? 'geography' : 'audience',
    dimension: breakdown[0], key, label: x.label }
  return { family: 'audience', dimension: breakdown.join('+'), key, label: x.label }
}

export const shareAt = (side: Side, key: string) => {
  const row = side.rows.get(key)
  // Complete count partitions can supply their own population total. Provider percentages keep their definition.
  const share = row ? row.populationShare ?? (side.meta.unit === 'count' && side.summary.basis === 'complete' ? row.reportedShare : null)
    : side.summary.basis === 'complete' && (side.meta.unit === 'count' || side.meta.percentBase === 'population') ? 0 : null
  const count = side.meta.unit === 'count' ? row?.value ?? (share === 0 ? 0 : null) : null
  return { share: isFraction(share) ? share : null, count }
}

const comparable = (a: Side, b: Side) => a.meta.provider === b.meta.provider && a.meta.apiVersion === b.meta.apiVersion &&
  a.meta.provenance === b.meta.provenance && a.meta.zone === b.meta.zone && a.meta.unit === b.meta.unit &&
  a.meta.percentBase === b.meta.percentBase && a.meta.breakdown.join('+') === b.meta.breakdown.join('+')
export const audienceHistory = (a: Side, b: Side) => comparable(a, b) && a.meta.population === b.meta.population && historyTiming(a.meta, b.meta).ok
export const audiencePopulations = (a: Side, b: Side) => comparable(a, b) && a.meta.population !== b.meta.population && populationTiming(a.meta, b.meta).ok
export const audienceWindow = ({ meta, date }: Side) => ({ start: isoDay(meta.startDay ?? date), end: isoDay(meta.endDay ?? date + 1) })

export type Post = { id: string; day: number; observedDay: number | null; format: MediaFormat; value: number | null; labels: Map<string, { candidate: Selector; definition: string }> }
export function resolveContent(input: Inputs, excluded: Map<string, number>): Post[] {
  const add = (reason: string, count = 1) => { if (count) excluded.set(reason, (excluded.get(reason) ?? 0) + count) }
  const source = bound(input.content, input.identity)
  const expected = input.identity.mode === 'example' ? 'simulated' : 'measured'
  const profile = source?.profile
  if (!source || profile?.account !== input.identity.accountId || profile.provenance !== expected ||
    !Array.isArray(profile.observations) || !Array.isArray(profile.metadata) ||
    profile.observations.length + profile.metadata.length > limits.observations || !clean(source.provider)) {
    if (input.content) add('content-source-mismatch-or-limit')
    return []
  }
  const now = eventTime(input.now)
  const observations = profile.observations.filter(raw => {
    const row = raw as Record<string, unknown> | null
    if (row?.provider !== source.provider || row?.apiVersion !== source.apiVersion) { add('content-definition-mismatch'); return false }
    const collected = eventTime(row.collectedAt)
    if (!Number.isFinite(collected)) { add('invalid-content-date'); return false }
    if (collected > now) { add('future-content'); return false }
    return true
  })
  const metadata = profile.metadata.filter(raw => {
    const row = raw as Record<string, unknown> | null
    if (row?.publishedAt !== null && !Number.isFinite(eventTime(row?.publishedAt))) {
      add('invalid-publication-date')
      return false
    }
    return true
  })
  const prepared = prepareContent({ ...profile, metadata, observations }, input.asOf)
  const index = prepared.normalized
  if (!index) return []
  for (const item of index.rejected) add(item.reason)
  add('duplicate-content', index.issues.duplicates)
  add('conflicting-content', index.issues.metadataConflicts + index.issues.observationConflicts)
  const associations = new Map<string, Map<string, Classification | null>>()
  for (const row of (bound(input.classifications, input.identity) ?? []).slice(0, limits.observations)) {
    if (!row || !index.metas.has(row.mediaId) || !clean(row.definition) ||
        !['city', 'country', 'age', 'gender', 'language'].includes(row.dimension)) continue
    const choice = selector(row.dimension, row.label)
    if (!choice) continue
    const fields = associations.get(row.mediaId) ?? new Map<string, Classification | null>()
    const prior = fields.get(row.dimension)
    if (!fields.has(row.dimension)) fields.set(row.dimension, row)
    else if (!prior || prior.definition !== row.definition ||
      candidateId(selector(prior.dimension, prior.label)!) !== candidateId(choice)) fields.set(row.dimension, null)
    associations.set(row.mediaId, fields)
  }
  const age = input.age ?? 168, scope = input.scope ?? 'organic', metric = input.metric ?? 'engagement'
  return buildItems(index, age, scope, profile.componentSemantics).flatMap(item => {
    const day = item.published === null ? NaN : localDay(item.published, profile.zone)
    if (!(day >= prepared.end - retention && day < prepared.end)) return []
    const labels: Post['labels'] = new Map()
    const put = (choice: Selector | null, definition: string) => {
      if (choice) labels.set(choice.dimension, { candidate: choice, definition })
    }
    put(selector('topic', item.category ?? ''), 'c04-primary-category')
    put(selector('format', item.format), 'c04-format')
    for (const entry of associations.get(item.id)?.values() ?? []) {
      if (entry) put(selector(entry.dimension, entry.label), entry.definition)
    }
    const value = item.values[metric]
    return [{ id: item.id, day, observedDay: item.collected === null ? null : localDay(item.collected, profile.zone),
      format: item.format, value: typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null, labels }]
  })
}
