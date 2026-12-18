import { categoryIdentity } from '../audience/contracts.ts'
import { prepareContent } from '../content-intelligence/engine.ts'
import { buildItems } from '../content-intelligence/performance.ts'
import { formatLabels, localDay, type ContentProfile, type MediaFormat } from '../content-intelligence/contracts.ts'
import { prepareHistory } from '../growth-forecasting/validation.ts'
import type { ForecastContext } from '../growth-forecasting/contracts.ts'
import { dayNumber, isoDay, retention } from '../growth/contracts.ts'
import { audienceSignal, indexContent } from '../market-finder/analysis.ts'
import { resolveAudience, resolveContent, eventTime, selector } from '../market-finder/evidence.ts'
import type { Inputs as MarketInputs } from '../market-finder/contracts.ts'
import { frequency } from '../publishing-intelligence/frequency.ts'
import type { PublishingAnalysis } from '../publishing-intelligence/engine.ts'
import { allocation, decompose, interactionComposition, interactionDifference, pairedRate, robustSummary } from './math.ts'
import { measured, metric, type Context } from './operations.ts'
import { finite, stable, type Observation, type SeriesDefinition, type Window } from './contracts.ts'

const windows = (asOf: string): [Window, Window] => {
  const end = dayNumber(asOf)
  return [{ start: isoDay(end - 60), end: isoDay(end - 30) }, { start: isoDay(end - 30), end: asOf }]
}
export const analysisWindows = windows
type ContentInput = {
  ownerId: string; profile: ContentProfile; provider: string; apiVersion: string | null;
  scope: 'organic' | 'organic-and-paid'; age: 24 | 168; intent?: { maxTopicShare?: number; maxFormatShare?: number }
}
const components = ['likes', 'comments', 'saves', 'shares', 'replies', 'reposts'] as const
const componentLabels = { likes: 'Likes per reach', comments: 'Comments per reach', saves: 'Saves per reach', shares: 'Shares per reach',
  replies: 'Replies per reach', reposts: 'Reposts per reach' } as const

export function contentDiagnostics(ctx: Context, input: ContentInput) {
  const { profile, provider, apiVersion, scope, age } = input
  const empty = { observations: [] as Observation[], patterns: [] as string[] }
  if (input.ownerId !== ctx.identity.ownerId || profile.account !== ctx.identity.accountId ||
    profile.provenance !== (ctx.identity.mode === 'example' ? 'simulated' : 'measured') || !provider ||
    profile.metadata.length + profile.observations.length > 10000 || !Number.isFinite(dayNumber(ctx.asOf))) return empty
  const now = eventTime(ctx.now)
  const selected = { ...profile, observations: profile.observations.filter(value => {
    const row = value as { provider?: string; apiVersion?: string | null; collectedAt?: string } | null
    return row?.provider === provider && row.apiVersion === apiVersion && eventTime(row.collectedAt) <= now
  }) }
  const prepared = prepareContent(selected, ctx.asOf)
  if (!prepared.normalized) return empty
  const [prior, recent] = windows(ctx.asOf)
  const midpoint = dayNumber(recent.start), oldest = dayNumber(prior.start)
  const result: Observation[] = []
  type Pair = Parameters<typeof pairedRate>[0][number]
  type RateGroup = { window: Window; format: string; label: string; kind: 'engagement' | typeof components[number]; values: Pair[] }
  const rates = new Map<string, RateGroup>()
  const strata = new Map<string, { label: string; sample: [number[], number[]] }>()
  const localHour = new Intl.DateTimeFormat('en-GB', { timeZone: profile.zone, hour: '2-digit', hourCycle: 'h23' })
  const topics = [new Map<string, number>(), new Map<string, number>()]
  const formats = [new Map<string, number>(), new Map<string, number>()]
  const compositions = [new Map<string, number>(), new Map<string, number>()]
  const observed = [0, 0]
  const closed = [true, true]
  for (const post of buildItems(prepared.normalized, age, scope, profile.componentSemantics)) {
    if (post.published === null) continue
    const date = localDay(post.published, profile.zone)
    if (date < oldest || date >= prepared.end) continue
    const i = date >= midpoint ? 1 : 0, window = i ? recent : prior
    const format = post.format
    formats[i].set(format, (formats[i].get(format) ?? 0) + 1)
    if (post.category) topics[i].set(post.category, (topics[i].get(post.category) ?? 0) + 1)
    if (localDay(post.published + age * 3_600_000, profile.zone) >= dayNumber(window.end)) continue
    const raw = prepared.normalized.byMedia.get(post.id)?.find(o => o.kind === 'fixed-age' && o.ageHours === age && o.paidScope === scope)
    const usable = !!raw && post.collected !== null && localDay(post.collected, profile.zone) < dayNumber(window.end)
    const metadata = prepared.normalized.metas.get(post.id)
    const collect = (kind: RateGroup['kind'], numerator: number | null) => {
      const key = JSON.stringify([i, format, kind])
      const group = rates.get(key) ?? { window, format, label: formatLabels[format], kind, values: [] }
      group.values.push({ id: post.id, numerator, reach: usable ? post.reach : null })
      rates.set(key, group)
    }
    collect('engagement', usable ? post.interactions : null)
    for (const component of components) {
      const value = usable ? raw.counts[component] : null
      collect(component, finite(value) ? value : null)
    }
    observed[i]++
    for (const c of components) {
      const value = usable ? raw.counts[c] : null
      if (finite(value)) compositions[i].set(c, (compositions[i].get(c) ?? 0) + value)
      else if (value !== 'unsupported') closed[i] = false
    }
    const extra = metadata?.category ? [{ cohort: 'topic:' + format + ':' + metadata.category.toLowerCase(),
      label: 'Review reach for ' + metadata.category + ' in ' + formatLabels[format], topic: metadata.category }] : []
    for (const group of [{ cohort: 'format:' + format, label: 'Review reach for ' + formatLabels[format], topic: null }, ...extra]) {
      result.push(measured(ctx, { family: 'content', source: 'C04',
        metric: metric('reach', 'Accounts reached per post', 'count', 'higher', 10, 500),
        cohort: group.cohort, label: group.label, scope: scope + ':' + age, unitOfAnalysis: 'post', aggregation: 'median',
        persistence: 'inapplicable', action: 'creator',
        ...(group.topic ? {} : { experiment: { dimension: 'category', metric: 'reach', age, scope, control: 'Usual topic treatment', candidate: 'Revised topic treatment' } }),
      }, window, post.id, usable ? post.reach : null))
    }
    if (usable && post.values.engagement !== null) {
      const hour = localHour.format(post.published)
      const part = Number(hour) < 12 ? 'before noon' : Number(hour) < 18 ? 'noon to 6 pm' : 'after 6 pm'
      const kinds = ['publishing ' + part, ...(post.band ? ['duration ' + post.band] : []),
        ...(post.category ? ['topic ' + post.category] : [])]
      for (const label of kinds) {
        const key = JSON.stringify([format, label.toLowerCase()])
        if (!strata.has(key) && strata.size >= 160) continue
        const stratum = strata.get(key) ?? { label: formatLabels[format] + ' · ' + label, sample: [[], []] }
        stratum.sample[i].push(post.values.engagement)
        strata.set(key, stratum)
      }
    }
  }
  const aggregates = new Map<string, ReturnType<typeof pairedRate>>()
  for (const [key, g] of rates) {
    const summary = pairedRate(g.values)
    aggregates.set(key, summary)
    const label = g.kind === 'engagement' ? 'Interactions per reach' : componentLabels[g.kind]
    const def: SeriesDefinition = { family: 'engagement', source: 'C03', metric: metric(g.kind, label, '%', 'higher', .25, 5),
      cohort: 'format:' + g.format, label: 'Review ' + label.toLowerCase() + ' for ' + g.label, scope: scope + ':' + age,
      unitOfAnalysis: 'post', aggregation: 'scalar', persistence: 'inapplicable', action: 'creator',
      ...(['engagement', 'saves', 'shares'].includes(g.kind) ? { experiment: { dimension: 'category', metric: g.kind as 'engagement' | 'saves' | 'shares',
        age, scope, control: 'Usual treatment', candidate: g.kind === 'saves' ? 'Reference-oriented treatment' : 'Revised treatment' } } : {}),
    }
    result.push(measured(ctx, def, g.window, 'pooled-pairs', summary.weighted, { known: summary.eligible, applicable: summary.applicable }))
  }
  const patterns: string[] = []
  const byPeriod = [new Map<string, ReturnType<typeof pairedRate>>(), new Map<string, ReturnType<typeof pairedRate>>()]
  for (const [key, aggregate] of aggregates) {
    const [i, format, kind] = JSON.parse(key) as [number, string, RateGroup['kind']]
    if (kind === 'engagement') byPeriod[i].set(format, aggregate)
  }
  const forPeriod = (groups: typeof byPeriod[number]) => {
    const totalReach = [...groups.values()].reduce((sum, v) => sum + (v.reach ?? 0), 0)
    return [...groups].flatMap(([key, v]) => v.reach && v.weighted != null ? [{
      key, weight: v.reach / totalReach, mean: v.weighted, n: v.eligible,
    }] : [])
  }
  if (byPeriod.every(group => group.size && [...group.values()].every(a => a.eligible === a.applicable))) {
    const d = decompose(forPeriod(byPeriod[0]), forPeriod(byPeriod[1]), 'comparable-weighted-mean')
    if (d && Math.abs(d.change) >= .25) patterns.push('Across comparable formats, the observed weighted interaction rate changed by ' +
      d.change.toFixed(2) + ' points. Within-format differences accounted for ' + d.within.toFixed(2) +
      ' points and the reach mix accounted for ' + d.composition.toFixed(2) + ' points.')
  }
  for (const [format, current] of [...byPeriod[1]].sort(([a], [b]) => stable(a, b))) {
    const previous = byPeriod[0].get(format)
    if (!previous || previous.eligible < 5 || current.eligible < 5) continue
    const changed = interactionDifference(previous, current)
    if (changed && (changed.exposureChange + changed.rateChange < 0)) patterns.push(formatLabels[format as keyof typeof formatLabels] +
      ' interactions were lower in the paired sample. The observed reach difference accounts for ' + changed.exposureChange.toFixed(1) +
      ' interactions arithmetically, and the rate difference accounts for ' + changed.rateChange.toFixed(1) + '.')
  }
  if (profile.componentSemantics === 'exhaustive' && closed[1] && observed[1] >= 5) {
    const mix = interactionComposition([...compositions[1]].map(([key, value]) => ({ key, value })), true)
    const largest = mix?.sort((a, b) => b.share - a.share || stable(a.key, b.key))[0]
    if (largest) patterns.push('In the recent classified interaction mix, ' + largest.key + ' made up ' + (100 * largest.share).toFixed(1) + '%.')
  }
  const withSupport = [...strata].filter(([, row]) => row.sample.every(values => values.length >= 5))
    .sort(([a, x], [b, y]) => Math.min(...y.sample.map(v => v.length)) - Math.min(...x.sample.map(v => v.length)) || stable(a, b))
  for (const [, stratum] of withSupport.slice(0, 3)) {
    const [a, b] = stratum.sample.map(robustSummary)
    if (a.median !== null && b.median !== null && a.median - b.median >= .25) patterns.push(
      stratum.label + ' had an interaction rate of ' + b.median.toFixed(2) + '% versus ' + a.median.toFixed(2) +
      '% earlier (' + b.count + ' and ' + a.count + ' comparable posts).')
  }
  for (const [dimension, counts] of [['topic', topics], ['format', formats]] as const) {
    const threshold = dimension === 'topic' ? input.intent?.maxTopicShare : input.intent?.maxFormatShare
    if (!finite(threshold) || threshold <= 0 || threshold >= 1) continue
    for (const [i, values] of counts.entries()) {
      const stats = allocation([...values].map(([id, count]) => ({ id, count })))
      if (!stats) continue
      result.push(measured(ctx, { family: 'strategy', source: 'C04', metric: metric('dominant-allocation', 'Largest ' + dimension + ' share', '%', 'lower', 5, 40),
        cohort: dimension, label: 'Review your ' + dimension + ' mix against your diversification goal', scope: dimension,
        unitOfAnalysis: 'post', aggregation: 'scalar', persistence: 'inapplicable', action: 'creator',
        target: { kind: 'creator-target', reference: { direction: 'lower', value: threshold * 100 } },
      }, i ? recent : prior, 'classified-allocation', stats.dominantShare * 100, { known: stats.sample,
        applicable: [...formats[i].values()].reduce((n, count) => n + count, 0) }))
    }
  }
  // Propose a format comparison only if both formats have measured samples in both windows.
  const allFormats = [...byPeriod[1].keys()].sort(stable) as MediaFormat[]
  const proposalByFormat = new Map(allFormats.flatMap(format => {
    if ((byPeriod[0].get(format)?.eligible ?? 0) < 5 || (byPeriod[1].get(format)?.eligible ?? 0) < 5) return []
    const alternate = allFormats.find(other => other !== format && (byPeriod[0].get(other)?.eligible ?? 0) >= 5 &&
      (byPeriod[1].get(other)?.eligible ?? 0) >= 5)
    return alternate ? [[format, alternate] as const] : []
  }))
  for (const row of result) {
    if (row.definition.family !== 'content' || !row.definition.cohort.startsWith('format:')) continue
    const control = row.definition.cohort.slice('format:'.length) as MediaFormat
    const alternate = proposalByFormat.get(control)
    if (alternate) row.definition = { ...row.definition, experiment: { dimension: 'format', metric: 'reach', age, scope,
      candidateFormat: alternate, controlFormat: control, candidate: formatLabels[alternate], control: formatLabels[control] } }
  }
  return { observations: result, patterns: patterns.slice(0, 6) }
}

export function growthObservations(ctx: Context, source: { ownerId: string; context: ForecastContext; records: unknown }) {
  if (source.ownerId !== ctx.identity.ownerId || source.context.account !== ctx.identity.accountId ||
      source.context.provenance !== (ctx.identity.mode === 'example' ? 'simulated' : 'measured')) return []
  const history = prepareHistory(source.records, source.context, ctx.asOf)
  const profile = new Map(history.points.map(p => [p.day, p.followers]))
  const end = dayNumber(ctx.asOf)
  const result: Observation[] = []
  for (let i = 8; i >= 1; i--) {
    const first = end - i * 7, last = first + 7
    if (first < end - retention || Array.from({ length: 8 }, (_, j) => first + j).some(day => !profile.has(day))) continue
    result.push(measured(ctx, { family: 'growth', source: 'C07', metric: metric('weekly-follower-change', 'Seven-day follower change', 'count', 'higher', 5, 40),
      cohort: 'observed-follower-change', label: 'Review changes in your follower growth', scope: 'complete-daily-history',
      unitOfAnalysis: 'period', aggregation: 'scalar', persistence: 'applicable', action: 'creator',
    }, { start: isoDay(first), end: isoDay(last) }, 'follower-change', profile.get(last)! - profile.get(first)!))
  }
  return result
}

export function cadenceObservations(ctx: Context, source: { ownerId: string; accountId: string; analysis: PublishingAnalysis;
  declaredTarget: number }) {
  const a = source.analysis
  const f: ReturnType<typeof frequency> = a.frequency
  if (source.ownerId !== ctx.identity.ownerId || source.accountId !== ctx.identity.accountId || a.account !== source.accountId ||
      a.provenance !== (ctx.identity.mode === 'example' ? 'simulated' : 'measured') || !finite(source.declaredTarget) ||
      source.declaredTarget <= 0 || f.state !== 'available' || f.target !== source.declaredTarget) return []
  return f.weeks.map(week => measured(ctx, {
    family: 'publishing', source: 'C05', metric: metric('publishing-cadence', 'Published posts per covered week', 'count', 'higher', 1, 4),
    cohort: 'declared-weekly-cadence', label: 'Review publishing cadence against your goal', scope: a.zone,
    unitOfAnalysis: 'period', aggregation: 'scalar', persistence: 'inapplicable', action: 'creator',
    target: { kind: 'creator-target', reference: { direction: 'higher', value: source.declaredTarget } },
  }, { start: isoDay(week.start), end: isoDay(week.end) }, 'covered-week', week.posts))
}

export function audienceObservations(ctx: Context, input: MarketInputs, goals: readonly { dimension: 'city' | 'country' | 'age'; label: string; share: number }[]) {
  if (input.identity.ownerId !== ctx.identity.ownerId || input.identity.accountId !== ctx.identity.accountId || input.identity.mode !== ctx.identity.mode ||
      input.actorId !== ctx.identity.ownerId || input.role !== 'creator' || !input.connected) return []
  const source = { ...input, now: ctx.now, asOf: ctx.asOf }
  const groups = resolveAudience(source, new Map())
  const results: Observation[] = []
  for (const goal of goals.slice(0, 20)) {
    const choice = selector(goal.dimension, goal.label)
    if (!choice || !categoryIdentity(goal.dimension, goal.label)?.recognized || !finite(goal.share) || goal.share <= 0 || goal.share > 1) continue
    const signal = audienceSignal(groups, choice)
    if (!signal || signal.population !== 'followers' || signal.share === null) continue
    results.push(measured(ctx, { family: 'alignment', source: 'C02', metric: metric('audience-goal-share', 'Follower audience share', '%', 'higher', 5, 20),
      cohort: choice.key, label: 'Review your audience goal for ' + choice.label, scope: 'followers:' + goal.dimension,
      unitOfAnalysis: 'audience', aggregation: 'scalar', persistence: 'inapplicable', action: 'investigate',
      target: { kind: 'creator-target', reference: { direction: 'higher', value: goal.share * 100 } },
    }, signal.window, 'audience-share', signal.share * 100))
  }
  const posts = resolveContent(source, new Map())
  const comparisons = indexContent(posts, source)
  const choices = new Map(posts.flatMap(p => [...p.labels.values()]).map(x => [JSON.stringify(x.candidate), x.candidate]))
  for (const choice of [...choices.values()].slice(0, 120)) {
    const a = comparisons.get(choice)
    if (!a || a.gap === null) continue
    results.push(measured(ctx, { family: 'alignment', source: 'C17',
      metric: metric('interest-allocation-gap', 'Content allocation relative to measured interest', '%', 'higher', 5, 25),
      cohort: choice.key, label: 'Review content allocation for ' + choice.label, scope: choice.dimension + ':' + a.format,
      unitOfAnalysis: 'post', aggregation: 'scalar', persistence: 'inapplicable', action: 'creator',
      target: { kind: 'reference', reference: { direction: 'higher', value: a.allocation * 100 + a.gap } },
    }, a.currentWindow, 'classification-share', a.allocation * 100, { known: a.classifiedPosts, applicable: a.classifiedPosts }))
  }
  return results
}
