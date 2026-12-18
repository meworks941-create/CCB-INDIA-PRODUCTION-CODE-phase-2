import { dayNumber, isoDay, retention } from '../growth/contracts.ts'
import { metricRegistry, type SafeMetric } from '../portfolio-disclosure.ts'
import { normalize } from '../discovery/search.ts'

const metrics = [
  'followers', 'reach', 'views', 'interactions', 'engagementPerReach',
  'netGrowth', 'growthPercent', 'formatViews', 'audienceCountries', 'audienceCities', 'audienceAges',
] as const
type Metric = typeof metrics[number]
export type Signature = {
  metric: string
  unit: string
  definition: string
  population: string
  period: string
  version: string
  format?: string
  ageHours?: number
}
export type Distribution = { shares: ReadonlyMap<string, number>; labels: ReadonlyMap<string, string>; complete: boolean; unreported: number }
export type Reading = {
  key: string
  label: string
  group: 'Analytics' | 'Content performance' | 'Growth' | 'Audience' | 'Commercial'
  value: number
  signature: Signature
  context: string
  direction: 'higher' | 'lower' | 'neither'
  scale: 'ratio' | 'signed' | 'percent'
  distribution?: Distribution
  count?: number
}
export const signatureKey = (s: Signature) => JSON.stringify([s.metric,s.unit,s.definition,s.population,s.period,s.version,s.format,s.ageHours])

export function distribution(segments: readonly { label: string; share: number }[], complete: boolean): Distribution | null {
  const shares = new Map<string, number>()
  const labels = new Map<string, string>()
  let mass = 0
  for (const { label, share } of segments) {
    const key = normalize(label)
    if (!key || shares.has(key) || !Number.isFinite(share) || share < 0 || share > 1) return null
    shares.set(key, share)
    labels.set(key, label)
    mass += share
  }
  if (!shares.size || mass > 1 + 1e-6 || (complete && Math.abs(1 - mass) > 1e-6)) return null
  return { shares, labels, complete, unreported: Math.max(0, 1 - mass) }
}

export function totalVariation(a: Distribution, b: Distribution): number | null {
  if (!a.complete || !b.complete || a.shares.size !== b.shares.size) return null
  let distance = 0
  for (const [segment, share] of a.shares) {
    const reference = b.shares.get(segment)
    if (reference === undefined) return null
    distance += Math.abs(share - reference)
  }
  return distance / 2
}

export function differences(a: Reading, b: Reading) {
  if (a.scale !== b.scale || a.distribution || b.distribution || signatureKey(a.signature) !== signatureKey(b.signature)
      || !Number.isFinite(a.value) || !Number.isFinite(b.value) || (a.scale === 'ratio' && Math.min(a.value,b.value) < 0)) return null
  const absolute = a.value - b.value
  const relative = a.scale !== 'signed' && a.signature.metric !== 'growthPercent' && a.value >= 0 && b.value > 0 ? absolute / b.value * 100 : null
  return { absolute, relative: relative !== null && Number.isFinite(relative) ? relative : null, percentagePoints: a.scale === 'percent' ? absolute : null }
}

export type MetricProjection = { status: 'qualified'; reading: Reading } | { status: 'expired' | 'insufficient' | 'incompatible' | 'not-applicable' }

/** Only accepts released C14 values. Raw observations and private denial reasons stay upstream. */
export function qualifyReleased(metric: SafeMetric, asOf: string): MetricProjection {
  if (!metrics.includes(metric.id as Metric)) return { status: 'not-applicable' }
  const def = metricRegistry[metric.id]
  const observation = dayNumber(metric.observedOn), today = dayNumber(asOf)
  if (!Number.isFinite(observation) || !Number.isFinite(today) || observation > today || metric.unit !== def.unit) return { status: 'incompatible' }
  if (today - observation > retention) return { status: 'expired' }
  const isDistribution = def.shape === 'distribution'
  const isGrowth = def.shape === 'growth' || def.shape === 'growth-rate'
  const isFormat = def.shape === 'format'
  const isWindowed = !isDistribution && def.shape !== 'snapshot'
  const window = metric.window
  let period = metric.observedOn
  let context = 'Observed ' + metric.observedOn
  if (isWindowed) {
    if (!window || ![7,14,30,60].includes(window.days) || !window.zone || !['UTC','Asia/Kolkata'].includes(window.zone)
      || !(isGrowth ? window.scope === 'account' : ['organic','organic-and-paid'].includes(window.scope))) return { status: 'incompatible' }
    const end = dayNumber(window.endExclusive), start = end - window.days
    if (!Number.isFinite(end) || end > today || (isGrowth ? observation !== end : observation < start || observation >= end)) return { status: 'incompatible' }
    if (start < today - retention) return { status: 'expired' }
    period = [isoDay(start), window.endExclusive,window.zone,window.scope].join('|')
    context = isoDay(start) + ' to ' + isoDay(end - 1) + ' · ' + window.days + ' days · ' + window.zone + ' · ' + window.scope
  }
  if (isFormat && (!metric.format || !Number.isSafeInteger(metric.evidenceCount) || metric.evidenceCount! < 3)) return { status: 'insufficient' }
  if (!Number.isFinite(metric.value) || (!isGrowth && metric.value < 0)) return { status: 'insufficient' }
  const audience = isDistribution && metric.distribution ? distribution(metric.distribution, true) : null
  if (isDistribution && !audience) return { status: 'insufficient' }
  const key = isFormat ? metric.id + ':' + metric.format : metric.id
  return { status: 'qualified', reading: {
    key, label: isFormat ? 'Median seven-day views · ' + metric.format : def.label,
    value: metric.value, group: isDistribution ? 'Audience' : isFormat ? 'Content performance' : isGrowth ? 'Growth' : 'Analytics',
    signature: { metric: metric.id, unit: def.unit, definition: def.definition,
      population: isDistribution ? 'followers' : isFormat ? 'eligible posts' : 'account',
      period, version: 'C14/' + def.source + '/1', ...(isFormat ? { format: metric.format, ageHours: 168 } : {}) },
    context, direction: isDistribution || isGrowth ? 'neither' : 'higher',
    scale: def.unit === '%' ? 'percent' : isGrowth ? 'signed' : 'ratio',
    ...(audience ? { distribution: audience } : {}),
    ...(isFormat ? { count: metric.evidenceCount } : {}),
  } }
}
