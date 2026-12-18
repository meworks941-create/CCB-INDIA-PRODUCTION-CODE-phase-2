import { accountMetrics, components, isoDay, paidScopes, periods, type AccountMetric, type Availability, type Component, type PaidScope, type Period, type State } from './contracts.ts'
import { composition, type Composition } from './composition.ts'
import type { AccountRecord } from './normalization.ts'
import { change, rate, total, type Change } from './statistics.ts'
export interface Rate { value: number | null; reason: string | null }
export interface AccountWindow {
  key: string
  /** Dated window [start, end) as day numbers, or an undated provider batch. */
  start: number | null
  end: number | null
  batch: string | null
  paidScope: PaidScope
  label: string
  values: Partial<Record<AccountMetric, { value: number | null; availability: Availability; metricId: string }>>
  interactions: { value: number | null; basis: 'provider total' | 'derived total' | null; classifiedSubtotal: number | null }
  intensity: Rate
  engagedShare: Rate & { exceedsReach: boolean }
  per100Views: Rate
  perThousandReach: Record<Component, number | null>
  perThousandViews: number | null
  composition: Composition
}
const val = (w: AccountWindow, m: AccountMetric) => w.values[m]?.availability === 'available' ? w.values[m]!.value : null
const missing = (w: AccountWindow, m: AccountMetric, label: string) => {
  const v = w.values[m]
  return !v ? label + ' is not in this window' : v.availability !== 'available' ? label + ' is ' + v.availability.replace('-', ' ') : null
}
/** Rates use only metrics from the same window or provider batch and the same paid scope. */
function summarize(key: string, records: AccountRecord[], semantics: 'exhaustive' | 'partial'): AccountWindow {
  const first = records[0]
  const values: AccountWindow['values'] = {}
  // Canonical metric order keeps the output identical regardless of input order.
  for (const m of accountMetrics) { const r = records.find(x => x.metric === m); if (r) values[m] = { value: r.value, availability: r.availability, metricId: r.metricId } }
  const comps = Object.fromEntries(components.map(c => [c, values[c]?.availability === 'available' ? values[c]!.value
    : values[c]?.availability === 'unsupported' ? 'unsupported' : values[c]?.availability === 'provider-withheld' ? 'withheld' : null])) as Record<Component, number | null | 'unsupported' | 'withheld'>
  const providerTotal = values.totalInteractions?.availability === 'available' ? values.totalInteractions.value : null
  const anyComponent = components.some(c => typeof comps[c] === 'number')
  const mix = anyComponent || providerTotal !== null ? composition([{ total: providerTotal ?? (values.totalInteractions?.availability === 'unsupported' ? 'unsupported' : null), comps }], semantics)
    : composition([], semantics)
  const complete = components.every(c => typeof comps[c] === 'number' || comps[c] === 'unsupported')
  const derived = providerTotal === null && semantics === 'exhaustive' && complete && anyComponent ? total(components.map(c => typeof comps[c] === 'number' ? comps[c] as number : 0)) : null
  const interactions = providerTotal ?? derived
  const w: AccountWindow = {
    key, start: first.start, end: first.end, batch: first.start === null ? first.batch : null, paidScope: first.paidScope,
    label: first.start !== null ? isoDay(first.start) + ' to ' + isoDay(first.end! - 1) : 'Undated record (window not recorded)',
    values, interactions: { value: interactions, basis: providerTotal !== null ? 'provider total' : derived !== null ? 'derived total' : null,
      classifiedSubtotal: anyComponent ? total(components.map(c => typeof comps[c] === 'number' ? comps[c] as number : 0)) : null },
    intensity: { value: null, reason: null }, engagedShare: { value: null, reason: null, exceedsReach: false }, per100Views: { value: null, reason: null },
    perThousandReach: Object.fromEntries(components.map(c => [c, null])) as Record<Component, number | null>, perThousandViews: null, composition: mix,
  }
  const reach = val(w, 'reach'), views = val(w, 'views'), engaged = val(w, 'accountsEngaged')
  const interactionReason = interactions === null ? (anyComponent ? 'only a classified subtotal of interactions is available' : missing(w, 'totalInteractions', 'Total interactions') ?? 'interactions unavailable') : null
  const zero = (d: number | null, label: string) => d === 0 ? label + ' is zero, so the rate is undefined' : null
  w.intensity = { value: rate(interactions, reach), reason: interactionReason ?? missing(w, 'reach', 'Accounts reached') ?? zero(reach, 'Accounts reached') }
  const share = rate(engaged, reach)
  w.engagedShare = { value: share, exceedsReach: share !== null && share > 100,
    reason: missing(w, 'accountsEngaged', 'Accounts engaged') ?? missing(w, 'reach', 'Accounts reached') ?? zero(reach, 'Accounts reached') ??
      (share !== null && share > 100 ? 'accounts engaged exceed accounts reached, which conflicts with the subset definition; check the source' : null) }
  w.per100Views = { value: rate(interactions, views), reason: interactionReason ?? missing(w, 'views', 'Views') ?? zero(views, 'Views') }
  for (const c of components) w.perThousandReach[c] = rate(typeof comps[c] === 'number' ? comps[c] as number : null, reach, 1000)
  w.perThousandViews = rate(interactions, views, 1000)
  return w
}
const scopeRank = (s: PaidScope) => paidScopes.indexOf(s)
/** Groups records into dated windows and undated provider batches. Nothing is summed across groups. */
export function accountWindows(records: readonly AccountRecord[], semantics: 'exhaustive' | 'partial') {
  const groups = new Map<string, AccountRecord[]>()
  const snapshots: AccountRecord[] = []
  for (const r of records) {
    if (r.metric === 'followers') { snapshots.push(r); continue }
    const key = (r.start !== null ? r.start + '-' + r.end : 'batch:' + r.batch) + '|' + r.paidScope
    groups.set(key, [...groups.get(key) ?? [], r])
  }
  const windows = [...groups].map(([k, rs]) => summarize(k, rs, semantics)).sort((a, b) => (a.start ?? -1) - (b.start ?? -1) || (a.key < b.key ? -1 : 1))
  const latestFollowers = snapshots.filter(s => s.availability === 'available').sort((a, b) => (b.start ?? -Infinity) - (a.start ?? -Infinity))[0] ?? null
  return { windows, followers: latestFollowers }
}
export interface PeriodComparison {
  state: State
  reason: string | null
  period: Period
  current: AccountWindow | null
  previous: AccountWindow | null
  changes: Partial<Record<'reach' | 'views' | 'totalInteractions' | 'accountsEngaged' | 'profileVisits' | 'intensity' | 'engagedShare' | 'per100Views', Change | null>>
  notes: string[]
}
/** Selects the exact provider window for the period and, for 7/14/30 days, the consecutive non-overlapping previous window. */
export function periodComparison(windows: readonly AccountWindow[], end: number, period: Period): PeriodComparison {
  const at = (start: number) => windows.filter(w => w.start === start && w.end === start + period)
    .sort((a, b) => Object.keys(b.values).length - Object.keys(a.values).length || scopeRank(a.paidScope) - scopeRank(b.paidScope))
  const current = at(end - period)[0] ?? null
  const base = { period, current, previous: null, changes: {}, notes: [] as string[] }
  if (!current) return { ...base, state: 'not collected', reason: 'no account-level record covers exactly the last ' + period + ' completed days' }
  if (period === 60) return { ...base, state: 'unsupported', reason: 'a previous 60-day period lies outside the rolling 60-day retention window' }
  const candidates = at(end - 2 * period)
  const previous = candidates.find(w => w.paidScope === current.paidScope) ?? null
  if (!previous) return { ...base, state: candidates.length ? 'incompatible comparison' : 'not collected',
    reason: candidates.length ? 'the previous period uses a different paid or organic scope' : 'no account-level record covers the previous ' + period + ' days' }
  const notes: string[] = []
  const count = (m: 'reach' | 'views' | 'totalInteractions' | 'accountsEngaged' | 'profileVisits') => {
    const a = previous.values[m], b = current.values[m]
    if (a && b && a.metricId !== b.metricId) { notes.push(m + ': metric definition changed (' + a.metricId + ' to ' + b.metricId + ')'); return null }
    return change(val(previous, m), val(current, m), 'count')
  }
  const sameInteractions = previous.interactions.basis === current.interactions.basis && previous.values.totalInteractions?.metricId === current.values.totalInteractions?.metricId
  if (!sameInteractions && current.interactions.value !== null && previous.interactions.value !== null) notes.push('interaction totals use different bases, so rate changes are unavailable')
  const rateChange = (k: 'intensity' | 'per100Views') => sameInteractions ? change(previous[k].value, current[k].value, 'rate') : null
  const changes: PeriodComparison['changes'] = {
    reach: count('reach'), views: count('views'), profileVisits: count('profileVisits'), totalInteractions: sameInteractions ? count('totalInteractions') : null, accountsEngaged: count('accountsEngaged'),
    intensity: rateChange('intensity'), per100Views: rateChange('per100Views'),
    engagedShare: previous.engagedShare.exceedsReach || current.engagedShare.exceedsReach ? null : change(previous.engagedShare.value, current.engagedShare.value, 'rate'),
  }
  const any = Object.values(changes).some(c => c)
  return { ...base, previous, changes, notes, state: any ? 'available' : 'insufficient data', reason: any ? null : 'no metric is available in both periods' }
}
/** Which period views have an exact provider window. */
export function periodAvailability(windows: readonly AccountWindow[], end: number): Record<Period, boolean> {
  return Object.fromEntries(periods.map(p => [p, windows.some(w => w.start === end - p && w.end === end)])) as Record<Period, boolean>
}
