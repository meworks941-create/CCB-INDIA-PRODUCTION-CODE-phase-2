import { dayNumber, isoDay, retention } from './growth/contracts.ts'

const surfaces = ['portfolio', 'brand-profile', 'media-kit'] as const
export type DisclosureSurface = typeof surfaces[number]
const count = (label: string, group: 'Profile' | 'Engagement' | 'Content', source: 'C01' | 'C03' | 'C04', unit: string, definition: string, shape: 'snapshot' | 'window' | 'content' = 'window') =>
  ({ label, group, source, unit, definition, shape })
const audience = (label: string) => ({ label, group: 'Audience', source: 'C02', unit: '%', definition: 'Share of the reported follower population', shape: 'distribution' } as const)

export const metricRegistry = {
  followers: count('Followers', 'Profile', 'C01', 'followers', 'Dated account follower count', 'snapshot'),
  reach: count('Accounts reached', 'Engagement', 'C03', 'accounts', 'Unique accounts reached'),
  views: count('Account views', 'Engagement', 'C03', 'views', 'Account views including repeat views'),
  interactions: count('Total interactions', 'Engagement', 'C03', 'interactions', 'Total interactions in the reporting window'),
  likes: count('Likes', 'Engagement', 'C03', 'likes', 'Likes in the reporting window'),
  comments: count('Comments', 'Engagement', 'C03', 'comments', 'Comments in the reporting window'),
  shares: count('Shares', 'Engagement', 'C03', 'shares', 'Shares in the reporting window'),
  saves: count('Saves', 'Engagement', 'C03', 'saves', 'Saves in the reporting window'),
  engagementPerReach: { label: 'Interactions per reached account', group: 'Engagement', source: 'C03', unit: '%', definition: 'Total interactions per 100 accounts reached', shape: 'rate' },
  netGrowth: { label: 'Net follower change', group: 'Profile', source: 'C01', unit: 'followers', definition: 'Closing follower count minus opening follower count', shape: 'growth' },
  growthPercent: { label: 'Follower growth', group: 'Profile', source: 'C01', unit: '%', definition: 'Net follower change relative to opening followers', shape: 'growth-rate' },
  audienceCountries: audience('Follower countries'),
  audienceCities: audience('Follower cities'),
  audienceAges: audience('Follower age groups'),
  contentViews: count('Selected post views', 'Content', 'C04', 'views', 'Views on a selected post at seven days', 'content'),
  formatViews: { label: 'Typical views by format', group: 'Content', source: 'C04', unit: 'views', definition: 'Median views at seven days for comparable posts of one format', shape: 'format' },
  completedCollaborations: { label: 'Selected completed collaborations', group: 'Profile', source: 'C13', unit: 'collaborations', definition: 'Count of completed CCB collaborations selected for this portfolio', shape: 'snapshot' },
} as const
export type PortfolioMetricId = keyof typeof metricRegistry
export const isPortfolioMetric = (value: string): value is PortfolioMetricId => Object.hasOwn(metricRegistry, value)
export const metricIds = Object.keys(metricRegistry).filter(isPortfolioMetric)

export type MetricEvidence = {
  metric: PortfolioMetricId
  accountId: string
  provenance: 'measured' | 'simulated' | 'derived'
  value: number | null
  observedOn: string | null
  windowStart?: string | null
  windowEndExclusive?: string | null
  windowDays?: number | null
  scope?: string
  denominator?: number | null
  complete?: boolean
  distribution?: readonly { label: string; share: number }[]
  mediaId?: string
  format?: string
  evidenceCount?: number
  zone?: 'UTC' | 'Asia/Kolkata'
}
export type SafeMetric = {
  window?: { days: number; endExclusive: string; scope: string; zone?: 'UTC' | 'Asia/Kolkata' }
  evidenceCount?: number
  id: PortfolioMetricId; label: string; value: number; unit: string; observedOn: string; context: string
  distribution?: readonly { label: string; share: number }[]
  referenceId?: string
  format?: string
}

export function allowsDisclosure(ownerId: string, viewerRole: string, surface: string, published: boolean) {
  return !!ownerId && viewerRole === 'brand' && published === true && surfaces.some(item => item === surface)
}

/** A02. Preserve source values. Denominators and observation details stay inside this boundary. */
export type MetricUnavailable = 'unsupported' | 'owner' | 'source' | 'undated' | 'stale' | 'unavailable' | 'invalid-value' | 'invalid-denominator' | 'invalid-distribution' | 'incompatible-window'
type MetricEvaluation = { metric: SafeMetric; reason: null } | { metric: null; reason: MetricUnavailable }
const denied = (reason: MetricUnavailable): MetricEvaluation => ({ metric: null, reason })
const allowed = (metric: SafeMetric): MetricEvaluation => ({ metric, reason: null })

export function evaluateMetric(row: MetricEvidence, accountId: string, asOf: string): MetricEvaluation {
  if (!row || !isPortfolioMetric(row.metric)) return denied('unsupported')
  if (!accountId || row.accountId !== accountId) return denied('owner')
  if (row.provenance !== 'measured') return denied('source')
  const today = dayNumber(asOf), observed = dayNumber(row.observedOn)
  if (!Number.isFinite(today) || !Number.isFinite(observed) || observed > today) return denied('undated')
  if (today - observed > retention) return denied('stale')
  const definition = metricRegistry[row.metric]
  const base = { id: row.metric, label: definition.label, unit: definition.unit, observedOn: isoDay(observed), context: definition.definition }
  const shape = definition.shape
  if (shape === 'distribution') {
    if (row.complete !== true || !Array.isArray(row.distribution) || !row.distribution.length || row.distribution.length > 300) return denied("invalid-distribution")
    const distribution = row.distribution.map(item => ({ label: typeof item?.label === 'string' ? item.label.trim() : '', share: item?.share }))
    const sum = distribution.reduce((total, item) => total + item.share, 0)
    if (distribution.some(item => !item.label || item.label.length > 120 || !Number.isFinite(item.share) || item.share < 0 || item.share > 1) ||
        new Set(distribution.map(item => item.label)).size !== distribution.length || Math.abs(sum - 1) > 1e-6) return denied("invalid-distribution")
    return allowed({ ...base, value: 1, distribution: distribution.sort((a, b) => b.share - a.share || a.label.localeCompare(b.label)) })
  }
  if (row.value === null || row.value === undefined) return denied('unavailable')
  if (typeof row.value !== 'number' || !Number.isFinite(row.value)) return denied('invalid-value')
  if ((shape !== 'growth' && shape !== 'growth-rate' && row.value < 0) || (shape === 'growth-rate' && row.value < -100)) return denied('invalid-value')
  if ((shape === 'rate' || shape === 'growth-rate') && (!Number.isSafeInteger(row.denominator) || Number(row.denominator) <= 0)) return denied('invalid-denominator')
  if (shape !== 'rate' && shape !== 'growth-rate' && shape !== 'format' && !Number.isSafeInteger(row.value)) return denied('invalid-value')
  if (shape === 'snapshot') return allowed({ ...base, value: row.value })
  const start = dayNumber(row.windowStart), end = dayNumber(row.windowEndExclusive)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end > today || start < today - retention || end - start !== row.windowDays) return denied('incompatible-window')
  if (![7, 14, 30, 60].includes(end - start) || observed < start || observed > end) return denied('incompatible-window')
  const growth = shape === 'growth' || shape === 'growth-rate'
  if (growth ? observed !== end : !['organic', 'organic-and-paid'].includes(row.scope ?? '')) return denied('incompatible-window')
  if (!growth && shape !== 'content' && observed >= end) return denied('incompatible-window')
  if (shape === 'content' && (end - start !== 7 || observed !== end || !row.mediaId)) return denied('incompatible-window')
  if (shape === 'format' && (!row.format || !Number.isSafeInteger(row.evidenceCount) || Number(row.evidenceCount) < 3)) return denied('incompatible-window')
  const dates = growth || shape === 'content' ? isoDay(end) : isoDay(end - 1)
  const zone = row.zone === 'UTC' || row.zone === 'Asia/Kolkata' ? row.zone : undefined
  const window = { days: end - start, endExclusive: isoDay(end), scope: growth ? 'account' : row.scope!, ...(zone ? {zone} : {}) }
  return allowed({ ...base, value: row.value, window, ...(shape === 'content' ? { referenceId: row.mediaId } : {}),
    ...(shape === 'format' ? { format: row.format, evidenceCount: row.evidenceCount } : {}),
    context: [base.context, row.format, isoDay(start) + ' to ' + dates, row.scope === 'organic-and-paid' ? 'Organic and paid' : row.scope === 'organic' ? 'Organic' : ''].filter(Boolean).join(' · ') })
}

export function eligibleMetric(row: MetricEvidence, accountId: string, asOf: string) {
  return evaluateMetric(row, accountId, asOf).metric
}

/** The restrictions apply conservatively across reporting windows and all platform surfaces. */
export function safeMetricCombination(metrics: readonly SafeMetric[]): SafeMetric[] {
  const ids = new Set(metrics.map(metric => metric.id))
  return metrics.filter(({ id }) => {
    if (id === 'engagementPerReach') return ids.has('reach') === ids.has('interactions')
    if (id === 'growthPercent') return !ids.has('followers') && !ids.has('netGrowth')
    if (id === 'netGrowth' || id === 'audienceCountries' || id === 'audienceCities' || id === 'audienceAges') return !ids.has('followers')
    if (id === 'likes' || id === 'comments' || id === 'shares' || id === 'saves') return !ids.has('interactions')
    if (id === 'formatViews') return !ids.has('contentViews')
    return true
  })
}

/** A03/A04. Select one current observation per metric. Tied conflicting observations fail closed.
 * Apply inference protection before any consumer narrows the result, including a media kit.
 */
export function discloseMetrics(input: { ownerId: string; viewerRole: string; surface: string; published: boolean; selected: readonly string[]; evidence: readonly MetricEvidence[]; asOf: string; contentIds?: ReadonlySet<string> }): SafeMetric[] {
  if (!allowsDisclosure(input.ownerId, input.viewerRole, input.surface, input.published) || !Array.isArray(input.selected) || !Array.isArray(input.evidence)) return []
  const selected = new Set(input.selected)
  const byId = new Map<string, { date: string; value: SafeMetric | null; signature: string; context: string }>()
  for (const row of input.evidence) {
    if (!row || !selected.has(row.metric) || (row.metric === 'contentViews' && (!row.mediaId || !input.contentIds?.has(row.mediaId)))) continue
    const metric = eligibleMetric(row, input.ownerId, input.asOf)
    if (!metric) continue
    const context = [row.windowStart, row.windowEndExclusive, row.scope, row.zone].join('|')
    const signature = JSON.stringify([metric, context, row.denominator])
    const key = metric.id + ':' + (metric.referenceId ?? metric.format ?? '')
    const previous = byId.get(key)
    if (!previous || metric.observedOn > previous.date) byId.set(key, { date: metric.observedOn, value: metric, signature, context })
    else if (metric.observedOn === previous.date && signature !== previous.signature) previous.value = null
  }
  const ratio = byId.get('engagementPerReach:')
  const reach = byId.get('reach:')
  const interactions = byId.get('interactions:')
  if (ratio?.value && reach?.value && interactions?.value && (ratio.context !== reach.context || ratio.context !== interactions.context)) {
    byId.delete('engagementPerReach:')
  }
  const order = new Map(metricIds.map((id, index) => [id, index]))
  const values = [...byId.values()].flatMap(row => row.value ? [row.value] : [])
    .sort((a, b) => order.get(a.id)! - order.get(b.id)! || (a.referenceId ?? a.format ?? '').localeCompare(b.referenceId ?? b.format ?? ''))
  return safeMetricCombination(values)
}
