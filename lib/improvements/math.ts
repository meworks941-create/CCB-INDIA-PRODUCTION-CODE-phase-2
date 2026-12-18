import { robust } from '../content-intelligence/statistics.ts'
import { aggregateRates } from '../engagement/statistics.ts'
import { gaps } from '../publishing-intelligence/frequency.ts'
import { hhi, proportions } from '../audience/statistics.ts'
import { adjustLift, factor, representationGap, unit, weightedPriority } from '../market-finder/analysis.ts'
import { dayNumber } from '../growth/contracts.ts'
import { finite, policy, sum, type Metric, type Reference, type Window } from './contracts.ts'

export const robustSummary = (values: readonly number[]) => {
  const x = robust(values)
  return { count: x.n, median: x.median, q1: x.n >= 4 ? x.q1 : null, q3: x.n >= 4 ? x.q3 : null,
    iqr: x.n >= 4 ? x.iqr : null, mad: x.n >= 3 ? x.mad : null }
}

export function shortfall(current: number, baseline: Reference) {
  if (!finite(current) || !baseline) return null
  if (baseline.direction === 'range') {
    const { lower, upper } = baseline
    if (!finite(lower) || !finite(upper) || lower > upper) return null
    const side = current < lower ? 'below' : current > upper ? 'above' : 'within'
    const reference = side === 'below' ? lower : upper
    const absolute = Math.max(lower - current, 0, current - upper)
    return { absolute, relative: side !== 'within' && reference > 0 ? absolute / reference : null, side, positive: absolute }
  }
  if (!['higher', 'lower'].includes(baseline.direction) || !finite(baseline.value)) return null
  const absolute = baseline.direction === 'higher' ? baseline.value - current : current - baseline.value
  return { absolute, relative: baseline.value > 0 ? absolute / baseline.value : null,
    side: current < baseline.value ? 'below' : current > baseline.value ? 'above' : 'within', positive: Math.max(0, absolute) }
}

export const adjacent = (a: Window, b: Window) =>
  a.end === b.start && dayNumber(a.end) - dayNumber(a.start) === dayNumber(b.end) - dayNumber(b.start)
export function trend(periods: readonly { value: number; window: Window; coverage: number }[], metric: Pick<Metric, 'direction' | 'practical'>) {
  const current = periods.at(-1)
  const run = current ? [current] : []
  for (let i = periods.length - 2; i >= 0 && adjacent(periods[i].window, run[0].window); i--) run.unshift(periods[i])
  const latest = run.at(-1), earliest = run[0]
  const losses = run.slice(1).map((period, i) => shortfall(period.value, { direction: metric.direction, value: run[i].value })!.absolute)
  const deteriorating = losses.map(loss => loss > 0 && loss >= metric.practical)
  const consistency = losses.length ? deteriorating.filter(Boolean).length / losses.length : null
  let streak = 0
  for (let i = deteriorating.length - 1; i >= 0 && deteriorating[i]; i--) streak++
  const net = earliest && latest && losses.length ? shortfall(latest.value, { direction: metric.direction, value: earliest.value }) : null
  const coverage = run.length ? sum(run.map(x => x.coverage)) / run.length : null
  return { transitions: losses.length, deteriorated: deteriorating.filter(Boolean).length, consistency, streak, net, coverage,
    persistent: losses.length >= 3 && consistency! >= 2 / 3 && net!.positive >= metric.practical && net!.positive > 0 && coverage! >= policy.coverage }
}

export function allocation(categories: readonly { id: string; count: number }[]) {
  if (new Set(categories.map(x => x.id)).size !== categories.length || categories.some(x => !x.id || !finite(x.count) || x.count < 0)) return null
  const active = categories.filter(x => x.count > 0)
  const shares = proportions(active.map(x => x.count))
  const concentration = shares ? hhi(shares) : null
  if (!shares || concentration === null || concentration <= 0) return null
  const dominant = shares.reduce((best, value, i) => value > shares[best] ? i : best, 0)
  return { concentration, effective: 1 / concentration, dominantShare: shares[dominant], dominantId: active[dominant].id,
    active: active.length, sample: sum(active.map(x => x.count)) }
}

type Pair = { id: string; numerator: number | null; reach: number | null }
export function pairedRate(rows: readonly Pair[]) {
  const unique = new Map<string, Pair>()
  const conflicts = new Set<string>()
  for (const row of rows) {
    if (!row?.id) continue
    const before = unique.get(row.id)
    if (before && (before.numerator !== row.numerator || before.reach !== row.reach)) conflicts.add(row.id)
    else unique.set(row.id, row)
  }
  const pairs = [...unique.values()].flatMap(row => !conflicts.has(row.id) && finite(row.numerator) && row.numerator >= 0 &&
    finite(row.reach) && row.reach > 0 ? [{ numerator: row.numerator, denominator: row.reach }] : [])
  return { ...aggregateRates(pairs), eligible: pairs.length, applicable: unique.size,
    reach: pairs.length ? sum(pairs.map(x => x.denominator)) : null, interactions: pairs.length ? sum(pairs.map(x => x.numerator)) : null }
}
export function interactionComposition(components: readonly { key: string; value: number | null }[], additive: boolean) {
  if (!additive || new Set(components.map(c => c.key)).size !== components.length ||
    components.some(c => !finite(c.value) || c.value < 0)) return null
  const total = sum(components.map(c => c.value!))
  return total > 0 ? components.map(c => ({ key: c.key, share: c.value! / total })) : null
}
export function interactionDifference(a: ReturnType<typeof pairedRate>, b: ReturnType<typeof pairedRate>) {
  if (a.weighted === null || b.weighted === null || a.reach === null || b.reach === null) return null
  return { exposureChange: ((b.reach - a.reach) * a.weighted) / 100,
    rateChange: (b.reach * (b.weighted - a.weighted)) / 100 }
}
export const publicationCadence = (timestamps: readonly number[]) =>
  robustSummary(gaps([...new Set(timestamps.filter(finite))]))

type Group = { key: string; weight: number; mean: number; n: number }
export function decompose(baseline: readonly Group[], current: readonly Group[], semantics: 'comparable-weighted-mean' | 'median' | 'unique-reach') {
  if (semantics !== 'comparable-weighted-mean' || !baseline.length || baseline.length !== current.length) return null
  const valid = (rows: readonly Group[]) => new Set(rows.map(r => r.key)).size === rows.length && rows.every(r =>
    finite(r.mean) && finite(r.weight) && r.weight > 0 && Number.isSafeInteger(r.n) && r.n >= 3) &&
    Math.abs(sum(rows.map(r => r.weight)) - 1) < 1e-9
  if (!valid(baseline) || !valid(current)) return null
  const index = new Map(baseline.map(r => [r.key, r]))
  let within = 0, composition = 0, before = 0, after = 0
  for (const row of current) {
    const prior = index.get(row.key)
    if (!prior) return null
    before += prior.weight * prior.mean
    after += row.weight * row.mean
    within += row.weight * (row.mean - prior.mean)
    composition += (row.weight - prior.weight) * prior.mean
  }
  return { before, after, change: after - before, within, composition }
}

export function priority(severity: number | null, reliability: number | null, persistence: number | null,
  actionability: number | null, persistenceApplicable: boolean) {
  return weightedPriority([
    factor('severity', severity, undefined, .40), factor('reliability', reliability, undefined, .25),
    factor('persistence', persistence, persistenceApplicable ? undefined : 'inapplicable', .20),
    factor('actionability', actionability, undefined, .15),
  ])
}
export const severityOf = (gap: NonNullable<ReturnType<typeof shortfall>>, metric: Metric) =>
  gap.relative !== null ? unit(gap.relative, policy.severityScale) : unit(gap.positive, metric.absoluteScale)
export const adjustedShortfall = adjustLift
export const allocationGap = representationGap

export function progress(prior: number, subsequent: number, metric: Pick<Metric, 'direction' | 'practical'>) {
  const difference = shortfall(subsequent, { direction: metric.direction, value: prior })
  if (!difference) return null
  const improved = -difference.absolute
  return { absolute: improved, relative: difference.relative === null ? null : -difference.relative,
    state: Math.abs(improved) < metric.practical || improved === 0 ? 'No supported change' : improved > 0 ? 'Improving' : 'Worsening' }
}
