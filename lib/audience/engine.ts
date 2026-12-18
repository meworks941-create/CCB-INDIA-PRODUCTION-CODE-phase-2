import { dayNumber } from '../growth/contracts.ts'
import { compare, result, type Comparison } from './comparison.ts'
import { audienceConfig, categoryIdentity, dimensions, populationLabels, populations, retention, type AudienceProfile, type Dimension, type Population, type State } from './contracts.ts'
import { summarize, type DistributionSummary } from './distribution.ts'
import { breakdownKey, normalizeDataset, type Meta, type NormalizedDataset } from './normalization.ts'
export interface Cell {
  key: string
  population: Population
  breakdown: Dimension[]
  state: State
  reason: string | null
  current: NormalizedDataset | null
  summary: DistributionSummary | null
  /** Current versus the latest earlier comparable dataset of the same population and breakdown. */
  history: Comparison
  observations: number
}
export interface PopulationComparison { baseline: Population; comparison: Population; breakdown: Dimension[]; result: Comparison }
export const comparisonPairs: readonly (readonly [Population, Population])[] = [['followers', 'reached'], ['followers', 'engaged'], ['reached', 'engaged']]
/** Last day an observation describes: the snapshot day, or the final day of a dated window. */
const lastDay = (m: Meta) => m.kind === 'period' && m.endDay !== null ? m.endDay - 1 : m.collectedDay
function buildCell(population: Population, breakdown: Dimension[], list: NormalizedDataset[]): Cell {
  const key = population + '|' + breakdownKey(breakdown)
  const base = { key, population, breakdown, observations: list.length }
  const empty = (state: State, reason: string, current: NormalizedDataset | null = null): Cell =>
    ({ ...base, state, reason, current, summary: null, history: result('history', 'insufficient data', 'no current distribution') })
  if (!list.length) return empty('not collected', 'no dataset was supplied')
  const times = list.map(d => lastDay(d.meta!))
  if (list.length > 1 && times.some(t => t === null)) return empty('invalid data', 'several datasets exist and at least one is undated, so they cannot be ordered')
  if (new Set(times).size !== times.length) return empty('invalid data', 'conflicting datasets describe the same date')
  const ordered = list.map((d, i) => ({ d, t: times[i] ?? 0 })).sort((a, b) => a.t - b.t).map(x => x.d)
  const current = ordered.at(-1)!
  const summary = summarize(current)
  if (!summary) return empty(current.state, current.reason ?? current.state, current)
  const previous = ordered.slice(0, -1).reverse().find(d => d.state === 'available')
  const history = previous
    ? compare({ meta: previous.meta!, summary: summarize(previous)! }, { meta: current.meta!, summary }, 'history')
    : result('history', 'insufficient data', list.length === 1 ? 'only one dataset is available, so composition change cannot be measured' : 'no earlier valid dataset')
  return { ...base, state: 'available', reason: null, current, summary, history }
}
/**
 * Analyzes one creator profile. All datasets must belong to the profile's account and provenance;
 * others are rejected before any calculation. Cost is linear in the number of datasets and categories.
 */
export function analyzeAudience(input: unknown, options: { asOf: string }) {
  const asOf = dayNumber(options.asOf)
  const profile = input as AudienceProfile
  if (!profile || typeof profile !== 'object' || typeof profile.account !== 'string' || !profile.account.trim() ||
      (profile.provenance !== 'measured' && profile.provenance !== 'simulated') || !Array.isArray(profile.datasets) ||
      profile.datasets.length > audienceConfig.maxDatasets || !Number.isFinite(asOf))
    return { status: 'invalid data' as State, account: null, provenance: null, label: null, asOf: options.asOf, rejected: [], cells: [] as Cell[], comparisons: [] as PopulationComparison[] }
  const rejected: { index: number; reason: string }[] = []
  const groups = new Map<string, NormalizedDataset[]>()
  profile.datasets.forEach((raw, index) => {
    const d = normalizeDataset(raw, profile)
    if (!d.meta) return rejected.push({ index, reason: d.reason ?? 'invalid dataset' })
    const day = lastDay(d.meta)
    if (day !== null && day > asOf) return rejected.push({ index, reason: 'dated after the analysis date' })
    if (day !== null && day < asOf - retention) return rejected.push({ index, reason: 'outside the rolling ' + retention + '-day detailed retention window' })
    groups.set(d.meta.key, [...groups.get(d.meta.key) ?? [], d])
  })
  const keys = new Map<string, [Population, Dimension[]]>()
  for (const p of populations) for (const dim of dimensions) keys.set(p + '|' + dim, [p, [dim]])
  for (const list of groups.values()) keys.set(list[0].meta!.key, [list[0].meta!.population, list[0].meta!.breakdown])
  const cells = [...keys].map(([key, [p, b]]) => buildCell(p, b, groups.get(key) ?? []))
  const find = (p: Population, b: string) => cells.find(c => c.population === p && breakdownKey(c.breakdown) === b)
  const breakdowns = new Map(cells.map(c => [breakdownKey(c.breakdown), c.breakdown]))
  const comparisons: PopulationComparison[] = comparisonPairs.flatMap(([x, y]) => [...breakdowns].map(([b, breakdown]) => {
    const a = find(x, b), c = find(y, b)
    const blocked = !a || a.state !== 'available' ? [x, a] as const : !c || c.state !== 'available' ? [y, c] as const : null
    return { baseline: x, comparison: y, breakdown,
      result: blocked || !a || !c
        ? result('population', blocked?.[1]?.state ?? 'not collected', populationLabels[blocked?.[0] ?? y] + ': ' + (blocked?.[1]?.reason ?? 'no dataset was supplied'))
        : compare({ meta: a.current!.meta!, summary: a.summary! }, { meta: c.current!.meta!, summary: c.summary! }, 'population') }
  }))
  const status: State = cells.some(c => c.state === 'available') ? 'available' : cells.some(c => c.state === 'invalid data') ? 'invalid data' : 'not collected'
  return { status, account: profile.account, provenance: profile.provenance, label: typeof profile.label === 'string' ? profile.label : profile.account,
    asOf: options.asOf, rejected, cells, comparisons }
}
export type AudienceAnalysis = ReturnType<typeof analyzeAudience>
export const findCell = (a: AudienceAnalysis, population: Population, breakdown: string) =>
  a.cells.find(c => c.population === population && breakdownKey(c.breakdown) === breakdown) ?? null
export const findComparison = (a: AudienceAnalysis, baseline: Population, comparison: Population, breakdown: string) =>
  a.comparisons.find(c => c.baseline === baseline && c.comparison === comparison && breakdownKey(c.breakdown) === breakdown) ?? null
/** Descriptive view of creator-chosen target countries. It does not estimate demand or campaign return. */
export function targetMarkets(analysis: AudienceAnalysis, inputs: readonly string[]) {
  return inputs.map(input => {
    const identity = categoryIdentity('country', input)
    if (!identity || !identity.recognized || identity.kind !== 'known') return { input, id: null, label: input, valid: false, populations: [], reachedVsFollowers: null }
    const rows = populations.map(population => {
      const cell = findCell(analysis, population, 'country')
      const share = cell?.summary?.shares.find(s => s.id === identity.id)
      const absent = cell?.summary?.basis === 'complete' ? 0 : null
      return { population, state: cell?.state ?? 'not collected' as State, value: share?.value ?? absent,
        reportedShare: share ? share.reportedShare : cell?.summary ? absent : null,
        populationShare: share ? share.populationShare : cell?.summary ? absent : null, shareLabel: cell?.summary?.shareLabel ?? null }
    })
    const cmp = findComparison(analysis, 'followers', 'reached', 'country')?.result
    return { input, id: identity.id, label: identity.label, valid: true, populations: rows,
      reachedVsFollowers: cmp?.state === 'available' ? cmp.segments.find(s => s.id === identity.id) ?? null : null }
  })
}
