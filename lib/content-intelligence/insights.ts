import { contrastLabels, frontier } from './attention.ts'
import { attentionFormats, basisLabels, contentConfig, objectives, scopeLabels, type ObjectiveId } from './contracts.ts'
import type { ContentAnalysis } from './engine.ts'
import { successPatterns } from './patterns.ts'
import { benchmark, rank, type Item } from './performance.ts'
import { distribution } from './statistics.ts'
export interface ContentInsight {
  id: string
  category: 'concentration' | 'attention' | 'pattern' | 'objectives' | 'duration' | 'longevity' | 'portfolio' | 'data-limitation'
  title: string
  evidence: { label: string; value: string }[]
  definition: string
  sample: string
  horizon: string
  explanation: string
  action: string
  limitations: string[]
  priority: number
  provenance: string
}
export const num = (v: number | null, digits = 1) => v === null ? 'Unavailable' : v.toLocaleString('en-IN', { maximumFractionDigits: digits })
/** Formats an objective value with its unit. */
export function show(k: ObjectiveId, v: number | null) {
  if (v === null) return 'Unavailable'
  const u = objectives[k].unit
  return u === '%' ? num(v, 1) + '%' : u === 's' ? num(v, 1) + ' s' : u === 'per 1,000' ? num(v, 1) : num(v, 0)
}
/** Difference text: percentage points for percent metrics, units otherwise. */
export function diff(k: ObjectiveId, d: number | null) {
  if (d === null) return 'Unavailable'
  const sign = d > 0 ? '+' : d < 0 ? '\u2212' : ''
  const u = objectives[k].unit
  return sign + (u === '%' ? num(Math.abs(d), 1) + ' pp' : u === 's' ? num(Math.abs(d), 1) + ' s' : num(Math.abs(d), u === 'per 1,000' ? 1 : 0))
}
const rel = (v: number | null) => v === null ? 'not calculated' : (v > 0 ? '+' : v < 0 ? '\u2212' : '') + num(Math.abs(v), 1) + '%'
const name = (i: Item) => i.title ?? i.id
const observational = 'Observational and descriptive: it does not establish cause, significance, future performance or purchase intent.'
/** Deterministic, prioritized content insights. Each underlying finding produces at most one card. */
export function contentInsights(a: ContentAnalysis, objective: ObjectiveId): ContentInsight[] {
  const out: ContentInsight[] = []
  const provenance = a.provenance === 'simulated' ? 'Simulated example data' : 'Measured provider sample'
  const horizon = basisLabels[String(a.options.basis)] + ' · content published in the last ' + a.options.period + ' days · ' + scopeLabels[a.scope]
  const add = (i: Omit<ContentInsight, 'provenance' | 'horizon'> & { horizon?: string }) => out.push({ horizon, ...i, provenance })
  const unequal = a.options.basis === 'lifetime' && !a.ages.compatible ? ['Lifetime totals of posts with different ages are compared; older posts have had longer to accumulate.'] : []
  const c = a.cohort
  const viewed = c.filter(i => i.values.views !== null)
  const views = distribution(viewed.map(i => i.values.views!))
  if (views && viewed.length >= 3 && (views.top1 ?? 0) >= contentConfig.concentrationNotable) {
    const top = rank(viewed, 'views').ranked[0], medianViews = [...viewed.map(i => i.values.views!)].sort((x, y) => x - y)[Math.floor((viewed.length - 1) / 2)]
    add({ id: 'views-concentration', category: 'concentration', priority: 10, title: 'One post accounts for most observed views', definition: objectives.views.definition,
      evidence: [{ label: 'Top post share of views', value: num(100 * views.top1!) + '%' }, { label: 'Top post views', value: num(top.values.views, 0) }, { label: 'Effective contributing posts', value: num(views.effective, 1) }],
      sample: viewed.length + ' posts with views',
      explanation: name(top) + ' accounts for ' + num(100 * views.top1!) + '% of the views observed across ' + viewed.length + ' posts. A typical post had about ' + num(medianViews, 0) + ' views.',
      action: 'Plan from your typical post, and review what was different about the top post (topic, format, timing) before trying to repeat it.',
      limitations: ['A dominant post is not evidence of manipulation or of weakness elsewhere.', ...unequal] })
  }
  const reels = c.filter(i => attentionFormats.includes(i.format))
  const standouts = reels.filter(r => r.values.watchRatio !== null).map(r => benchmark(a.pool, r, 'watchRatio'))
    .filter(b => b.tier !== 'descriptive' && (b.percentile ?? 0) >= 90 && (b.relative ?? 0) >= 20)
    .sort((x, y) => (y.relative ?? 0) - (x.relative ?? 0) || (x.item.id < y.item.id ? -1 : 1))
  if (standouts.length) {
    const b = standouts[0], skip = benchmark(a.pool, b.item, 'skipRate')
    add({ id: 'attention-standout', category: 'attention', priority: 15, title: 'A Reel held attention well above your earlier Reels', definition: objectives.watchRatio.definition,
      evidence: [{ label: 'Watch-time ratio', value: show('watchRatio', b.value) }, { label: 'Earlier Reels median', value: show('watchRatio', b.stats.median) },
        { label: 'Personal percentile', value: num(b.percentile, 0) }, ...(skip.value !== null && skip.n ? [{ label: 'Skip rate vs earlier median', value: diff('skipRate', skip.difference) }] : [])],
      sample: b.n + ' earlier Reels (' + b.tier + ' baseline)',
      explanation: name(b.item) + ' had a watch-time ratio of ' + show('watchRatio', b.value) + ' against a median of ' + show('watchRatio', b.stats.median) + ' for your ' + b.n + ' earlier Reels (' + rel(b.relative) + ').' +
        (skip.value !== null && skip.n ? ' Its skip rate was ' + show('skipRate', skip.value) + ' versus ' + show('skipRate', skip.stats.median) + ' (' + diff('skipRate', skip.difference) + ').' : ''),
      action: 'Compare its opening seconds and structure with typical Reels, and test a similar opening in upcoming Reels.',
      limitations: ['Average watch-time ratio is not a completion rate, and no retention curve is available.', 'The comparison does not show what caused the difference.'] })
  }
  // A pattern must beat other posts by more than its own typical spread (MAD) and by at least 20% where defined.
  const search = successPatterns(c, objective)
  const pats = search.patterns.filter(p => p.actionable && (p.improvement ?? 0) > Math.max(p.mad ?? 0, 0) && (p.relative === null || Math.abs(p.relative) >= 20))
  if (pats.length) {
    const p = pats[0], cand = search.candidates
    add({ id: 'pattern-' + p.key, category: 'pattern', priority: 20, title: p.attributes.join(' · ') + ' shows a stronger observed median ' + objectives[objective].label.toLowerCase(), definition: objectives[objective].definition,
      evidence: [{ label: 'Group median', value: show(objective, p.median) + ' (' + p.n + ' posts)' }, { label: 'Other posts median', value: show(objective, p.restMedian) + ' (' + p.restN + ' posts)' },
        { label: 'Difference', value: diff(objective, p.absolute) + (p.relative !== null ? ' (' + rel(p.relative) + ')' : '') }, { label: 'Group posts above cohort median', value: num(100 * (p.aboveThreshold ?? 0), 0) + '%' }],
      sample: p.n + ' posts in the group, ' + p.restN + ' outside; ' + cand + ' candidate groups examined',
      explanation: 'Posts with ' + p.attributes.join(' and ') + ' had a median of ' + show(objective, p.median) + ' against ' + show(objective, p.restMedian) + ' for other posts.',
      action: 'Treat this as a hypothesis for the Content Experiment Laboratory: publish a planned set of comparable posts with and without this pattern and compare at the same age.',
      limitations: [cand + ' groups were compared, so one strong-looking group can occur by chance.', 'Topic, timing and audience overlap with the pattern.',
        ...(objective === 'watchRatio' && p.key.includes('band=') ? ['Watch-time ratio divides by duration, so duration bands are mathematically coupled with this objective.'] : []), observational, ...unequal] })
  }
  const reelCohort = reels.filter(r => r.observed)
  if (a.ages.compatible && reelCohort.length >= contentConfig.attentionMinCohort) {
    const f = frontier(reelCohort, ['reach', 'watchRatio'])
    const topReach = rank(reelCohort, 'reach').ranked[0], topRatio = rank(reelCohort, 'watchRatio').ranked[0]
    // A genuine trade-off: each leader is at least 20% below the other leader on the objective it does not lead.
    if (f.state === 'available' && f.frontier.length >= 2 && topReach && topRatio && topReach.id !== topRatio.id &&
        topReach.values.watchRatio! <= 0.8 * topRatio.values.watchRatio! && topRatio.values.reach! <= 0.8 * topReach.values.reach!)
      add({ id: 'objectives-diverge', category: 'objectives', priority: 25, title: 'Discovery and attention point to different strong Reels', definition: objectives.reach.definition + '; ' + objectives.watchRatio.definition,
        evidence: [{ label: 'Highest reach', value: name(topReach) + ' · ' + show('reach', topReach.values.reach) }, { label: 'Highest watch-time ratio', value: name(topRatio) + ' · ' + show('watchRatio', topRatio.values.watchRatio) },
          { label: 'Pareto frontier', value: f.frontier.length + ' Reels' }],
        sample: (reelCohort.length - f.excluded.length) + ' Reels with both objectives', horizon,
        explanation: f.frontier.length + ' Reels are not outperformed on both reach and watch-time ratio by any other Reel. Each is a different example of strong content.',
        action: 'Choose the example that matches your goal for the next post: reach for discovery, watch-time ratio for attention.',
        limitations: ['Frontier posts are alternatives, not a guaranteed best future strategy.', 'No weighted score is used.'] })
  }
  const contrast = a.attention.contrasts[0]
  if (contrast && !out.some(i => i.id === 'objectives-diverge')) {
    const item = c.find(i => i.id === contrast.id)!, same = a.attention.contrasts.filter(x => x.kind === contrast.kind)
    add({ id: 'contrast-' + contrast.kind, category: 'attention', priority: 28, title: contrastLabels[contrast.kind] + (same.length > 1 ? ' in ' + same.length + ' Reels' : ''), definition: 'Upper and lower quartiles of the other Reels in this cohort',
      evidence: [{ label: 'Example', value: name(item) }, { label: 'Number of Reels', value: String(same.length) }], sample: a.attention.reels + ' Reels',
      explanation: name(item) + ' is in the top quarter on one objective and the bottom quarter on another, compared with your other Reels in this cohort.',
      action: 'Review these Reels side by side to see whether the opening, length or topic explains the gap, then test one change at a time.', limitations: [observational, ...unequal] })
  }
  const bands = a.durations.bands.filter(b => b.enough && b.watchRatio !== null)
  const corr = a.correlations.find(x => x.objective === 'watchRatio')
  const sortedBands = [...bands].sort((x, y) => y.watchRatio! - x.watchRatio! || (x.id < y.id ? -1 : 1))
  // Bands must differ by more than the larger within-band spread (MAD) to be reported as a difference.
  const bandGap = sortedBands.length >= 2 && sortedBands[0].watchRatio! - sortedBands.at(-1)!.watchRatio! > Math.max(sortedBands[0].ratioMad ?? 0, sortedBands.at(-1)!.ratioMad ?? 0)
  if (bands.length >= 2 && bandGap) {
    const sorted = sortedBands, hi = sorted[0], lo = sorted.at(-1)!
    add({ id: 'duration-bands', category: 'duration', priority: 30, title: hi.label + ' Reels show the highest observed median watch-time ratio', definition: objectives.watchRatio.definition,
      evidence: sorted.slice(0, 4).map(b => ({ label: b.label + ' (' + b.count + ')', value: show('watchRatio', b.watchRatio) })).concat(corr?.interpretable ? [{ label: 'Spearman ρ, duration vs ratio', value: num(corr.rho, 2) + ' (n ' + corr.n + ')' }] : []),
      sample: bands.reduce((s, b) => s + b.count, 0) + ' Reels in bands with at least ' + contentConfig.durationMinPerBand + ' posts',
      explanation: hi.label + ' Reels had a median watch-time ratio of ' + show('watchRatio', hi.watchRatio) + ' against ' + show('watchRatio', lo.watchRatio) + ' for ' + lo.label.toLowerCase() + ' Reels.',
      action: 'Test the same topic in two lengths before changing your usual duration; compare views, shares and watch time, not only the ratio.',
      limitations: ['Watch-time ratio divides by duration, so shorter Reels mechanically reach higher ratios for the same watch time.', 'Bands are grouping choices, not optimal lengths.', observational] })
  } else if (a.durations.withDuration > 0) {
    add({ id: 'duration-insufficient', category: 'duration', priority: 45, title: 'Existing data does not support a duration recommendation', definition: 'Duration bands: ' + a.durations.bands.map(b => b.label).join(', '),
      evidence: a.durations.bands.map(b => ({ label: b.label, value: b.count + ' Reels' })), sample: a.durations.withDuration + ' of ' + a.durations.reels + ' Reels have a recorded duration',
      explanation: bands.length < 2 ? 'Fewer than two duration bands have ' + contentConfig.durationMinPerBand + ' or more Reels with watch-time data, so band comparisons would rest on very few posts.'
        : 'Median watch-time ratios across duration bands differ by less than the typical variation within a band, so no band stands out.',
      action: 'Keep recording durations. If length matters to you, publish a planned mix of lengths on similar topics.', limitations: ['No length is recommended from one or two Reels.'] })
  }
  const lg = a.longevity
  if (lg.continuing >= contentConfig.longevityMinItems)
    add({ id: 'continued-accumulation', category: 'longevity', priority: 35, title: 'Several posts kept gaining views after their first week', definition: 'Share of latest cumulative views gained after the last snapshot at or before 7 days',
      evidence: [{ label: 'Posts gaining ≥ ' + 100 * contentConfig.longevityMinGainShare + '% after week 1', value: String(lg.continuing) }, { label: 'Median share gained after week 1', value: num(100 * (lg.medianAfterWeekShare ?? 0), 0) + '%' }],
      sample: lg.afterWeek + ' posts with a week-1 snapshot and a later snapshot', horizon: 'Cumulative snapshots up to ' + a.asOf,
      explanation: lg.continuing + ' posts gained at least ' + 100 * contentConfig.longevityMinGainShare + '% of their current views after the first week.',
      action: 'Review whether these posts suit resharing, pinning or follow-up content, since they keep finding viewers.',
      limitations: ['Velocities come from actual snapshots only; no decay curve is fitted or forecast.'] })
  else if (lg.afterWeek >= contentConfig.longevityMinItems && (lg.medianAfterWeekShare ?? 1) < 0.05)
    add({ id: 'front-loaded', category: 'longevity', priority: 35, title: 'Most views arrive within the first week', definition: 'Share of latest cumulative views gained after the last snapshot at or before 7 days',
      evidence: [{ label: 'Median share gained after week 1', value: num(100 * lg.medianAfterWeekShare!, 1) + '%' }], sample: lg.afterWeek + ' posts with a week-1 snapshot and a later snapshot', horizon: 'Cumulative snapshots up to ' + a.asOf,
      explanation: 'The typical post gained ' + num(100 * lg.medianAfterWeekShare!, 1) + '% of its current views after the first week.',
      action: 'Judge new posts mainly on their first-week results, and use the first-week snapshot for fair comparisons.', limitations: ['Velocities come from actual snapshots only; no decay curve is fitted or forecast.'] })
  const cats = a.portfolio.categories
  if (cats.published && cats.rows.length && (cats.published.top1 ?? 0) >= contentConfig.categoryConcentrationNotable && cats.rows.reduce((s, r) => s + r.count, 0) >= 5)
    add({ id: 'topic-concentration', category: 'portfolio', priority: 40, title: 'Most content is in one primary topic: ' + cats.rows[0].label, definition: 'Share of published posts by creator-defined primary category',
      evidence: [{ label: cats.rows[0].label + ' share of posts', value: num(100 * cats.rows[0].publishedShare, 0) + '%' }, { label: 'Share of observed views', value: cats.rows[0].viewsShare === null ? 'Unavailable' : num(100 * cats.rows[0].viewsShare, 0) + '%' },
        { label: 'Effective categories', value: num(cats.published.effective, 1) }],
      sample: cats.rows.reduce((s, r) => s + r.count, 0) + ' classified posts' + (cats.unclassified ? ', ' + cats.unclassified + ' unclassified' : ''),
      explanation: cats.rows[0].label + ' makes up ' + num(100 * cats.rows[0].publishedShare, 0) + '% of classified posts. A focused niche can be a strength.',
      action: 'If you want to reach new viewers, try a small number of posts in an adjacent topic and compare them with your core topic.', limitations: ['Concentration is an observation, not a problem.'] })
  const limits: string[] = []
  if (!c.length) limits.push(a.metadataCount ? 'No content published in this period has an observation on this basis.' : 'No content observations are available.')
  if (a.undated) limits.push(a.undated + ' posts have no publication time and are excluded from period analysis.')
  if (a.unobserved) limits.push(a.unobserved + ' posts published in this period have no ' + basisLabels[String(a.options.basis)].toLowerCase() + ' observation in the ' + scopeLabels[a.scope].toLowerCase() + ' scope.')
  if (unequal.length && c.length) limits.push('Posts are ' + num((a.ages.min ?? 0) / 24) + ' to ' + num((a.ages.max ?? 0) / 24) + ' days old' + (a.fixedAge.length ? '; choose a fixed-age basis for same-age comparison.' : '; no fixed-age snapshots exist.'))
  const cov = a.attention.coverage
  if (cov.reels && (cov.duration < cov.reels || cov.avgWatchTime < cov.reels)) limits.push('Of ' + cov.reels + ' Reels, ' + cov.duration + ' have a duration and ' + cov.avgWatchTime + ' have average watch time; the rest are excluded from attention analysis, not counted as zero.')
  if (a.portfolio.categories.unclassified) limits.push(a.portfolio.categories.unclassified + ' posts have no primary category and stay unclassified.')
  if (a.rejected.length) limits.push(a.rejected.length + ' records failed validation (' + [...new Set(a.rejected.map(r => r.reason))].sort().join('; ') + ').')
  if (a.issues.metadataConflicts + a.issues.observationConflicts) limits.push((a.issues.metadataConflicts + a.issues.observationConflicts) + ' conflicting duplicates were removed rather than merged.')
  if (a.issues.durationIssues) limits.push(a.issues.durationIssues + ' durations were invalid and ignored.')
  if (lg.corrections) limits.push(lg.corrections + ' cumulative decreases were flagged as possible provider corrections.')
  if (limits.length) add({ id: 'data-limitations', category: 'data-limitation', priority: 50, title: 'Some content comparisons are unavailable or limited', definition: 'Data availability and validation',
    evidence: [{ label: 'Posts analyzed', value: c.length + ' of ' + a.published.length + ' published in period' }], sample: c.length + ' posts', explanation: limits.join(' '),
    action: 'Record durations, watch time and fixed-age snapshots for each post to enable fair attention and duration comparisons.', limitations: ['Missing values are never replaced with zero.'] })
  return out.sort((x, y) => x.priority - y.priority || (x.id < y.id ? -1 : 1)).slice(0, contentConfig.maxInsights).map((i, n) => ({ ...i, priority: n + 1 }))
}
