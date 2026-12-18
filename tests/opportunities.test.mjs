import test from 'node:test'
import assert from 'node:assert/strict'
import { initialApplications, initialCampaigns, verifiedCreatorProfile } from '../lib/ccb-data.ts'
import {
  evaluateOpportunity,
  filterOpportunityMatches,
  isOpportunityOpenForApplications,
  isValidDateOnly,
  rankOpenOpportunities,
  scoreOpportunityFactors,
} from '../lib/opportunity-intelligence.ts'
import {
  addCreatorApplication,
  canAccountChangeApplication,
  canAccountChangeApplicationRate,
  isApplicationTransitionAllowed,
} from '../lib/opportunity-applications.ts'
import {
  restoreApplicationRecords,
  restoreCampaignRecords,
  restoreSavedOpportunityIds,
} from '../lib/opportunity-persistence.ts'
import { normalizeOpportunityCriteria } from '../lib/opportunity-contracts.ts'
import { audienceEvidenceFromAnalysis, followerEvidenceFromGrowth, performanceEvidenceFromEngagement } from '../lib/opportunity-adapters.ts'
import { analyzeAudience } from '../lib/audience/engine.ts'
import { audienceDemoAsOf, makeAudienceScenario } from '../lib/audience/scenarios.ts'
import { analyzeGrowth } from '../lib/growth/engine.ts'
import { demoEnd, makeScenario } from '../lib/growth/scenarios.ts'
import { analyzeEngagement } from '../lib/engagement/engine.ts'
import { engagementDemoAsOf, makeEngagementScenario } from '../lib/engagement/scenarios.ts'

const today = '2026-12-09'
const makeCampaign = (overrides = {}) => ({
  id: 'campaign-test',
  title: 'Money habits that stick',
  brand: 'FinEdge India',
  category: 'Finance',
  city: 'Hyderabad',
  budget: 85_000,
  creators: 3,
  status: 'Open',
  deadline: '2026-12-20',
  description: 'A creator-led finance opportunity.',
  ...overrides,
})

const syntheticAccount = verifiedCreatorProfile.id
const syntheticEvidence = (overrides = {}) => ({
  accountId: syntheticAccount,
  categories: ['Finance'],
  skills: ['Storytelling', 'Finance education'],
  supportedFormats: ['Reel', 'Carousel'],
  languages: ['English', 'Telugu'],
  location: { city: 'Hyderabad', state: 'Telangana', country: 'India', remoteAvailable: true, onSiteAvailable: true },
  audience: {
    accountId: syntheticAccount,
    provenance: 'simulated',
    population: 'followers',
    dimensions: {
      country: { state: 'available', observedOn: today, complete: true, shares: { 'country:in': 0.6, 'country:us': 0.4 } },
      city: { state: 'available', observedOn: today, complete: true, shares: { 'city:hyderabad': 0.6, 'city:mumbai': 0.4 } },
      age: { state: 'available', observedOn: today, complete: true, shares: { 'age:25-34': 0.4, 'age:35-44': 0.6 } },
    },
  },
  performance: [
    { metric: 'followers', accountId: syntheticAccount, provenance: 'simulated', value: 1_500, observedOn: today },
    { metric: 'reach', accountId: syntheticAccount, provenance: 'simulated', value: 1_500, windowStart: '2026-12-02', windowEndExclusive: today, windowDays: 7, observedOn: '2026-12-08', scope: 'organic' },
    { metric: 'engagementPerReach', accountId: syntheticAccount, provenance: 'simulated', value: 5, windowStart: '2026-12-02', windowEndExclusive: today, windowDays: 7, observedOn: '2026-12-08', scope: 'organic' },
  ],
  compensationPreference: { currency: 'INR', basis: 'per-creator', minimum: 20_000, maximum: 40_000 },
  ...overrides,
})

const allFactorCampaign = () => makeCampaign({ opportunityCriteria: {
  categories: { required: ['Finance'] },
  skills: { required: ['Storytelling'], preferred: ['Finance education'] },
  formats: { required: ['Reel'], preferred: ['Carousel'] },
  audience: {
    country: { mode: 'required', targets: ['India'], minimumShare: 0.5 },
    age: { mode: 'preferred', targets: ['25-34'] },
  },
  performance: {
    followers: { minimum: 1_000, mode: 'required' },
    reach: { minimum: 1_200, mode: 'required', windowDays: 7, scope: 'organic' },
    engagementPerReach: { minimum: 4, mode: 'preferred', windowDays: 7, scope: 'organic' },
  },
  location: { required: { cities: ['Hyderabad', 'Secunderabad'], workMode: 'remote-required' } },
  languages: { required: ['English', 'Telugu'], requiredMode: 'all' },
  compensation: { currency: 'INR', basis: 'per-creator', minimum: 25_000, maximum: 35_000, mode: 'required' },
} })

test('weighted score and evidence coverage match the independently calculated 89.5% example', () => {
  const result = scoreOpportunityFactors({
    category: 1,
    skillsAndFormat: 0.9,
    audience: 0.8,
    performance: 0.7,
    location: 1,
    language: 1,
    budget: 0.8,
  })
  assert.equal(result.score, 0.895)
  assert.equal(result.evidenceCoverage, 1)
  assert.equal(result.knownFactors, 7)
})

test('known mismatches count as zero, unknown evidence reduces coverage, and non-applicable evidence is excluded', () => {
  assert.deepEqual(scoreOpportunityFactors({ category: 0 }), { score: 0, evidenceCoverage: 1, knownFactors: 1 })
  const incomplete = scoreOpportunityFactors({ category: 1, skillsAndFormat: null, audience: null })
  assert.equal(incomplete.score, 1)
  assert.equal(incomplete.evidenceCoverage, 0.25 / 0.6)
  assert.equal(incomplete.knownFactors, 1)
  assert.deepEqual(scoreOpportunityFactors({}), { score: null, evidenceCoverage: null, knownFactors: 0 })
  assert.deepEqual(scoreOpportunityFactors({ category: Number.NaN, location: -0.1, language: 1.1 }), { score: null, evidenceCoverage: 0, knownFactors: 0 })
})

test('a controlled fixture earns a strong label only with multiple factors, coverage, and confirmed eligibility', () => {
  const match = evaluateOpportunity(makeCampaign(), verifiedCreatorProfile, { today, preferredFormats: ['Reel'] })
  assert.equal(match.score, 100)
  assert.equal(match.evidenceCoverage, 87.5)
  assert.equal(match.knownFactors, 2)
  assert.equal(match.eligibility, 'eligible')
  assert.equal(match.label, 'Strong match')
  assert.deepEqual(match.reasons, [
    'Matches your Finance creator category.',
    'Located in your selected city, Hyderabad.',
  ])
  const oneKnown = evaluateOpportunity(makeCampaign({ city: 'Bengaluru' }), verifiedCreatorProfile, { today })
  assert.equal(oneKnown.knownFactors, 1)
  assert.equal(oneKnown.label, 'Explore opportunity')
})

test('format preferences produce directional overlap while missing formats remain unconfirmed, not excluded', () => {
  const match = evaluateOpportunity(makeCampaign({ requiredFormats: ['Reel', 'Carousel'] }), verifiedCreatorProfile, {
    today,
    preferredFormats: ['Reel'],
  })
  assert.equal(match.factors.skillsAndFormat, 0.5)
  assert.equal(match.eligibility, 'unconfirmed')
  assert.ok(match.eligibilityReasons.some((reason) => reason.includes('formats are not fully confirmed')))
  assert.ok(match.reasons.some((reason) => reason.includes('preferred Reel')))

  const noPreference = evaluateOpportunity(makeCampaign({ requiredFormats: ['Reel'] }), verifiedCreatorProfile, { today })
  assert.equal(noPreference.factors.skillsAndFormat, null)
  assert.equal(noPreference.eligibility, 'unconfirmed')
})

test('required language uses exact declared language, treats alternatives as acceptable, and blocks confirmed mismatch', () => {
  const compatible = evaluateOpportunity(makeCampaign({ requiredLanguages: ['English', 'telugu'] }), verifiedCreatorProfile, { today })
  assert.equal(compatible.factors.language, 1)
  assert.equal(compatible.eligibility, 'eligible')
  const incompatible = evaluateOpportunity(makeCampaign({ requiredLanguages: ['Hindi'] }), verifiedCreatorProfile, { today })
  assert.equal(incompatible.factors.language, 0)
  assert.equal(incompatible.eligibility, 'ineligible')
  assert.equal(incompatible.label, 'Requirements not met')
  assert.equal(incompatible.applicationOpen, true)
  const any = evaluateOpportunity(makeCampaign({ requiredLanguages: ['Any language'] }), verifiedCreatorProfile, { today })
  assert.equal(Object.hasOwn(any.factors, 'language'), false)
})

test('city mismatch stays unknown when the campaign contract has no remote eligibility rule', () => {
  const match = evaluateOpportunity(makeCampaign({ city: 'Bengaluru' }), verifiedCreatorProfile, { today })
  assert.equal(match.factors.location, null)
  assert.equal(match.eligibility, 'eligible')
  assert.ok(!match.reasons.some((reason) => reason.includes('regional reach')))
})

test('audience, compensation, and performance signals are not fabricated from static snapshots or total budget', () => {
  const match = evaluateOpportunity(makeCampaign({ targetCountry: 'India' }), verifiedCreatorProfile, { today })
  assert.equal(match.factors.audience, null)
  assert.equal(match.factors.budget, null)
  assert.equal(Object.hasOwn(match.factors, 'performance'), false)
  assert.ok(match.reasons.some((reason) => reason.includes('fresh, permitted audience evidence')))
  assert.ok(!match.reasons.some((reason) => reason.includes('1,794') || reason.includes('1794')))
  assert.ok(!match.reasons.some((reason) => reason.includes('₹28,333') || reason.includes('28,333')))
})

test('dates are calendar-validated; deadline day is open, expired dates are closed, and missing dates are unconfirmed', () => {
  assert.equal(isValidDateOnly('2026-12-09'), true)
  assert.equal(isValidDateOnly('2026-02-29'), false)
  assert.equal(isValidDateOnly('2024-02-29'), true)
  assert.equal(isOpportunityOpenForApplications(makeCampaign({ deadline: today }), today), true)
  assert.equal(isOpportunityOpenForApplications(makeCampaign({ deadline: '2026-12-08' }), today), false)

  const invalidDeadline = makeCampaign({ deadline: 'not-a-date' })
  const match = evaluateOpportunity(invalidDeadline, verifiedCreatorProfile, { today })
  assert.equal(match.eligibility, 'unconfirmed')
  assert.equal(match.applicationOpen, false)
  assert.ok(rankOpenOpportunities([invalidDeadline], verifiedCreatorProfile, { today }).length === 1)
})

test('candidate retrieval suppresses duplicate, unpublished, closed, and expired listings and sorts deterministically', () => {
  const alpha = makeCampaign({ id: 'a', deadline: '2026-12-20' })
  const beta = makeCampaign({ id: 'b', category: 'Lifestyle', city: 'Bengaluru', deadline: '2026-12-15' })
  const invalidDeadline = makeCampaign({ id: 'c', deadline: '' })
  const ranked = rankOpenOpportunities([
    beta,
    alpha,
    { ...alpha, title: 'Duplicate record with same ID' },
    invalidDeadline,
    makeCampaign({ id: 'draft', status: 'Draft' }),
    makeCampaign({ id: 'active', status: 'Active' }),
    makeCampaign({ id: 'completed', status: 'Completed' }),
    makeCampaign({ id: 'expired', deadline: '2026-12-08' }),
  ], verifiedCreatorProfile, { today })
  assert.deepEqual(ranked.map((item) => item.campaign.id), ['a', 'b', 'c'])
  assert.equal(ranked[0].label, 'Strong match')
  assert.equal(ranked[1].eligibility, 'eligible')
  assert.equal(ranked[2].eligibility, 'unconfirmed')
  assert.deepEqual(rankOpenOpportunities([beta, alpha], verifiedCreatorProfile, { today }).map((item) => item.campaign.id), ['a', 'b'])
})

test('combined search, category, city, format and saved filters normalize text and ignore invalid selector values safely', () => {
  const candidates = rankOpenOpportunities([
    makeCampaign({ id: 'finance-hyd', requiredFormats: ['Reel'] }),
    makeCampaign({ id: 'finance-beng', city: 'Bengaluru', requiredFormats: ['Carousel'] }),
    makeCampaign({ id: 'lifestyle-mum', category: 'Lifestyle', city: 'Mumbai', brand: 'UrbanLeaf Studio' }),
  ], verifiedCreatorProfile, { today, preferredFormats: ['Reel'] })
  assert.deepEqual(filterOpportunityMatches(candidates, {
    query: '  FinEdge   INDIA ', category: 'finance', city: ' HYDERABAD ', format: 'reel',
  }).map((item) => item.campaign.id), ['finance-hyd'])
  // Invalid selectors are ignored and the documented eligibility-first candidate order remains stable.
  assert.deepEqual(filterOpportunityMatches(candidates, { category: 'not-a-category', city: '??' }).map((item) => item.campaign.id), ['lifestyle-mum', 'finance-hyd', 'finance-beng'])
  assert.deepEqual(filterOpportunityMatches(candidates, { savedOnly: true, savedIds: ['finance-beng'] }).map((item) => item.campaign.id), ['finance-beng'])
  assert.equal(filterOpportunityMatches(candidates, { query: '   ' }).length, 3)
})

test('application creation rechecks status and deadline, uses a stable logical ID, and rejects duplicates', () => {
  const campaign = makeCampaign()
  const input = {
    campaigns: [campaign],
    applications: [],
    campaignId: campaign.id,
    creator: verifiedCreatorProfile,
    proposedFee: 22_000,
    today,
    submittedAt: '2026-12-09T12:00:00.000Z',
  }
  const result = addCreatorApplication(input)
  assert.equal(result.status, 'added')
  assert.equal(result.application.rate, 22_000)
  assert.equal(result.application.id, 'application-creator-owner-campaign-test')
  assert.equal(result.application.status, 'Under review')
  assert.deepEqual(Object.keys(result.application).sort(), ['brand', 'campaign', 'campaignId', 'creator', 'creatorId', 'id', 'rate', 'stageHistory', 'status'])
  assert.ok(!JSON.stringify(result.application).includes('followers'))
  assert.ok(!JSON.stringify(result.application).includes('audience'))
  assert.equal(addCreatorApplication({ ...input, applications: result.applications }).status, 'duplicate')
  assert.equal(addCreatorApplication({ ...input, campaigns: [makeCampaign({ status: 'Active' })] }).status, 'unavailable')
  assert.equal(addCreatorApplication({ ...input, campaigns: [makeCampaign({ deadline: '2026-12-08' })] }).status, 'expired')
  assert.equal(addCreatorApplication({ ...input, campaigns: [makeCampaign({ deadline: 'bad-date' })] }).status, 'deadline-unverified')
  assert.equal(addCreatorApplication({ ...input, proposedFee: Number.POSITIVE_INFINITY }).status, 'invalid-rate')
  assert.equal(addCreatorApplication({ ...input, campaignId: 'missing' }).status, 'unknown-opportunity')
})

test('application lifecycle rejects creator-controlled brand decisions and preserves existing permitted actions', () => {
  assert.equal(isApplicationTransitionAllowed('creator', 'Under review', 'Shortlisted'), false)
  assert.equal(isApplicationTransitionAllowed('creator', 'Under review', 'Accepted'), false)
  assert.equal(isApplicationTransitionAllowed('creator', 'Shortlisted', 'Accepted'), false)
  assert.equal(isApplicationTransitionAllowed('brand', 'Under review', 'Shortlisted'), true)
  assert.equal(isApplicationTransitionAllowed('brand', 'Shortlisted', 'Accepted'), true)
  assert.equal(isApplicationTransitionAllowed('creator', 'Invited', 'Accepted'), true)
  assert.equal(isApplicationTransitionAllowed('creator', 'Accepted', 'Negotiating'), true)
  assert.equal(isApplicationTransitionAllowed('creator', 'In progress', 'Submitted'), true)
  assert.equal(isApplicationTransitionAllowed('brand', 'Submitted', 'Revision requested'), true)
  assert.equal(isApplicationTransitionAllowed('creator', 'Submitted', 'Approved'), false)
})

test('application ownership is checked alongside role transitions for both creator and brand accounts', () => {
  const application = initialApplications[0]
  assert.equal(canAccountChangeApplication('creator', 'creator-owner', application, 'Shortlisted'), false)
  assert.equal(canAccountChangeApplication('creator', 'creator-1', application, 'Accepted'), false)
  assert.equal(canAccountChangeApplication('brand', 'FinEdge India', application, 'Shortlisted'), true)
  assert.equal(canAccountChangeApplication('brand', 'UrbanLeaf Studio', application, 'Shortlisted'), false)
  assert.equal(canAccountChangeApplicationRate('brand', 'FinEdge India', { ...application, status: 'Negotiating' }), true)
  assert.equal(canAccountChangeApplicationRate('brand', 'UrbanLeaf Studio', { ...application, status: 'Negotiating' }), false)
  assert.equal(canAccountChangeApplicationRate('creator', 'creator-owner', { ...application, status: 'Negotiating' }), true)
  assert.equal(canAccountChangeApplicationRate('creator', 'creator-owner', application), false)
})

test('creator records remain isolated by creator ID for the same opportunity', () => {
  const campaign = makeCampaign()
  const otherCreator = { ...verifiedCreatorProfile, id: 'creator-another' }
  const first = addCreatorApplication({ campaigns: [campaign], applications: [], campaignId: campaign.id, creator: verifiedCreatorProfile, proposedFee: 22_000, today, submittedAt: '2026-12-09T12:00:00.000Z' })
  const second = addCreatorApplication({ campaigns: [campaign], applications: first.applications, campaignId: campaign.id, creator: otherCreator, proposedFee: 18_000, today, submittedAt: '2026-12-09T12:05:00.000Z' })
  assert.equal(first.status, 'added')
  assert.equal(second.status, 'added')
  assert.notEqual(first.application.id, second.application.id)
  assert.deepEqual(restoreApplicationRecords(second.applications).map((item) => item.creatorId).sort(), ['creator-another', 'creator-owner'])
})

test('storage recovery retains valid history while dropping malformed records and unknown saved IDs', () => {
  const validCampaign = initialCampaigns[0]
  const storedCampaigns = restoreCampaignRecords([
    validCampaign,
    { ...validCampaign, id: 'malformed', budget: Number.NaN },
    { ...validCampaign, title: 'duplicate ID should not replace the original' },
  ])
  assert.deepEqual(storedCampaigns.map((item) => item.id), [validCampaign.id])

  const storedApplications = restoreApplicationRecords([
    initialApplications[0],
    { ...initialApplications[0], id: 'duplicate-logical-application' },
    { ...initialApplications[1], id: 'malformed-app', rate: Number.NaN },
    null,
  ])
  assert.deepEqual(storedApplications.map((item) => item.id), [initialApplications[0].id])
  assert.deepEqual(restoreSavedOpportunityIds(['campaign-1', 'unknown', 'campaign-1', 9], initialCampaigns), ['campaign-1'])
  assert.deepEqual(restoreSavedOpportunityIds('malformed', initialCampaigns), [])
})

test('all seven factors use eligible synthetic evidence through the Creator matching engine', () => {
  const match = evaluateOpportunity(allFactorCampaign(), verifiedCreatorProfile, {
    today, creatorEvidence: syntheticEvidence(), allowSimulatedEvidence: true,
  })
  assert.equal(match.factorResults.category.score, 1)
  assert.equal(match.factorResults.skillsAndFormat.score, 1)
  assert.equal(match.factorResults.audience.score, 0.7) // (60% India / 50% minimum = 100%; 40% age share) / 2
  assert.equal(match.factorResults.performance.score, 1)
  assert.equal(match.factorResults.location.score, 1)
  assert.equal(match.factorResults.language.score, 1)
  assert.equal(match.factorResults.budget.score, 1)
  assert.equal(match.knownFactors, 7)
  assert.equal(match.evidenceCoverage, 100)
  assert.equal(match.score, 95.5) // weighted sum: 25 + 20 + 10.5 + 15 + 10 + 10 + 5
  assert.equal(match.eligibility, 'eligible')
  assert.equal(match.label, 'Strong match')
})

test('mandatory known mismatches score zero while stale, missing, incompatible and simulated evidence remain unconfirmed', () => {
  const base = syntheticEvidence()
  const remoteMismatch = evaluateOpportunity(makeCampaign({ opportunityCriteria: { location: { required: { workMode: 'remote-required' } } } }), verifiedCreatorProfile, {
    today, creatorEvidence: { ...base, location: { ...base.location, remoteAvailable: false } }, allowSimulatedEvidence: true,
  })
  assert.equal(remoteMismatch.factorResults.location.score, 0)
  assert.equal(remoteMismatch.eligibility, 'ineligible')

  const skillMismatch = evaluateOpportunity(makeCampaign({ opportunityCriteria: { skills: { required: ['Video editing'] }, formats: { preferred: ['Reel'] } } }), verifiedCreatorProfile, {
    today, creatorEvidence: base, allowSimulatedEvidence: true,
  })
  assert.equal(skillMismatch.factorResults.skillsAndFormat.score, 0)
  assert.equal(skillMismatch.eligibility, 'ineligible')

  const languageMismatch = evaluateOpportunity(makeCampaign({ opportunityCriteria: { languages: { required: ['Hindi'] } } }), verifiedCreatorProfile, {
    today, creatorEvidence: base, allowSimulatedEvidence: true,
  })
  assert.equal(languageMismatch.factorResults.language.score, 0)
  assert.equal(languageMismatch.eligibility, 'ineligible')

  const audienceMismatchEvidence = {
    ...base,
    audience: { ...base.audience, dimensions: { ...base.audience.dimensions, country: {
      state: 'available', observedOn: today, complete: true, shares: { 'country:in': 0.4, 'country:us': 0.6 },
    } } },
  }
  const audienceMismatch = evaluateOpportunity(makeCampaign({ opportunityCriteria: { audience: {
    country: { mode: 'required', targets: ['India'], minimumShare: 0.5 },
  } } }), verifiedCreatorProfile, { today, creatorEvidence: audienceMismatchEvidence, allowSimulatedEvidence: true })
  assert.equal(audienceMismatch.factorResults.audience.score, 0)
  assert.equal(audienceMismatch.eligibility, 'ineligible')

  const performanceMismatch = evaluateOpportunity(makeCampaign({ opportunityCriteria: { performance: {
    followers: { minimum: 2_000, mode: 'required' }, reach: { minimum: 1_000, mode: 'preferred', windowDays: 7 },
  } } }), verifiedCreatorProfile, { today, creatorEvidence: base, allowSimulatedEvidence: true })
  assert.equal(performanceMismatch.factorResults.performance.score, 0)
  assert.equal(performanceMismatch.eligibility, 'ineligible')

  const missingTarget = evaluateOpportunity(makeCampaign({ opportunityCriteria: { audience: {
    country: { mode: 'required', targets: ['India'], minimumShare: 0.2 },
  } } }), verifiedCreatorProfile, { today, creatorEvidence: {
    ...base, audience: { ...base.audience, dimensions: { ...base.audience.dimensions, country: {
      state: 'available', observedOn: today, complete: false, shares: { 'country:us': 0.4 },
    } } },
  }, allowSimulatedEvidence: true })
  assert.equal(missingTarget.factorResults.audience.score, null)
  assert.equal(missingTarget.factorResults.audience.state, 'missing')
  assert.equal(missingTarget.eligibility, 'unconfirmed')

  const staleReach = evaluateOpportunity(makeCampaign({ opportunityCriteria: { performance: {
    reach: { minimum: 1_000, mode: 'required', windowDays: 7, maxAgeDays: 7 },
  } } }), verifiedCreatorProfile, { today, creatorEvidence: {
    ...base, performance: [
      { ...base.performance[1], windowStart: '2026-11-01', windowEndExclusive: '2026-11-08', observedOn: '2026-11-07' },
    ],
  }, allowSimulatedEvidence: true })
  assert.equal(staleReach.factorResults.performance.score, null)
  assert.equal(staleReach.factorResults.performance.state, 'stale')
  assert.equal(staleReach.eligibility, 'unconfirmed')

  const simulatedNotAllowed = evaluateOpportunity(makeCampaign({ opportunityCriteria: { audience: {
    country: { mode: 'required', targets: ['India'], minimumShare: 0.5 },
  } } }), verifiedCreatorProfile, { today, creatorEvidence: base })
  assert.equal(simulatedNotAllowed.factorResults.audience.score, null)
  assert.equal(simulatedNotAllowed.factorResults.audience.state, 'missing')
  assert.equal(simulatedNotAllowed.eligibility, 'unconfirmed')
})

test('audience and performance validation rejects malformed numeric values, incompatible windows, scopes and account IDs', () => {
  const base = syntheticEvidence()
  const invalidAudience = evaluateOpportunity(makeCampaign({ opportunityCriteria: { audience: {
    country: { mode: 'required', targets: ['India'], minimumShare: 0.5 },
  } } }), verifiedCreatorProfile, { today, creatorEvidence: {
    ...base, audience: { ...base.audience, dimensions: { ...base.audience.dimensions, country: {
      state: 'available', observedOn: today, complete: true, shares: { 'country:in': 0.8, 'country:us': 0.4 },
    } } },
  }, allowSimulatedEvidence: true })
  assert.equal(invalidAudience.factorResults.audience.score, null)
  assert.equal(invalidAudience.factorResults.audience.state, 'invalid')

  const invalidPerformance = evaluateOpportunity(makeCampaign({ opportunityCriteria: { performance: {
    reach: { minimum: 1_000, mode: 'required', windowDays: 7 },
  } } }), verifiedCreatorProfile, { today, creatorEvidence: {
    ...base, performance: [{ ...base.performance[1], value: Number.NaN }],
  }, allowSimulatedEvidence: true })
  assert.equal(invalidPerformance.factorResults.performance.score, null)
  assert.equal(invalidPerformance.factorResults.performance.state, 'invalid')

  const wrongWindow = evaluateOpportunity(makeCampaign({ opportunityCriteria: { performance: {
    reach: { minimum: 1_000, mode: 'required', windowDays: 14 },
  } } }), verifiedCreatorProfile, { today, creatorEvidence: base, allowSimulatedEvidence: true })
  assert.equal(wrongWindow.factorResults.performance.score, null)
  assert.equal(wrongWindow.factorResults.performance.state, 'incompatible')
  assert.equal(wrongWindow.eligibility, 'unconfirmed')

  const otherAccount = evaluateOpportunity(makeCampaign({ opportunityCriteria: { performance: {
    followers: { minimum: 1_000, mode: 'required' },
  } } }), verifiedCreatorProfile, { today, creatorEvidence: {
    ...base, performance: [{ ...base.performance[0], accountId: 'another-account' }],
  }, allowSimulatedEvidence: true })
  assert.equal(otherAccount.factorResults.performance.score, null)
  assert.equal(otherAccount.factorResults.performance.state, 'missing')
  assert.equal(otherAccount.eligibility, 'unconfirmed')
})

test('per-creator compensation uses range overlap, rejects incomparable units and ignores the campaign total', () => {
  const base = syntheticEvidence()
  const partial = evaluateOpportunity(makeCampaign({ opportunityCriteria: { compensation: {
    currency: 'INR', basis: 'per-creator', minimum: 20_000, maximum: 40_000, mode: 'preferred',
  } } }), verifiedCreatorProfile, { today, creatorEvidence: {
    ...base, compensationPreference: { currency: 'INR', basis: 'per-creator', minimum: 30_000, maximum: 50_000 },
  } })
  assert.equal(partial.factorResults.budget.score, 0.5)
  assert.equal(partial.factorResults.budget.eligibility, 'eligible')

  const mismatch = evaluateOpportunity(makeCampaign({ opportunityCriteria: { compensation: {
    currency: 'USD', basis: 'per-creator', minimum: 1_000, maximum: 2_000, mode: 'required',
  } } }), verifiedCreatorProfile, { today, creatorEvidence: base })
  assert.equal(mismatch.factorResults.budget.score, null)
  assert.equal(mismatch.factorResults.budget.state, 'incompatible')
  assert.equal(mismatch.eligibility, 'unconfirmed')

  const openEnded = evaluateOpportunity(makeCampaign({ opportunityCriteria: { compensation: {
    currency: 'INR', basis: 'per-creator', minimum: 25_000, mode: 'required',
  } } }), verifiedCreatorProfile, { today, creatorEvidence: {
    ...base, compensationPreference: { currency: 'INR', basis: 'per-creator', minimum: 20_000, maximum: 40_000 },
  } })
  assert.equal(openEnded.factorResults.budget.score, null)
  assert.equal(openEnded.factorResults.budget.state, 'missing')
  assert.equal(openEnded.factorResults.budget.eligibility, 'unconfirmed')

  const legacy = evaluateOpportunity(makeCampaign({ budget: 85_000 }), verifiedCreatorProfile, { today })
  assert.equal(legacy.factorResults.budget.score, null)
  assert.equal(legacy.reasons.some(reason => reason.includes('85,000')), false)
})

test('C01, C02 and C03 adapters retain dated account-bound provenance and never use undated follower totals', () => {
  const audienceProfile = makeAudienceScenario('Balanced audience')
  const audience = analyzeAudience(audienceProfile, { asOf: audienceDemoAsOf })
  const audienceEvidence = audienceEvidenceFromAnalysis(audience, audienceProfile.account, audienceDemoAsOf)
  assert.equal(audienceEvidence.provenance, 'simulated')
  assert.equal(audienceEvidence.dimensions.country.shares['country:in'], 0.35)
  assert.equal(audienceEvidence.dimensions.city.shares['city:hyderabad, telangana'], 0.2714285714285714)
  assert.equal(audienceEvidence.dimensions.age.shares['age:25-34'], 0.41)
  assert.equal(audienceEvidenceFromAnalysis(audience, 'different-account', audienceDemoAsOf), null)
  const audienceCreator = { ...verifiedCreatorProfile, id: audienceProfile.account }
  const cityAudienceMatch = evaluateOpportunity(makeCampaign({ opportunityCriteria: { audience: {
    city: { mode: 'required', targets: ['Hyderabad, Telangana'], minimumShare: 0.25 },
  } } }), audienceCreator, {
    today: audienceDemoAsOf,
    creatorEvidence: { accountId: audienceProfile.account, audience: audienceEvidence },
    allowSimulatedEvidence: true,
  })
  assert.equal(cityAudienceMatch.factorResults.audience.score, 1)
  assert.equal(cityAudienceMatch.factorResults.audience.eligibility, 'eligible')

  const growthInput = makeScenario('Steady growth')
  const growth = analyzeGrowth(growthInput.records, growthInput.context, demoEnd, 30)
  const followerEvidence = followerEvidenceFromGrowth({ accountId: growthInput.context.account, result: growth }, growthInput.context.account)
  assert.equal(followerEvidence.length, 1)
  assert.equal(followerEvidence[0].observedOn, demoEnd)
  assert.equal(followerEvidence[0].value, growth.data.current.closing)
  assert.deepEqual(followerEvidenceFromGrowth({ accountId: 'another-account', result: growth }, growthInput.context.account), [])

  const engagementProfile = makeEngagementScenario('Stable engagement')
  const engagement = analyzeEngagement(engagementProfile, { asOf: engagementDemoAsOf, period: 7, definition: 'reach', basis: 'lifetime', scope: 'organic' })
  const metrics = performanceEvidenceFromEngagement(engagement, engagementProfile.account)
  assert.equal(metrics.length, 2)
  assert.equal(metrics.find(record => record.metric === 'reach').value, engagement.periodComparison.current.values.reach.value)
  assert.equal(metrics.find(record => record.metric === 'engagementPerReach').value, engagement.periodComparison.current.intensity.value)
  assert.equal(metrics.every(record => record.windowDays === 7 && record.provenance === 'simulated'), true)
  assert.deepEqual(performanceEvidenceFromEngagement(engagement, 'different-account'), [])
})

test('optional opportunity criteria normalize safely and malformed persisted criteria are dropped with their record', () => {
  const criteria = {
    skills: { required: ['Storytelling'] },
    location: { required: { cities: ['Hyderabad'], workMode: 'remote-required' } },
    audience: { country: { mode: 'required', targets: ['India'], minimumShare: 0.25 } },
    performance: { reach: { minimum: 1_000, mode: 'preferred', windowDays: 30, scope: 'organic' } },
    compensation: { currency: 'inr', basis: 'per-creator', minimum: 20_000, maximum: 40_000, mode: 'required' },
  }
  assert.equal(normalizeOpportunityCriteria(criteria).compensation.currency, 'INR')
  assert.equal(normalizeOpportunityCriteria({ performance: { followers: { minimum: Infinity, mode: 'required' } } }), null)
  const template = initialCampaigns[0]
  const restored = restoreCampaignRecords([
    { ...template, id: 'with-criteria', opportunityCriteria: criteria },
    { ...template, id: 'bad-criteria', opportunityCriteria: { compensation: { currency: 'INR', basis: 'total-campaign', minimum: 1, mode: 'required' } } },
  ])
  assert.deepEqual(restored.map(campaign => campaign.id), ['with-criteria'])
  assert.equal(restored[0].opportunityCriteria.performance.reach.windowDays, 30)
})

test('skills and preferred attributes use directional set coverage and distinguish required from missing evidence', () => {
  const complete = evaluateOpportunity(makeCampaign({ opportunityCriteria: {
    skills: { required: ['Storytelling'], preferred: ['Finance education', 'Video editing'] },
    formats: { required: ['Reel'] },
  } }), verifiedCreatorProfile, { today, creatorEvidence: syntheticEvidence(), allowSimulatedEvidence: true })
  assert.equal(complete.factorResults.skillsAndFormat.score, 0.875) // (0.75 skills + 1.0 format) / 2
  assert.equal(complete.factorResults.skillsAndFormat.eligibility, 'eligible')

  const missingSkill = evaluateOpportunity(makeCampaign({ opportunityCriteria: {
    skills: { required: ['Storytelling'] }, formats: { required: ['Reel'] },
  } }), verifiedCreatorProfile, { today, creatorEvidence: { accountId: syntheticAccount, supportedFormats: ['Reel'] } })
  assert.equal(missingSkill.factorResults.skillsAndFormat.score, null)
  assert.equal(missingSkill.factorResults.skillsAndFormat.state, 'missing')
  assert.equal(missingSkill.factorResults.skillsAndFormat.eligibility, 'unconfirmed')
})

test('on-site availability is explicit and remote-allowed alone does not invent a location match', () => {
  const onsite = evaluateOpportunity(makeCampaign({ opportunityCriteria: { location: { required: { workMode: 'on-site' } } } }), verifiedCreatorProfile, {
    today, creatorEvidence: syntheticEvidence(), allowSimulatedEvidence: true,
  })
  assert.equal(onsite.factorResults.location.score, 1)
  assert.equal(onsite.factorResults.location.eligibility, 'eligible')

  const missing = evaluateOpportunity(makeCampaign({ opportunityCriteria: { location: { required: { workMode: 'on-site' } } } }), verifiedCreatorProfile, {
    today, creatorEvidence: { accountId: syntheticAccount },
  })
  assert.equal(missing.factorResults.location.score, null)
  assert.equal(missing.factorResults.location.eligibility, 'unconfirmed')

  const remoteAllowed = evaluateOpportunity(makeCampaign({ opportunityCriteria: { location: { required: { workMode: 'remote-allowed' } } } }), verifiedCreatorProfile, { today })
  assert.equal(remoteAllowed.factorResults.location.state, 'not-applicable')
  assert.equal(Object.hasOwn(remoteAllowed.factors, 'location'), false)
})

test('mixed measured and simulated analytics stay incompatible, and creator evidence remains account-isolated', () => {
  const base = syntheticEvidence()
  const mixed = evaluateOpportunity(makeCampaign({ opportunityCriteria: {
    audience: { country: { mode: 'required', targets: ['India'], minimumShare: 0.5 } },
    performance: { followers: { minimum: 1_000, mode: 'required' } },
  } }), verifiedCreatorProfile, { today, creatorEvidence: {
    ...base,
    performance: [{ ...base.performance[0], provenance: 'measured' }],
  }, allowSimulatedEvidence: true })
  assert.equal(mixed.factorResults.audience.state, 'incompatible')
  assert.equal(mixed.factorResults.performance.state, 'incompatible')
  assert.equal(mixed.eligibility, 'unconfirmed')

  const otherAccount = evaluateOpportunity(makeCampaign({ opportunityCriteria: {
    audience: { country: { mode: 'required', targets: ['India'], minimumShare: 0.5 } },
    performance: { followers: { minimum: 1_000, mode: 'required' } },
  } }), verifiedCreatorProfile, {
    today, creatorEvidence: { ...base, accountId: 'another-account' }, allowSimulatedEvidence: true,
  })
  assert.equal(otherAccount.factorResults.performance.score, null)
  assert.equal(otherAccount.factorResults.audience.score, null)
  assert.equal(otherAccount.eligibility, 'unconfirmed')
  assert.ok(otherAccount.eligibilityReasons.some(reason => reason.includes('different account')))
})

test('stale audience and zero-denominator engagement stay unavailable instead of becoming fabricated matches', () => {
  const base = syntheticEvidence()
  const staleAudience = evaluateOpportunity(makeCampaign({ opportunityCriteria: { audience: {
    country: { mode: 'required', targets: ['India'], minimumShare: 0.5 },
  } } }), verifiedCreatorProfile, { today, creatorEvidence: {
    ...base, audience: { ...base.audience, dimensions: { ...base.audience.dimensions, country: {
      state: 'available', observedOn: '2026-10-01', complete: true, shares: { 'country:in': 0.6, 'country:us': 0.4 },
    } } },
  }, allowSimulatedEvidence: true })
  assert.equal(staleAudience.factorResults.audience.score, null)
  assert.equal(staleAudience.factorResults.audience.state, 'stale')
  assert.equal(staleAudience.eligibility, 'unconfirmed')

  const zeroProfile = makeEngagementScenario('Zero denominators')
  const zeroAnalysis = analyzeEngagement(zeroProfile, { asOf: engagementDemoAsOf, period: 7, definition: 'reach', basis: 'lifetime', scope: 'organic' })
  const zeroMetrics = performanceEvidenceFromEngagement(zeroAnalysis, zeroProfile.account)
  assert.equal(zeroMetrics.some(metric => metric.metric === 'reach' && metric.value === 0), true)
  assert.equal(zeroMetrics.some(metric => metric.metric === 'engagementPerReach'), false)
})
