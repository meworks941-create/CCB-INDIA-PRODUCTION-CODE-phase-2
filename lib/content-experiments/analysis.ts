import { dayNumber, isoDay, retention } from '../growth/contracts.ts'
import { attentionFormats } from '../content-intelligence/contracts.ts'
import { aggregateRates, robust } from '../engagement/statistics.ts'
import type { Item } from '../content-intelligence/performance.ts'
import { localParts } from '../publishing-intelligence/timezone.ts'
import { groups, inRange, metrics, normalizedLabel, type Assignment, type Experiment } from './contracts.ts'

export type PeriodObservation = {
  id: string; start: number; end: number; posts: number; complete: boolean
  views: number | null; reach: number | null; scope: Experiment['scope']
  definitions: { views?: string; reach?: string }
}
export interface Dataset {
  account: string; asOf: string; zone: 'UTC' | 'Asia/Kolkata'; age: Experiment['age']; scope: Experiment['scope']
  posts: ReadonlyMap<string, Item>; periods: ReadonlyMap<string, PeriodObservation>
}
type Sample = { value: number; numerator?: number; denominator?: number }
const valid = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

export function summarizeComparison(a: readonly Sample[], b: readonly Sample[], direction: 'min' | 'max', pooled = false) {
  const summarize = (samples: readonly Sample[]) => {
    const eligible = samples.filter(s => valid(s.value) && (!pooled || valid(s.numerator) && valid(s.denominator) && s.denominator > 0))
    const stats = robust(eligible.map(s => s.value))
    const value = pooled ? aggregateRates(eligible.map(s => ({ numerator: s.numerator!, denominator: s.denominator! }))).weighted : stats.median
    return { n: eligible.length, value, iqr: stats.iqr }
  }
  const first = summarize(a), second = summarize(b)
  const n = Math.min(first.n, second.n)
  const absolute = n >= 3 && first.value !== null && second.value !== null ? second.value - first.value : null
  const improvement = absolute === null ? null : direction === 'min' ? -absolute : absolute
  return { first, second, absolute, improvement,
    relative: improvement !== null && first.value! > 0 ? 100 * (improvement / first.value!) : null,
    evidence: n < 3 ? 'collecting' : n < 10 ? 'early' : 'descriptive' }
}

export function evaluate(experiment: Experiment, data: Dataset) {
  const samples: [Sample[], Sample[]] = [[], []]
  const excluded: { id: string; reason: string }[] = []
  const formats = new Set<string>()
  const selectedWeeks: { row: PeriodObservation; index: number; value: number; definition: string }[] = []
  const cutoff = dayNumber(data.asOf), earliest = cutoff - retention
  const start = dayNumber(experiment.start), end = dayNumber(experiment.end)
  const compatible = data.account === experiment.account && data.age === experiment.age && data.scope === experiment.scope && Number.isFinite(cutoff)
  const seen = new Set<string>()
  for (const a of experiment.assignments) {
    const index = groups.indexOf(a.group)
    const variant = experiment.variants[index]
    let reason = 'This observation is unavailable or has expired.'
    if (!compatible || !variant || seen.has(a.id)) {
      excluded.push({ id: a.id, reason: 'This observation does not match the account or comparison.' })
      continue
    }
    seen.add(a.id)
    if (experiment.dimension === 'frequency') {
      const period = data.periods.get(a.id)
      const metric = experiment.metric === 'views' || experiment.metric === 'reach' ? experiment.metric : null
      if (period) {
        const value = metric ? period[metric] : null
        reason = 'This week needs complete publishing coverage and a matching account outcome.'
        if (period.complete && period.scope === experiment.scope && period.start >= Math.max(start, earliest) && period.end <= Math.min(end + 1, cutoff) &&
            period.end - period.start === 7 && Number.isSafeInteger(period.posts) && inRange(period.posts, variant, 'frequency') &&
            metric && valid(value) && period.definitions[metric]) {
          selectedWeeks.push({ row: period, index, value, definition: period.definitions[metric]! })
          continue
        }
      }
    } else {
      const post = data.posts.get(a.id)
      if (post) {
        reason = 'A dated publication and comparable result at the selected post age are needed.'
        const pub = post.published !== null ? localParts(post.published, data.zone) : null
        if (pub && pub.day >= Math.max(start, earliest) && pub.day <= end && pub.day < cutoff && post.observed &&
            post.collected !== null && post.collected >= post.published! && post.engagement?.paidScope === experiment.scope &&
            (!metrics[experiment.metric].attention || attentionFormats.includes(post.format))) {
          const value = experiment.metric === 'pooledEngagement' ? post.engagement.rate : post.values[experiment.metric]
          if (valid(value) && matches(experiment, a, post, pub.hour * 60 + pub.minute)) {
            samples[index].push({ value, numerator: post.engagement.interactions ?? undefined, denominator: post.engagement.denominator ?? undefined })
            formats.add(post.format)
            continue
          }
          reason = 'The metric or assigned classification does not match this variant.'
        }
      }
    }
    excluded.push({ id: a.id, reason })
  }
  const definitions = new Set(selectedWeeks.map(item => item.definition))
  for (const item of selectedWeeks) {
    const overlaps = selectedWeeks.some(other => other !== item && other.row.start < item.row.end && item.row.start < other.row.end)
    if (overlaps || definitions.size > 1) {
      excluded.push({ id: item.row.id, reason: overlaps ? 'This week overlaps another assigned period.' : 'The assigned weeks use different metric definitions.' })
    } else samples[item.index].push({ value: item.value })
  }
  return { ...summarizeComparison(...samples, metrics[experiment.metric].direction, experiment.metric === 'pooledEngagement'), excluded,
    mixedFormats: formats.size > 1 && experiment.dimension !== 'format' }
}

function matches(e: Experiment, a: Assignment, post: Item, minute: number) {
  const variant = e.variants[groups.indexOf(a.group)]
  switch (e.dimension) {
    case 'format': return post.format === variant.format
    case 'duration': return attentionFormats.includes(post.format) && post.duration !== null && inRange(post.duration, variant, 'duration')
    case 'timing': return inRange(minute, variant, 'timing')
    case 'category': return normalizedLabel(a.classification ?? post.category ?? '') === normalizedLabel(variant.label)
    case 'purpose':
    case 'series':
    case 'sponsorship': return a.classification === variant.label
    default: return false
  }
}
export const weekId = (start: number) => 'week-' + isoDay(start)
