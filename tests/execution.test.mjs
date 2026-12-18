import assert from 'node:assert/strict'
import test from 'node:test'
import { applyExecution, executionReference, resolveExecutionUnits, revisionsFor } from '../lib/collaborations/execution.ts'
import { completeExecutionCampaign, deadlineStatus, executionContext, executionMeasures, indexExecution, projectExecution } from '../lib/collaborations/execution-view.ts'
import { transitionCampaign } from '../lib/campaigns/lifecycle.ts'
import { grossViewEfficiency } from '../lib/planning/efficiency.ts'
import { restoreWorkflow } from '../lib/collaborations/workflow.ts'
import { projectBrandDashboard, ownedEvaluationRecords } from '../lib/brand-dashboard.ts'
import { indexDeliveries } from '../lib/creator-evaluation/delivery.ts'
import { projectExecutionPerformance } from '../lib/collaborations/execution-performance.ts'
import { brand, creator, executionFixture, now, reviewUnit, step, submitUnit, url } from './fixtures/execution.mjs'

const run = (context, action, operationId = 'fixture-retry', revision = context.record.workflow.revision) => applyExecution(context, action, { operationId, revision, now })

test('B11 F01–10 and F59–61 authorize the exact B10 handoff and resolve quantities once', () => {
  const source = executionFixture()
  assert.equal(projectExecution({ ...source, actor: { ...brand, id: 'UrbanLeaf Studio' } }, now), null)
  assert.equal(projectExecution({ ...source, actor: { ...creator, id: 'foreign-creator' } }, now), null)
  assert.equal(run({ ...source, actor: brand }, { kind: 'start' }).reason, 'actor-denied')
  assert.equal(projectExecution({ ...source, record: source.pending }, now), null)
  assert.equal(projectExecution({ ...source, campaign: { ...source.campaign, budget: 91_823_678, deliverableRequirements: [] } }, now).progress.total, 5)
  const first = step(source, { kind: 'start' }, 'start')
  const again = run(first, { kind: 'start' }, 'start', source.record.workflow.revision)
  assert.equal(again.value.record, first.record)
  assert.equal(first.record.workflow.deliverables.length, 5)
  assert.equal(new Set(first.record.workflow.deliverables.map(row => row.id)).size, 5)
  assert.equal(first.record.workflow.deliverables[0].id, source.record.workflow.deliverables[0].id)
  assert.equal(resolveExecutionUnits(first.record, first.record.workflow.negotiation.agreement).length, 5)
  assert.equal(run(first, { kind: 'start' }, 'start-twice').ok, false)
  const persisted = { ...first.record, workflow: restoreWorkflow(JSON.parse(JSON.stringify(first.record.workflow)), first.record) }
  assert.deepEqual(projectExecution({ ...first, record: persisted, actor: brand }, now).units, projectExecution(first, now).units)
  const missing = { ...persisted, workflow: { ...persisted.workflow, deliverables: persisted.workflow.deliverables.slice(0, 4) } }
  assert.equal(projectExecution({ ...first, record: missing }, now), null)
  const index = indexExecution([first.campaign], [first.application], [first.record, { ...first.record, id: 'duplicate-application-link' }])
  assert.equal(executionContext(index, first.record.id, creator), null)
  const visible = JSON.stringify(projectExecution(first, now))
  assert.equal(visible.includes('10000000'), false)
  assert.equal(visible.includes('contactEmail'), false)
})

test('B11 F11–26, F50–51 and F54 use anchored review history, shared revision limits and safe references', () => {
  const source = step(executionFixture({ single: true, publication: true }), { kind: 'start' }, 'start')
  const unitId = source.record.workflow.deliverables[0].id
  const command = { kind: 'submit', unitId, reference: url('one'), description: 'First draft', format: 'reel' }
  assert.equal(run(source, { ...command, unitId: 'foreign' }).reason, 'deliverable-not-found')
  assert.equal(run({ ...source, actor: brand }, command).reason, 'actor-denied')
  assert.equal(run({ ...source, actor: brand }, { kind: 'review', unitId, submissionId: 'missing', decision: 'approved', feedback: '' }).reason, 'stale-submission')
  for (const value of ['http://example.com', 'data:image/png;base64,abc', 'https://example.com/a?token=secret', 'https://user:secret@example.com/a', 'https://127.0.0.1/path', 'blob:https://example.com/id']) assert.equal(executionReference(value), null)
  const v1 = step(source, command, 'first-draft')
  const retry = run(v1, command, 'first-draft', source.record.workflow.revision)
  assert.equal(retry.value.record, v1.record)
  const review = { kind: 'review', unitId, submissionId: 'submission-first-draft', decision: 'changes-requested', feedback: 'Change the introduction' }
  assert.equal(run(v1, review).reason, 'actor-denied')
  const returned = step(v1, review, 'review-one', brand)
  assert.equal(revisionsFor(returned.record.workflow.deliverables, 2).remaining, 1)
  assert.equal(revisionsFor(returned.record.workflow.deliverables, undefined).remaining, null)
  assert.equal(run({ ...returned, actor: brand }, review, 'review-one').value.record, returned.record)
  assert.equal(run({ ...returned, actor: creator }, { kind: 'finish' }).reason, 'delivery-incomplete')
  const v2 = submitUnit(returned, 0, 2)
  const history = v2.record.workflow.deliverables[0].submissionHistory
  assert.equal(history.at(-1).previousSubmissionId, history[0].id)
  assert.equal(history[1].reviewedSubmissionId, history[0].id)
  assert.equal(history[1].reviewerId, brand.id)
  assert.equal(run({ ...v2, actor: brand }, { ...review, decision: 'approved' }).reason, 'stale-submission')
  assert.equal(run({ ...v2, actor: brand }, { ...review, decision: 'approved' }, 'stale', v1.record.workflow.revision).reason, 'stale-execution')
  const returnedAgain = reviewUnit(v2, 0, 'changes-requested', 'review-two')
  const v3 = submitUnit(returnedAgain, 0, 3)
  assert.equal(projectExecution(v3, now).revisions.remaining, 0)
  assert.equal(run({ ...v3, actor: brand }, { ...review, submissionId: 'submission-submit-0-3' }).reason, 'revision-unavailable')
  const approved = reviewUnit(v3, 0)
  assert.equal(projectExecution(approved, now).progress.published, 0)
  assert.equal(run({ ...approved, actor: creator }, { kind: 'finish' }).reason, 'delivery-incomplete')
  const published = step(approved, { kind: 'publication', unitId, submissionId: 'submission-submit-0-3', reference: url('published') }, 'published')
  const finished = step(published, { kind: 'finish' }, 'finished')
  assert.equal(finished.application.status, 'Completed')
  assert.equal(finished.record.workflow.lifecycle, 'completed')
  assert.equal(finished.record.paid, 0)
  assert.equal(run(finished, { kind: 'finish' }, 'finished').value.record, finished.record)
  assert.equal(run(finished, { kind: 'start' }).reason, 'terminal-execution')
})

test('B11 F27–40, F52–54 and F62 keep deadlines, delay ownership and completion separate', () => {
  assert.equal(deadlineStatus('2026-11-29', '2026-11-29T18:29:59Z', 'Asia/Kolkata').status, 'approaching')
  assert.equal(deadlineStatus('2026-11-29', '2026-11-29T18:30:00Z', 'Asia/Kolkata').status, 'overdue')
  assert.equal(deadlineStatus('2026-12-10T10:00:00Z', now, 'Asia/Kolkata').remaining, 0)
  assert.equal(deadlineStatus(undefined, now, 'Asia/Kolkata').lateness, null)
  let source = step(executionFixture(), { kind: 'start' }, 'start', creator, '2026-11-20T10:00:00Z')
  for (let i = 0; i < 4; i++) source = submitUnit(source, i, 1, '2026-11-28T10:00:00Z')
  for (let i = 0; i < 3; i++) source = reviewUnit(source, i)
  const view = projectExecution(source, now)
  assert.equal(view.progress.fulfillment, 60)
  assert.equal(view.progress.submission, 80)
  assert.equal(view.progress.approval, 60)
  assert.equal(view.units[3].next, 'review')
  assert.equal(view.units[3].deadline, 'unavailable')
  assert.equal(view.overdue, 1)
  assert.equal(view.reliability.onTime, 4)
  assert.equal(view.reliability.onTimeCompletion, 0)
  const baseline = source.record.workflow.deliverables[0]
  const sample = Array.from({ length: 10 }, (_, i) => ({ ...baseline, id: 'unit-' + i,
    submissionHistory: baseline.submissionHistory.map(event => event.source === 'creator-submission' && i > 7 ? { ...event, submittedAt: '2026-12-01T00:00:00Z' } : event) }))
  assert.equal(executionMeasures(sample, now, 'Asia/Kolkata').reliability.punctuality, 80)
  assert.equal(executionMeasures([], now, 'Asia/Kolkata').progress.fulfillment, null)
  assert.equal(executionMeasures([{ ...baseline, state: 'pending', dueDate: '2027-01-01', submissionHistory: [] }], now, 'Asia/Kolkata').reliability.due, 0)
  assert.equal(executionMeasures([{ ...baseline, state: 'cancelled', submissionHistory: [] }], now, 'Asia/Kolkata').rows[0].deadline, 'closed')
  assert.equal(executionMeasures([{ ...baseline, state: 'pending', submissionHistory: [] }], now, 'Asia/Kolkata').rows[0].pendingHours, null)
  assert.deepEqual(projectExecution({ ...source, record: { ...source.record, notes: 'Private diagnostic', paid: 99 } }, now), view)
  const activeCampaign = { ...source.campaign, status: 'Active' }
  const dashboard = { brandId: brand.id, asOfDate: '2026-12-10', campaigns: [activeCampaign], applications: [source.application], collaborations: [source.record] }
  assert.equal(projectBrandDashboard(dashboard).summary.awaitingContentReview.value, 1)
  assert.equal(projectBrandDashboard(dashboard).actions.some(action => action.destination === 'Content Approvals'), true)
  const history = indexDeliveries(ownedEvaluationRecords(dashboard), brand.id, '2026-12-10').get(creator.id)
  assert.equal(history.onTime, 0)
  assert.equal(history.submittedOnTime, 4)
  const campaignChange = { campaigns: [activeCampaign], campaignId: activeCampaign.id, requesterBrand: brand.id, nextStatus: 'Completed', today: '2026-12-10', now }
  assert.equal(transitionCampaign({ ...campaignChange, applications: [source.application] }).reason, 'dependencies-exist')
  assert.equal(transitionCampaign({ ...campaignChange, today: '2026-12-01', applications: [] }).reason, 'campaign-not-ended')
  assert.equal(transitionCampaign({ ...campaignChange, applications: [{ ...source.application, status: 'Completed' }] }).ok, true)
})

test('B11 F46–49 cost efficiency keeps compensation distinct and requires a positive denominator', () => {
  assert.deepEqual(grossViewEfficiency(2_000_000, 100_000), { perView: 0.2, perThousand: 200 })
  assert.deepEqual(grossViewEfficiency(2_000_000, 0), { perView: null, perThousand: null })
  assert.deepEqual(grossViewEfficiency(2_000_000, null), { perView: null, perThousand: null })
})

test('B11 F50–54 preserves B07 guards across two agreed collaborations and campaign retries', () => {
  const first = executionFixture({ id: 'first', campaignId: 'same-campaign', single: true })
  const second = executionFixture({ id: 'second', campaignId: 'same-campaign', single: true, participant: { ...creator, id: 'second-creator' } })
  let fulfilled = step(first, { kind: 'start' }, 'start')
  fulfilled = submitUnit(fulfilled, 0)
  fulfilled = reviewUnit(fulfilled, 0)
  fulfilled = step(fulfilled, { kind: 'finish' }, 'finish')
  const active = { ...first.campaign, status: 'Active' }
  const options = { campaigns: [active], campaignId: active.id, requesterBrand: brand.id, today: '2026-12-10', now }
  assert.equal(completeExecutionCampaign({ ...options, applications: [fulfilled.application, second.application] }, [fulfilled.record, second.record]).reason, 'agreed-work-incomplete')
  assert.equal(completeExecutionCampaign({ ...options, applications: [fulfilled.application], today: '2026-12-01' }, [fulfilled.record]).reason, 'campaign-not-ended')
  const completed = completeExecutionCampaign({ ...options, applications: [fulfilled.application] }, [fulfilled.record])
  assert.equal(completed.campaign.status, 'Completed')
  const retry = completeExecutionCampaign({ ...options, campaigns: completed.campaigns, applications: [fulfilled.application] }, [fulfilled.record])
  assert.equal(retry.changed, false)
  assert.equal(retry.campaign.revision, completed.campaign.revision)
})

test('B11 F41–49 and F55–59 qualify C15 evidence and revoke analytics independently of the agreement', () => {
  let source = step(executionFixture({ single: true, publication: true }), { kind: 'start' }, 'start', creator, '2026-11-20T09:00:00Z')
  source = submitUnit(source, 0, 1, '2026-11-25T09:00:00Z')
  source = reviewUnit(source, 0, 'approved', 'approved', '2026-11-26T09:00:00Z')
  const unit = source.record.workflow.deliverables[0]
  const liveRef = url('controlled-publication')
  source = step(source, { kind: 'publication', unitId: unit.id, submissionId: 'submission-submit-0-1', reference: liveRef },
    'publish-reference', creator, '2026-11-27T09:00:00Z')
  const context = { ...source, actor: brand }
  const account = 'controlled-b11-provider-account', mediaId = 'controlled-media', provider = 'controlled-provider'
  const identity = { version: 'cr05-content-v1', account, provenance: 'measured', mediaId }
  const metadata = { ...identity, scope: 'metadata', publishedAt: '2026-11-27T09:00:00Z', collectedAt: '2026-12-09T00:00:00Z',
    format: 'reel', productType: 'REELS', title: 'Controlled Reel', caption: null, durationSeconds: null, durationSource: null, permalink: null, category: null, tags: [] }
  const observation = { ...identity, scope: 'observation', observation: 'interval', collectedAt: '2026-12-09T00:00:00Z', intervalStart: '2026-11-27', intervalEnd: '2026-12-09',
    ageHours: null, paidScope: 'organic', provider, apiVersion: '1', units: { watchTime: null, skipRate: null }, metrics: { views: 100000, reach: 2000, totalInteractions: 100 } }
  const association = { ownerId: creator.id, accountId: account, collaborationId: source.record.id, deliverableId: unit.id, studioContentId: 'resolved-content-id', providerMediaId: mediaId, verification: 'verified-provider-receipt' }
  const input = {
    publication: { published: true, publishedSnapshot: { ownerId: creator.id, revision: 7 }, disclosure: { ownerId: creator.id, selectedSections: ['analytics'], selectedMetrics: ['views', 'reach', 'interactions'] } },
    grant: { ownerId: creator.id, brandId: brand.id, collaborationId: source.record.id, accountId: account, publicationRevision: 7,
      metrics: ['views', 'reach', 'interactions'], expiresAt: '2026-12-14T00:00:00Z' },
    request: { ownerId: creator.id, accountId: account, selectedMediaIds: [mediaId], windowStart: '2026-11-27', windowEnd: '2026-12-09', paidScope: 'organic', provider, apiVersion: '1',
      associations: [association, association], receipts: [{ ...association, provider, confirmed: true, provenance: 'verified-provider', publicReference: liveRef }],
      profile: { version: 'cr05-content-v1', account, provenance: 'measured', label: 'Controlled adapter fixture', zone: 'UTC', componentSemantics: 'partial',
        metadata: [metadata], observations: [observation, observation, { ...observation, intervalStart: '2026-11-28', metrics: { views: 999999 } },
          { ...observation, observation: 'lifetime', intervalStart: null, intervalEnd: null, metrics: { views: 400000 } }] } },
  }
  const result = projectExecutionPerformance(context, now, input)
  assert.equal(result.grossViews, 100000)
  assert.equal(result.eligibleMedia, 1)
  assert.equal(result.weightedEngagement, 5)
  assert.deepEqual(result.efficiency, { perView: 0.2, perThousand: 200 })
  const inaccessible = { ...input, publication: { ...input.publication, disclosure: { ...input.publication.disclosure, selectedMetrics: ['views'] } } }
  const hiddenChange = { ...inaccessible, request: { ...input.request, profile: { ...input.request.profile, observations: [{ ...observation, metrics: { views: 100000, totalInteractions: 99999 } }] } } }
  assert.deepEqual(projectExecutionPerformance(context, now, inaccessible), projectExecutionPerformance(context, now, hiddenChange))
  const missingReach = { ...input, request: hiddenChange.request }
  assert.equal(projectExecutionPerformance(context, now, missingReach).weightedEngagement, null)
  const revoked = { ...input, publication: { ...input.publication, published: false } }
  const after = projectExecution(context, now, revoked)
  assert.equal(after.performance, null)
  assert.equal(after.progress.fulfillment, 100)
  assert.equal(after.units[0].current.version, 1)
  assert.equal(projectExecutionPerformance(context, '2026-12-14T00:00:00Z', input), null)
  const invalidReceipt = { ...input, request: { ...input.request, receipts: [{ ...input.request.receipts[0], publicReference: url('another-post') }] } }
  assert.equal(projectExecutionPerformance(context, now, invalidReceipt).grossViews, null)
})
