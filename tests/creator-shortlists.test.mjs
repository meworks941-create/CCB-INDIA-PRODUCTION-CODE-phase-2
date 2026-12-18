import test from 'node:test'
import assert from 'node:assert/strict'
import { initialCampaigns, marketplaceCreators, verifiedCreatorProfile } from '../lib/ccb-data.ts'
import { discoveryRows } from '../lib/discovery/projection.ts'
import { buildIndex } from '../lib/discovery/search.ts'
import { comparisonDirectory } from '../lib/creator-comparison/model.ts'
import { comparisonLimit, changeComparison } from '../lib/creator-comparison/selection.ts'
import { candidates, engagementCohort } from '../lib/brand-matching/features.ts'
import { normalizeBrief } from '../lib/brand-matching/brief.ts'
import { assess, rank } from '../lib/brand-matching/scoring.ts'
import { prepareEvaluation, evaluateCreator } from '../lib/creator-evaluation/model.ts'
import { exampleDate } from '../lib/creator-comparison/example.ts'
import { projectBrandDashboard } from '../lib/brand-dashboard.ts'
import { discloseMetrics } from '../lib/portfolio-disclosure.ts'
import {
  addToShortlist, brandDashboardShortlistIds, cleanShortlists, createShortlist, deleteShortlist, removeFromShortlist,
  removeGeneralCreators, saveGeneralCreator,
  resolveMemberships, shortlistSummary, shortlistView, withinAvailableRange,
} from '../lib/creator-shortlists/model.ts'

const brand = 'FinEdge India'
const rows = discoveryRows(brand, marketplaceCreators, null, verifiedCreatorProfile, exampleDate)
const directory = comparisonDirectory(rows, verifiedCreatorProfile.id, null)
const eligible = new Map(rows.map(row => [row.id, row]))
const campaigns = initialCampaigns
const activeCampaign = campaigns.find(c => c.brand === brand && ['Open', 'Active'].includes(c.status))
const creatorIds = rows.slice(0, 4).map(row => row.id)
const list = (id, ids = [], patch = {}) => ({ id, brandId: brand, name: id, campaignId: null, creatorIds: ids, ...patch })

test('F01-F02 repeated saves from discovery, matching and evaluation resolve to one canonical membership', () => {
  let current = []
  for (const source of ['discovery', 'matching', 'evaluation']) {
    assert.ok(['discovery', 'matching', 'evaluation'].includes(source))
    const result = saveGeneralCreator(current, creatorIds[0], brand, directory)
    assert.equal(result.status, 'applied')
    current = result.creatorIds
  }
  assert.deepEqual(current, [creatorIds[0]])
})

test('F03-F05 collection membership is independent; removal and deletion leave other memberships and identities intact', () => {
  const a = list('a', [creatorIds[0], creatorIds[1]])
  const b = list('b', [creatorIds[0]])
  assert.deepEqual(removeFromShortlist(a, [creatorIds[0]], brand, [a, b]), [creatorIds[1]])
  const remaining = deleteShortlist([a, b], 'a', brand)
  assert.deepEqual(remaining.map(x => x.id), ['b'])
  assert.ok(directory.has(creatorIds[0]))
  assert.deepEqual(remaining[0].creatorIds, [creatorIds[0]])
})

test('F06-F08 Brand, campaign and creator ownership fail closed', () => {
  const foreign = list('foreign', [creatorIds[0]], { brandId: 'UrbanLeaf Studio' })
  assert.equal(addToShortlist(foreign, [creatorIds[1]], brand, [foreign], directory, campaigns).status, 'invalid')
  assert.equal(removeFromShortlist(foreign, [creatorIds[0]], brand, [foreign]), null)
  assert.equal(deleteShortlist([foreign], 'foreign', brand), null)
  assert.equal(createShortlist({ brand, name: 'Foreign context', campaigns, current: [foreign] }), null)
  assert.equal(createShortlist({ brand, name: 'Wrong campaign', campaignId: 'campaign-3', campaigns, current: [] }), null)
  const wrongCampaign = list('campaign-list', [], { campaignId: 'campaign-3' })
  assert.equal(addToShortlist(wrongCampaign, [creatorIds[0]], brand, [wrongCampaign], directory, campaigns).status, 'invalid')
  assert.equal(addToShortlist(list('bad'), ['missing-creator'], brand, [list('bad')], directory, campaigns).status, 'invalid')
  assert.deepEqual(resolveMemberships([creatorIds[0], 'missing-creator', creatorIds[0], 'bad id'], directory), [creatorIds[0]])
})

test('F09-F10 current directory revocation hides stale memberships and restored references', () => {
  const saved = list('restored', [creatorIds[0], creatorIds[1], 'gone'])
  const current = new Map(directory)
  current.delete(creatorIds[1])
  assert.deepEqual(resolveMemberships(saved.creatorIds, current), [creatorIds[0]])
  assert.equal(current.has(creatorIds[1]), false)
  assert.equal(current.has('gone'), false)
})

test('F11-F13 summary separates membership and distinct denominators and preserves known empty inputs', () => {
  const memberships = new Map([
    ['saved', [creatorIds[0], creatorIds[1]]],
    ['campaign-a', [creatorIds[1], creatorIds[2]]],
  ])
  assert.deepEqual(shortlistSummary(memberships, directory), { availability: 'available', memberships: 4, distinctCreators: 3 })
  assert.deepEqual(shortlistSummary(new Map(), directory), { availability: 'available', memberships: 0, distinctCreators: 0 })
  assert.deepEqual(shortlistSummary(new Map(), null), { availability: 'unavailable', memberships: null, distinctCreators: null })
})

test('F14 search, category, language and location use the B02 normalized authorized projection', () => {
  const memberships = new Map([['saved', creatorIds]])
  const all = shortlistView({ brand, memberships, directory: eligible, query: ' @' + eligible.get(creatorIds[0]).handle.slice(1).toUpperCase() + ' ', sort: 'saved', savedOrder: creatorIds })
  assert.deepEqual(all.map(row => row.id), [creatorIds[0]])
  const row = eligible.get(creatorIds[0])
  const category = shortlistView({ brand, memberships, directory: eligible, query: '', category: row.fields.category[0], sort: 'name', savedOrder: [] })
  assert.ok(category.some(item => item.id === row.id))
  const location = shortlistView({ brand, memberships, directory: eligible, query: '', city: row.fields.location[0], sort: 'name', savedOrder: [] })
  assert.ok(location.some(item => item.id === row.id))
  assert.deepEqual(shortlistView({ brand: '', memberships, directory: eligible, query: '', sort: 'saved', savedOrder: [] }), [])
})

test('F15-F16 missing measurements fail numerical filtering while measured zero remains sortable and visible', () => {
  assert.equal(withinAvailableRange(undefined, 0), false)
  assert.equal(withinAvailableRange(0, 0), true)
  assert.equal(withinAvailableRange(50, 50, 100), true)
  assert.equal(withinAvailableRange(100, 50, 100), true)
  assert.equal(withinAvailableRange(101, 50, 100), false)
  assert.equal(withinAvailableRange(1, 2, 1), false)
  const zero = { ...eligible.get(creatorIds[0]), values: { ...eligible.get(creatorIds[0]).values, engagement: 0 } }
  const measured = new Map(eligible).set(zero.id, zero)
  const result = shortlistView({ brand, memberships: new Map([['saved', [zero.id]]]), directory: measured, query: '', sort: 'engagement', savedOrder: [] })
  assert.equal(result[0].values.engagement, 0)
  const missing = { ...zero, values: { followers: zero.values.followers } }
  const absent = shortlistView({ brand, memberships: new Map([['saved', [zero.id]]]), directory: new Map([[zero.id, missing]]), query: '', sort: 'engagement', savedOrder: [] })
  assert.equal(absent[0].values.engagement, undefined)
})

test('F17-F19 sorting is deterministic for equal and unavailable metrics regardless of source order', () => {
  const selected = creatorIds.map(id => eligible.get(id)).map(row => ({ ...row, values: { ...row.values, engagement: 0 } }))
  const base = { brand, memberships: new Map([['saved', selected.map(row => row.id)]]), query: '', sort: 'engagement', savedOrder: [] }
  const a = shortlistView({ ...base, directory: new Map(selected.map(row => [row.id, row])) }).map(row => row.id)
  const b = shortlistView({ ...base, directory: new Map([...selected].reverse().map(row => [row.id, row])) }).map(row => row.id)
  assert.deepEqual(a, b)
  assert.deepEqual(a, [...a].sort((x, y) => eligible.get(x).name.localeCompare(eligible.get(y).name) || x.localeCompare(y)))
  const recent = shortlistView({ brand, memberships: new Map([['saved', creatorIds.slice(0, 2)]]), directory: eligible,
    query: '', sort: 'saved', savedOrder: creatorIds.slice(0, 2) })
  assert.deepEqual(recent.map(row => row.id), creatorIds.slice(0, 2).reverse())
})

test('F20-F22 current C14 projection revokes expired or withdrawn analytics while a still-eligible membership remains', () => {
  const profile = (metrics, privateDiagnostics) => ({ name: 'Controlled C14 creator', handle: verifiedCreatorProfile.handle, headline: 'Finance educator',
    bio: '', location: 'Hyderabad', categories: ['Finance'], skills: [], languages: ['Telugu'], services: [], projects: [],
    collaborations: [], email: '', links: [], achievements: [], sections: ['expertise', 'analytics'], content: [],
    metrics, template: 'editorial', privateDiagnostics })
  const engagement = { id: 'engagementPerReach', label: 'Interactions per reached account', unit: '%', value: 0,
    observedOn: exampleDate, context: 'Organic measured 30-day window', window: { days: 30, endExclusive: exampleDate, scope: 'organic' } }
  const followers = { id: 'followers', label: 'Followers', unit: 'followers', value: 120_000, observedOn: exampleDate, context: 'Dated account count' }
  const project = (metrics, asOf = exampleDate, privateDiagnostics) => {
    const release = profile(metrics, privateDiagnostics)
    return comparisonDirectory(discoveryRows(brand, marketplaceCreators, release, verifiedCreatorProfile, asOf), verifiedCreatorProfile.id, release)
  }
  const shared = project([followers, engagement])
  const membership = list('controlled', [verifiedCreatorProfile.id])
  const before = shortlistView({ brand, memberships: new Map([[membership.id, membership.creatorIds]]),
    directory: new Map([...shared].map(([id, value]) => [id, value.row])), query: '', sort: 'engagement', savedOrder: membership.creatorIds })
  assert.equal(before.find(row => row.id === verifiedCreatorProfile.id)?.values.engagement, 0)
  const revoked = project([followers])
  const after = shortlistView({ brand, memberships: new Map([[membership.id, membership.creatorIds]]),
    directory: new Map([...revoked].map(([id, value]) => [id, value.row])), query: '', sort: 'engagement', savedOrder: membership.creatorIds })
  assert.ok(after.some(row => row.id === verifiedCreatorProfile.id))
  assert.equal(after.find(row => row.id === verifiedCreatorProfile.id)?.values.engagement, undefined)
  assert.equal(resolveMemberships(membership.creatorIds, revoked).includes(verifiedCreatorProfile.id), true)
  const unpublished = comparisonDirectory(discoveryRows(brand, marketplaceCreators, null, verifiedCreatorProfile, exampleDate), verifiedCreatorProfile.id, null)
  assert.equal(resolveMemberships(membership.creatorIds, unpublished).includes(verifiedCreatorProfile.id), false)

  const asOf = exampleDate
  const previousDay = new Date(Date.parse(`${asOf}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  const start = new Date(Date.parse(`${asOf}T00:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10)
  const evidence = value => [{ metric: 'engagementPerReach', accountId: verifiedCreatorProfile.id, provenance: 'measured', value,
    observedOn: previousDay, windowStart: start, windowEndExclusive: asOf, windowDays: 30, scope: 'organic', denominator: 100, zone: 'Asia/Kolkata' }]
  const hiddenRelease = value => discloseMetrics({ ownerId: verifiedCreatorProfile.id, viewerRole: 'brand', surface: 'brand-profile',
    published: true, selected: [], evidence: evidence(value), asOf })
  const hiddenA = project(hiddenRelease(1), asOf, { c18PrivatePriority: 3 })
  const hiddenB = project(hiddenRelease(99), asOf, { c18PrivatePriority: 100 })
  const output = source => shortlistView({ brand, memberships: new Map([[membership.id, membership.creatorIds]]),
    directory: new Map([...source].map(([id, value]) => [id, value.row])), query: '', sort: 'engagement', savedOrder: membership.creatorIds })
  assert.deepEqual(output(hiddenA), output(hiddenB), 'unselected analytics and private C18 values do not affect shortlist membership, order or fields')
  assert.equal(output(hiddenA).find(row => row.id === verifiedCreatorProfile.id)?.values.engagement, undefined)
  const sharedZero = discloseMetrics({ ownerId: verifiedCreatorProfile.id, viewerRole: 'brand', surface: 'brand-profile',
    published: true, selected: ['engagementPerReach'], evidence: evidence(0), asOf })
  assert.equal(project(sharedZero).get(verifiedCreatorProfile.id)?.row.values.engagement, 0)

  const expiredDay = new Date(Date.parse(`${asOf}T00:00:00Z`) + 61 * 86_400_000).toISOString().slice(0, 10)
  const expired = project([followers, engagement], expiredDay)
  assert.equal(resolveMemberships(membership.creatorIds, expired).includes(verifiedCreatorProfile.id), true)
  const afterExpiry = output(expired)
  assert.ok(afterExpiry.some(row => row.id === verifiedCreatorProfile.id), 'expiration removes measurements without removing the durable shortlist reference')
  assert.equal(afterExpiry.find(row => row.id === verifiedCreatorProfile.id)?.values.engagement, undefined)
})

test('F23-F26 reuse current B03 brief results, B04 selection limits and B05 evaluation without a universal score', () => {
  const prepared = candidates(buildIndex(rows), null, exampleDate)
  const cohort = engagementCohort(prepared)
  const brief = normalizeBrief([{ key: 'category', mode: 'preferred', input: 'Finance' }, { key: 'language', mode: 'required', input: 'Telugu' }])
  const matches = rank(assess(prepared, brief, cohort, exampleDate))
  const matched = matches.find(row => row.id === creatorIds[0])
  assert.equal(matched?.group, 'recommended')
  assert.ok(matched.score.coverage > 0)
  assert.equal(matched.policy, 'B03.1')
  const changedBrief = normalizeBrief([{ key: 'category', mode: 'preferred', input: 'Travel' }, { key: 'language', mode: 'required', input: 'Telugu' }])
  const changedMatches = rank(assess(prepared, changedBrief, cohort, exampleDate))
  assert.notDeepEqual(changedMatches, matches, 'B03 results are recalculated from the current brief rather than reused as saved data')
  assert.ok(changedMatches.every(row => row.policy === 'B03.1' && row.asOf === exampleDate))
  const compared = creatorIds.slice(0, comparisonLimit + 1).reduce((current, id) => changeComparison(current, directory, id), [])
  assert.equal(compared.length, comparisonLimit)
  const evaluation = evaluateCreator(prepareEvaluation(brand, directory, exampleDate), creatorIds[0], brand, exampleDate)
  assert.ok(evaluation)
  assert.equal('overallScore' in evaluation, false)
  assert.equal('qualityScore' in evaluation, false)
  const persisted = list('campaign', [creatorIds[0]], { campaignId: activeCampaign?.id ?? null })
  assert.ok(directory.has(persisted.creatorIds[0]))
  assert.equal(persisted.brandId, brand)
  assert.equal('matchingScore' in persisted, false)
  assert.equal('evaluation' in persisted, false)
})

test('F27-F30 bounded bulk additions are atomic, duplicate-safe and lifecycle-neutral', () => {
  const current = list('bulk', [creatorIds[0]])
  const duplicate = addToShortlist(current, [creatorIds[0], creatorIds[1], creatorIds[1]], brand, [current], directory, campaigns)
  assert.deepEqual(duplicate, { status: 'applied', added: 1, creatorIds: [creatorIds[0], creatorIds[1]] })
  const rejected = addToShortlist(current, [creatorIds[1], 'invalid-target'], brand, [current], directory, campaigns)
  assert.deepEqual(rejected, { status: 'invalid' })
  assert.deepEqual(addToShortlist(current, Array(501).fill(creatorIds[1]), brand, [current], directory, campaigns), { status: 'invalid' })
  assert.equal(removeFromShortlist(current, Array(501).fill(creatorIds[0]), brand, [current]), null)
  const general = saveGeneralCreator([creatorIds[0]], creatorIds[0], brand, directory)
  assert.deepEqual(general, { status: 'applied', added: 0, creatorIds: [creatorIds[0]] })
  assert.deepEqual(removeGeneralCreators([creatorIds[0], creatorIds[1]], [creatorIds[0]], brand), [creatorIds[1]])
  assert.deepEqual(removeGeneralCreators([creatorIds[0]], ['invalid target'], brand), null)
  assert.equal(removeGeneralCreators([creatorIds[0]], Array(501).fill(creatorIds[0]), brand), null)
  assert.deepEqual(current.creatorIds, [creatorIds[0]])
  assert.equal('applicationStatus' in current, false)
  assert.equal('invitationStatus' in current, false)
  assert.equal('collaborationStatus' in current, false)
})

test('F31-F33 sanitized storage is Brand-keyed and cannot import another Brand collection', () => {
  const stored = {
    [brand]: [list('good', [creatorIds[0]]), list('forged', [creatorIds[1]], { brandId: 'UrbanLeaf Studio' })],
    'UrbanLeaf Studio': [list('urban', [creatorIds[2]], { brandId: 'UrbanLeaf Studio' })],
  }
  const clean = cleanShortlists(stored, [brand, 'UrbanLeaf Studio'], campaigns)
  assert.deepEqual(clean[brand].map(row => row.id), ['good'])
  assert.deepEqual(clean['UrbanLeaf Studio'].map(row => row.id), ['urban'])
  assert.deepEqual(clean['Unknown Brand'], undefined)
  assert.deepEqual(cleanShortlists({ [brand]: [{ ...list('private', [creatorIds[0]]), c18PrivateDiagnostics: { priority: 999 } }] }, [brand], campaigns)[brand],
    [list('private', [creatorIds[0]])], 'unknown private fields are discarded at the B06 storage boundary')
})

test('F31 B01 aggregates named memberships and application shortlist status using distinct creators', () => {
  const lists = [list('one', [creatorIds[0], creatorIds[1], creatorIds[1]]), list('foreign', [creatorIds[2]], { brandId: 'UrbanLeaf Studio' })]
  const ids = brandDashboardShortlistIds(brand, [creatorIds[0], creatorIds[0]], lists)
  assert.deepEqual(ids, [creatorIds[0], creatorIds[1]])
  const application = { id: 'b06-shortlisted-application', campaignId: activeCampaign.id, campaign: activeCampaign.title,
    brand, creatorId: creatorIds[2], creator: 'Creator Three', rate: 5000, status: 'Shortlisted', stageHistory: [] }
  const dashboard = projectBrandDashboard({ brandId: brand, asOfDate: exampleDate, campaigns: [activeCampaign], applications: [application],
    collaborations: [], savedCreatorIds: ids, knownCreatorIds: creatorIds })
  assert.equal(dashboard.summary.shortlistedCreators.value, 3)
  assert.equal(dashboard.summary.shortlistedCreators.availability, 'available')
})

test('F34 large membership workloads preserve uniqueness, ownership and aggregate counts', () => {
  const ids = Array.from({ length: 10_000 }, (_, i) => `creator-${i}`)
  const largeDirectory = new Map(ids.map(id => [id, {}]))
  let current = list('large')
  let firstAdded = 0
  for (let offset = 0; offset < ids.length; offset += 500) {
    const batch = ids.slice(offset, offset + 500)
    const result = addToShortlist(current, batch, brand, [current], largeDirectory, campaigns)
    assert.equal(result.status, 'applied')
    firstAdded += result.added
    current = { ...current, creatorIds: result.creatorIds }
  }
  assert.equal(firstAdded, 10_000)
  let retriedAdded = 0
  for (let offset = 0; offset < ids.length; offset += 500) {
    const result = addToShortlist(current, ids.slice(offset, offset + 500), brand, [current], largeDirectory, campaigns)
    assert.equal(result.status, 'applied')
    retriedAdded += result.added
    current = { ...current, creatorIds: result.creatorIds }
  }
  assert.equal(retriedAdded, 0)
  assert.equal(new Set(current.creatorIds).size, 10_000)
  assert.deepEqual(shortlistSummary(new Map([['saved', current.creatorIds]]), largeDirectory),
    { availability: 'available', memberships: 10_000, distinctCreators: 10_000 })
})

test('campaign collections require an existing active Brand campaign and canonical owner on reload', () => {
  const created = createShortlist({ brand, name: '  Finance   Q1 ', campaignId: activeCampaign.id, campaigns, current: [] })
  assert.ok(created)
  assert.equal(created.name, 'Finance Q1')
  assert.equal(created.brandId, brand)
  const restored = cleanShortlists({ [brand]: [created] }, [brand], campaigns)[brand]
  assert.deepEqual(restored, [created])
  assert.equal(createShortlist({ brand, name: ' finance q1 ', campaignId: activeCampaign.id, campaigns, current: [created] }), null)
})

