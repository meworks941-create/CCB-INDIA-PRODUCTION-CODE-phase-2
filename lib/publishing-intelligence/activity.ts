import { timestamp } from '../engagement/normalization.ts'
import { quantile, robust } from '../engagement/statistics.ts'
import { proportions, totalVariation } from '../audience/statistics.ts'
import { activityMetrics, aggregations, dayMs, dayNumber, definitionVersion, isoDay, publishingConfig, retention, type ActivityObservation, type Aggregation, type Period, type PublishingProfile, type State } from './contracts.ts'
import { isValidZone, localParts, offsetMinutes, weekdayOf, zonedToUtc } from './timezone.ts'
export interface Rejection { index: number; reason: string }
interface Rec { aggregation: Aggregation; metricId: string; date: string | null; day: number | null; weekday: number | null; hour: number; value: number | null; availability: ActivityObservation['availability']
  sourceZone: string | null; periodStart: number | null; periodEnd: number | null; provider: string; completeness: ActivityObservation['completeness']; collected: number | null }
const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max
/** Validates activity records. Conflicting duplicates are removed entirely; nothing is filled in. */
export function validateActivity(input: readonly unknown[], profile: PublishingProfile, end: number) {
  const rejected: Rejection[] = []
  const recs = new Map<string, Rec>(), conflicts = new Set<string>()
  let duplicates = 0
  // Dates, zones and timestamps repeat across hourly records, so their parsing is memoized per call.
  const memo = <T>(m: Map<unknown, T>, k: unknown, f: () => T) => { if (!m.has(k)) m.set(k, f()); return m.get(k)! }
  const zones = new Map<unknown, boolean>(), dates = new Map<unknown, number>(), stamps = new Map<unknown, number | null>()
  const zoneOk = (z: unknown) => memo(zones, z, () => isValidZone(z)), dateOf = (v: unknown) => memo(dates, v, () => typeof v === 'string' ? dayNumber(v) : NaN)
  input.forEach((raw, index) => {
    const reject = (reason: string) => rejected.push({ index, reason })
    if (!raw || typeof raw !== 'object') return reject('record is not an object')
    const r = raw as Record<string, unknown>
    if (r.version !== definitionVersion || r.scope !== 'activity') return reject('unsupported definition version or scope')
    if (r.account !== profile.account) return reject('account mismatch')
    if (!(r.provenance === 'measured' || r.provenance === 'derived' || r.provenance === 'simulated') || (r.provenance === 'simulated') !== (profile.provenance === 'simulated'))
      return reject('provenance mismatch: simulated and measured records cannot be combined')
    if (!(activityMetrics as readonly unknown[]).includes(r.metricId)) return reject('unsupported metric definition')
    if (!(aggregations as readonly unknown[]).includes(r.aggregation)) return reject('unsupported aggregation')
    if (typeof r.hour !== 'number' || !Number.isInteger(r.hour) || r.hour < 0 || r.hour > 23) return reject('invalid source hour')
    if (!(r.sourceZone === null || zoneOk(r.sourceZone))) return reject('invalid timezone')
    if (!isText(r.provider) || !(r.apiVersion === null || isText(r.apiVersion)) || !['complete', 'partial', 'unknown'].includes(r.completeness as string)) return reject('invalid metadata')
    const collected = r.collectedAt === null ? null : memo(stamps, r.collectedAt, () => timestamp(r.collectedAt))
    if (r.collectedAt !== null && collected === null) return reject('invalid collection timestamp')
    const available = r.availability === 'available'
    if (!['available', 'provider-withheld', 'not-collected'].includes(r.availability as string)) return reject('invalid availability')
    if (available ? !(typeof r.value === 'number' && Number.isSafeInteger(r.value) && r.value >= 0) : r.value !== null)
      return reject(available ? 'activity count must be a finite nonnegative integer' : 'unavailable record carries a value')
    const aggregation = r.aggregation as Aggregation
    let periodStart: number | null = null, periodEnd: number | null = null, d = NaN
    if (aggregation === 'date-hour') {
      d = dateOf(r.date)
      if (!Number.isFinite(d) || r.weekday !== null) return reject('invalid date')
      if (d >= end) return reject('dated on or after the analysis date')
      if (d < end - retention) return reject('outside the rolling ' + retention + '-day retention window')
    } else {
      if (r.date !== null) return reject('invalid date')
      if (aggregation === 'weekday-hour' ? !(Number.isInteger(r.weekday) && (r.weekday as number) >= 0 && (r.weekday as number) <= 6) : r.weekday !== null) return reject('invalid weekday')
      periodStart = dateOf(r.periodStart); periodEnd = dateOf(r.periodEnd)
      if (!Number.isFinite(periodStart) || !Number.isFinite(periodEnd) || periodEnd <= periodStart) return reject('aggregate without a valid reporting window')
      if (periodEnd > end) return reject('reporting window ends after the analysis date')
      if (periodStart < end - retention) return reject('outside the rolling ' + retention + '-day retention window')
    }
    const rec: Rec = { aggregation, metricId: r.metricId as string, date: aggregation === 'date-hour' ? r.date as string : null, day: aggregation === 'date-hour' ? d : null, weekday: r.weekday as number | null, hour: r.hour,
      value: r.value as number | null, availability: r.availability as Rec['availability'], sourceZone: r.sourceZone as string | null, periodStart, periodEnd,
      provider: r.provider as string, completeness: r.completeness as Rec['completeness'], collected }
    const key = [rec.aggregation, rec.metricId, rec.sourceZone, rec.provider, rec.periodStart, rec.periodEnd, rec.date, rec.weekday, rec.hour].join('|')
    if (conflicts.has(key)) return
    const prev = recs.get(key)
    if (!prev) return void recs.set(key, rec)
    if (prev.value === rec.value && prev.availability === rec.availability) return void duplicates++
    recs.delete(key); conflicts.add(key)
  })
  // One compatible definition set is analyzed; others are reported and never merged.
  const groups = new Map<string, Rec[]>()
  for (const r of recs.values()) {
    const key = [r.aggregation, r.metricId, r.sourceZone ?? 'unknown', r.provider, r.aggregation === 'date-hour' ? '' : r.periodStart + '-' + r.periodEnd].join('|')
    groups.set(key, [...groups.get(key) ?? [], r])
  }
  const rank = (a: Aggregation) => aggregations.indexOf(a)
  const ordered = [...groups].sort(([ka, a], [kb, b]) => rank(a[0].aggregation) - rank(b[0].aggregation) || (b[0].periodEnd ?? 0) - (a[0].periodEnd ?? 0) || b.length - a.length || (ka < kb ? -1 : 1))
  return { selected: ordered[0]?.[1] ?? [], others: ordered.slice(1).map(([k, rs]) => ({ key: k, records: rs.length })), rejected, duplicates, conflicts: conflicts.size }
}
export interface Frame {
  /** local: converted into the display zone. source: source hours shown as supplied (zone unverified or not convertible). */
  kind: 'local' | 'source'
  zone: string | null
  verified: boolean
  /** Minutes past the hour at which buckets start in the frame, e.g. 30 for UTC buckets shown in Asia/Kolkata. */
  phase: number
  reason: string | null
}
interface Point { position: number; dateKey: string; weekday: number | null; value: number | null; availability: Rec['availability'] }
/** Places each bucket in the display frame without splitting it. Nonexistent or ambiguous source hours are rejected. */
function place(recs: readonly Rec[], displayZone: string) {
  const first = recs[0], rejected: string[] = []
  if (!first) return { frame: { kind: 'source', zone: null, verified: false, phase: 0, reason: 'no activity records' } as Frame, points: [] as Point[], rejected }
  const sourceFrame = (reason: string | null, verified: boolean): Frame => ({ kind: 'source', zone: first.sourceZone, verified, phase: 0, reason })
  const raw = (): Point[] => recs.map(r => ({ position: r.hour, dateKey: r.date ?? 'weekday-' + r.weekday, weekday: r.day !== null ? weekdayOf(r.day) : r.weekday, value: r.value, availability: r.availability }))
  if (first.sourceZone === null) return { frame: sourceFrame('source timezone is unverified, so source hours are shown as supplied and not converted to local time', false), points: raw(), rejected }
  const src = first.sourceZone
  if (first.aggregation === 'date-hour') {
    const points: Point[] = [], phases = new Set<number>()
    // Per source date: when the day has no offset transition, hour h starts exactly h hours after local midnight.
    const days = new Map<string, number | null>()
    const dayBase = (date: string) => {
      if (!days.has(date)) { const a = zonedToUtc(date, 0, 0, src), b = zonedToUtc(date, 23, 0, src)
        days.set(date, a.length === 1 && b.length === 1 && b[0] - a[0] === 23 * 3600000 ? a[0] : null) }
      return days.get(date)!
    }
    for (const r of recs) {
      const base = dayBase(r.date!)
      const instants = base !== null ? [base + r.hour * 3600000] : zonedToUtc(r.date!, r.hour, 0, src)
      if (instants.length !== 1) { rejected.push(instants.length ? 'ambiguous source hour during a daylight-saving overlap' : 'nonexistent source hour during a daylight-saving gap'); continue }
      const l = localParts(instants[0], displayZone)
      phases.add(l.minute)
      points.push({ position: l.hour, dateKey: l.date, weekday: l.weekday, value: r.value, availability: r.availability })
    }
    if (phases.size > 1) return { frame: sourceFrame('the offset between the source and display zones changes by a non-hour amount within the window', true), points: raw(), rejected }
    return { frame: { kind: 'local', zone: displayZone, verified: true, phase: [...phases][0] ?? 0, reason: null } as Frame, points, rejected }
  }
  // Aggregates carry no dates, so the zone difference must be constant across the reporting window.
  const at = [first.periodStart!, (first.periodStart! + first.periodEnd!) / 2, first.periodEnd!].map(d => d * dayMs + 12 * 3600000)
  const diffs = new Set(at.map(t => offsetMinutes(t, displayZone) - offsetMinutes(t, src)))
  if (diffs.size > 1) return { frame: sourceFrame('a daylight-saving change falls inside the aggregate window, so its hours cannot be converted exactly', true), points: raw(), rejected }
  const diff = [...diffs][0], phase = ((diff % 60) + 60) % 60
  const points = recs.map(r => {
    const minutes = r.hour * 60 + diff, dayShift = Math.floor(minutes / 1440), local = ((minutes % 1440) + 1440) % 1440
    return { position: Math.floor(local / 60), dateKey: r.weekday === null ? 'aggregate' : 'weekday-' + (((r.weekday + dayShift) % 7) + 7) % 7,
      weekday: r.weekday === null ? null : (((r.weekday + dayShift) % 7) + 7) % 7, value: r.value, availability: r.availability }
  })
  return { frame: { kind: 'local', zone: displayZone, verified: true, phase, reason: null } as Frame, points, rejected }
}
export interface HourRow { position: number; n: number; expected: number; median: number | null; mean: number | null; mad: number | null; iqr: number | null; missing: number; coverage: number; withheld: boolean }
/** Points grouped by hour position (and optionally weekday) in one pass. */
function bucket(points: readonly Point[], byWeekday: boolean) {
  const out: Point[][] = Array.from({ length: byWeekday ? 168 : 24 }, () => [])
  for (const p of points) if (!byWeekday) out[p.position].push(p); else if (p.weekday !== null) out[p.weekday * 24 + p.position].push(p)
  return out
}
function hourRows(points: readonly Point[], expected: number): HourRow[] {
  const byHour = bucket(points, false)
  return Array.from({ length: 24 }, (_, h) => {
    const at = byHour[h], vals = at.filter(p => p.value !== null).map(p => p.value!), s = robust(vals)
    return { position: h, n: vals.length, expected, median: s.median, mean: s.mean, mad: vals.length >= 3 ? s.mad : null, iqr: vals.length >= 4 ? s.iqr : null,
      missing: Math.max(0, expected - vals.length), coverage: expected ? Math.min(1, vals.length / expected) : 0, withheld: at.some(p => p.availability === 'provider-withheld') }
  })
}
/** 100 × A_h ÷ max(A). Null for missing hours and when the maximum is not positive. */
export function relativeIndex(values: readonly (number | null)[]): (number | null)[] {
  const max = Math.max(-Infinity, ...values.filter((v): v is number => v !== null))
  return values.map(v => v === null || !(max > 0) ? null : 100 * v / max)
}
/**
 * Circular three-point smoother S_h = 0.25 A_(h−1) + 0.5 A_h + 0.25 A_(h+1), indices mod 24. A missing centre stays missing;
 * with one missing neighbour the available weights are renormalized; with both neighbours missing support is insufficient.
 */
export function smooth(values: readonly (number | null)[]): (number | null)[] {
  const n = values.length
  return values.map((v, h) => {
    if (v === null) return null
    const prev = values[(h - 1 + n) % n], next = values[(h + 1) % n]
    if (prev === null && next === null) return null
    const w = 0.5 + (prev === null ? 0 : 0.25) + (next === null ? 0 : 0.25)
    return (0.5 * v + (prev === null ? 0 : 0.25 * prev) + (next === null ? 0 : 0.25 * next)) / w
  })
}
export interface ActivityWindow { positions: number[]; start: number; length: number; meanSmoothed: number; meanRelative: number; peakRaw: number | null; crossesMidnight: boolean }
/**
 * Contiguous high-activity windows on the circular smoothed profile. Hours at or above the configured upper quartile qualify
 * (a product heuristic, not a significance test). Missing hours break windows. Flat and sparse profiles return no windows.
 */
export function findWindows(smoothed: readonly (number | null)[], raw: readonly (number | null)[]) {
  const avail = smoothed.filter((v): v is number => v !== null)
  if (avail.length < publishingConfig.minHoursForWindows) return { state: 'insufficient data' as State, reason: 'only ' + avail.length + ' of 24 hours have smoothed activity', threshold: null, windows: [] as ActivityWindow[], flat: false }
  const max = Math.max(...avail), min = Math.min(...avail)
  if (!(max > 0)) return { state: 'insufficient data' as State, reason: 'all observed activity is zero', threshold: null, windows: [] as ActivityWindow[], flat: false }
  if ((max - min) / max < publishingConfig.flatRelativeRange) return { state: 'available' as State, reason: 'activity is nearly flat across the day, so no hour stands out', threshold: null, windows: [] as ActivityWindow[], flat: true }
  // Hours must reach the upper quartile and also exceed the median, so a quartile tied with ordinary hours cannot qualify the whole day.
  const threshold = quantile(avail, publishingConfig.windowQuantile)!, middle = quantile(avail, 0.5)!
  const hit = smoothed.map(v => v !== null && v >= threshold && v > middle)
  const startAt = hit.findIndex(x => !x)
  if (startAt < 0 || !hit.some(Boolean)) return { state: 'available' as State, reason: 'no hour stands clearly above the rest of the day', threshold, windows: [] as ActivityWindow[], flat: true }
  const runs: number[][] = []
  let cur: number[] = []
  for (let i = 1; i <= 24; i++) {
    const h = (startAt + i) % 24
    if (hit[h]) cur.push(h); else if (cur.length) { runs.push(cur); cur = [] }
  }
  if (cur.length) runs.push(cur)
  const windows = runs.map(p => {
    const s = p.map(h => smoothed[h]!), rawVals = p.map(h => raw[h]).filter((v): v is number => v !== null)
    const meanSmoothed = s.reduce((a, b) => a + b, 0) / s.length
    return { positions: p, start: p[0], length: p.length, meanSmoothed, meanRelative: 100 * meanSmoothed / max, peakRaw: rawVals.length ? Math.max(...rawVals) : null, crossesMidnight: p.some((h, i) => i > 0 && h < p[i - 1]) }
  }).sort((a, b) => b.meanSmoothed - a.meanSmoothed || b.length - a.length || a.start - b.start)
  return { state: 'available' as State, reason: null, threshold, windows: windows.slice(0, publishingConfig.maxWindows), flat: false }
}
export interface Cell { weekday: number; position: number; n: number; expected: number; median: number | null; coverage: number }
/** Analysis of the selected activity set for one period and display zone. */
export function analyzeActivity(selected: readonly Rec[], displayZone: string, end: number, period: Period) {
  const agg = selected[0]?.aggregation ?? null
  const inWindow = (r: Rec, from: number, to: number) => r.aggregation !== 'date-hour' || r.day! >= from && r.day! < to
  const current = selected.filter(r => inWindow(r, end - period, end))
  if (!current.length) return { state: (selected.length ? 'insufficient data' : 'not collected') as State, reason: selected.length ? 'no activity observations fall in the selected period' : 'no audience activity records were supplied',
    aggregation: agg, frame: null, rows: [], raw: [], relative: [], smoothed: [], smoothedRelative: [], windows: null, weekly: null, comparison: null, rejectedPlacements: [] as string[], dates: 0, expectedDates: 0, partial: true, window: null as null | { start: number; end: number } }
  const { frame, points, rejected } = place(current, displayZone)
  const dates = new Set(points.filter(p => p.value !== null).map(p => p.dateKey)).size
  const expectedDates = agg === 'date-hour' ? period : agg === 'weekday-hour' ? 7 : 1
  const rows = hourRows(points, expectedDates)
  const raw = rows.map(r => r.median), smoothed = smooth(raw), maxS = Math.max(-Infinity, ...smoothed.filter((v): v is number => v !== null))
  const partial = rows.some(r => r.n === 0)
  // Weekday-hour matrix only from genuinely weekday-specific observations; never copied from a daily profile.
  let weekly: null | { state: State; reason: string | null; cells: Cell[][]; groups: { weekdays: number | null; weekend: number | null; datesWeekday: number; datesWeekend: number } } = null
  if (agg === 'aggregate-hour') weekly = { state: 'unsupported', reason: 'only a 24-hour aggregate profile exists, so weekday differences are unavailable', cells: [], groups: { weekdays: null, weekend: null, datesWeekday: 0, datesWeekend: 0 } }
  else {
    const expectedFor = (wd: number) => agg === 'weekday-hour' ? 1 : Array.from({ length: period }, (_, i) => end - period + i).filter(d => weekdayOf(d) === wd).length
    const byCell = bucket(points, true), expected = Array.from({ length: 7 }, (_, wd) => expectedFor(wd))
    const cells = Array.from({ length: 7 }, (_, wd) => Array.from({ length: 24 }, (_, h) => {
      const vals = byCell[wd * 24 + h].filter(p => p.value !== null).map(p => p.value!), e = expected[wd]
      return { weekday: wd, position: h, n: vals.length, expected: e, median: quantile(vals, 0.5), coverage: e ? Math.min(1, vals.length / e) : 0 }
    }))
    const peakOf = (days: number[]) => {
      const values = Array.from({ length: 24 }, (_, h) => quantile(days.flatMap(d => byCell[d * 24 + h]).filter(p => p.value !== null).map(p => p.value!), 0.5))
      const s = smooth(values), best = s.reduce<number | null>((b, v, h) => v !== null && (b === null || v > s[b]!) ? h : b, null)
      return best
    }
    const datesIn = (days: number[]) => new Set(points.filter(p => p.weekday !== null && days.includes(p.weekday) && p.value !== null).map(p => p.dateKey)).size
    const dw = datesIn([0, 1, 2, 3, 4]), de = datesIn([5, 6]), min = agg === 'weekday-hour' ? 1 : publishingConfig.weekdayMinDates
    weekly = { state: 'available', reason: null, cells, groups: { weekdays: dw >= min ? peakOf([0, 1, 2, 3, 4]) : null, weekend: de >= min ? peakOf([5, 6]) : null, datesWeekday: dw, datesWeekend: de } }
  }
  // Consecutive-period shape comparison, only for complete date-hour profiles of 7, 14 or 30 days in the same frame.
  let comparison: null | { state: State; reason: string | null; tv: number | null } = null
  if (agg === 'date-hour' && period !== 60) {
    const prev = selected.filter(r => inWindow(r, end - 2 * period, end - period))
    const p = prev.length ? place(prev, displayZone) : null
    const prevRaw = p ? hourRows(p.points, period).map(r => r.median) : []
    const a = proportions(prevRaw.filter((v): v is number => v !== null)), b = proportions(raw.filter((v): v is number => v !== null))
    comparison = !p ? { state: 'not collected', reason: 'no activity observations in the previous ' + period + ' days', tv: null }
      : p.frame.kind !== frame.kind || p.frame.phase !== frame.phase ? { state: 'incompatible comparison', reason: 'the previous period uses a different time frame', tv: null }
      : prevRaw.some(v => v === null) || partial || !a || !b ? { state: 'insufficient data', reason: 'both periods need all 24 hours observed', tv: null }
      : { state: 'available', reason: null, tv: totalVariation(a, b) }
  }
  const dated = agg === 'date-hour' ? current.map(r => r.day!) : [current[0].periodStart!, current[0].periodEnd! - 1]
  return { state: 'available' as State, reason: null, aggregation: agg, frame, rows, raw, relative: relativeIndex(raw), smoothed,
    smoothedRelative: smoothed.map(v => v === null || !(maxS > 0) ? null : 100 * v / maxS), windows: findWindows(smoothed, raw), weekly, comparison,
    rejectedPlacements: rejected, dates, expectedDates, partial, window: { start: Math.min(...dated), end: Math.max(...dated) + 1 } }
}
export type ActivityAnalysis = ReturnType<typeof analyzeActivity>
export { isoDay }
