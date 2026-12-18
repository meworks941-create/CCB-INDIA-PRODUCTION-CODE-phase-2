import { lifetimeCutoff } from './contracts.ts'
import {
  accountDefinitions, accountMetrics, components, dayNumber, definitionVersion, engagementConfig, localDay, mediaFormats, mediaMetrics, paidScopes, retention,
  type AccountMetric, type AccountObservation, type Availability, type EngagementProfile, type MediaFormat, type MediaMetric, type MediaObservation, type MetricValue, type PaidScope, type Zone,
} from './contracts.ts'
export interface Rejection { scope: 'account' | 'media'; index: number; reason: string }
export interface AccountRecord {
  metric: AccountMetric
  metricId: string
  value: number | null
  availability: Availability
  start: number | null
  end: number | null
  batch: string | null
  paidScope: PaidScope
  collectedAt: number | null
  provider: string
  apiVersion: string | null
  provenance: AccountObservation['provenance']
}
export interface MediaRecord {
  mediaId: string
  title: string | null
  format: MediaFormat
  published: number | null
  collected: number
  observation: 'lifetime' | 'fixed-age'
  ageHours: number | null
  /** Hours between publication and collection; null without a publication time. */
  actualAgeHours: number | null
  paidScope: PaidScope
  metrics: Record<MediaMetric, MetricValue>
  followers: number | null
  followersBasis: 'at-observation' | 'current-snapshot' | null
  provenance: MediaObservation['provenance']
}
export const timestamp = (v: unknown): number | null =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null
const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max
const count = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const provenanceOk = (row: Record<string, unknown>, profile: EngagementProfile) =>
  (row.provenance === 'measured' || row.provenance === 'derived' || row.provenance === 'simulated') && (row.provenance === 'simulated') === (profile.provenance === 'simulated')
/** Validates account-level observations. Conflicting duplicates are removed entirely and reported, never averaged. */
export function normalizeAccount(input: readonly unknown[], profile: EngagementProfile, end: number) {
  const rejected: Rejection[] = []
  const records = new Map<string, AccountRecord>()
  const conflicts = new Set<string>()
  let duplicates = 0
  input.forEach((raw, index) => {
    const reject = (reason: string) => rejected.push({ scope: 'account', index, reason })
    if (!raw || typeof raw !== 'object') return reject('record is not an object')
    const r = raw as Record<string, unknown>
    if (r.version !== definitionVersion || r.scope !== 'account') return reject('unsupported definition version or scope')
    if (r.account !== profile.account) return reject('account mismatch')
    if (!provenanceOk(r, profile)) return reject('provenance mismatch: simulated and measured records cannot be combined')
    if (!(accountMetrics as readonly unknown[]).includes(r.metric) || !isText(r.metricId)) return reject('unknown metric')
    if (r.zone !== profile.zone) return reject('reporting timezone differs from the profile')
    if (!(paidScopes as readonly unknown[]).includes(r.paidScope) || !isText(r.provider) || !(r.apiVersion === null || isText(r.apiVersion)) ||
        !(r.batch === null || isText(r.batch))) return reject('invalid metadata')
    const metric = r.metric as AccountMetric
    const start = r.periodStart === null ? null : dayNumber(r.periodStart), stop = r.periodEnd === null ? null : dayNumber(r.periodEnd)
    const snapshot = accountDefinitions[metric].aggregation === 'snapshot'
    if ((start === null) !== (stop === null) || Number.isNaN(start) || Number.isNaN(stop) || start !== null && (snapshot ? stop !== start : stop! <= start))
      return reject('invalid reporting window')
    if (start === null && r.batch === null) return reject('undated record without a batch cannot be related to other metrics')
    const collected = r.collectedAt === null ? null : timestamp(r.collectedAt)
    if (r.collectedAt !== null && collected === null) return reject('invalid collection timestamp')
    if (start !== null && (stop! > end || start < end - retention)) return reject(stop! > end ? 'window ends after the analysis date' : 'outside the rolling ' + retention + '-day retention window')
    if (collected !== null && localDay(collected, profile.zone) > end) return reject('collected after the analysis date')
    const available = r.availability === 'available'
    if (!['available', 'provider-withheld', 'not-collected', 'unsupported'].includes(r.availability as string) ||
        (available ? !count(r.value) : r.value !== null)) return reject(available ? 'value must be a nonnegative integer count' : 'unavailable record carries a value')
    const key = [metric, start, stop, r.batch, r.paidScope].join('|')
    if (conflicts.has(key)) return
    const record: AccountRecord = { metric, metricId: r.metricId as string, value: r.value as number | null, availability: r.availability as Availability,
      start, end: stop, batch: r.batch as string | null, paidScope: r.paidScope as PaidScope, collectedAt: collected,
      provider: r.provider as string, apiVersion: r.apiVersion as string | null, provenance: r.provenance as AccountRecord['provenance'] }
    const previous = records.get(key)
    if (!previous) return void records.set(key, record)
    if (previous.value === record.value && previous.metricId === record.metricId && previous.availability === record.availability) return void duplicates++
    records.delete(key); conflicts.add(key)
  })
  return { records: [...records.values()], conflicts: [...conflicts], duplicates, rejected }
}
const metricValue = (v: unknown): v is MetricValue => v === null || v === 'unsupported' || v === 'withheld' || count(v)
/**
 * Validates media snapshots. Fixed-age snapshots must have been collected at their nominal age within tolerance.
 * Repeated lifetime snapshots of one item are cumulative; only the latest is used so actions are never counted twice.
 */
export function normalizeMedia(input: readonly unknown[], profile: EngagementProfile, end: number, cutoff: number) {
  const rejected: Rejection[] = []
  const byKey = new Map<string, MediaRecord>()
  const conflicts = new Set<string>()
  let duplicates = 0
  input.forEach((raw, index) => {
    const reject = (reason: string) => rejected.push({ scope: 'media', index, reason })
    if (!raw || typeof raw !== 'object') return reject('record is not an object')
    const r = raw as Record<string, unknown>
    if (r.version !== definitionVersion || r.scope !== 'media') return reject('unsupported definition version or scope')
    if (r.account !== profile.account) return reject('account mismatch')
    if (!provenanceOk(r, profile)) return reject('provenance mismatch: simulated and measured records cannot be combined')
    if (!isText(r.mediaId, 120) || !(mediaFormats as readonly unknown[]).includes(r.format) || !(paidScopes as readonly unknown[]).includes(r.paidScope) ||
        !isText(r.provider) || !(r.apiVersion === null || isText(r.apiVersion)) || !(r.title === undefined || r.title === null || isText(r.title, 160)))
      return reject('invalid metadata')
    const published = r.publishedAt === null ? null : timestamp(r.publishedAt), collected = timestamp(r.collectedAt)
    if ((r.publishedAt !== null && published === null) || collected === null) return reject('invalid timestamp')
    if (published !== null && collected < published) return reject('collected before publication')
    if (collected > (r.observation==='lifetime'?lifetimeCutoff(profile,end,cutoff):cutoff)) return reject('collected after the analysis date')
    if (localDay(collected, profile.zone) < end - retention) return reject('outside the rolling ' + retention + '-day retention window')
    const actualAgeHours = published === null ? null : (collected - published) / 3600000
    if (r.observation === 'fixed-age') {
      const nominal = r.ageHours
      if (typeof nominal !== 'number' || !Number.isFinite(nominal) || nominal <= 0) return reject('fixed-age observation without a valid age')
      const tol = Math.max(engagementConfig.fixedAgeTolerance.absoluteHours, engagementConfig.fixedAgeTolerance.relative * nominal)
      if (actualAgeHours === null || Math.abs(actualAgeHours - nominal) > tol) return reject('incorrect observation age for a fixed-age snapshot')
    } else if (r.observation !== 'lifetime' || r.ageHours !== null) return reject('invalid observation type')
    const m = r.metrics
    if (!m || typeof m !== 'object' || Object.keys(m).some(k => !(mediaMetrics as readonly string[]).includes(k)) ||
        !Object.values(m).every(metricValue)) return reject('metric values must be nonnegative integers, null, unsupported or withheld')
    const followersBasis = r.followersBasis ?? null
    if (!(r.followers === null || count(r.followers)) || !(followersBasis === null || followersBasis === 'at-observation' || followersBasis === 'current-snapshot') ||
        (r.followers === null) !== (followersBasis === null)) return reject('invalid follower denominator')
    const metrics = Object.fromEntries(mediaMetrics.map(k => [k, (m as Record<string, MetricValue>)[k] ?? null])) as Record<MediaMetric, MetricValue>
    const record: MediaRecord = { mediaId: r.mediaId as string, title: (r.title as string | null | undefined) ?? null, format: r.format as MediaFormat, published, collected,
      observation: r.observation, ageHours: r.observation === 'fixed-age' ? r.ageHours as number : null, actualAgeHours, paidScope: r.paidScope as PaidScope,
      metrics, followers: r.followers as number | null, followersBasis, provenance: r.provenance as MediaRecord['provenance'] }
    const key = [record.mediaId, record.observation, record.ageHours, record.collected].join('|')
    if (conflicts.has(key)) return
    const previous = byKey.get(key)
    if (!previous) return void byKey.set(key, record)
    if (JSON.stringify(previous) === JSON.stringify(record)) return void duplicates++
    byKey.delete(key); conflicts.add(key)
  })
  // A media item must keep one identity: conflicting format or publication time across snapshots invalidates it.
  const identity = new Map<string, string>(), broken = new Set<string>()
  for (const r of byKey.values()) {
    const id = r.format + '|' + r.published + '|' + r.paidScope
    if (identity.has(r.mediaId) && identity.get(r.mediaId) !== id) broken.add(r.mediaId)
    identity.set(r.mediaId, id)
  }
  const kept = [...byKey.values()].filter(r => !broken.has(r.mediaId))
  const latest = new Map<string, MediaRecord>()
  let superseded = 0
  for (const r of kept.filter(x => x.observation === 'lifetime')) {
    const prev = latest.get(r.mediaId)
    if (prev) superseded++
    if (!prev || r.collected > prev.collected) latest.set(r.mediaId, r)
  }
  const fixedAge = kept.filter(r => r.observation === 'fixed-age')
  return { lifetime: [...latest.values()], fixedAge, conflicts: conflicts.size, inconsistentItems: broken.size, duplicates, superseded, rejected }
}
export const isComponent = (k: string): k is typeof components[number] => (components as readonly string[]).includes(k)
