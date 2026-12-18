import assert from 'node:assert/strict'
import test from 'node:test'
import { demoBrandId } from '../lib/campaigns/identity.ts'
import { saveCampaignDraft, transitionCampaign, campaignIsEditable } from '../lib/campaigns/lifecycle.ts'
import { formatCampaignMoney, sumMoneyByCurrency } from '../lib/campaigns/money.ts'
import { projectCreatorOpportunity } from '../lib/campaigns/projections.ts'
import { summarizeCampaigns } from '../lib/campaigns/summary.ts'
import { validateCampaign } from '../lib/campaigns/validation.ts'
import { isCampaignDateOnly, localCampaignDate } from '../lib/campaigns/time.ts'
import { restoreCampaignRecords } from '../lib/opportunity-persistence.ts'

const today = '2026-12-09'
const addDays = (days) => new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const campaign = (patch = {}) => ({
  id: 'campaign:b07-fixture', title: 'December creator brief', brand: 'FinEdge India', ownerBrandId: demoBrandId('FinEdge India'),
  category: 'Finance', city: 'Hyderabad', budget: 20_000, totalBudget: { currency: 'INR', minorUnits: 2_000_000 },
  creators: 2, status: 'Draft', deadline: addDays(7), startDate: addDays(8), endDate: addDays(30), timezone: 'Asia/Kolkata',
  description: 'Create a practical financial literacy post.', objective: 'Awareness', targetCountry: 'India',
  requiredFormats: ['Reel'], deliverableCount: 2,
  deliverableRequirements: [{ id: 'deliverable:reel', format: 'reel', quantityPerCreator: 2, dueDate: addDays(20) }],
  opportunityCriteria: { categories: { required: ['Finance'] }, performance: { followers: { minimum: 5_000, maximum: 50_000, mode: 'preferred' } } },
  ...patch,
})
const saveNew = (row = campaign()) => saveCampaignDraft({ campaigns: [], campaign: row, requesterBrand: 'FinEdge India', today, now: `${today}T10:00:00Z` })

test('B07 creation persists one stable owner-bound draft with revisions and timestamps', () => {
  const result = saveNew()
  assert.equal(result.ok, true)
  assert.equal(result.campaign.status, 'Draft')
  assert.equal(result.campaign.ownerBrandId, demoBrandId('FinEdge India'))
  assert.equal(result.campaign.id, 'campaign:b07-fixture')
  assert.equal(result.campaign.revision, 1)
  assert.equal(result.campaign.requirementsRevision, 1)
  assert.equal(result.campaign.createdAt, `${today}T10:00:00Z`)
  assert.equal(result.campaign.updatedAt, result.campaign.createdAt)
  assert.equal(result.campaigns.length, 1)
})

test('B07 owner authorization rejects another Brand and ambiguous duplicate campaign IDs', () => {
  const row = campaign()
  assert.equal(saveCampaignDraft({ campaigns: [], campaign: row, requesterBrand: 'UrbanLeaf Studio', today, now: `${today}T10:00:00Z` }).reason, 'invalid-owner')
  assert.equal(saveCampaignDraft({ campaigns: [row, { ...row, title: 'conflicting row' }], campaign: row, requesterBrand: row.brand, today, now: `${today}T10:00:00Z` }).reason, 'duplicate-id')
  assert.equal(campaignIsEditable(row, 'UrbanLeaf Studio', []), false)
})

test('B07 draft editing keeps campaign identity, increments revision and tracks requirement changes separately', () => {
  const original = saveNew().campaign
  const titleOnly = saveCampaignDraft({ campaigns: [original], campaign: { ...original, title: 'Revised title' }, requesterBrand: original.brand, today, now: `${today}T11:00:00Z` })
  assert.equal(titleOnly.ok, true)
  assert.equal(titleOnly.campaign.id, original.id)
  assert.equal(titleOnly.campaign.revision, 2)
  assert.equal(titleOnly.campaign.requirementsRevision, 1)
  const requirements = saveCampaignDraft({ campaigns: titleOnly.campaigns, campaign: { ...titleOnly.campaign,
    opportunityCriteria: { ...titleOnly.campaign.opportunityCriteria, categories: { required: ['Education'] } } }, requesterBrand: original.brand, today, now: `${today}T12:00:00Z` })
  assert.equal(requirements.ok, true)
  assert.equal(requirements.campaign.revision, 3)
  assert.equal(requirements.campaign.requirementsRevision, 2)
})

test('B07 publication is gated by readiness and is represented by one open canonical record', () => {
  const draft = saveNew().campaign
  const published = transitionCampaign({ campaigns: [draft], campaignId: draft.id, requesterBrand: draft.brand, nextStatus: 'Open', today, now: `${today}T11:00:00Z` })
  assert.equal(published.ok, true)
  assert.equal(published.campaign.status, 'Open')
  assert.equal(published.transition.from, 'Draft')
  assert.equal(published.transition.to, 'Open')
  assert.equal(published.campaigns.filter((row) => row.id === draft.id && row.status === 'Open').length, 1)
  const invalid = transitionCampaign({ campaigns: [campaign({ title: '', creators: 0 })], campaignId: 'campaign:b07-fixture', requesterBrand: 'FinEdge India', nextStatus: 'Open', today, now: `${today}T11:00:00Z` })
  assert.equal(invalid.ok, false)
  assert.equal(invalid.reason, 'not-ready')
  assert.ok(invalid.issues.length > 0)
})

test('B07 transitions are constrained and retain dependent application history', () => {
  const published = { ...campaign(), status: 'Open', revision: 1, requirementsRevision: 1 }
  const application = { id: 'application:1', campaignId: published.id, campaign: published.title, brand: published.brand,
    creatorId: 'creator:1', creator: 'Creator One', rate: 5_000, status: 'Under review', stageHistory: [] }
  assert.equal(campaignIsEditable(published, published.brand, [application]), true)
  const presentationEdit = saveCampaignDraft({ campaigns: [published], campaign: { ...published, title: 'Edited after applying' }, requesterBrand: published.brand,
    today, now: `${today}T12:00:00Z`, applications: [application] })
  assert.equal(presentationEdit.ok, true)
  assert.equal(presentationEdit.campaign.id, application.campaignId)
  assert.equal(presentationEdit.campaign.requirementsRevision, published.requirementsRevision)
  assert.equal(application.campaign, published.title)
  assert.equal(saveCampaignDraft({ campaigns: presentationEdit.campaigns, campaign: { ...presentationEdit.campaign, budget: 21_000,
    totalBudget: { currency: 'INR', minorUnits: 2_100_000 } }, requesterBrand: published.brand,
    today, now: `${today}T12:00:00Z`, applications: [application] }).reason, 'dependencies-exist')
  assert.equal(saveCampaignDraft({ campaigns: presentationEdit.campaigns, campaign: { ...presentationEdit.campaign,
    opportunityCriteria: { ...presentationEdit.campaign.opportunityCriteria, categories: { required: ['Education'] } } }, requesterBrand: published.brand,
    today, now: `${today}T12:00:00Z`, applications: [application] }).reason, 'dependencies-exist')
  const cancelled = transitionCampaign({ campaigns: [published], campaignId: published.id, requesterBrand: published.brand, nextStatus: 'Cancelled',
    today, now: `${today}T12:00:00Z`, applications: [application] })
  assert.equal(cancelled.ok, false)
  assert.equal(cancelled.reason, 'dependencies-exist')
  assert.equal(transitionCampaign({ campaigns: [published], campaignId: published.id, requesterBrand: published.brand, nextStatus: 'Draft', today, now: `${today}T12:00:00Z` }).reason, 'invalid-transition')
})

test('B07 matching normalization deduplicates equivalent values and keeps mandatory and preferred terms distinct', async () => {
  const { normalizeCampaignCriteria, campaignRequirementFingerprint } = await import('../lib/campaigns/requirements.ts')
  const { campaignStartingBrief, normalizeBrief } = await import('../lib/brand-matching/brief.ts')
  const first = campaign({ opportunityCriteria: { categories: { required: ['Finance', ' finance '], preferred: ['Lifestyle', 'lifestyle'] },
    skills: { required: ['Storytelling', 'storytelling'], preferred: ['Editing'] } } })
  const equivalent = campaign({ opportunityCriteria: { categories: { preferred: ['lifestyle'], required: ['finance'] }, skills: { preferred: ['editing'], required: ['storytelling'] } } })
  assert.equal(campaignRequirementFingerprint(first), campaignRequirementFingerprint(equivalent))
  const brief = normalizeBrief(campaignStartingBrief(first))
  assert.deepEqual(brief, normalizeBrief(campaignStartingBrief(equivalent)))
  const category = brief.find((row) => row.key === 'category')
  assert.deepEqual(category.requiredTerms, ['finance'])
  assert.deepEqual(category.preferredTerms, ['lifestyle'])
  const skills = brief.find((row) => row.key === 'skill')
  assert.deepEqual(skills.requiredTerms, ['editing', 'storytelling'].filter((item) => item === 'storytelling'))
  assert.deepEqual(skills.preferredTerms, ['editing'])
})

test('B07 currency math stays exact and does not total unlike currencies', () => {
  const totals = sumMoneyByCurrency([{ currency: 'INR', minorUnits: 12_345 }, { currency: 'INR', minorUnits: 55 }, { currency: 'USD', minorUnits: 900 }])
  assert.deepEqual(totals, [{ currency: 'INR', minorUnits: 12_400 }, { currency: 'USD', minorUnits: 900 }])
  assert.match(formatCampaignMoney(totals[0]), /124\.00/)
  assert.deepEqual(validateCampaign(campaign({ totalBudget: { currency: 'USD', minorUnits: 2_000_000 } }), { mode: 'publish', today }).map((item) => item.code), ['currency-not-supported'])
})

test('B07 validates constraints and keeps total, per-creator and per-deliverable budget limits separate', () => {
  const commercial = campaign({ budget: 100_000, totalBudget: { currency: 'INR', minorUnits: 10_000_000 },
    maximumPerCreator: { currency: 'INR', minorUnits: 1_000_000 }, perDeliverableRate: { currency: 'INR', minorUnits: 200_000 } })
  assert.deepEqual(validateCampaign(commercial, { mode: 'publish', today }), [])
  assert.equal(commercial.totalBudget.minorUnits, 10_000_000)
  assert.equal(commercial.maximumPerCreator.minorUnits, 1_000_000)
  assert.equal(commercial.perDeliverableRate.minorUnits, 200_000)
  const invalid = validateCampaign(campaign({ totalBudget: { currency: 'INR', minorUnits: -1 },
    opportunityCriteria: { categories: { required: ['Finance'], preferred: ['finance'] },
      performance: { followers: { minimum: 50_000, maximum: 5_000, mode: 'required' } },
      audience: { country: { mode: 'required', targets: ['India'], minimumShare: 1.2 } } },
    deliverableRequirements: [{ id: 'bad', format: 'unknown', quantityPerCreator: 1.5 }] }), { mode: 'publish', today })
  for (const code of ['invalid-total-budget', 'contradictory-priority', 'reversed-follower-range', 'invalid-audience-share', 'invalid-deliverables']) {
    assert.ok(invalid.some((item) => item.code === code), `expected ${code}`)
  }
})

test('B07 incomplete drafts can be saved but cannot be published', () => {
  const incomplete = campaign({ title: 'Unfinished', category: '', city: '', budget: 0,
    totalBudget: { currency: 'INR', minorUnits: 0 }, creators: 0, deadline: '', startDate: '', endDate: '',
    description: '', requiredFormats: [], deliverableRequirements: [] })
  const saved = saveNew(incomplete)
  assert.equal(saved.ok, true)
  const published = transitionCampaign({ campaigns: saved.campaigns, campaignId: saved.campaign.id,
    requesterBrand: saved.campaign.brand, nextStatus: 'Open', today, now: `${today}T11:00:00Z` })
  assert.equal(published.ok, false)
  assert.equal(published.reason, 'not-ready')
  assert.deepEqual(published.campaigns, saved.campaigns)
})

test('B07 Creator listing is an allowlisted projection and excludes private budget fields', () => {
  const open = { ...campaign(), status: 'Open' }
  const listing = projectCreatorOpportunity(open, today)
  assert.ok(listing)
  for (const privateField of ['ownerBrandId', 'totalBudget', 'maximumPerCreator', 'perDeliverableRate', 'budget']) assert.equal(Object.hasOwn(listing, privateField), false)
  assert.equal(projectCreatorOpportunity({ ...open, status: 'Draft' }, today), null)
  assert.equal(projectCreatorOpportunity(open, addDays(8)), null)
  assert.equal(projectCreatorOpportunity({ ...open, deadline: '2026-12-01' }, today), null)
})

test('B07 Brand summary scopes campaigns and groups budget ceilings by currency', () => {
  const owned = campaign()
  const foreign = campaign({ id: 'campaign:foreign', brand: 'UrbanLeaf Studio', ownerBrandId: demoBrandId('UrbanLeaf Studio'), totalBudget: { currency: 'USD', minorUnits: 1000 } })
  const summary = summarizeCampaigns({ brand: owned.brand, campaigns: [owned, foreign], applications: [] })
  assert.equal(summary.campaignCount, 1)
  assert.equal(summary.statusCounts.Draft, 1)
  assert.equal(summary.plannedDeliverables.value, 4)
  assert.deepEqual(summary.specifiedBudgets.totals, [{ currency: 'INR', minorUnits: 2_000_000 }])
  assert.equal(summarizeCampaigns({ brand: owned.brand, campaigns: null, applications: null }).applicationCount.availability, 'unavailable')
})

test('B07 three planned creator slots with two Reels each produces six planned deliverables; shortlist memberships do not change the plan', () => {
  const planned = campaign({ creators: 3, deliverableRequirements: [{ id: 'deliverable:reel', format: 'reel', quantityPerCreator: 2 }] })
  const list = { id: 'shortlist:campaign', brandId: planned.brand, name: 'Interested creators', campaignId: planned.id,
    creatorIds: ['creator:1', 'creator:2', 'creator:3', 'creator:4'] }
  const summary = summarizeCampaigns({ brand: planned.brand, campaigns: [planned], applications: [], shortlists: [list] })
  assert.equal(summary.plannedDeliverables.value, 6)
  assert.equal(summary.campaignShortlistMemberships, 4)
  assert.equal(planned.creators, 3)
})

test('B07 validates real calendar dates and resolves current instants in the campaign timezone', () => {
  assert.equal(isCampaignDateOnly('2026-02-29'), false)
  assert.equal(isCampaignDateOnly('2026-12-09'), true)
  assert.equal(localCampaignDate('2026-12-09T18:30:00.000Z', 'Asia/Kolkata'), '2026-12-10')
  assert.equal(localCampaignDate('invalid', 'Asia/Kolkata'), null)
  assert.equal(localCampaignDate('2026-12-09T18:30:00.000Z', 'Not/A_Timezone'), null)
})

test('B07 failed cross-field draft mutation preserves the prior campaign collection', () => {
  const original = saveNew().campaign
  const before = structuredClone(original)
  const result = saveCampaignDraft({ campaigns: [original], campaign: { ...original,
    deadline: addDays(12), startDate: addDays(8), endDate: addDays(7) }, requesterBrand: original.brand,
    today, now: `${today}T12:00:00Z` })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'invalid-draft')
  assert.deepEqual(original, before)
  assert.deepEqual(result.campaigns, [before])
})

test('B07 persistence restores the typed owner, currencies, timezone, criteria and requirement revisions', () => {
  const source = saveNew().campaign
  const restored = restoreCampaignRecords([source, { ...source, id: 'campaign:foreign', brand: 'Unknown Brand', ownerBrandId: undefined }])
  assert.equal(restored.length, 1)
  assert.equal(restored[0].ownerBrandId, demoBrandId('FinEdge India'))
  assert.deepEqual(restored[0].totalBudget, source.totalBudget)
  assert.deepEqual(restored[0].deliverableRequirements, source.deliverableRequirements)
  assert.deepEqual(restored[0].opportunityCriteria, source.opportunityCriteria)
  assert.equal(restored[0].requirementsRevision, 1)
})

test('B07 lifecycle is idempotent, records terminal transitions and waits for campaign end', () => {
  const published = { ...saveNew().campaign, status: 'Open' }
  const same = transitionCampaign({ campaigns: [published], campaignId: published.id, requesterBrand: published.brand,
    nextStatus: 'Open', today, now: `${today}T11:00:00Z` })
  assert.equal(same.ok, true)
  assert.equal(same.changed, false)
  const active = transitionCampaign({ campaigns: [published], campaignId: published.id, requesterBrand: published.brand,
    nextStatus: 'Active', today, now: `${today}T11:00:00Z` })
  assert.equal(active.ok, true)
  assert.equal(active.transition.from, 'Open')
  assert.equal(active.transition.to, 'Active')
  assert.equal(transitionCampaign({ campaigns: [active.campaign], campaignId: active.campaign.id, requesterBrand: published.brand,
    nextStatus: 'Completed', today, now: `${today}T12:00:00Z` }).reason, 'campaign-not-ended')
  const ended = { ...active.campaign, endDate: today }
  const completed = transitionCampaign({ campaigns: [ended], campaignId: ended.id, requesterBrand: ended.brand,
    nextStatus: 'Completed', today, now: `${today}T12:00:00Z` })
  assert.equal(completed.ok, true)
  const archived = transitionCampaign({ campaigns: [completed.campaign], campaignId: ended.id, requesterBrand: ended.brand,
    nextStatus: 'Archived', today, now: `${today}T13:00:00Z` })
  assert.equal(archived.campaign.status, 'Archived')
})
