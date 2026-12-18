import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { applyExecution, executionCompletion, resolveExecutionAgreement, resolveExecutionUnits, revisionsFor } from '../lib/collaborations/execution.ts'
import { deadlineStatus, executionContext, executionMeasures, indexExecution, projectExecution } from '../lib/collaborations/execution-view.ts'
import { projectExecutionPerformance } from '../lib/collaborations/execution-performance.ts'
import { brand, creator, executionFixture, now, reviewUnit, step, submitUnit, url } from '../tests/fixtures/execution.mjs'

const result = { at: new Date().toISOString(), node: process.version, platform: process.platform + '-' + process.arch, workloads: [] }
const reps = 15
function measure(label, run) {
  for (let i = 0; i < 5; i++) run()
  const times = Array.from({ length: reps }, () => {
    const start = performance.now()
    run()
    return performance.now() - start
  }).sort((a, b) => a - b)
  return { label, repetitions: reps, medianMs: +times[Math.floor(reps / 2)].toFixed(4), p95Ms: +times[Math.ceil(reps * .95) - 1].toFixed(4) }
}

let publication = step(executionFixture({ single: true, publication: true, id: 'bench-analytics' }), { kind: 'start' }, 'start', creator, '2026-11-20T09:00:00Z')
publication = submitUnit(publication, 0, 1, '2026-11-25T09:00:00Z')
publication = reviewUnit(publication, 0, 'approved', 'review', '2026-11-26T09:00:00Z')
const unit = publication.record.workflow.deliverables[0]
const liveRef = url('performance-fixture')
publication = step(publication, { kind: 'publication', unitId: unit.id, submissionId: 'submission-submit-0-1', reference: liveRef }, 'publication', creator, '2026-11-27T09:00:00Z')
const account = 'benchmark-account', mediaId = 'benchmark-media', provider = 'Benchmark provider'
const identity = { version: 'cr05-content-v1', account, provenance: 'measured', mediaId }
const observation = { ...identity, scope: 'observation', observation: 'lifetime',
  intervalStart: null, intervalEnd: null, ageHours: null, paidScope: 'organic', provider, apiVersion: '1',
  units: { watchTime: null, skipRate: null }, metrics: { views: 100000 } }
const association = { ownerId: creator.id, accountId: account, collaborationId: publication.record.id, deliverableId: unit.id, studioContentId: 'bench-content', providerMediaId: mediaId, verification: 'verified-provider-receipt' }
const evidence = {
  publication: { published: true, publishedSnapshot: { ownerId: creator.id, revision: 1 }, disclosure: { ownerId: creator.id, selectedSections: ['analytics'], selectedMetrics: ['views'] } },
  grant: { ownerId: creator.id, brandId: brand.id, collaborationId: publication.record.id, accountId: account, publicationRevision: 1, metrics: ['views'], expiresAt: '2026-12-14T00:00:00Z' },
  request: { ownerId: creator.id, accountId: account, selectedMediaIds: [mediaId], windowStart: '2026-11-27', windowEnd: '2026-12-09',
    paidScope: 'organic', basis: 'lifetime', provider, apiVersion: '1', associations: [association],
    receipts: [{ ...association, provider, confirmed: true, provenance: 'verified-provider', publicReference: liveRef }] },
}
const confirmedUnit = reviewUnit(submitUnit(step(executionFixture({ single: true, id: 'bench-fulfilled' }), { kind: 'start' }, 'start'), 0), 0).record.workflow.deliverables[0]

for (const size of [100, 1000, 10000]) {
  const buildStart = performance.now()
  const pool = Array.from({ length: size / 25 }, (_, index) =>
    step(executionFixture({ id: `b11-bench-${size}-${index}`, single: true, quantity: 25 }), { kind: 'start' }, 'start'))
  const units = pool.flatMap(row => row.record.workflow.deliverables)
  const apps = pool.map(row => row.application), records = pool.map(row => row.record), campaigns = pool.map(row => row.campaign)
  const index = indexExecution(campaigns, apps, records)
  const contexts = records.map(row => executionContext(index, row.id, brand))
  const pending = pool[0]
  const submitted = submitUnit(pending, 0)
  const ready = records.map(record => record.workflow.deliverables.map(assignment => ({
    ...assignment, state: confirmedUnit.state,
    submissionHistory: confirmedUnit.submissionHistory.map(event => ({ ...event, url: url(encodeURIComponent(assignment.id)) })),
  })))
  const base = { ...evidence, request: { ...evidence.request,
    profile: { ...identity, label: 'Benchmark fixture', zone: 'UTC', componentSemantics: 'partial',
      metadata: [{ ...identity, scope: 'metadata', publishedAt: '2026-11-27T09:00:00Z', collectedAt: '2026-12-09T00:00:00Z',
        format: 'reel', productType: 'REELS', title: 'Benchmark Reel', caption: null, durationSeconds: null, durationSource: null, permalink: null, category: null, tags: [] }],
      observations: Array.from({ length: size - 1 }, (_, i) => ({ ...observation, collectedAt: new Date(Date.parse('2026-12-09T00:00:00Z') - i * 30_000).toISOString() })) } } }
  const revoked = { ...base, publication: { ...base.publication, published: false } }
  const preparationMs = +(performance.now() - buildStart).toFixed(3)
  assert.equal(units.length, size)
  assert.equal(new Set(units.map(row => row.id)).size, size)
  assert.equal(contexts.reduce((total, context) => total + projectExecution(context, now).progress.total, 0), size)
  const performanceContext = { ...publication, actor: brand }
  assert.equal(projectExecutionPerformance(performanceContext, now, base).grossViews, 100000)
  assert.equal(projectExecutionPerformance(performanceContext, now, revoked), null)
  assert.ok(ready.every(executionCompletion))
  const conditions = role => ({ revision: role.record.workflow.revision, operationId: 'bench', now })
  const times = [
    measure('Cold identity indexes on prepared source rows', () => indexExecution(campaigns, apps, records)),
    measure('Warm indexed context lookup', () => executionContext(index, records.at(-1).id, brand)),
    measure('Agreement and deliverable resolution across the pool', () => contexts.forEach(context => resolveExecutionUnits(context.record, resolveExecutionAgreement(context)))),
    measure('Execution projection across the pool', () => contexts.forEach(context => projectExecution(context, now))),
    measure('Submission mutation in a 25-unit collaboration', () => applyExecution(pending, { kind: 'submit', unitId: units[0].id, reference: url('benchmark-submit'), description: 'Controlled caption', format: 'reel' }, conditions(pending))),
    measure('Review mutation in a 25-unit collaboration', () => applyExecution({ ...submitted, actor: brand }, { kind: 'review', unitId: units[0].id, submissionId: 'submission-submit-0-1', decision: 'approved', feedback: '' }, conditions(submitted))),
    measure('Revision validation across the pool', () => records.forEach(row => revisionsFor(row.workflow.deliverables, 2))),
    measure('Deadline classification across the pool', () => units.forEach(row => deadlineStatus(row.dueDate, now, 'Asia/Kolkata'))),
    measure('Progress and bottlenecks across the pool', () => records.forEach(row => executionMeasures(row.workflow.deliverables, now, 'Asia/Kolkata'))),
    measure('Completion validation across fulfilled assignments', () => ready.forEach(executionCompletion)),
    measure('Scoped performance qualification and cumulative snapshot selection', () => projectExecutionPerformance(performanceContext, now, base)),
    measure('Permission revocation refresh with unavailable analytics', () => projectExecution({ ...performanceContext }, now, revoked)),
  ]
  result.workloads.push({ relevantDeliverables: size, analyticsRows: size, preparationMs, times })
}
const directory = 'docs/ccb-engineering/B11-campaign-execution/verification'
await mkdir(directory, { recursive: true })
await writeFile(directory + '/benchmark.json', JSON.stringify(result, null, 2) + '\n')
const lines = ['# B11 measured performance', '', `Node ${result.node}, ${result.platform}. Recorded ${result.at} (UTC). Each warm measurement uses five warmups and ${reps} repetitions with nearest-rank p95.`,
  '', 'The operational pool uses 25 assignments per agreement. The analytical pool uses one published association, one metadata row and consecutive cumulative snapshots. The revocation case rejects analytics before observation processing. Preparation includes fixture creation and indexing.', '',
  '| Relevant rows | Operation | Preparation ms | Median ms | p95 ms |', '| ---: | --- | ---: | ---: | ---: |']
for (const workload of result.workloads) {
  lines.push(`| ${workload.relevantDeliverables} | Data and index preparation | ${workload.preparationMs} | — | — |`)
  for (const row of workload.times) lines.push(`| ${workload.relevantDeliverables} | ${row.label} | — | ${row.medianMs} | ${row.p95Ms} |`)
}
await writeFile(directory + '/BENCHMARKS.md', lines.join('\n') + '\n')
console.log('B11 benchmark complete: ' + result.workloads.reduce((sum, row) => sum + row.times.length, 0) + ' warmed measurements plus three preparations.')
