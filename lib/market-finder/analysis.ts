import { robust } from '../content-intelligence/statistics.ts'
import { dayNumber, isoDay } from '../growth/contracts.ts'
import { audienceHistory, audiencePopulations, audienceWindow, days, eventTime, selector, shareAt, type AudienceGroups, type Post } from './evidence.ts'
import { bound, candidateId, defaultPolicy, isFraction, stable, type EvidenceState, type Inputs, type Policy, type Selector } from './contracts.ts'

export function change(earlier: { share: number | null; count: number | null }, later: typeof earlier) {
  const shares = isFraction(earlier.share) && isFraction(later.share)
  const counts = [earlier.count, later.count].every(x => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0)
  return {
    points: shares ? (later.share! - earlier.share!) * 100 : null,
    relativeShare: shares && earlier.share! > 0 ? (later.share! / earlier.share! - 1) * 100 : null,
    count: counts ? later.count! - earlier.count! : null,
    relativeCount: counts && earlier.count! > 0 ? (later.count! / earlier.count! - 1) * 100 : null,
  }
}
export function ratio(reference: number | null, target: number | null) {
  return isFraction(reference) && reference > 0 && isFraction(target) ? target / reference : null
}

export function direction(values: readonly number[]) {
  const differences = values.slice(1).map((value, i) => Math.sign(value - values[i]))
  return differences.length < 2 ? 'insufficient' : differences.every(x => x === 1) ? 'rising'
    : differences.every(x => x === -1) ? 'falling' : differences.every(x => x === 0) ? 'flat' : 'mixed'
}

export function audienceSignal(groups: AudienceGroups, choice: Selector) {
  const series = (['followers', 'reached', 'engaged'] as const).map(population => ({
    population, list: groups.get(population + '|' + choice.dimension) ?? [],
  }))
  const active = series.find(({ list }) => list.at(-1)?.rows.has(choice.key))
  if (!active) return null
  const current = active.list.at(-1)!
  const currentValue = shareAt(current, choice.key)
  const compatible = [current]
  for (let i = active.list.length - 2; i >= 0; i--) {
    const candidate = active.list[i]
    if (audienceHistory(candidate, compatible[0]) && shareAt(candidate, choice.key).share !== null) compatible.unshift(candidate)
  }
  const previous = compatible.at(-2)
  const followers = series[0].list.at(-1)
  const reached = series[1].list.at(-1)
  const comparable = followers && reached && audiencePopulations(followers, reached)
  const followerValue = followers ? shareAt(followers, choice.key) : null
  const reachedValue = reached ? shareAt(reached, choice.key) : null
  // Respect C02's minimum reference size for a meaningful representation ratio.
  const representation = comparable && followerValue && followerValue.share !== null && followerValue.share >= 0.02 &&
    (followerValue.count === null || followerValue.count >= 20) ? ratio(followerValue.share, reachedValue?.share ?? null) : null
  return { ...currentValue, population: active.population, window: audienceWindow(current),
    previousWindow: previous ? audienceWindow(previous) : null,
    change: previous ? change(shareAt(previous, choice.key), currentValue) : null,
    representation, representationWindows: representation !== null ? [audienceWindow(followers!), audienceWindow(reached!)] : null,
    observations: compatible.length, direction: direction(compatible.flatMap(x => {
      const share = shareAt(x, choice.key).share
      return share === null ? [] : [share]
    })),
    partial: current.summary.basis === 'partial',
  }
}

const describe = (values: readonly number[]) => {
  const x = robust(values)
  return { n: x.n, median: x.median, iqr: x.n >= 4 ? x.iqr : null }
}
type Summary = ReturnType<typeof describe>
function comparisonOf(current: Summary, comparison: Summary) {
  const difference = current.median !== null && comparison.median !== null ? current.median - comparison.median : null
  const relative = difference !== null && comparison.median! > 0 ? difference / comparison.median! : null
  return { current, baseline: comparison, difference,
    lift: relative !== null && Number.isFinite(relative) ? relative : null }
}
export const performance = (candidate: readonly number[], baseline: readonly number[]) =>
  comparisonOf(describe(candidate), describe(baseline))
export function adjustLift(n: number, lift: number | null, k = defaultPolicy.k) {
  if (!Number.isSafeInteger(n) || n < 0 || !Number.isFinite(k) || k <= 0) return { factor: null, lift: null }
  const factor = n / (n + k)
  return { factor, lift: lift !== null && Number.isFinite(lift) ? factor * lift : null }
}
export function representationGap(interest: { share: number; dimension: string; definition: string },
  allocation: { share: number; dimension: string; definition: string }) {
  return isFraction(interest.share) && isFraction(allocation.share) && interest.dimension === allocation.dimension &&
    Boolean(interest.definition) && interest.definition === allocation.definition ? (interest.share - allocation.share) * 100 : null
}

type Bucket = { count: number; current: number[]; prior: number[]; indices: number[]; periods: number[][]; candidate: Selector; definition: string }
type Cohort = { labelled: number; prior: { value: number; bucket: Bucket }[]; buckets: Map<string, Bucket> }
const add = (map: Map<string, Cohort>, key: string, row: Post, end: number, candidate: Selector, definition: string) => {
  const cohort: Cohort = map.get(key) ?? { labelled: 0, prior: [], buckets: new Map() }
  const id = candidateId(candidate)
  const bucket: Bucket = cohort.buckets.get(id) ?? { count: 0, current: [], prior: [], indices: [], periods: [[], [], []], candidate, definition }
  const period = Math.floor((row.day - (end - 60)) / 20)
  if (row.value !== null && row.observedDay !== null && row.observedDay < end - 40 + 20 * period) bucket.periods[period]?.push(row.value)
  if (row.day >= end - 30) {
    cohort.labelled++
    bucket.count++
    if (row.value !== null) bucket.current.push(row.value)
  } else if (row.value !== null && row.observedDay !== null && row.observedDay < end - 30) {
    cohort.prior.push({ value: row.value, bucket })
    bucket.prior.push(row.value)
  }
  cohort.buckets.set(id, bucket)
  map.set(key, cohort)
}

/** Quantiles of the sorted cohort with the candidate's positions removed. Each lookup is logarithmic. */
function baselineSummary(cohort: Cohort, excluded: readonly number[]): Summary {
  const n = cohort.prior.length - excluded.length
  if (!n) return { n, median: null, iqr: null }
  const at = (rank: number) => {
    let lo = 0, hi = excluded.length
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2)
      if (excluded[mid] - mid <= rank) lo = mid + 1
      else hi = mid
    }
    return cohort.prior[rank + lo].value
  }
  const quantile = (fraction: number) => {
    const index = (n - 1) * fraction, lower = Math.floor(index)
    return at(lower) + (index - lower) * (at(Math.ceil(index)) - at(lower))
  }
  return { n, median: quantile(0.5), iqr: n >= 4 ? quantile(0.75) - quantile(0.25) : null }
}
const emptySummary: Summary = { n: 0, median: null, iqr: null }

export function indexContent(posts: readonly Post[], input: Inputs) {
  const end = dayNumber(input.asOf), mid = end - 30
  const cohorts = new Map<string, Cohort>()
  const contexts = new Map<string, Set<string>>()
  for (const post of posts) {
    for (const [dimension, { candidate, definition }] of post.labels) {
      const key = JSON.stringify([dimension, post.format, definition])
      add(cohorts, key, post, end, candidate, definition)
      const id = candidateId(candidate)
      const list = contexts.get(id) ?? new Set()
      list.add(key)
      contexts.set(id, list)
    }
  }
  const interests = new Map<string, number | null>()
  for (const row of (bound(input.interest, input.identity) ?? []).slice(0, 2000)) {
    if (!row || row.population !== 'explicit-interest' || row.provenance !== (input.identity.mode === 'example' ? 'simulated' : 'measured') ||
      (input.scope ?? 'organic') !== row.scope || !isFraction(row.share) || !days(row.window, end) ||
      dayNumber(row.window.start) !== mid || dayNumber(row.window.end) !== end ||
      !(eventTime(row.observedAt) <= eventTime(input.now)) || !(dayNumber(row.observedAt.slice(0, 10)) >= end)) continue
    const candidate = selector(row.dimension, row.label)
    if (!candidate) continue
    const key = JSON.stringify([candidateId(candidate), row.definition, row.format])
    if (!interests.has(key)) interests.set(key, row.share)
    else if (interests.get(key) !== row.share) interests.set(key, null)
  }
  const alternatives = new Map<string, Bucket[]>()
  for (const [key, cohort] of cohorts) {
    cohort.prior.sort((a, b) => a.value - b.value)
    cohort.prior.forEach(({ bucket }, index) => bucket.indices.push(index))
    alternatives.set(key, [...cohort.buckets.values()].filter(x => x.prior.length)
      .sort((a, b) => b.prior.length - a.prior.length || stable(candidateId(a.candidate), candidateId(b.candidate))).slice(0, 2))
  }
  const formatKeys = [...cohorts.keys()].filter(k => JSON.parse(k)[0] === 'format')
    .sort((a, b) => cohorts.get(b)!.prior.length - cohorts.get(a)!.prior.length || stable(a, b))
  const allocatedFormats = formatKeys.reduce((sum, key) => sum + cohorts.get(key)!.labelled, 0)
  const formatSummaries = new Map(formatKeys.map(key => [key, baselineSummary(cohorts.get(key)!, [])]))
  const results = new Map<string, ReturnType<typeof signal>>()
  function signal(choice: Selector) {
    let picked: { key: string; bucket: Bucket; cohort: Cohort; baseline: Summary; baselineChoice: Selector | null;
      format: Post['format'] } | undefined
    for (const key of contexts.get(candidateId(choice)) ?? []) {
      const [, format] = JSON.parse(key) as [string, Post['format'], string]
      const cohort = cohorts.get(key)!
      const bucket = cohort.buckets.get(candidateId(choice))!
      if (!bucket.count) continue
      let baselineChoice: Selector | null = null
      let baseline: Summary
      if (choice.family === 'format') {
        const other = input.metric === 'views' ? undefined : formatKeys.find(k => k !== key)
        baseline = other ? formatSummaries.get(other)! : emptySummary
        baselineChoice = other ? alternatives.get(other)?.[0]?.candidate ?? null : null
      } else {
        baseline = baselineSummary(cohort, bucket.indices)
        baselineChoice = alternatives.get(key)?.find(b => b !== bucket)?.candidate ?? null
      }
      if (!picked || Number(baseline.n > 0) > Number(picked.baseline.n > 0) ||
          Boolean(baseline.n) === Boolean(picked.baseline.n) && (bucket.current.length > picked.bucket.current.length ||
          bucket.current.length === picked.bucket.current.length && (baseline.n > picked.baseline.n ||
          baseline.n === picked.baseline.n && stable(key, picked.key) < 0))) picked = { key, bucket, cohort, baseline, baselineChoice, format }
    }
    if (!picked) return null
    const { bucket, cohort, baseline, baselineChoice, format } = picked
    const current = describe(bucket.current)
    const stats = comparisonOf(current, baseline)
    const historical = comparisonOf(current, describe(bucket.prior))
    const periods = bucket.periods.map((values, i) => ({ ...describe(values),
      window: { start: isoDay(end - 60 + i * 20), end: isoDay(end - 40 + i * 20) } }))
    const topicTrend = periods.every(p => p.n >= 3 && p.median !== null)
      ? { direction: direction(periods.map(p => p.median!)), periods } : null
    // Format allocation uses all explicitly formatted posts. Other dimensions use the selected compatible classification cohort.
    const total = choice.family === 'format' ? allocatedFormats : cohort.labelled
    const allocation = bucket.count / total
    const interestShare = interests.get(JSON.stringify([candidateId(choice), bucket.definition, format]))
    const gap = interestShare == null ? null : representationGap(
      { share: interestShare, dimension: choice.dimension, definition: bucket.definition },
      { share: allocation, dimension: choice.dimension, definition: bucket.definition })
    return { ...stats, historical, topicTrend, allocation, allocatedPosts: bucket.count, classifiedPosts: total, gap, format, baselineChoice,
      currentWindow: { start: isoDay(mid), end: isoDay(end) }, priorWindow: { start: isoDay(end - 60), end: isoDay(mid) } }
  }
  return { get(choice: Selector) {
    const id = candidateId(choice)
    if (!results.has(id)) results.set(id, signal(choice))
    return results.get(id) ?? null
  } }
}

export type Factor = { name: string; weight: number; state: EvidenceState; value: number | null }
export const factor = (name: string, value: number | null, state?: EvidenceState, weight = 1): Factor =>
  ({ name, value, weight, state: state ?? (value === null ? 'missing' : 'supported') })
export const unit = (value: number, scale = 1) => Number.isFinite(value) && Number.isFinite(scale) && scale > 0
  ? Math.max(0, Math.min(1, value / scale)) : null
export function weightedPriority(factors: readonly Factor[]) {
  let applicable = 0, known = 0, numerator = 0
  for (const x of factors) {
    if (x.state === 'inapplicable' || !Number.isFinite(x.weight) || x.weight <= 0) continue
    applicable += x.weight
    if (x.state === 'supported' && isFraction(x.value)) {
      known += x.weight
      numerator += x.weight * x.value
    }
  }
  return { numerator, known, applicable, signal: known ? numerator / known : null,
    coverage: applicable ? known / applicable : null, priority: known ? 100 * numerator / applicable : null }
}
export function resolvePolicy(input?: Partial<Policy>): Policy {
  const p = { ...defaultPolicy, ...input }
  return p.k > 0 && Number.isFinite(p.k) && p.liftScale > 0 && Number.isFinite(p.liftScale) &&
    isFraction(p.minimumCoverage) && p.minimumCoverage > 0 &&
    [p.limitedPosts, p.supportedPosts, p.baselinePosts].every(x => Number.isSafeInteger(x) && x > 0) &&
    p.supportedPosts >= p.limitedPosts ? p : defaultPolicy
}
