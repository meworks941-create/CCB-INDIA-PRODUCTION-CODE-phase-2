import { formatLabels, localDay, objectives, type MediaFormat } from '../content-intelligence/contracts.ts'
import { dayNumber } from '../growth/contracts.ts'
import { adjustLift, audienceSignal, factor, indexContent, resolvePolicy, unit, weightedPriority, type Factor } from './analysis.ts'
import { commercialDemand } from './demand.ts'
import { audienceSelector, eventTime, resolveAudience, resolveContent, selector } from './evidence.ts'
import { bound, candidateId, families, familyLabels, isOwner, limits, metrics, normalized, stable, type Family, type Grade, type Inputs, type Metric, type Policy, type Scope, type Selector } from './contracts.ts'

export type Proposal = {
  dimension: 'category' | 'format'
  metric: Metric
  age: 24 | 168
  scope: Scope
  variants: [{ label: string; format?: MediaFormat }, { label: string; format?: MediaFormat }]
  constraint: string
}

const grades: readonly Grade[] = ['Supported opportunity', 'Promising, limited evidence', 'Exploratory hypothesis', 'Insufficient evidence', 'Incompatible opportunity']
const contentFamilies = new Set<Family>(['topic', 'format', 'language'])
const countsForRanking: Record<Family, readonly string[]> = {
  geography: ['presence', 'change', 'representation', 'gap'], audience: ['presence', 'change', 'representation', 'gap'],
  topic: ['lift', 'allocation', 'capability'], format: ['lift', 'capability'], language: ['lift', 'capability'],
  commercial: ['demand', 'compatibility'],
}
type Seed = { choice: Selector; origins: Set<'audience' | 'content' | 'campaign' | 'interest'>; support: number }

function proposal(choice: Selector, stats: NonNullable<ReturnType<ReturnType<typeof indexContent>['get']>>, input: Inputs): Proposal | null {
  const baseline = stats.baselineChoice
  if (!baseline || !stats.current.n || stats.lift === null || stats.lift <= 0 || !['topic', 'format'].includes(choice.family) ||
      [baseline.label, choice.label].some(x => x.length > 80)) return null
  const fixed = { metric: input.metric ?? 'engagement', age: input.age ?? 168, scope: input.scope ?? 'organic' }
  if (choice.family === 'format') {
    const from = baseline.key as MediaFormat, to = choice.key as MediaFormat
    return { ...fixed, dimension: 'format', variants: [{ label: formatLabels[from], format: from }, { label: formatLabels[to], format: to }],
      constraint: 'Keep the topic, publishing conditions and paid scope consistent. Compare at the same post age.' }
  }
  return { ...fixed, dimension: 'category', variants: [{ label: baseline.label }, { label: choice.label }],
    constraint: 'Use ' + formatLabels[stats.format] + ' for both topics. Keep the publishing conditions and paid scope consistent.' }
}

export function evaluateMarkets(input: Inputs, overrides?: Partial<Policy>) {
  const policy = resolvePolicy(overrides)
  const excluded = new Map<string, number>()
  const asOf = dayNumber(input.asOf)
  const now = eventTime(input.now)
  const latestDay = localDay(now, 'Asia/Kolkata')
  const valid = isOwner(input.identity, input.actorId, input.role) && Number.isFinite(asOf) &&
    Number.isFinite(now) && asOf <= latestDay && (input.identity.mode === 'example' || input.identity.mode === 'account') &&
    (input.metric === undefined || metrics.includes(input.metric)) && (input.age === undefined || [24, 168].includes(input.age)) &&
    (input.scope === undefined || ['organic', 'organic-and-paid'].includes(input.scope))
  const validAccess = valid && input.connected
  const audience = validAccess ? resolveAudience(input, excluded) : new Map() as ReturnType<typeof resolveAudience>
  const posts = validAccess ? resolveContent(input, excluded) : []
  const commerce = valid ? commercialDemand(input) : new Map() as ReturnType<typeof commercialDemand>
  const capabilities = valid ? bound(input.capabilities, input.identity) : undefined
  const known = new Map<string, Set<string>>()
  const candidates = new Map<string, Seed>()
  const put = (choice: Selector | null, origin: Seed['origins'] extends Set<infer T> ? T : never, support = 0) => {
    if (!choice) return
    const id = candidateId(choice)
    const seed = candidates.get(id) ?? { choice, origins: new Set(), support: 0 }
    if (stable(choice.label, seed.choice.label) < 0) seed.choice = choice
    seed.origins.add(origin)
    seed.support = Math.max(seed.support, support)
    candidates.set(id, seed)
  }
  for (const list of audience.values()) {
    const side = list.at(-1)
    if (!side) continue
    for (const [key, share] of side.rows) put(audienceSelector(side, key), 'audience', share.populationShare ?? 0)
  }
  const contentCounts = new Map<string, [Selector, number]>()
  for (const post of posts) {
    if (post.day < asOf - 30) continue
    for (const { candidate } of post.labels.values()) {
      const id = candidateId(candidate)
      const existing = contentCounts.get(id)
      if (existing) existing[1]++
      else contentCounts.set(id, [candidate, 1])
    }
  }
  for (const [choice, count] of contentCounts.values()) put(choice, 'content', count)
  for (const dim of ['topic', 'format', 'language'] as const) {
    const supplied = capabilities?.[dim]
    if (!Array.isArray(supplied)) continue
    const keys = new Set<string>()
    for (const label of supplied.slice(0, 100)) {
      const value = selector(dim, label)
      if (!value) continue
      keys.add(value.key)
      // A declared format/language/topic alone describes capability, not a recommendation.
    }
    known.set(dim, keys)
  }
  for (const value of commerce.values()) put(value.candidate, 'campaign', value.campaigns)
  if (valid) for (const interest of (input.interests ?? []).slice(0, 30)) {
    const choice = interest ? selector(interest.dimension, interest.label) : null
    if (choice?.family === interest?.family && choice) put(choice, 'interest')
  }
  const content = indexContent(posts, input)

  function assess(seed: Seed) {
    const { choice } = seed
    const a = audienceSignal(audience, choice)
    const c = content.get(choice)
    const d = choice.family === 'commercial' ? commerce.get(choice.key) ?? null : null
    const adjusted = adjustLift(c?.current.n ?? 0, c?.lift ?? null, policy.k)
    const capability = known.get(choice.dimension)?.has(choice.key) ? 1 : null
    const allocation = c && c.current.n > 0 && c.lift !== null && c.lift > 0 && capability === 1
      ? unit(1 - c.allocation / 0.25) : c && c.lift !== null && capability === 1 ? 0 : null
    const signal: Record<string, number | null> = {
      presence: a?.share == null ? null : unit(a.share, 0.30),
      change: a?.change?.points == null ? null : unit(a.change.points, 10),
      representation: a?.representation == null ? null : unit(a.representation - 1), gap: c?.gap == null ? null : unit(c.gap, 20),
      lift: adjusted.lift === null ? null : unit(adjusted.lift, policy.liftScale),
      allocation, capability, demand: d ? unit(d.share, 0.25) : null, compatibility: d?.compatibilitySignal ?? null,
    }
    const factors: Factor[] = countsForRanking[choice.family].map(name =>
      factor(name, signal[name] ?? null, name === 'gap' && !c ? 'inapplicable' : undefined))
    const score = weightedPriority(factors)
    const coveragePass = (score.coverage ?? 0) >= policy.minimumCoverage
    let grade: Grade = 'Insufficient evidence'
    if (d) {
      grade = d.compatibility === 'incompatible' ? 'Incompatible opportunity'
        : d.compatibility === 'compatible' && (d.compatibilitySignal ?? 0) >= 0.6 && coveragePass && d.campaigns >= 3
          ? 'Supported opportunity' : 'Promising, limited evidence'
    } else if (contentFamilies.has(choice.family) && c?.current.n && c.lift !== null && c.lift > 0) {
      grade = c.current.n < policy.limitedPosts ? 'Exploratory hypothesis'
        : c.current.n >= policy.supportedPosts && c.baseline.n >= policy.baselinePosts && coveragePass && capability === 1
          ? 'Supported opportunity' : 'Promising, limited evidence'
    } else if (a?.share != null && a.share > 0) {
      const favorable = (a.change?.points ?? 0) > 0 || (a.representation ?? 0) > 1
      grade = favorable && !a.partial && coveragePass && (a.share >= 0.02) && (a.count === null || a.count >= 20)
        ? 'Supported opportunity' : 'Promising, limited evidence'
    } else if (seed.origins.has('interest')) grade = 'Exploratory hypothesis'
    const experiment = c ? proposal(choice, c, input) : null
    return { id: candidateId(choice), choice, origins: [...seed.origins].sort(stable), grade, audience: a, content: c, demand: d,
      adjusted, score, factors, experiment, capability, underexplored: allocation !== null && allocation > 0 }
  }
  const groups = families.map(family => ({
    family, label: familyLabels[family],
    opportunities: [...candidates.values()].filter(x => x.choice.family === family)
      .sort((a, b) => Number(b.origins.has('interest')) - Number(a.origins.has('interest')) ||
        b.support - a.support || stable(candidateId(a.choice), candidateId(b.choice)))
      .slice(0, limits.candidatesPerFamily).map(assess)
      .sort((a, b) => grades.indexOf(a.grade) - grades.indexOf(b.grade) ||
        (b.score.priority ?? -1) - (a.score.priority ?? -1) || stable(a.id, b.id)),
  })).filter(group => group.opportunities.length)
  return { groups, excluded: Object.fromEntries([...excluded].sort(([a], [b]) => stable(a, b))),
    available: { audience: audience.size > 0, content: posts.some(x => x.value !== null), commercial: commerce.size > 0 },
    posts: posts.length, valid, validAccess }
}

export type Opportunity = ReturnType<typeof evaluateMarkets>['groups'][number]['opportunities'][number]
export function explainOpportunity(row: Opportunity, input: Pick<Inputs, 'metric' | 'age' | 'scope'>) {
  const { choice, audience: a, content: c, demand: d } = row
  const metric = objectives[input.metric ?? 'engagement']
  const display = (x: number, digits = 1) => x.toLocaleString('en-IN', { maximumFractionDigits: digits })
  const measure = (x: number) => display(x) + (metric.unit === '%' ? '%' : ' ' + metric.unit)
  const percent = (x: number) => display(100 * x) + '%'
  const signed = (x: number) => (x > 0 ? '+' : '') + display(x)
  const window = (w: { start: string; end: string }) => w.start + ' to before ' + w.end
  const facts: string[] = []
  const limitations: string[] = []
  let reason = 'You selected this area to explore. Comparable measured evidence is unavailable.'
  let next = 'Collect explicit, dated observations before drawing conclusions.'
  let evaluation = 'Compare equivalent measurement periods once more evidence is available.'
  if (a) {
    const population = a.population === 'followers' ? 'followers' : a.population + ' accounts'
    reason = a.share === null ? 'This segment was reported without a usable population share.' : percent(a.share) + ' of ' + population + ' were in this segment.'
    facts.push('Latest ' + population + ' observation: ' + window(a.window) + '.')
    if (a.count !== null) facts.push(display(a.count, 0) + ' accounts in the reported segment.')
    if (a.change?.points != null) facts.push('Share changed by ' + signed(a.change.points) + ' percentage points across comparable observations.')
    if (a.change?.relativeShare != null) facts.push('Relative share change: ' + signed(a.change.relativeShare) + '%.')
    if (a.change?.count != null) facts.push('Actual segment count changed by ' + signed(a.change.count) + ' accounts' +
      (a.change.relativeCount === null ? '.' : ' (' + signed(a.change.relativeCount) + '%).'))
    if (a.previousWindow) facts.push('Previous comparable observation: ' + window(a.previousWindow) + '.')
    if (a.representation !== null && a.representationWindows) facts.push('Share among reached accounts was ' +
      display(a.representation, 2) + '× the follower share. Reached accounts: ' + window(a.representationWindows[1]) +
      '. Followers: ' + window(a.representationWindows[0]) + '.')
    if (a.observations >= 3 && a.direction !== 'insufficient') facts.push('Direction across ' + a.observations + ' comparable observations: ' + a.direction + '.')
    if (a.partial) limitations.push('The source reports only part of the breakdown.')
    if (!a.change) limitations.push('Comparable earlier audience observations are unavailable.')
    limitations.push('Audience presence does not establish interest in content or commercial demand.')
    next = 'Review this segment in Audience Intelligence and explore a relevant content hypothesis.'
    evaluation = 'Compare the same reported population in a later compatible period. Track segment counts separately from shares.'
  }
  if (c) {
    if (c.current.median !== null && c.baseline.median !== null) {
      const diff = c.difference ?? 0
      const difference = metric.unit === '%' ? signed(diff) + ' percentage points' : measure(diff)
      reason = 'Typical ' + metric.label.toLowerCase() + ' was ' + measure(c.current.median) + ' versus ' + measure(c.baseline.median) + ' in the earlier comparison.'
      facts.push('Absolute difference: ' + difference + (c.lift === null ? '.' : ' (' + signed(c.lift * 100) + '% relative).'))
    } else if (c.current.median !== null) reason = 'Typical ' + metric.label.toLowerCase() + ' was ' + measure(c.current.median) + '. A comparable baseline is unavailable.'
    else if (!a) reason = 'This classification appears in recent posts. Comparable performance is unavailable.'
    facts.push(c.current.n + ' recent posts and ' + c.baseline.n + ' earlier comparison posts at ' + (input.age ?? 168) + ' hours, ' +
      ((input.scope ?? 'organic') === 'organic' ? 'organic only.' : 'organic and paid.'))
    facts.push('Recent posts: ' + window(c.currentWindow) + '. Earlier baseline: ' + window(c.priorWindow) + '.')
    if (c.current.iqr !== null) facts.push('Spread across the middle half of recent results: ' +
      (metric.unit === '%' ? display(c.current.iqr) + ' percentage points' : measure(c.current.iqr)) + '.')
    if (c.historical.difference !== null) facts.push('Compared with the same classification earlier: ' +
      signed(c.historical.difference) + (metric.unit === '%' ? ' percentage points' : ' ' + metric.unit) + '.')
    if (c.topicTrend) facts.push('Direction across three comparable periods: ' + c.topicTrend.direction + '. ' +
      c.topicTrend.periods.map(p => window(p.window) + ' (' + p.n + ' posts)').join(', ') + '.')
    if (row.underexplored || choice.family === 'topic') facts.push(c.allocatedPosts + ' of ' + c.classifiedPosts + ' applicable classified posts (' + percent(c.allocation) + ').')
    if (c.gap !== null) facts.push('Explicit audience interest minus content allocation: ' + signed(c.gap) + ' percentage points.')
    if (c.current.n < 5 || c.baseline.n < 5) limitations.push('Few comparable posts. Treat the difference as a starting point for a test.')
    if (contentFamilies.has(choice.family) && row.capability === null) limitations.push('Creator capability is unconfirmed.')
    limitations.push('Past posts describe an observed difference. They cannot establish its cause.')
    next = row.experiment ? 'Review a comparison in Content Experiment Lab.' : 'Collect comparable posts before committing to this opportunity.'
    evaluation = 'Compare ' + metric.label.toLowerCase() + ' at the same post age and paid scope.'
  }
  if (d) {
    reason = d.campaigns + ' of ' + d.total + ' eligible CCB listings (' + percent(d.share) + ') explicitly requested this category.'
    facts.push('Creator compatibility: ' + d.compatibility + '.')
    facts.push('Listing observation window: ' + window(d.window) + '.')
    if (d.countChange !== null) facts.push('Campaign count changed by ' + signed(d.countChange) + ' versus the earlier comparable CCB period.')
    limitations.push('This covers eligible CCB listings only. External demand and revenue are unavailable.')
    next = 'Review eligible listings in Brand Opportunities.'
    evaluation = 'Review the explicit requirements and track relevant listings over comparable periods.'
  }
  if (!limitations.length) limitations.push('Evidence is insufficient to assess audience or campaign demand.')
  return { title: choice.label, family: familyLabels[choice.family], reason, facts, limitations, next, evaluation, grade: row.grade }
}
