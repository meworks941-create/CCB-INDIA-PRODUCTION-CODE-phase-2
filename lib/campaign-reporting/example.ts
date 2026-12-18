import type { ContentMetadata, ContentObservation } from '../content-intelligence/contracts.ts'
import type { CollaborationDeliverable } from '../collaborations/contracts.ts'
import { addDateDays } from '../collaborations/scheduling.ts'
import { syncAcceptedApplication } from '../collaborations/workflow.ts'
import type { CampaignSource } from './report.ts'

/** Fictional, isolated account for the example workspace and integration checks. */
export function campaignExample(today: string) {
  const ownerId = 'c15-fictional-creator', accountId = 'c15-fictional-instagram'
  const provider = 'Fictional Instagram fixture', start = addDateDays(today, -20)!, end = addDateDays(today, -2)!
  const date = (offset: number) => addDateDays(start, offset)!
  const at = (day: string) => day + 'T00:00:00Z'
  const [base] = syncAcceptedApplication([], {
    id: 'example-application', campaignId: 'example-campaign', campaign: 'City cycling campaign', brand: 'Example brand',
    creatorId: ownerId, creator: 'Example creator', rate: 0, status: 'Accepted',
  }, undefined, ownerId, at(start))
  const deliverables: CollaborationDeliverable[] = ['Launch Reel', 'Route Reel', 'Safety Reel', 'Partner recap'].map((title, i) => ({
    id: 'delivery-' + i, collaborationId: base.id, title, type: 'reel', description: '', requirements: '',
    mandatory: i < 3, requiresApproval: true, requiresPublication: i < 3, dependencies: [], plannedIntervals: [],
    dueDate: date(1), state: i < 3 ? 'published' : 'approved', completedAt: at(date(i === 0 ? 0 : i === 1 ? 1 : 2)),
    submissionHistory: [{ id: 'submission-' + i, operationId: 'op-' + i, source: 'creator-submission',
      url: '', notes: 'Private fixture feedback', submittedAt: at(start), version: 1, state: 'submitted', contentItemId: 'studio-' + i }],
  }))
  const record = { ...base, startDate: start, endDate: end, status: 'Completed' as const,
    notes: 'Private fixture notes', workflow: { ...base.workflow!, scopeConfirmed: true, lifecycle: 'completed' as const, deliverables } }
  const common = { version: 'cr05-content-v1', account: accountId, provenance: 'simulated' } as const
  const metadata: ContentMetadata[] = [...deliverables.slice(0, 3).map((d, i) => ({ title: d.title, id: 'example-media-' + i, day: date(0) })),
    ...[1, 2, 3].map(i => ({ title: 'Historical example', id: 'historical-' + i, day: date(-10 - i) }))].map(row => ({
    ...common, scope: 'metadata', mediaId: row.id, title: row.title, publishedAt: at(row.day), format: 'reel', productType: 'REELS',
    caption: null, durationSeconds: null, durationSource: null, permalink: null, category: null, tags: [], collectedAt: at(end),
  }))
  const observation = (i: number, kind: ContentObservation['observation'], day: string, views: number, reach: number, totalInteractions: number): ContentObservation => ({
    ...common, scope: 'observation', mediaId: metadata[i].mediaId, observation: kind, collectedAt: at(day),
    intervalStart: kind === 'interval' ? start : null, intervalEnd: kind === 'interval' ? end : null,
    ageHours: kind === 'fixed-age' ? 168 : null, paidScope: 'organic', provider, apiVersion: '1',
    units: { watchTime: null, skipRate: null }, metrics: { views, reach, totalInteractions },
  })
  const first = observation(0, 'interval', end, 10000, 1000, 100)
  const observations = [
    first, { ...first }, observation(1, 'interval', end, 10000, 9000, 450),
    { ...observation(2, 'interval', end, 5000, 0, 0), metrics: { views: 5000 } },
    observation(0, 'lifetime', start, 1000, 100, 10), observation(0, 'lifetime', end, 1800, 200, 30),
    observation(0, 'fixed-age', date(7), 1200, 1000, 60), observation(1, 'fixed-age', date(7), 2000, 1000, 50),
    ...[3, 4, 5].map((i) => observation(i, 'fixed-age', addDateDays(metadata[i].publishedAt!.slice(0, 10), 7)!, 800 + i * 100, 1000, 40)),
  ]
  const associations = deliverables.slice(0, 3).map((d, i) => ({
    ownerId, accountId, collaborationId: record.id, deliverableId: d.id, studioContentId: 'studio-' + i,
    providerMediaId: metadata[i].mediaId, verification: 'controlled-fixture' as const,
  }))
  const source: CampaignSource = { ownerId, accountId, provider, apiVersion: '1', fixture: true, associations,
    receipts: associations.map(a => ({ ownerId, accountId, provider, studioContentId: a.studioContentId, providerMediaId: a.providerMediaId,
      provenance: 'controlled-fixture', confirmed: true })),
    profile: { ...common, label: 'Fictional campaign', zone: 'UTC', componentSemantics: 'partial', metadata, observations },
  }
  return { source, record, start, end }
}
