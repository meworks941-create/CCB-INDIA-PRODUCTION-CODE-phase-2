import { prepareContent } from '../content-intelligence/engine.ts'
import { contentConfig, countMetrics, dayNumber, dayStart, paidScopes, retention, type ContentProfile, type CountMetric, type PaidScope } from '../content-intelligence/contracts.ts'
import type { Obs } from '../content-intelligence/normalization.ts'
import { median } from '../content-intelligence/statistics.ts'
import type { CollaborationRecord } from '../professional-data.ts'

/** An explicit, authorized identity assertion, supplied by an ownership-verifying integration. */
export type ContentAssociation = {
  ownerId: string; accountId: string; collaborationId: string; deliverableId: string
  studioContentId: string; providerMediaId: string
  verification: 'verified-provider-receipt' | 'controlled-fixture'
}
export type ProviderReceipt = { ownerId: string; accountId: string; studioContentId: string; providerMediaId: string; provider: string; confirmed: true; provenance: 'verified-provider' | 'controlled-fixture'; publicReference?: string }
export type EvidenceRequest = {
  ownerId: string; accountId: string; record: CollaborationRecord; associations: readonly ContentAssociation[]; receipts: readonly ProviderReceipt[]
  selectedMediaIds: readonly string[]; profile: ContentProfile; asOf: string
  windowStart: string; windowEnd: string; paidScope: PaidScope; provider: string; apiVersion: string | null
  basis?: MeasurementBasis
  /** Test fixtures must use a separate simulated account and cannot be used as measured evidence. */
  fixture?: boolean
}
export const measurementBases = ['interval', 'increment', 'lifetime', 'first-seven-days'] as const
export type MeasurementBasis = typeof measurementBases[number]
export type CampaignContentEvidence = {
  mediaId: string; title: string; format: string; publishedAt: number; observedAt: number | null
  counts: Partial<Record<CountMetric, number>>; unsupported: CountMetric[]; overlaps: boolean
}
const validId = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 200

/** A01/A03. Resolve authorized associations and exact interval observations through C04 validation. */
export function resolveCampaignEvidence(input: EvidenceRequest) {
  const { record, profile } = input, workflow = record.workflow
  const asOf = dayNumber(input.asOf), start = dayNumber(input.windowStart), end = dayNumber(input.windowEnd)
  const basis = input.basis ?? 'interval'
  if (!validId(input.ownerId) || !validId(input.accountId) || !validId(input.provider) || !workflow || workflow.ownerCreatorId !== input.ownerId || !workflow.scopeConfirmed ||
    (workflow.sourceKind === 'internal' && workflow.provenance !== 'accepted-application') || profile.account !== input.accountId ||
    profile.provenance !== (input.fixture ? 'simulated' : 'measured') || !Number.isFinite(asOf) || !Number.isFinite(start) || !Number.isFinite(end) ||
    start >= end || end > asOf || start < asOf - retention || !measurementBases.includes(basis) || !paidScopes.includes(input.paidScope) ||
    profile.metadata.length + profile.observations.length > contentConfig.maxRecords) return null
  const from = dayStart(start, profile.zone), to = dayStart(end, profile.zone)
  const diagnostics: Record<string, number> = {}
  const add = (code: string) => { diagnostics[code] = (diagnostics[code] ?? 0) + 1 }
  const receipts = new Map<string, Set<string>>()
  for (const r of input.receipts) {
    if (r.confirmed !== true || r.ownerId !== input.ownerId || r.accountId !== input.accountId || r.provider !== input.provider
      || r.provenance !== (input.fixture ? 'controlled-fixture' : 'verified-provider') || !validId(r.studioContentId) || !validId(r.providerMediaId)) continue
    const key = JSON.stringify([r.studioContentId, r.providerMediaId])
    const references = receipts.get(key) ?? new Set<string>()
    if (r.publicReference) references.add(r.publicReference)
    receipts.set(key, references)
  }
  const deliverables = new Map<string, Set<string> | null>()
  const publicationReferences = new Map<string, string>()
  for (const d of workflow.deliverables) {
    if (d.collaborationId !== record.id) continue
    if (deliverables.has(d.id) || d.state !== 'published') { deliverables.set(d.id, null); continue }
    const latest = d.submissionHistory.findLast(s => s.source === 'creator-submission') ??
      (d.submissionHistory.length === 1 ? d.submissionHistory[0] : undefined)
    const publication = d.submissionHistory.findLast(s => s.state === 'published')
    const contentId = publication?.contentItemId ?? (!publication || publication.version === latest?.version ? latest?.contentItemId : undefined)
    deliverables.set(d.id, new Set(contentId ? [contentId] : []))
    if (workflow.executionVersion === 1 && publication?.source === 'manual-publication' && latest && publication.version === latest.version) {
      publicationReferences.set(d.id, publication.url)
    }
  }
  const selected = new Set(input.selectedMediaIds.filter(validId)), ids = new Set<string>(), conflicts = new Set<string>()
  const mapping = new Map<string, string>(), elsewhere = new Set<string>(), campaignIds = new Set<string>()
  const mediaByDeliverable = new Map<string, Set<string>>()
  for (const a of input.associations) {
    if (a.ownerId !== input.ownerId || a.accountId !== input.accountId ||
      a.verification !== (input.fixture ? 'controlled-fixture' : 'verified-provider-receipt') ||
      !receipts.has(JSON.stringify([a.studioContentId, a.providerMediaId]))) continue
    campaignIds.add(a.providerMediaId)
    if (a.collaborationId !== record.id) { elsewhere.add(a.providerMediaId); continue }
    const publishedReference = publicationReferences.get(a.deliverableId)
    if (!deliverables.get(a.deliverableId)?.has(a.studioContentId) && !(deliverables.get(a.deliverableId) && publishedReference
      && receipts.get(JSON.stringify([a.studioContentId, a.providerMediaId]))?.has(publishedReference))) {
      add('unconfirmed-publication-link')
      continue
    }
    const media = mediaByDeliverable.get(a.deliverableId) ?? new Set<string>()
    media.add(a.providerMediaId)
    mediaByDeliverable.set(a.deliverableId, media)
    const old = mapping.get(a.studioContentId)
    if (old && old !== a.providerMediaId) { conflicts.add(old); conflicts.add(a.providerMediaId) }
    else mapping.set(a.studioContentId, a.providerMediaId)
    ids.add(a.providerMediaId)
  }
  for (const [deliverableId, links] of deliverables) if (links && !mediaByDeliverable.has(deliverableId)) add('unmapped-publication')
  // Normalize only a single declared provider/version. Incompatible sources must never be combined.
  const observations = profile.observations.filter(raw => {
    if (!raw || typeof raw !== 'object') return false
    const row = raw as Record<string, unknown>
    return row.provider === input.provider && row.apiVersion === input.apiVersion
  })
  const prepared = prepareContent({ ...profile, observations }, input.asOf)
  if (!prepared.normalized) return null
  diagnostics['invalid-canonical-observations'] = prepared.normalized.rejected.filter(r => r.scope === 'observation').length
  diagnostics['conflicting-canonical-observations'] = prepared.normalized.issues.observationConflicts
  const result: CampaignContentEvidence[] = []
  const ordered = [...ids].sort()
  const candidates = ordered.filter(id => !conflicts.has(id))
  for (const mediaId of ordered) {
    if (conflicts.has(mediaId)) { add('conflicting-association'); continue }
    if (!selected.has(mediaId)) continue
    const meta = prepared.normalized.metas.get(mediaId)
    if (!meta || meta.published === null) { add('missing-published-metadata'); continue }
    if (meta.published >= to) continue
    if (basis === 'first-seven-days' && meta.published < from) continue
    const rows = (prepared.normalized.byMedia.get(mediaId) ?? []).filter(o => o.paidScope === input.paidScope && o.provenance === profile.provenance)
    const observation = rows.findLast(o => {
      if (basis === 'interval') return o.kind === 'interval' && o.start === start && o.end === end && o.collected >= to
      if (basis === 'first-seven-days') return o.kind === 'fixed-age' && o.ageHours === 168 && o.collected <= to
      if (basis === 'lifetime') return o.kind === 'lifetime' && o.collected >= from && o.collected <= to
      return o.kind === 'lifetime' && o.collected === to
    })
    const opening = basis === 'increment' ? rows.find(o => o.kind === 'lifetime' && o.collected === from) : undefined
    const counts: Partial<Record<CountMetric, number>> = {}
    const unsupported: CountMetric[] = basis === 'increment' ? ['reach'] : []
    if (observation) for (const metric of countMetrics) {
      const value = observation.counts[metric]
      if (unsupported.includes(metric)) continue
      if (value === 'unsupported') { unsupported.push(metric); continue }
      if (typeof value !== 'number') continue
      if (basis !== 'increment') { counts[metric] = value; continue }
      const boundary = (row: Obs, count: number): CumulativeBoundary => ({
        accountId: input.accountId, mediaId, metric, provider: input.provider, apiVersion: input.apiVersion,
        paidScope: row.paidScope, collectedAt: new Date(row.collected).toISOString(), value: count, provenance: profile.provenance,
      })
      const openingValue = opening?.counts[metric]
      const change = cumulativeIncrement(opening && typeof openingValue === 'number' ? boundary(opening, openingValue) : null,
        boundary(observation, value), new Date(from).toISOString(), new Date(to).toISOString())
      if (change.reason) add(change.reason)
      else if (change.value !== null) counts[metric] = change.value
    }
    if (!observation) add('missing-compatible-observation')
    if (elsewhere.has(mediaId)) add('overlapping-campaign-content')
    result.push({ mediaId, title: meta.title ?? 'Instagram post', format: meta.format, publishedAt: meta.published,
      observedAt: observation?.collected ?? null, counts, unsupported, overlaps: elsewhere.has(mediaId) })
  }
  const totals: Partial<Record<CountMetric, { value: number; count: number }>> = {}
  const overflow = new Set<CountMetric>()
  for (const row of result) for (const metric of countMetrics) {
    if (overflow.has(metric)) continue
    const value = row.counts[metric]
    if (value === undefined) continue
    const previous = totals[metric] ?? { value: 0, count: 0 }
    const sum = previous.value + value
    if (!Number.isSafeInteger(sum)) { delete totals[metric]; overflow.add(metric); add('overflow'); continue }
    totals[metric] = { value: sum, count: previous.count + 1 }
  }
  // Independent comparison uses the same fixed age, account, provider, version and scope.
  const pool = new Map<string, { views: number[]; rates: number[] }>()
  const historyStart = dayStart(asOf - retention, profile.zone)
  if (basis === 'first-seven-days') for (const [id, meta] of prepared.normalized.metas) {
    if (campaignIds.has(id) || meta.published === null || meta.published < historyStart || meta.published >= from) continue
    const row = prepared.normalized.byMedia.get(id)?.find(o => o.kind === 'fixed-age' && o.ageHours === 168 &&
      o.collected <= from && o.paidScope === input.paidScope && o.provenance === profile.provenance)
    if (!row) continue
    const group = pool.get(meta.format) ?? { views: [], rates: [] }
    if (typeof row.counts.views === 'number') group.views.push(row.counts.views)
    const { reach, totalInteractions } = row.counts
    if (typeof reach === 'number' && reach > 0 && typeof totalInteractions === 'number') group.rates.push(totalInteractions / reach * 100)
    pool.set(meta.format, group)
  }
  const baselines = [...pool.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([format, values]) => ({
    format, start: new Date(historyStart).toISOString(), end: input.windowStart,
    views: median(values.views), viewsCount: values.views.length, rate: median(values.rates), rateCount: values.rates.length,
  }))
  const singularMedia = new Set([...mediaByDeliverable.values()].flatMap(media => media.size === 1 ? [...media] : []))
  const oneToOnePublicationCoverage = mediaByDeliverable.size === singularMedia.size
  return { content: result, candidates, totals, diagnostics, baselines, uniqueCampaignReach: null, oneToOnePublicationCoverage,
    context: { start: input.windowStart, end: input.windowEnd, scope: input.paidScope, provider: input.provider, basis, timezone: profile.zone },
    limitations: ['Summed content reach counts accounts again when they see multiple campaign posts.',
      ...(basis === 'increment' ? ['Changes in cumulative reach cannot establish unique reach for a period.'] : []),
      ...(result.some(row => row.overlaps) ? ['Some posts are linked to multiple campaigns. These reports cannot be added across campaigns.'] : [])] }
}


/** A03. Cumulative boundaries must be exact; provider revisions are exposed, never clamped. */
export type CumulativeBoundary = {
  accountId: string; mediaId: string; metric: CountMetric; provider: string; apiVersion: string | null
  paidScope: PaidScope; collectedAt: string; value: number; provenance: 'measured' | 'simulated'
}
export function cumulativeIncrement(start: CumulativeBoundary | null, end: CumulativeBoundary | null, windowStart: string, windowEnd: string) {
  if (!start || !end) return { value: null, reason: 'missing-boundary' as const }
  const from = Date.parse(windowStart), to = Date.parse(windowEnd)
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || Date.parse(start.collectedAt) !== from || Date.parse(end.collectedAt) !== to ||
      !Number.isSafeInteger(start.value) || start.value < 0 || !Number.isSafeInteger(end.value) || end.value < 0 ||
      !validId(start.accountId) || !validId(start.mediaId) || !validId(start.provider) ||
      (['accountId', 'mediaId', 'metric', 'provider', 'apiVersion', 'paidScope', 'provenance'] as const).some(key => start[key] !== end[key]))
    return { value: null, reason: 'incompatible-boundary' as const }
  const change = end.value - start.value
  return change < 0 ? { value: null, reason: 'provider-revision' as const } : { value: change, reason: null }
}
