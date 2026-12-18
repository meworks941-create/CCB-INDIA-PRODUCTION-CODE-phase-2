import test from 'node:test'
import assert from 'node:assert/strict'
import { initialPortfolio, DEMO_STORAGE_KEY } from '../lib/portfolio-data.ts'
import { eligibleMetric, discloseMetrics } from '../lib/portfolio-disclosure.ts'
import { currentMediaKit, currentPortfolio, portfolioOwner, portfolioSources, brandPortfolioSearch } from '../lib/portfolio-consumers.ts'
import { initialPortfolioSettings, completeness, publishPortfolio, unpublishPortfolio, composeMediaKit } from '../lib/portfolio-projection.ts'
import { selectContent, instagramReference, professionalLink } from '../lib/portfolio-references.ts'
import { readPortfolioState, savePortfolioDraft, PORTFOLIO_STORAGE_KEY } from '../lib/portfolio-storage.ts'
import { localPortfolioEvidence, portfolioEvidence } from '../lib/portfolio-analytics.ts'
import { analyzeGrowth } from '../lib/growth/engine.ts'
import { definitions, isoDay, dayNumber } from '../lib/growth/contracts.ts'
import { definitionVersion as audienceVersion } from '../lib/audience/contracts.ts'
import { analyzeAudience } from '../lib/audience/engine.ts'
import { analyzeEngagement } from '../lib/engagement/engine.ts'
import { definitionVersion } from '../lib/engagement/contracts.ts'
import { analyzeContent, prepareContent } from '../lib/content-intelligence/engine.ts'
import { makeContentScenario } from '../lib/content-intelligence/scenarios.ts'

const owner = portfolioOwner.id
const asOf = '2026-12-06'
const now = new Date(asOf + 'T05:00:00Z')
const measured = { accountId: owner, provenance: 'measured' }
const window = { ...measured, observedOn: '2026-12-05', windowStart: '2026-11-06', windowEndExclusive: asOf, windowDays: 30, scope: 'organic' }
const follower = { ...measured, metric: 'followers', observedOn: asOf, value: 100 }
const reach = { ...window, metric: 'reach', value: 250 }
const rate = { ...window, metric: 'engagementPerReach', value: 120, denominator: 250 }
const countries = { ...measured, metric: 'audienceCountries', value: null, observedOn: asOf, complete: true,
  distribution: [{ label: 'India', share: 0.8 }, { label: 'Other', share: 0.2 }] }
const completed = { id: 'deal-confidential-brand', brand: 'SECRET BRAND', notes: 'SECRET TERMS', workflow: {
  ownerCreatorId: owner, lifecycle: 'completed', sourceKind: 'internal', scopeConfirmed: true, provenance: 'accepted-application',
} }
const privateExternal = { id: 'external-secret', title: 'SECRET EXTERNAL', workflow: {
  ownerCreatorId: owner, lifecycle: 'completed', sourceKind: 'external', scopeConfirmed: true, provenance: 'manual-entry',
} }
const drafts = { ...initialPortfolio, name: 'Controlled Creator', headline: 'Measured analytics fixture', bio: 'A publicly approved introduction.',
  references: [{ id: 'manual:first', title: 'Explainer', url: 'https://instagram.com/reel/demo123/?utm_source=private', description: 'Public context', format: 'Reel' }] }
const settings = { ...initialPortfolioSettings(owner), selectedSections: ['about', 'projects', 'collaborations', 'analytics'],
  selectedContentIds: ['manual:first'], selectedCollaborationIds: [completed.id],
  selectedMetrics: ['followers', 'reach', 'engagementPerReach'], kitSections: ['analytics', 'projects', 'about'], kitMetrics: ['followers', 'reach', 'engagementPerReach', 'audienceCountries'],
  kitTitle: 'Campaign media kit', kitLayout: 'compact' }

function growthSource() {
  const context = { account: owner, provenance: 'measured', source: 'controlled fixture', zone: 'UTC' }
  const start = dayNumber(asOf) - 7
  const observations = Array.from({ length: 8 }, (_, index) => {
    const date = isoDay(start + index)
    return { ...context, metric: 'followers', unit: definitions.followers[0], aggregation: definitions.followers[1], scope: 'account', version: 1, start: date, end: date,
      observedAt: date + 'T00:00:00Z', availability: 'available', value: 65 + index * 5 }
  })
  return { accountId: owner, result: analyzeGrowth(observations, context, asOf, 7) }
}

function engagementSource(denominator = 250) {
  const accountObservations = [['reach', denominator, 'accounts', 'period unique'], ['totalInteractions', 300, 'interactions', 'period total']]
    .map(([metric, value, unit, aggregation]) => ({ account: owner, provenance: 'measured', scope: 'account', version: definitionVersion,
      availability: 'available', metric, value, unit, aggregation, metricId: metric, periodStart: '2026-11-06', periodEnd: asOf,
      batch: null, collectedAt: asOf + 'T00:00:00Z', zone: 'UTC', provider: 'fixture', apiVersion: null, paidScope: 'organic',
    }))
  return analyzeEngagement({ account: owner, provenance: 'measured', label: 'Fixture', zone: 'UTC', accountObservations, media: [],
    componentSemantics: { account: 'partial', media: 'partial' } }, { asOf, period: 30, basis: 168, definition: 'reach', scope: 'organic' })
}

test('A01/A05: validation checks required details, reference ownership, URL schemes, and empty requirements', () => {
  assert.deepEqual(completeness([]), { applicable: 0, satisfied: 0, completeness: null })
  assert.equal(publishPortfolio({ ...drafts, name: '' }, settings, portfolioOwner, []).ok, false)
  assert.equal(publishPortfolio({ ...drafts, handle: '@fake' }, settings, portfolioOwner, []).ok, false)
  assert.equal(publishPortfolio(drafts, { ...settings, ownerId: 'foreign' }, portfolioOwner, []).ok, false)
  assert.equal(publishPortfolio(drafts, { ...settings, selectedContentIds: ['not-owned'] }, portfolioOwner, []).ok, false)
  assert.equal(publishPortfolio(drafts, { ...settings, selectedContentIds: ['manual:first', 'manual:first'] }, portfolioOwner, []).ok, false)
  for (const url of ['javascript:alert(1)', 'data:text/html,a', 'https://instagram.com.example.org/p/demo', 'https://instagram.com@evil.example/p/demo', 'https://www.instagram.com/']) {
    assert.equal(instagramReference(url), null)
  }
  assert.equal(professionalLink('javascript:alert(1)'), null)
  assert.equal(instagramReference(drafts.references[0].url), 'https://www.instagram.com/reel/demo123/')
})

test('A02: measured rate requires an independently supplied positive denominator and preserves rates over 100%', () => {
  assert.equal(eligibleMetric(rate, owner, asOf).value, 120)
  for (const denominator of [null, undefined, 0, -1, NaN, Infinity, 0.5]) {
    assert.equal(eligibleMetric({ ...rate, denominator }, owner, asOf), null)
  }
  for (const value of [null, undefined, NaN, Infinity, -1]) assert.equal(eligibleMetric({ ...reach, value }, owner, asOf), null)
  assert.equal(eligibleMetric({ ...reach, value: 0 }, owner, asOf).value, 0)
  assert.equal(eligibleMetric({ ...reach, scope: 'unknown' }, owner, asOf), null)
  assert.equal(eligibleMetric({ ...reach, windowDays: 7 }, owner, asOf), null)
  assert.equal(eligibleMetric({ ...follower, observedOn: null, value: 1794 }, owner, asOf), null)
  assert.equal(eligibleMetric({ ...follower, metric: 'internalDiagnostic' }, owner, asOf), null)
  assert.equal(eligibleMetric({ ...countries, complete: false }, owner, asOf), null)
  assert.equal(eligibleMetric({ ...countries, distribution: countries.distribution.slice(0, 1) }, owner, asOf), null)
  assert.deepEqual(eligibleMetric(countries, owner, asOf).distribution, countries.distribution)
})

test('A02: C01 and C03 adapters consume actual engine output, without interpreting the undated local account', () => {
  const growth = growthSource()
  const engagement = engagementSource()
  const rows = portfolioEvidence({ growth, engagement }, owner, asOf)
  assert.equal(rows.find(row => row.metric === 'followers').value, 100)
  assert.equal(rows.find(row => row.metric === 'netGrowth').value, 35)
  assert.equal(rows.find(row => row.metric === 'growthPercent').value, 3500 / 65)
  assert.equal(rows.find(row => row.metric === 'engagementPerReach').value, 120)
  assert.equal(rows.find(row => row.metric === 'engagementPerReach').denominator, 250)
  assert.equal(portfolioEvidence({ engagement: engagementSource(0) }, owner, asOf).some(row => row.metric === 'engagementPerReach'), false)
  assert.deepEqual(portfolioEvidence({ growth, engagement }, 'another-account', asOf), [])
  assert.deepEqual(localPortfolioEvidence(owner, asOf), [])
})

test('A02: C02 adapter shares complete dated population shares without subgroup counts', () => {
  const row = { version: audienceVersion, reportedTotal: null, account: owner, population: 'followers', breakdown: ['country'], unit: 'count', timeframe: 'lifetime',
    periodStart: null, periodEnd: null, collectedAt: asOf + 'T06:00:00+05:30', zone: 'Asia/Kolkata', provider: 'fixture',
    metric: 'follower_demographics', apiVersion: null, availability: 'available', provenance: 'measured',
    completeness: 'exhaustive', truncationLimit: null, populationTotal: 100, suppressed: false,
    categories: [{ label: 'IN', value: 80 }, { label: 'US', value: 20 }] }
  const analyze = dataset => analyzeAudience({ account: owner, provenance: 'measured', datasets: [dataset] }, { asOf })
  const rows = portfolioEvidence({ audience: analyze(row) }, owner, asOf)
  const metric = eligibleMetric(rows.find(item => item.metric === 'audienceCountries'), owner, asOf)
  assert.deepEqual(metric.distribution.map(item => item.share), [0.8, 0.2])
  assert.equal(Object.hasOwn(metric.distribution[0], 'count'), false)
  assert.deepEqual(portfolioEvidence({ audience: analyze({ ...row, completeness: 'partial' }) }, owner, asOf), [])
})

test('A02/A05: C04 supplies observed fixed-age content and format results only for the owning account', () => {
  const example = makeContentScenario('Balanced content performance')
  const rebind = row => ({ ...row, account: owner, provenance: 'measured' })
  const profile = { ...example, account: owner, provenance: 'measured', metadata: example.metadata.map(rebind), observations: example.observations.map(rebind) }
  const content = analyzeContent(prepareContent(profile, asOf), { period: 30, basis: 168, scope: 'organic' })
  const analytics = { content, contentZone: profile.zone }
  const sources = portfolioSources([], null, now, analytics)
  const kept = content.cohort.find(item => item.ageHours === 168)
  const candidate = sources.evidence.find(row => row.metric === 'contentViews' && row.mediaId === kept.id)
  assert.equal(candidate.value, kept.views)
  assert.ok(sources.content.some(item => item.id === kept.id))
  assert.ok(sources.evidence.some(row => row.metric === 'formatViews' && eligibleMetric(row, owner, asOf)))
  const lookup = new Set([kept.id])
  const result = discloseMetrics({ ownerId: owner, viewerRole: 'brand', surface: 'portfolio', published: true,
    selected: ['contentViews'], evidence: sources.evidence, asOf, contentIds: lookup })
  assert.deepEqual(result.map(item => [item.referenceId, item.value]), [[kept.id, kept.views]])
  const overlap = discloseMetrics({ ownerId: owner, viewerRole: 'brand', surface: 'portfolio', published: true,
    selected: ['contentViews', 'formatViews'], evidence: sources.evidence, asOf, contentIds: lookup })
  assert.deepEqual(overlap.map(item => item.id), ['contentViews'])
  assert.deepEqual(portfolioEvidence(analytics, 'another-account', asOf), [])
})

test('A03/A04: actual output omits hidden counts, audiences, ratios that reconstruct inputs, and unknown surfaces', () => {
  const input = { ownerId: owner, viewerRole: 'brand', surface: 'brand-profile', published: true, evidence: [
    follower, reach, rate, countries, { ...window, metric: 'interactions', value: 300 },
    { ...window, metric: 'growthPercent', value: 100, denominator: 50, observedOn: asOf },
    { ...window, metric: 'netGrowth', value: 50, observedOn: asOf }, { ...measured, metric: 'privateCreatorDiagnostic', observedOn: asOf, value: 12345 },
  ], asOf, selected: ['followers', 'reach'] }
  const ids = selected => discloseMetrics({ ...input, selected }).map(item => item.id)
  assert.deepEqual(ids(input.selected), ['followers', 'reach'])
  assert.deepEqual(ids(['followers', 'audienceCountries', 'growthPercent', 'netGrowth']), ['followers'])
  assert.deepEqual(ids(['engagementPerReach', 'reach']), ['reach'])
  assert.deepEqual(ids(['engagementPerReach', 'interactions']), ['interactions'])
  assert.deepEqual(ids(['engagementPerReach']), ['engagementPerReach'])
  assert.equal(JSON.stringify(discloseMetrics({ ...input, selected: ['engagementPerReach'] })).includes('denominator'), false)
  assert.deepEqual(discloseMetrics({ ...input, surface: 'unsupported' }), [])
  assert.deepEqual(discloseMetrics({ ...input, viewerRole: 'unknown' }), [])
})

test('A05: indexed selected references retain order and omit foreign, deleted, draft, unsafe, and duplicated items', () => {
  const content = (id, extra = {}) => ({ id, ownerId: owner, title: id, status: 'published', format: 'Reel', source: 'Instagram reference', privateNote: 'SECRET', ...extra })
  const result = selectContent([content('a'), content('b'), content('foreign', { ownerId: 'other' }), content('unpublished', { status: 'draft' }),
    content('unsafe', { url: 'data:text/html,a' }), content('duplicate'), content('duplicate')],
    ['b', 'foreign', 'deleted', 'b', 'unpublished', 'unsafe', 'duplicate', 'a'], owner)
  assert.deepEqual(result.map(item => item.id), ['b', 'a'])
  assert.equal(JSON.stringify(result).includes('SECRET'), false)
})

test('A04/A06: kit ordering is intentional and a kit cannot exclude a protective dependency while retaining the rate', () => {
  const projection = { name: 'Creator', handle: '@creator', headline: 'Headline', bio: 'A'.repeat(3000), sections: ['about', 'analytics'],
    categories: [], skills: [], languages: [], services: [], projects: [], collaborations: [], metrics: [
      { id: 'followers', value: 100 }, { id: 'reach', value: 250 }, { id: 'engagementPerReach', value: 120 },
    ] }
  const kit = composeMediaKit(projection, ['analytics', 'about', 'analytics', 'unknown'], ['followers', 'audienceCountries', 'engagementPerReach'])
  assert.deepEqual(kit.sections, ['analytics', 'about'])
  assert.deepEqual(kit.metrics.map(item => item.id), ['followers', 'engagementPerReach'])
  assert.equal(kit.bio.length, 3000)
  const withAllInputs = { ...projection, metrics: [...projection.metrics, { id: 'interactions', value: 300 }] }
  assert.deepEqual(composeMediaKit(withAllInputs, ['analytics'], ['reach', 'engagementPerReach']).metrics.map(item => item.id), ['reach'])
})

test('A01–A07 integration: publish, view, compose, revoke, restore, expire and unpublish through consumer services', () => {
  const analytics = { growth: growthSource(), engagement: engagementSource() }
  const publication = publishPortfolio(drafts, settings, portfolioOwner, [])
  assert.equal(publication.ok, true)
  const profile = publication.value
  assert.equal(publishPortfolio(profile, settings, portfolioOwner, []).value, profile)
  const sources = { portfolio: { ...profile, bio: 'UNPUBLISHED DRAFT' }, collaborations: [completed, privateExternal], studio: null, analytics }
  const view = currentPortfolio(sources, 'brand-profile', now)
  assert.equal(view.bio, drafts.bio)
  assert.ok(brandPortfolioSearch(view).includes('controlled creator'))
  assert.deepEqual(view.metrics.map(metric => [metric.id, metric.value]), [['followers', 100], ['reach', 250]])
  assert.deepEqual(view.content.map(item => item.url), ['https://www.instagram.com/reel/demo123/'])
  assert.deepEqual(view.collaborations, [{ id: 'collaboration-1', title: 'Completed collaboration', source: 'CCB India', status: 'Completed' }])
  assert.doesNotMatch(JSON.stringify(view), /SECRET|denominator|UNPUBLISHED|utm_source|deal-confidential-brand/)
  const preview = currentMediaKit(sources, now)
  const exportModel = currentMediaKit(sources, now)
  assert.deepEqual(preview, exportModel)
  assert.deepEqual(exportModel.metrics.map(metric => metric.id), ['followers', 'reach'])
  assert.equal(exportModel.layout, 'compact')
  assert.equal(exportModel.generatedAt, now.toISOString())
  const revoked = { ...profile, disclosure: { ...profile.disclosure, selectedMetrics: ['followers'] } }
  assert.deepEqual(currentPortfolio({ ...sources, portfolio: revoked }, 'portfolio', now).metrics.map(item => item.id), ['followers'])
  assert.deepEqual(currentMediaKit({ ...sources, portfolio: revoked }, now).metrics.map(item => item.id), ['followers'])
  assert.deepEqual(currentMediaKit(sources, new Date('2027-04-01T05:00:00Z')).metrics, [])
  assert.equal(currentPortfolio({ ...sources, portfolio: unpublishPortfolio(revoked, owner) }, 'brand-profile', now), null)
  assert.equal(currentPortfolio({ ...sources, portfolio: { ...profile, publishedSnapshot: { ...profile.publishedSnapshot, ownerId: 'another account' } } }, 'brand-profile', now), null)
})

test('A07: dedicated sharing state overrides old demo snapshots and refuses stale edits', () => {
  const storage = new Map()
  const store = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }
  const published = publishPortfolio(drafts, settings, portfolioOwner, []).value
  store.setItem(DEMO_STORAGE_KEY, JSON.stringify({ portfolio: published, professional: { deals: [completed] } }))
  const revoked = { ...published, disclosure: { ...settings, selectedMetrics: [] } }
  assert.equal(savePortfolioDraft(store, published, revoked).ok, true)
  assert.deepEqual(readPortfolioState(store).portfolio.disclosure.selectedMetrics, [])
  assert.equal(savePortfolioDraft(store, published, published).ok, false)
  assert.equal(savePortfolioDraft(store, readPortfolioState(store).portfolio, unpublishPortfolio(readPortfolioState(store).portfolio, owner)).ok, true)
  assert.equal(readPortfolioState(store).portfolio.published, false)
  store.setItem(PORTFOLIO_STORAGE_KEY, 'invalid JSON')
  assert.equal(readPortfolioState(store).portfolio.published, false)
})

test('A03/A05 large mixed fixtures are deterministic, deduplicated, and isolated', () => {
  const evidence = Array.from({ length: 5000 }, (_, index) => ({ ...reach, accountId: 'foreign-' + index, value: index }))
  const input = { ownerId: owner, viewerRole: 'brand', surface: 'media-kit', published: true, selected: ['reach', 'reach'],
    evidence: [...evidence, reach, reach], asOf }
  assert.deepEqual(discloseMetrics(input).map(item => item.value), [250])
  assert.deepEqual(discloseMetrics({ ...input, evidence: input.evidence.slice().reverse() }), discloseMetrics(input))
  assert.deepEqual(discloseMetrics({ ...input, evidence: [...input.evidence, { ...reach, value: 251 }] }), [])
})
