import { timestamp } from '../engagement/normalization.ts'
import { lifetimeCutoff } from '../engagement/contracts.ts'
import {
  attentionFormats, attentionMetrics, contentConfig, countMetrics, dayNumber, definitionVersion, engagementConfig, localDay, mediaFormats, paidScopes, retention,
  type AttentionMetric, type ContentProfile, type CountMetric, type MediaFormat, type MetricValue, type PaidScope, type Provenance,
} from './contracts.ts'
export interface Rejection { scope: 'metadata' | 'observation'; index: number; reason: string }
export interface Meta {
  mediaId: string
  title: string | null
  format: MediaFormat
  productType: string | null
  published: number | null
  caption: string | null
  duration: number | null
  durationSource: 'provider' | 'creator' | null
  /** Why duration-dependent analysis is unavailable for this item, if it is. */
  durationIssue: string | null
  permalink: string | null
  category: string | null
  tags: string[]
  hashtags: string[]
}
export interface Obs {
  mediaId: string
  kind: 'lifetime' | 'fixed-age' | 'interval'
  ageHours: number | null
  start: number | null
  end: number | null
  collected: number
  paidScope: PaidScope
  counts: Record<CountMetric, MetricValue>
  /** Converted to seconds and percent from the stated units. */
  attention: Record<AttentionMetric, MetricValue | number>
  provenance: Provenance
}
const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max
const count = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const state = (v: unknown) => v === null || v === 'unsupported' || v === 'withheld'
const provenanceOk = (row: Record<string, unknown>, p: ContentProfile) =>
  (row.provenance === 'measured' || row.provenance === 'derived' || row.provenance === 'simulated') && (row.provenance === 'simulated') === (p.provenance === 'simulated')
/** Only authorized Instagram permalinks are kept as references; nothing is fetched. */
function permalinkOk(v: unknown) {
  if (v === null) return true
  if (typeof v !== 'string' || v.length > 300) return false
  try { const u = new URL(v); return u.protocol === 'https:' && (u.hostname === 'www.instagram.com' || u.hostname === 'instagram.com') } catch { return false }
}
/** Creator-written caption hashtags, lowercased and de-duplicated. Labeled as caption hashtags, never as topics. */
export const hashtagsOf = (caption: string | null) => caption ? [...new Set([...caption.matchAll(/#([\p{L}\p{N}_]{1,60})/gu)].map(m => m[1].toLowerCase()))].sort() : []
const cleanTag = (t: string) => t.normalize('NFC').replace(/\s+/g, ' ').trim()
export function normalizeContent(profile: ContentProfile, end: number, cutoff: number) {
  const rejected: Rejection[] = []
  const metas = new Map<string, Meta>(), conflicted = new Set<string>()
  let duplicates = 0
  profile.metadata.forEach((raw, index) => {
    const reject = (reason: string) => rejected.push({ scope: 'metadata', index, reason })
    if (!raw || typeof raw !== 'object') return reject('record is not an object')
    const r = raw as Record<string, unknown>
    if (r.version !== definitionVersion || r.scope !== 'metadata') return reject('unsupported definition version or scope')
    if (r.account !== profile.account) return reject('account mismatch')
    if (!provenanceOk(r, profile)) return reject('provenance mismatch: simulated and measured records cannot be combined')
    if (!isText(r.mediaId, 120) || !(mediaFormats as readonly unknown[]).includes(r.format) || !(r.productType === null || isText(r.productType, 40)) ||
        !(r.title === null || isText(r.title, 160)) || !(r.caption === null || typeof r.caption === 'string' && r.caption.length <= 2200) ||
        !(r.category === null || isText(r.category, 60)) || !Array.isArray(r.tags) || r.tags.length > 20 || !r.tags.every(t => isText(t, 40)))
      return reject('invalid metadata')
    if (!permalinkOk(r.permalink)) return reject('permalink must be an https instagram.com reference')
    const published = r.publishedAt === null ? null : timestamp(r.publishedAt)
    if ((r.publishedAt !== null && published === null) || (r.collectedAt !== null && timestamp(r.collectedAt) === null)) return reject('invalid timestamp')
    if (published !== null && published > cutoff) return reject('published after the analysis date')
    const format = r.format as MediaFormat, video = attentionFormats.includes(format)
    let duration: number | null = null, durationIssue: string | null = null
    if (r.durationSeconds === null) durationIssue = video ? 'duration not recorded' : null
    else if (!video) durationIssue = 'duration supplied for a format without duration; ignored'
    else if (typeof r.durationSeconds !== 'number' || !Number.isFinite(r.durationSeconds) || r.durationSeconds <= 0 || r.durationSeconds > contentConfig.maxDurationSeconds ||
        (r.durationSource !== 'provider' && r.durationSource !== 'creator')) durationIssue = 'invalid duration'
    else duration = r.durationSeconds
    const tags = [...new Map((r.tags as string[]).map(t => [cleanTag(t).toLowerCase(), cleanTag(t)])).values()].sort()
    const meta: Meta = { mediaId: r.mediaId as string, title: r.title as string | null, format, productType: r.productType as string | null, published,
      caption: r.caption as string | null, duration, durationSource: duration === null ? null : r.durationSource as 'provider' | 'creator', durationIssue,
      permalink: r.permalink as string | null, category: r.category === null ? null : cleanTag(r.category as string), tags, hashtags: hashtagsOf(r.caption as string | null) }
    if (conflicted.has(meta.mediaId)) return
    const previous = metas.get(meta.mediaId)
    if (previous) { if (JSON.stringify(previous) === JSON.stringify(meta)) duplicates++; else { conflicted.add(meta.mediaId); metas.delete(meta.mediaId) } return }
    metas.set(meta.mediaId, meta)
  })
  const obs = new Map<string, Obs>(), conflictKeys = new Set<string>()
  profile.observations.forEach((raw, index) => {
    const reject = (reason: string) => rejected.push({ scope: 'observation', index, reason })
    if (!raw || typeof raw !== 'object') return reject('record is not an object')
    const r = raw as Record<string, unknown>
    if (r.version !== definitionVersion || r.scope !== 'observation') return reject('unsupported definition version or scope')
    if (r.account !== profile.account) return reject('account mismatch')
    if (!provenanceOk(r, profile)) return reject('provenance mismatch: simulated and measured records cannot be combined')
    if (typeof r.mediaId !== 'string' || conflicted.has(r.mediaId)) return reject('content metadata is conflicting')
    const meta = metas.get(r.mediaId)
    if (!meta) return reject('observation without content metadata')
    if (!(paidScopes as readonly unknown[]).includes(r.paidScope) || !isText(r.provider) || !(r.apiVersion === null || isText(r.apiVersion))) return reject('invalid metadata')
    const collected = timestamp(r.collectedAt)
    if (collected === null) return reject('invalid timestamp')
    if (meta.published !== null && collected < meta.published) return reject('collected before publication')
    if (collected > (r.observation==='lifetime'?lifetimeCutoff(profile,end,cutoff):cutoff)) return reject('collected after the analysis date')
    if (localDay(collected, profile.zone) < end - retention) return reject('outside the rolling ' + retention + '-day retention window')
    let ageHours: number | null = null, start: number | null = null, stop: number | null = null
    if (r.observation === 'fixed-age') {
      if (typeof r.ageHours !== 'number' || !Number.isFinite(r.ageHours) || r.ageHours <= 0) return reject('fixed-age observation without a valid age')
      if (meta.published === null) return reject('fixed-age observation without a publication time')
      const actual = (collected - meta.published) / 3600000, tol = Math.max(engagementConfig.fixedAgeTolerance.absoluteHours, engagementConfig.fixedAgeTolerance.relative * r.ageHours)
      if (Math.abs(actual - r.ageHours) > tol) return reject('incorrect observation age for a fixed-age snapshot')
      ageHours = r.ageHours
    } else if (r.observation === 'interval') {
      start = r.intervalStart === null ? NaN : dayNumber(r.intervalStart); stop = r.intervalEnd === null ? NaN : dayNumber(r.intervalEnd)
      if (!Number.isFinite(start) || !Number.isFinite(stop) || stop <= start || stop > end || start < end - retention || r.ageHours !== null) return reject('invalid interval window')
    } else if (r.observation !== 'lifetime' || r.ageHours !== null) return reject('invalid observation type')
    const m = r.metrics, units = r.units as Record<string, unknown> | undefined
    if (!m || typeof m !== 'object' || !units || typeof units !== 'object') return reject('metrics and units are required')
    const keys = Object.keys(m)
    if (keys.some(k => !(countMetrics as readonly string[]).includes(k) && !(attentionMetrics as readonly string[]).includes(k))) return reject('unknown metric')
    const mm = m as Record<string, unknown>
    if (!countMetrics.every(k => mm[k] === undefined || state(mm[k]) || count(mm[k]))) return reject('count metrics must be nonnegative integers, null, unsupported or withheld')
    const attention = {} as Record<AttentionMetric, MetricValue | number>
    for (const k of attentionMetrics) {
      const v = mm[k]
      if (v === undefined || state(v)) { attention[k] = (v ?? null) as MetricValue; continue }
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return reject(k + ' must be a finite nonnegative number')
      if (!attentionFormats.includes(meta.format)) return reject('unsupported format-specific metric: ' + k + ' for ' + meta.format)
      if (k === 'skipRate') {
        if (units.skipRate !== 'percent' && units.skipRate !== 'fraction') return reject('unknown skip-rate unit')
        if (v > (units.skipRate === 'percent' ? 100 : 1)) return reject('skip rate outside its unit range')
        attention[k] = units.skipRate === 'fraction' ? 100 * v : v
      } else {
        if (units.watchTime !== 'seconds' && units.watchTime !== 'milliseconds') return reject('unknown watch-time unit')
        attention[k] = units.watchTime === 'milliseconds' ? v / 1000 : v
      }
    }
    const counts = Object.fromEntries(countMetrics.map(k => [k, (mm[k] ?? null) as MetricValue])) as Record<CountMetric, MetricValue>
    const o: Obs = { mediaId: meta.mediaId, kind: r.observation, ageHours, start, end: stop, collected, paidScope: r.paidScope as PaidScope, counts, attention, provenance: r.provenance as Provenance }
    // Fixed-age and interval snapshots are unique per item, age or window and scope; lifetime snapshots are unique per collection time.
    const key = [o.mediaId, o.kind, o.paidScope, o.kind === 'lifetime' ? o.collected : o.kind === 'fixed-age' ? o.ageHours : o.start + '-' + o.end].join('|')
    if (conflictKeys.has(key)) return
    const previous = obs.get(key)
    // Records are serialized only on a key collision, to tell identical duplicates from conflicts.
    if (previous) { if (JSON.stringify(previous) === JSON.stringify(o)) duplicates++; else { conflictKeys.add(key); obs.delete(key) } return }
    obs.set(key, o)
  })
  const byMedia = new Map<string, Obs[]>()
  for (const o of [...obs.values()].sort((a, b) => a.collected - b.collected || a.kind.localeCompare(b.kind))) {
    const media = byMedia.get(o.mediaId)
    if (media) media.push(o)
    else byMedia.set(o.mediaId, [o])
  }
  const durationIssues = [...metas.values()].filter(m => m.durationIssue && m.durationIssue !== 'duration not recorded').length
  return { metas, byMedia, rejected, issues: { metadataConflicts: conflicted.size, observationConflicts: conflictKeys.size, duplicates, durationIssues } }
}
export type NormalizedContent = ReturnType<typeof normalizeContent>
