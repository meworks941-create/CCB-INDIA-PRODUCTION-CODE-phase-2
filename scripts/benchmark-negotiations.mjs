import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { createCampaignInvitation, campaignCommitmentAssessment, emptyNegotiation, indexCampaignApplications, indexCampaignRecords, normalizeOfferTerms, submitOffer, acceptCurrentOffer, summarizeNegotiations } from '../lib/collaborations/negotiation.ts'
import { detectSchedulingConflicts } from '../lib/collaborations/scheduling.ts'
import { emptyWorkflow } from '../lib/collaborations/workflow.ts'
import { initialCampaigns } from '../lib/ccb-data.ts'

const now = '2026-12-10T09:00:00.000Z'
const expiresAt = '2027-01-10T09:00:00.000Z'
const brand = 'FinEdge India'
const sourceCampaign = initialCampaigns.find((row) => row.brand === brand && row.status === 'Open')
if (!sourceCampaign) throw new Error('An open campaign is required for the benchmark fixture.')
const campaign = {
  ...sourceCampaign,
  id: 'benchmark-b10-campaign',
  title: 'B10 benchmark campaign',
  totalBudget: { currency: 'INR', minorUnits: 1_000_000_000_000_000 },
  maximumPerCreator: { currency: 'INR', minorUnits: 5_000_000 },
  perDeliverableRate: { currency: 'INR', minorUnits: 2_000_000 },
  creators: 10_001,
  status: 'Open',
  revision: 1,
  requirementsRevision: 1,
  startDate: '2026-12-10',
  endDate: '2027-02-01',
  timezone: 'Asia/Kolkata',
  deadline: '2027-02-01',
  deliverableRequirements: [
    { id: 'reels', format: 'reel', quantityPerCreator: 2, dueDate: '2027-01-20' },
    { id: 'stories', format: 'story', quantityPerCreator: 3, dueDate: '2027-01-22' },
  ],
}
const brandActor = { role: 'brand', id: brand }
const creatorActor = { role: 'creator', id: 'benchmark-creator-0' }
const offerTerms = {
  currency: 'INR', pricingBasis: 'itemized',
  deliverables: [
    { format: 'reel', quantity: 2, dueDate: '2027-01-20', requirements: 'Two clear educational Reels', requiresApproval: true, requiresPublication: false },
    { format: 'story', quantity: 3, dueDate: '2027-01-22', requirements: 'Three supporting Stories', requiresApproval: true, requiresPublication: false },
  ],
  itemizedPrices: [
    { format: 'reel', quantity: 2, unitAmount: { currency: 'INR', minorUnits: 1_250_000 } },
    { format: 'story', quantity: 3, unitAmount: { currency: 'INR', minorUnits: 200_000 } },
  ],
  timezone: 'Asia/Kolkata', revisionAllowance: 2, contentInstructions: 'Use the approved educational brief.', expiresAt,
}
const operationTerms = { ...offerTerms, deliverables: offerTerms.deliverables.map((item) => ({ ...item })), itemizedPrices: offerTerms.itemizedPrices.map((item) => ({ ...item, unitAmount: { ...item.unitAmount } })) }

function makeApplication(index, status = 'Accepted') {
  return { id: `b10-app-${index}`, campaignId: campaign.id, campaign: campaign.title, brand, creatorId: `benchmark-creator-${index}`, creator: `Benchmark creator ${index}`, rate: 0, status, stageHistory: [] }
}

function makeRecord(application, index) {
  const workflow = emptyWorkflow({ ownerCreatorId: application.creatorId, sourceKind: 'internal', brandId: brand, opportunityId: campaign.id, provenance: 'accepted-application', at: now })
  return {
    id: `b10-deal-${index}`, applicationId: application.id, campaignId: campaign.id, title: campaign.title, brand, contact: '', contactEmail: '', category: campaign.category,
    deliverables: '', format: 'Reel + Story', source: 'CCB India', status: 'Negotiating', proposed: 0, negotiated: 0, agreed: 0, paid: 0, expenses: 0, hours: 0,
    paymentTerms: 'To be agreed', startDate: '', endDate: '', draftDue: '', publishDue: '', reportingDue: '', usageRights: '', exclusivity: '', revisionLimit: 1, notes: '', creatorReported: false,
    workflow: { ...workflow, negotiation: emptyNegotiation(`b10-negotiation-${index}`) },
  }
}

const application0 = makeApplication(0)
const initialRecord = makeRecord(application0, 0)
const firstOffer = submitOffer({ record: initialRecord, application: application0, campaign, actor: brandActor, expectedRevision: 0, operationId: 'benchmark-propose', offerId: 'benchmark-offer-1', terms: offerTerms, now })
if (!firstOffer.ok) throw new Error('Could not prepare offer fixture: ' + firstOffer.reason)
const creatorAccepted = acceptCurrentOffer({ record: firstOffer.value, application: application0, campaign, records: [firstOffer.value], actor: creatorActor, expectedRevision: 1, operationId: 'benchmark-creator-accept', now, creatorAvailabilityConfirmed: true, creatorRequirementsConfirmed: false })
if (!creatorAccepted.ok) throw new Error('Could not prepare acceptance fixture: ' + creatorAccepted.reason)
const agreed = acceptCurrentOffer({ record: creatorAccepted.value, application: application0, campaign, records: [creatorAccepted.value], actor: brandActor, expectedRevision: 2, operationId: 'benchmark-brand-accept', now, creatorAvailabilityConfirmed: false, creatorRequirementsConfirmed: false })
if (!agreed.ok) throw new Error('Could not prepare agreement fixture: ' + agreed.reason)

const interval = (index) => ({ id: `commit-${index}`, collaborationId: `collaboration-${index}`, ownerCreatorId: `benchmark-creator-${index}`, startAt: '2027-01-02T10:00:00.000Z', endAt: '2027-01-02T11:00:00.000Z', certainty: 'confirmed', state: 'scheduled' })
const output = { generatedAt: new Date().toISOString(), runtime: process.version, platform: `${process.platform}-${process.arch}`, operations: [] }

function statistics(samples) {
  const sorted = [...samples].sort((a, b) => a - b)
  return { medianMs: Number(sorted[Math.floor((sorted.length - 1) * 0.5)].toFixed(4)), p95Ms: Number(sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(4)) }
}

function measure(size, name, operation, repetitions) {
  for (let index = 0; index < Math.min(10, repetitions); index++) operation(index)
  const samples = []
  for (let index = 0; index < repetitions; index++) {
    const started = performance.now()
    operation(index + 100)
    samples.push(performance.now() - started)
  }
  output.operations.push({ records: size, operation: name, warmRepetitions: repetitions, ...statistics(samples) })
}

for (const size of [100, 1_000, 10_000]) {
  const preparationStarted = performance.now()
  const applications = Array.from({ length: size }, (_, index) => makeApplication(index))
  const records = applications.map((application, index) => {
    const record = makeRecord(application, index)
    const workflow = structuredClone(agreed.value.workflow)
    const agreement = workflow.negotiation.agreement
    const negotiationId = `b10-negotiation-${index}`
    const offerId = `b10-offer-${index}`
    workflow.ownerCreatorId = application.creatorId
    workflow.negotiation.id = negotiationId
    for (const offer of workflow.negotiation.offers) { offer.id = offerId; offer.negotiationId = negotiationId }
    for (const acceptance of workflow.negotiation.acceptances) {
      acceptance.offerId = offerId
      if (acceptance.actor.role === 'creator') acceptance.actor.id = application.creatorId
      acceptance.id = `acceptance:${offerId}:${acceptance.actor.role}:${encodeURIComponent(acceptance.actor.id)}`
    }
    agreement.id = `agreement-${index}`
    agreement.negotiationId = negotiationId
    agreement.collaborationId = record.id
    agreement.offerId = offerId
    agreement.applicationId = application.id
    agreement.creatorId = application.creatorId
    workflow.deliverables = workflow.deliverables.map((item) => ({ ...item, id: item.id.replace('deal-app-b10', record.id), collaborationId: record.id }))
    return { ...record, workflow }
  })
  const applicationsById = new Map(applications.map((application) => [application.id, application]))
  const recordsByApplication = new Map(records.map((record) => [record.applicationId, record]))
  const applicationIndex = indexCampaignApplications(applications)
  const recordsByCampaign = indexCampaignRecords(records)
  const aggregate = summarizeNegotiations({ role: 'brand', accountId: brand, applications, campaigns: [campaign], records, now })
  assert.equal(aggregate.relationshipCount, size)
  assert.equal(aggregate.confirmedCollaborations, size)
  assert.deepEqual(aggregate.committedByCurrency, [{ currency: 'INR', minorUnits: size * 3_100_000 }])
  const headroom = campaignCommitmentAssessment({ campaign, terms: agreed.value.workflow.negotiation.agreement.terms, records, recordsByCampaign, currentApplicationId: applications.at(-1).id })
  assert.equal(headroom.committedMinorUnits, (size - 1) * 3_100_000)
  assert.equal(headroom.replacingMinorUnits, 3_100_000)
  const commitments = applications.map((_, index) => interval(index))
  const preparationMs = Number((performance.now() - preparationStarted).toFixed(3))
  const repetitions = size === 100 ? 60 : size === 1_000 ? 35 : 20
  const lastApplication = applications.at(-1)
  const lastRecord = records.at(-1)
  const firstOfferRecord = submitOffer({ record: makeRecord(application0, 0), application: application0, campaign, actor: brandActor, expectedRevision: 0, operationId: `benchmark-current-${size}`, offerId: `benchmark-current-offer-${size}`, terms: operationTerms, now }).value
  const creatorActorForSize = { role: 'creator', id: application0.creatorId }

  measure(size, 'indexed application lookup', (index) => applicationsById.get(`b10-app-${index % size}`), repetitions)
  measure(size, 'indexed canonical negotiation lookup', (index) => recordsByApplication.get(`b10-app-${index % size}`), repetitions)
  measure(size, 'current offer resolution', (index) => records[index % size].workflow.negotiation.offers.at(-1), repetitions)
  measure(size, 'invitation lookup and validation', (index) => createCampaignInvitation({ brandId: brand, campaign, creator: { id: `new-creator-${index}`, name: `New creator ${index}` }, applications, applicationIndex, now, expiresAt, discoverable: true }), repetitions)
  measure(size, 'offer normalization and exact monetary total', () => normalizeOfferTerms(operationTerms), repetitions)
  measure(size, 'counteroffer creation', (index) => submitOffer({ record: firstOfferRecord, application: application0, campaign, actor: creatorActorForSize, expectedRevision: 1, operationId: `benchmark-counter-${size}-${index}`, offerId: `benchmark-counter-offer-${size}-${index}`, terms: operationTerms, now }), repetitions)
  measure(size, 'acceptance validation', (index) => acceptCurrentOffer({ record: firstOfferRecord, application: application0, campaign, records: [firstOfferRecord], actor: creatorActorForSize, expectedRevision: 1, operationId: `benchmark-accept-${size}-${index}`, now, creatorAvailabilityConfirmed: true, creatorRequirementsConfirmed: false }), repetitions)
  measure(size, 'capacity conflict assessment', () => detectSchedulingConflicts({ commitments, proposedCommitment: { ...interval(size + 1), ownerCreatorId: 'benchmark-proposed-creator', id: 'proposed-interval' } }), repetitions)
  measure(size, 'budget commitment aggregation', () => campaignCommitmentAssessment({ campaign, terms: agreed.value.workflow.negotiation.agreement.terms, records, recordsByCampaign, currentApplicationId: lastApplication.id }), repetitions)
  measure(size, 'agreement confirmation', (index) => acceptCurrentOffer({ record: creatorAccepted.value, application: application0, campaign, records, recordsByCampaign, actor: brandActor, expectedRevision: 2, operationId: `benchmark-final-${size}-${index}`, now, creatorAvailabilityConfirmed: false, creatorRequirementsConfirmed: false }), repetitions)
  measure(size, 'owner-scoped summary construction', () => summarizeNegotiations({ role: 'brand', accountId: brand, applications, campaigns: [campaign], records, now }), repetitions)
  output.operations.push({ records: size, operation: 'dataset preparation, indexes and preflight checks', preparationMs, warmRepetitions: 1 })
}

const jsonPath = join(process.cwd(), 'docs', 'ccb-engineering', 'B10-invitations-negotiations-agreements', 'verification', 'benchmark.json')
const markdownPath = join(dirname(jsonPath), 'BENCHMARKS.md')
await mkdir(dirname(jsonPath), { recursive: true })
await writeFile(jsonPath, JSON.stringify(output, null, 2) + '\n')
const lines = [
  '# B10 measured performance',
  '',
  `Measured ${output.generatedAt} on ${output.runtime} (${output.platform}). Preparation is reported separately from warm operations. Each operation includes 10 warm-up calls and 20–60 timed repetitions; values are medians and nearest-rank p95 in milliseconds.`,
  '',
  '| Relevant records | Operation | Preparation ms | Warm repetitions | Median ms | p95 ms |',
  '| ---: | --- | ---: | ---: | ---: | ---: |',
]
for (const row of output.operations) lines.push(`| ${row.records} | ${row.operation} | ${row.preparationMs ?? '—'} | ${row.warmRepetitions} | ${row.medianMs ?? '—'} | ${row.p95Ms ?? '—'} |`)
lines.push('', 'The fixture contains canonical C13 records with confirmed-demo agreements built from the exact INR 31,000 offer. These local measurements characterize single-process demo operations only; they do not establish database, multi-tenant, network or production concurrency guarantees.', '')
await writeFile(markdownPath, lines.join('\n'))
console.log(`B10 benchmark complete: ${output.operations.length} measurements; ${jsonPath}`)
