export const periods = [7, 14, 30, 60] as const
export type Period = typeof periods[number]
export const retention = 60
export const definitions = {
  followers: ['followers', 'snapshot'],
  follows: ['followers', 'daily total'],
  unfollows: ['followers', 'daily total'],
  netChange: ['followers', 'daily total'],
  dailyReach: ['accounts', 'daily unique'],
  periodReach: ['accounts', 'period unique'],
  visits: ['visits', 'period total'],
  views: ['views', 'period total'],
  interactions: ['interactions', 'period total'],
} as const
export type Metric = keyof typeof definitions
export type Zone = 'UTC' | 'Asia/Kolkata'
export interface Context {
  account: string
  zone: Zone
  source: string
  provenance: 'measured' | 'simulated' | 'derived'
}
export interface Observation extends Context {
  metric: Metric
  unit: typeof definitions[Metric][0]
  aggregation: typeof definitions[Metric][1]
  scope: 'account'
  version: 1
  start: string
  end: string
  observedAt: string
  availability: 'available' | 'unavailable'
  value: number | null
}
export interface MonthlySummary extends Context {
  month: string
  openingFollowers: number | null
  closingFollowers: number | null
  observedDays: number
}
export const dayMs = 86400000
export function dayNumber(date: unknown): number {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN
  const ms = Date.parse(date + 'T00:00:00Z')
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date ? ms / dayMs : NaN
}
export const isoDay = (day: number): string => new Date(day * dayMs).toISOString().slice(0, 10)
export const metricKey = (metric: Metric, start: number, end: number): string => [metric, start, end].join('|')
export type State = 'available' | 'insufficient data' | 'unavailable' | 'invalid input' | 'incompatible period'

/** end is the exclusive local midnight after the last completed reporting day. */
export function normalize(input: unknown, context: Context, end: number) {
  const records = new Map<string, number | null>()
  const conflicts = new Set<string>()
  const issues = { invalid: 0, incompatible: 0, outsideRetention: 0, duplicates: 0, conflicts: 0 }
  let state: State = 'available'
  if (!Array.isArray(input) || input.length > 4096 || !Number.isFinite(end) ||
      !context || typeof context.account !== 'string' || !context.account.trim() || typeof context.source !== 'string' || !context.source.trim() || !['UTC', 'Asia/Kolkata'].includes(context.zone) ||
      !['simulated', 'measured', 'derived'].includes(context.provenance)) state = 'invalid input'
  else for (const row of input) {
    if (!row || typeof row !== 'object' || typeof row.metric !== 'string' || !Object.hasOwn(definitions, row.metric)) { issues.invalid++; continue }
    if (row.account !== context.account || row.source !== context.source || row.zone !== context.zone ||
        row.scope !== 'account' || row.version !== 1 || row.provenance !== context.provenance) { issues.incompatible++; continue }
    const [unit, aggregation] = definitions[row.metric as Metric]
    const a = dayNumber(row.start), b = dayNumber(row.end)
    if (!Number.isFinite(a) || !Number.isFinite(b) || b < a || row.unit !== unit || row.aggregation !== aggregation ||
        (aggregation === 'snapshot' ? a !== b : aggregation.startsWith('daily') ? b !== a + 1 : b <= a)) {
      issues.incompatible++; continue
    }
    if (a < end - retention || b > end) { issues.outsideRetention++; continue }
    const boundary = b * dayMs - (context.zone === 'Asia/Kolkata' ? 330 * 60000 : 0)
    const stamp = typeof row.observedAt === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(row.observedAt) ? Date.parse(row.observedAt) : NaN
    // A native Meta day is identified by its actual UTC ending date. It is
    // never interchangeable with the Creator's local midnight snapshots.
    const native=context.source==='instagram.active_follower_count.v27'
    const snapshotOK=native?context.zone==='UTC'&&context.provenance==='measured'&&
      (stamp===boundary+7*3600000||stamp===boundary+8*3600000):stamp===boundary
    if (!Number.isFinite(stamp) || (native&&row.metric!=='followers') || (aggregation === 'snapshot' ? !snapshotOK : stamp < boundary) ||
        !(row.availability === 'unavailable' && row.value === null ||
          row.availability === 'available' && Number.isSafeInteger(row.value) && (row.metric === 'netChange' || row.value >= 0))) {
      issues.invalid++; continue
    }
    const key = metricKey(row.metric, a, b)
    if (conflicts.has(key)) continue
    if (records.has(key)) {
      if (row.value === records.get(key)) issues.duplicates++
      else { conflicts.add(key); records.delete(key); issues.conflicts++ }
    } else records.set(key, row.value)
  }
  if (issues.invalid || issues.conflicts) state = 'invalid input'
  else if (issues.incompatible) state = 'incompatible period'
  return { state, issues, records }
}


export function parsePeriod(range: string | undefined): Period {
  if (range === '90 days') return 60
  return periods.find(n => range === n+' days') ?? 30
}
