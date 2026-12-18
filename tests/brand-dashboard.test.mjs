import assert from 'node:assert/strict'
import test from 'node:test'
import { projectBrandDashboard } from '../lib/brand-dashboard.ts'
import { creators, initialApplications, initialCampaigns } from '../lib/ccb-data.ts'
import { initialProfessionalState } from '../lib/professional-data.ts'
import { emptyWorkflow } from '../lib/collaborations/workflow.ts'

const today = '2026-12-09'
const day = offset => new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10)
const camp = (id, status = 'Active', deadline = day(5), brand = 'Brand A') => ({
  id, brand, title: `Campaign ${id}`, category: 'Finance', city: 'Hyderabad', budget: 10_000, creators: 3,
  status, deadline, description: 'Controlled test campaign',
})
const app = (id, campaignId, status, creatorId = `creator-${id}`, brand = 'Brand A', at = `${today}T09:00:00Z`) => ({
  id, campaignId, campaign: `Untrusted duplicate title ${campaignId}`, brand, creatorId, creator: `Creator ${creatorId}`, rate: 5000, status,
  stageHistory: [],
})
function deliverable(id, state, dueDate) {
  return { id, collaborationId: 'deal-app-1', type: 'reel', title: `Deliverable ${id}`, description: 'PRIVATE DELIVERABLE DESCRIPTION', requirements: '',
    dueDate, plannedIntervals: [], mandatory: true, dependencies: [], requiresApproval: true, requiresPublication: false,
    state, submissionHistory: [], }
}
function collaboration(application, { lifecycle = 'in-progress', scopeConfirmed = true, deliverables = [], history = [], id = `deal-${application.id}` } = {}) {
  const workflow = emptyWorkflow({ ownerCreatorId: application.creatorId, sourceKind: 'internal', brandId: application.brand,
    opportunityId: application.campaignId, provenance: 'accepted-application', at: `${today}T09:00:00Z` })
  workflow.lifecycle = lifecycle
  workflow.scopeConfirmed = scopeConfirmed
  workflow.deliverables = deliverables.map(item => ({ ...item, collaborationId: id }))
  workflow.history = history
  return { id, applicationId: application.id, campaignId: application.campaignId, title: 'PRIVATE COLLABORATION TITLE',
    brand: application.brand, contact: 'PRIVATE CONTACT', contactEmail: 'private@example.test', category: 'Finance', deliverables: 'private text',
    format: 'Reel', source: 'CCB India', status: 'In production', proposed: 1000, negotiated: 1000, agreed: 1000, paid: 0, expenses: 0,
    hours: 4, paymentTerms: 'PRIVATE', startDate: today, endDate: day(30), draftDue: '', publishDue: '', reportingDue: '', usageRights: 'PRIVATE',
    exclusivity: 'PRIVATE', revisionLimit: 2, notes: 'PRIVATE COLLABORATION NOTE', creatorReported: false, workflow }
}
const project = (value = {}) => projectBrandDashboard({ brandId: 'Brand A', asOfDate: today, savedCreatorIds: [], knownCreatorIds: [], ...value })
const value = (dashboard, key) => dashboard.summary[key].value

test('A01 deduplicates canonical entities and excludes foreign, orphaned, conflicting and incompatible records', () => {
  const c1 = camp('c1', 'Open', day(5)), c2 = camp('c2', 'Completed', day(-4)), draft = camp('draft', 'Draft', day(2))
  const duplicateReview = app('a-review', 'c1', 'Under review', 'creator-shared')
  const conflictingSameCreator = app('a-review-copy', 'c1', 'Accepted', 'creator-shared')
  const applications = [
    duplicateReview, { ...duplicateReview }, conflictingSameCreator,
    app('a-shortlisted', 'c1', 'Shortlisted', 'creator-shortlisted'),
    app('a-accepted', 'c1', 'Accepted', 'creator-accepted'),
    app('a-invited', 'c1', 'Invited', 'creator-invited'),
    app('a-rejected', 'c2', 'Rejected', 'creator-rejected'),
    app('a-completed', 'c2', 'Completed', 'creator-completed'),
    app('a-draft', 'draft', 'Under review', 'creator-draft'),
    app('a-foreign-campaign', 'foreign', 'Accepted', 'creator-foreign'),
    app('a-foreign-brand', 'c1', 'Accepted', 'creator-other', 'Brand B'),
    { ...app('a-invalid-status', 'c1', 'Accepted'), status: 'invented' },
  ]
  const dashboard = project({ campaigns: [c1, { ...c1 }, c2, draft, camp('foreign', 'Active', day(2), 'Brand B')], applications })
  assert.equal(value(dashboard, 'activeCampaigns'), 1)
  assert.equal(value(dashboard, 'receivedApplications'), 4)
  assert.equal(value(dashboard, 'shortlistedCreators'), 1)
  assert.equal(value(dashboard, 'applicationsAwaitingDecision'), 1)
  assert.equal(value(dashboard, 'acceptedApplications'), 1)
  assert.equal(value(dashboard, 'rejectedApplications'), 1)
  assert.equal(value(dashboard, 'ongoingCollaborations'), 0) // acceptance alone creates an unconfirmed C13 workflow
  assert.deepEqual(dashboard.campaigns.map(item => item.id), ['c1', 'draft', 'c2'])
  assert.equal(dashboard.campaigns.find(item => item.id === 'c1').creatorCount, 2)
})

test('A01 counts an exact duplicate once and rejects ambiguous campaign or application IDs', () => {
  const base = camp('same', 'Active', day(6))
  const appRow = app('application', 'same', 'Under review')
  const dashboard = project({ campaigns: [base, { ...base }, camp('same', 'Completed', day(6))], applications: [appRow, { ...appRow }] })
  assert.equal(dashboard.campaigns.length, 0)
  assert.equal(value(dashboard, 'activeCampaigns'), 0)
  assert.equal(value(dashboard, 'receivedApplications'), 0)
})

test('A01 unions the Brand-owned saved list with shortlisted applications without counting unknown IDs', () => {
  const campaign = camp('c1')
  const dashboard = project({ campaigns: [campaign], applications: [app('a1', 'c1', 'Shortlisted', 'creator-a')],
    savedCreatorIds: ['creator-a', 'creator-b', 'creator-b', 'creator-foreign'], knownCreatorIds: ['creator-a', 'creator-b'] })
  assert.equal(value(dashboard, 'shortlistedCreators'), 2)
  assert.equal(dashboard.sources.shortlists, 'available')
  const unavailable = project({ campaigns: [campaign], applications: [app('a1', 'c1', 'Shortlisted', 'creator-a')], knownCreatorIds: undefined })
  assert.equal(value(unavailable, 'shortlistedCreators'), null)
  assert.equal(unavailable.sources.shortlists, 'unavailable')
})

test('A01 counts an accepted application as ongoing only after the linked C13 workflow is confirmed', () => {
  const campaign = camp('c1')
  const application = app('a1', 'c1', 'Accepted')
  const unconfirmed = collaboration(application, { lifecycle: 'awaiting-agreement', scopeConfirmed: false })
  assert.equal(value(project({ campaigns: [campaign], applications: [application], collaborations: [unconfirmed] }), 'ongoingCollaborations'), 0)
  const confirmed = collaboration(application, { lifecycle: 'confirmed', scopeConfirmed: true })
  assert.equal(value(project({ campaigns: [campaign], applications: [application], collaborations: [confirmed] }), 'ongoingCollaborations'), 1)
})

test('B01 consumer integration projects existing FinEdge and UrbanLeaf records without synthetic activity', () => {
  const build = brandId => projectBrandDashboard({ brandId, asOfDate: today, campaigns: initialCampaigns, applications: initialApplications,
    collaborations: initialProfessionalState.deals, savedCreatorIds: brandId === 'FinEdge India' ? ['creator-2', 'creator-6'] : [],
    knownCreatorIds: creators.map(item => item.id) })
  const finEdge = build('FinEdge India')
  assert.deepEqual(Object.fromEntries(Object.entries(finEdge.summary).map(([key, item]) => [key, item.value])), {
    activeCampaigns: 2, draftCampaigns: 0, publishedOpportunities: 2, plannedDeliverables: null,
    shortlistedCreators: 2, receivedApplications: 3, applicationsAwaitingDecision: 2,
    acceptedApplications: 1, rejectedApplications: 0, ongoingCollaborations: 0, awaitingContentReview: 0,
    upcomingDeadlines: 2, overdueCommitments: 0,
  })
  const urbanLeaf = build('UrbanLeaf Studio')
  assert.equal(value(urbanLeaf, 'activeCampaigns'), 2)
  assert.equal(value(urbanLeaf, 'shortlistedCreators'), 1)
  assert.equal(value(urbanLeaf, 'receivedApplications'), 1)
  assert.equal(value(urbanLeaf, 'ongoingCollaborations'), 0)
  assert.equal(finEdge.activity.length + urbanLeaf.activity.length, 0)
  assert.equal(finEdge.campaigns.length, 3)
  assert.ok(!JSON.stringify(finEdge).includes('PRIVATE'))
})

test('A02 classifies only eligible date-only campaign deadlines and C13 obligations', () => {
  const appRow = app('app-1', 'later-campaign', 'In progress')
  const linked = collaboration(appRow, { deliverables: [
    deliverable('late', 'pending', day(-1)), deliverable('today', 'in-progress', today),
    deliverable('near', 'changes-requested', day(3)), deliverable('later', 'pending', day(14)),
    deliverable('submitted-late', 'submitted', day(-4)), deliverable('approved-late', 'approved', day(-4)),
    deliverable('cancelled-late', 'cancelled', day(-4)),
  ] })
  const doneApp = app('app-done', 'complete-campaign', 'Completed', 'creator-done')
  const completed = collaboration(doneApp, { lifecycle: 'completed', deliverables: [deliverable('done-late', 'pending', day(-10))] })
  const dashboard = project({
    campaigns: [camp('late-campaign', 'Active', day(-1)), camp('today-campaign', 'Open', today), camp('soon-campaign', 'Active', day(4)),
      camp('later-campaign', 'Active', day(14)), camp('complete-campaign', 'Completed', day(-5)), camp('draft-campaign', 'Draft', day(-5))],
    applications: [appRow, doneApp], collaborations: [linked, completed],
  })
  assert.equal(value(dashboard, 'upcomingDeadlines'), 4) // +4/+14 campaigns and +3/+14 scoped deliverables
  assert.equal(value(dashboard, 'overdueCommitments'), 2) // one active campaign and one outstanding deliverable
  assert.deepEqual(dashboard.actions.filter(item => item.urgency === 'overdue').map(item => item.title), [
    'Creator deliverable is overdue', 'Campaign deadline passed',
  ])
  assert.ok(!dashboard.actions.some(item => item.sourceId.includes('submitted-late') || item.sourceId.includes('approved-late') || item.sourceId.includes('cancelled-late') || item.sourceId.includes('done-late')))
  assert.ok(dashboard.actions.some(item => item.urgency === 'due-today' && item.detail === 'Campaign today-campaign'))
  assert.ok(dashboard.actions.some(item => item.urgency === 'due-today' && item.detail.endsWith('Deliverable today')))
})

test('A02 distinguishes a missing source from an available source containing zero records', () => {
  const empty = project({ campaigns: [], applications: [], collaborations: [] })
  const missing = project({ campaigns: undefined, applications: [], collaborations: [] })
  assert.deepEqual(empty.sources, { campaigns: 'available', applications: 'available', collaborations: 'available', shortlists: 'available', activity: 'available' })
  assert.equal(value(empty, 'activeCampaigns'), 0)
  assert.equal(value(empty, 'receivedApplications'), 0)
  assert.equal(value(empty, 'upcomingDeadlines'), 0)
  assert.equal(missing.sources.campaigns, 'unavailable')
  assert.equal(value(missing, 'activeCampaigns'), null)
  assert.equal(missing.summary.activeCampaigns.availability, 'unavailable')
  assert.equal(value(missing, 'receivedApplications'), null)
})

test('A03 orders attention deterministically by urgency, deadline, type and stable identity', () => {
  const firstApp = app('review-z', 'c-near', 'Under review', 'creator-z')
  const secondApp = app('review-a', 'c-near', 'Shortlisted', 'creator-a')
  const workApp = app('work', 'c-near', 'In progress', 'creator-work')
  const linked = collaboration(workApp, { deliverables: [deliverable('zeta', 'pending', day(-1)), deliverable('alpha', 'pending', day(-1))] })
  const campaigns = [camp('c-overdue', 'Active', day(-1)), camp('c-today', 'Open', today), camp('c-near', 'Active', day(2))]
  const apps = [firstApp, secondApp, workApp]
  const normal = project({ campaigns, applications: apps, collaborations: [linked] }).actions
  const reversed = project({ campaigns: [...campaigns].reverse(), applications: [...apps].reverse(), collaborations: [linked] }).actions
  assert.deepEqual(reversed, normal)
  assert.deepEqual(normal.map(item => item.urgency), ['overdue', 'overdue', 'overdue', 'due-today', 'approaching', 'review', 'review'])
  assert.deepEqual(normal.slice(0, 2).map(item => item.id), ['deliverable:deal-work:alpha', 'deliverable:deal-work:zeta'])
  assert.ok(normal.find(item => item.sourceId === 'review-a').destination === 'Applications')
  assert.ok(normal.every(item => ['Campaigns', 'Applications', 'Collaborations'].includes(item.destination)))
})

test('A03 does not turn malformed deadlines or incomplete delivery evidence into an alert', () => {
  const malformed = camp('malformed', 'Active', '2026-02-30')
  const noDate = camp('no-date', 'Active', 'not-a-date')
  const noScopeApp = app('no-scope', 'malformed', 'In progress')
  const noScope = collaboration(noScopeApp, { scopeConfirmed: false, deliverables: [deliverable('unscope', 'pending', day(-10))] })
  const dashboard = project({ campaigns: [malformed, noDate], applications: [noScopeApp], collaborations: [noScope] })
  assert.equal(value(dashboard, 'overdueCommitments'), 0)
  assert.equal(dashboard.campaigns.find(item => item.id === 'malformed').deadline, null)
  assert.equal(dashboard.actions.length, 0)
})

test('A04 combines timestamped events, deduplicates equivalent app/C13 activity and ignores record modification dates', () => {
  const appRow = { ...app('app-1', 'campaign-1', 'Approved'), stageHistory: [
    { status: 'Submitted', at: '2026-12-07T09:00:00Z', note: 'PRIVATE APP NOTE' },
    { status: 'Submitted', at: '2026-12-07T09:00:00+00:00', note: 'different imported duplicate note' },
    { status: 'Approved', at: '2026-12-08T10:00:00Z', note: 'PRIVATE APPROVAL NOTE' },
    { status: 'Completed', at: 'invalid-time', note: 'not an event' },
  ] }
  const linked = collaboration(appRow, { history: [
    { id: 'event-submit', operationId: 'op-submit', action: 'deliverable-submitted', at: '2026-12-07T09:00:00Z', note: 'PRIVATE WORKFLOW NOTE', actor: { role: 'creator', id: appRow.creatorId } },
    { id: 'event-review', operationId: 'op-review', action: 'brand-review-recorded', at: '2026-12-08T10:00:00Z', note: 'PRIVATE REVIEW NOTE', actor: { role: 'brand', id: 'Brand A' } },
    { id: 'event-scope', operationId: 'op-scope', action: 'collaboration-transition', at: '2026-12-08T11:00:00Z', actor: { role: 'brand', id: 'Brand A' } },
    { id: 'event-bad', operationId: 'op-bad', action: 'deliverable-added', at: 'no timestamp', actor: { role: 'creator', id: appRow.creatorId } },
  ] })
  linked.updatedAt = '2026-12-09T12:00:00Z'
  const dashboard = project({ campaigns: [camp('campaign-1')], applications: [appRow], collaborations: [linked] })
  assert.equal(dashboard.activity.length, 3)
  assert.deepEqual(dashboard.activity.map(item => item.title), [
    'Collaboration status updated', 'Submission approved', 'Creator submission received',
  ])
  assert.deepEqual(dashboard.activity.map(item => item.at), [
    '2026-12-08T11:00:00.000Z', '2026-12-08T10:00:00.000Z', '2026-12-07T09:00:00.000Z',
  ])
  assert.ok(!JSON.stringify(dashboard).includes('PRIVATE'))
  assert.ok(!dashboard.activity.some(item => item.at === linked.updatedAt))
})

test('A04 supplies no invented history for current states that have no event timestamp', () => {
  const dashboard = project({ campaigns: [camp('c1')], applications: [app('a1', 'c1', 'Under review')], collaborations: [] })
  assert.deepEqual(dashboard.activity, [])
  assert.equal(dashboard.sources.activity, 'available')
})

test('A05 requires validated Brand, campaign, application, creator and C13 ownership links', () => {
  const campaign = camp('c1')
  const application = app('a1', 'c1', 'In progress', 'creator-1')
  const valid = collaboration(application, { deliverables: [deliverable('valid', 'pending', day(-1))] })
  const wrongBrand = collaboration(application, { id: 'wrong-brand' }); wrongBrand.brand = 'Brand B'; wrongBrand.workflow.brandId = 'Brand B'
  const wrongCampaign = collaboration(application, { id: 'wrong-campaign' }); wrongCampaign.campaignId = 'another-campaign'
  const wrongCreator = collaboration(application, { id: 'wrong-creator' }); wrongCreator.workflow.ownerCreatorId = 'creator-other'
  const duplicateLink = collaboration(application, { id: 'duplicate-link' })
  const dashboard = project({ campaigns: [campaign], applications: [application], collaborations: [valid, wrongBrand, wrongCampaign, wrongCreator, duplicateLink] })
  assert.equal(value(dashboard, 'overdueCommitments'), 0) // ambiguous app-to-collaboration links fail closed
  assert.equal(dashboard.campaigns[0].deliveryProgress, null)
  assert.equal(dashboard.summary.ongoingCollaborations.value, 1) // application lifecycle remains authoritative
})

test('A05 exposes only the owner-authorized dashboard projection, not private collaboration fields', () => {
  const application = app('a1', 'c1', 'In progress', 'creator-1')
  const linked = collaboration(application, { deliverables: [deliverable('d1', 'approved', day(1))] })
  const dashboard = project({ campaigns: [camp('c1')], applications: [application], collaborations: [linked] })
  const serialized = JSON.stringify(dashboard)
  for (const privateValue of ['PRIVATE COLLABORATION', 'private@example.test', 'paymentTerms', 'usageRights', 'PRIVATE DELIVERABLE DESCRIPTION']) assert.ok(!serialized.includes(privateValue))
  assert.equal(dashboard.campaigns[0].deliveryProgress.completed, 1)
  assert.equal(dashboard.campaigns[0].deliveryProgress.total, 1)
  assert.deepEqual(dashboard.actions.map(item => item.destination), ['Campaigns'])
})

test('A05 returns a compact all-zero empty Brand dashboard without creating activity or records', () => {
  const dashboard = project({ campaigns: [], applications: [], collaborations: [] })
  assert.equal(dashboard.campaigns.length, 0)
  assert.equal(dashboard.actions.length, 0)
  assert.equal(dashboard.activity.length, 0)
  assert.deepEqual(Object.values(dashboard.summary).map(item => item.value), Array(13).fill(0))
})

test('A05 rejects an invalid as-of date instead of manufacturing deadline classifications', () => {
  assert.throws(() => projectBrandDashboard({ brandId: 'Brand A', asOfDate: '2026-02-30', campaigns: [], applications: [], collaborations: [] }), /valid local as-of date/)
})

