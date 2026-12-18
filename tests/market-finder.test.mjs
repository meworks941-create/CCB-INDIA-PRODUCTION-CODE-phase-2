import assert from 'node:assert/strict'
import test from 'node:test'
import { change, ratio, performance, adjustLift, representationGap, weightedPriority, factor, direction, unit } from '../lib/market-finder/analysis.ts'
import { marketExample } from '../lib/market-finder/example.ts'
import { evaluateMarkets, explainOpportunity } from '../lib/market-finder/engine.ts'
import { confirmMarketExperiment, suggestedDates } from '../lib/market-finder/workflow.ts'
import { restoreMarkets, saveMarketReference } from '../lib/market-finder/persistence.ts'
import { commercialDemand } from '../lib/market-finder/demand.ts'
import { dayNumber, isoDay } from '../lib/growth/contracts.ts'
import { readExperiments } from '../lib/content-experiments/contracts.ts'
import { verifiedCreatorProfile } from '../lib/ccb-data.ts'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { composeMediaKit, initialPortfolioSettings, projectPortfolio, publishPortfolio } from '../lib/portfolio-projection.ts'

const asOf = '2026-12-09', now = asOf + 'T12:00:00Z', owner = verifiedCreatorProfile.id
const fixture = () => marketExample(owner, asOf, now)
const day = offset => isoDay(dayNumber(asOf) + offset)
const find = (model, name) => model.groups.flatMap(g => g.opportunities).find(r => r.choice.label === name)
const tolerance = (actual, expected) => assert.ok(typeof actual === 'number' && Math.abs(actual - expected) < 1e-9, actual + ' ≠ ' + expected)
const memory = () => {
  const data = new Map()
  return { data, getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
}
const a = (input, name = 'Bengaluru, Karnataka') => find(evaluateMarkets(input), name).audience

test('01 A03 percentage points and relative share preserve missing counts and zero references', () => {
  const signal = change({ share: .1, count: null }, { share: .15, count: null })
  tolerance(signal.points, 5)
  tolerance(signal.relativeShare, 50)
  assert.equal(signal.count, null)
  assert.equal(change({ share: 0, count: 0 }, { share: .15, count: 3 }).relativeShare, null)
})

test('02 A03 share can rise while absolute count declines in the consumer model', () => {
  const signal = a(fixture())
  tolerance(signal.share, .15)
  tolerance(signal.change.points, 5)
  tolerance(signal.change.relativeShare, 50)
  assert.equal(signal.change.count, -100)
  tolerance(signal.change.relativeCount, -10)
  assert.equal(signal.observations, 2)
  assert.equal(signal.direction, 'insufficient')
})

test('03 A03 reached versus followers requires compatible defined populations', () => {
  const x = fixture()
  const snapshot = x.audience.value.datasets[1]
  snapshot.categories[0].value = 600
  snapshot.categories[1].value = 5400
  tolerance(a(x).representation, 2)
  assert.equal(ratio(0, .2), null)
  x.audience.value.datasets[2].apiVersion = 'different'
  assert.equal(a(x).representation, null)
})

test('04 A04 robust center, even median and IQR withstand an extreme content result', () => {
  const x = performance([4, 5, 6, 7, 100], [3, 5])
  assert.deepEqual(x.current, { n: 5, median: 6, iqr: 2 })
  assert.deepEqual(x.baseline, { n: 2, median: 4, iqr: null })
  assert.equal(performance([1, 2], [0]).lift, null)
  assert.equal(performance([0], [2]).lift, -1)
})

test('05 A04 independent prior baseline retains rate differences and forbids format-dependent view pooling', () => {
  const x = fixture(), row = find(evaluateMarkets(x), 'Budget recipes')
  assert.equal(row.content.current.n, 5)
  assert.equal(row.content.baseline.n, 5)
  assert.equal(row.content.current.median, 6)
  assert.equal(row.content.baseline.median, 4)
  assert.equal(row.content.difference, 2)
  assert.equal(row.content.lift, .5)
  assert.equal(find(evaluateMarkets({ ...x, metric: 'views' }), 'Carousels').content.baseline.n, 0)
  assert.equal(find(evaluateMarkets({ ...x, scope: 'organic-and-paid' }), 'Budget recipes').content.current.n, 0)
  assert.equal(find(evaluateMarkets({ ...x, age: 24 }), 'Budget recipes').content.current.n, 0)
})

test('06 A06 adjusts using distinct posts and grades sparse favorable results as exploratory', () => {
  const sparse = adjustLift(2, .8), larger = adjustLift(12, .45)
  tolerance(sparse.factor, 2 / 7)
  tolerance(sparse.lift, .2285714285714286)
  tolerance(larger.factor, 12 / 17)
  tolerance(larger.lift, .3176470588235294)
  const topics = evaluateMarkets(fixture()).groups.find(g => g.family === 'topic').opportunities
  assert.equal(topics[0].choice.label, 'Budget recipes')
  assert.equal(topics[0].grade, 'Supported opportunity')
  assert.equal(topics.find(r => r.choice.label === 'Seasonal cooking').grade, 'Exploratory hypothesis')
})

test('07 A06/A09 sensitivity at k 2, 5 and 10 shrinks monotonically and can reverse adjusted lift ordering', () => {
  const ks = [2, 5, 10]
  const low = ks.map(k => adjustLift(2, .8, k).lift)
  const large = ks.map(k => adjustLift(12, .45, k).lift)
  assert.ok(low[0] > low[1] && low[1] > low[2] && large[0] > large[1] && large[1] > large[2])
  assert.ok(low[0] > large[0] && low[1] < large[1] && low[2] < large[2])
  assert.equal(adjustLift(2, .8, 0).lift, null)
  assert.equal(unit(.25, .5), .5)
  assert.equal(unit(-.25, .5), 0)
  assert.equal(unit(3, .5), 1)
  const fixtureOrder = ks.map(k => evaluateMarkets(fixture(), { k }).groups.find(g => g.family === 'topic').opportunities[0].choice.label)
  assert.deepEqual(fixtureOrder, Array(3).fill('Budget recipes'))
})

test('08 A05 explicit matching classification and sample produce a 20-point representation gap', () => {
  const x = fixture()
  const row = find(evaluateMarkets(x), 'Budget recipes')
  assert.equal(row.content.allocatedPosts, 5)
  assert.equal(row.content.classifiedPosts, 50)
  tolerance(row.content.allocation, .10)
  tolerance(row.content.gap, 20)
  assert.equal(row.underexplored, true)
  assert.equal(representationGap({ share: .3, dimension: 'city', definition: 'common' }, { share: .1, dimension: 'topic', definition: 'common' }), null)
  x.interest.value[0].format = 'carousel'
  assert.equal(find(evaluateMarkets(x), 'Budget recipes').content.gap, null)
})

test('09 A09 weighted priority equals 53 at 75% coverage, skipping inapplicable inputs', () => {
  const score = weightedPriority([factor('one', .8, 'supported', .4), factor('two', .6, 'supported', .35), factor('three', null, 'missing', .25),
    factor('disabled', null, 'inapplicable', 1)])
  tolerance(score.numerator, .53)
  tolerance(score.known, .75)
  tolerance(score.signal, .7066666666666667)
  tolerance(score.coverage, .75)
  tolerance(score.priority, 53)
})

test('10 A09 missing, invalid and stale applicable factors depress priority and prevent strong recommendations', () => {
  const score = weightedPriority([factor('one', 1, 'supported', .25), factor('two', null, 'missing', .25),
    factor('three', -1, 'invalid', .25), factor('four', null, 'stale', .25)])
  assert.equal(score.signal, 1)
  assert.equal(score.coverage, .25)
  assert.equal(score.priority, 25)
  const x = fixture()
  x.capabilities = undefined
  const row = find(evaluateMarkets(x), 'Budget recipes')
  assert.equal(row.grade, 'Promising, limited evidence')
  assert.equal(row.score.coverage, 1 / 3)
})

test('11 A08 counts authorized CCB categories, ignores fiction and invalid listings, reuses C12', () => {
  const x = fixture(), rows = x.demand.value.records
  rows.push(rows[0], { ...rows[0], provenance: 'fictional', campaign: { ...rows[0].campaign, id: 'fake' } },
    { ...rows[0], scope: 'unrelated', campaign: { ...rows[0].campaign, id: 'other' } },
    { ...rows[0], campaign: { ...rows[0].campaign, id: 'expired', deadline: day(-1) } },
    { ...rows[0], access: 'private', campaign: { ...rows[0].campaign, id: 'private' } })
  const result = commercialDemand(x).get('food')
  assert.equal(result.total, 20)
  assert.equal(result.campaigns, 5)
  assert.equal(result.share, .25)
  assert.equal(result.compatibilitySignal, 1)
  const lacking = fixture()
  for (const row of lacking.demand.value.records) row.campaign.requiredFormats = ['carousels']
  assert.equal(commercialDemand(lacking).get('food').compatibility, 'unconfirmed')
  const prior = { start: day(-60), end: day(-30) }
  x.demand.value.prior = prior
  x.demand.value.priorComplete = true
  rows.push({ ...rows[0], period: prior, observedOn: prior.end })
  assert.equal(commercialDemand(x).get('food').countChange, 4)
  x.identity.mode = 'account'
  assert.equal(commercialDemand(x).size, 0)
  x.demand.value.records = rows.slice(0, 20).map(row => ({ ...row, provenance: 'verified-platform' }))
  assert.equal(commercialDemand(x).get('food').share, .25)
})

test('12 A01/A02 independent marginals never generate a fabricated joint segment', () => {
  const x = fixture()
  const city = x.audience.value.datasets[1]
  city.categories[0].value = 1800
  city.categories[1].value = 4200
  assert.equal(a(x).share, .3)
  assert.equal(a(x, '18–24').share, .4)
  assert.equal(evaluateMarkets(x).groups.flatMap(g => g.opportunities).some(r => r.choice.dimension.includes('+')), false)
  x.audience.value.datasets.push({ ...city, breakdown: ['city', 'age'], unit: 'count', populationTotal: 10000, reportedTotal: 10000,
    categories: [{ label: ['Bengaluru, Karnataka', '18-24'], value: 1200 }, { label: ['Pune, Maharashtra', '25-34'], value: 8800 }] })
  assert.equal(evaluateMarkets(x).groups.flatMap(g => g.opportunities)
    .find(r => r.choice.dimension === 'city+age' && r.choice.label.includes('Bengaluru')).audience.share, .12)
})

test('13 A01 fixed-age snapshots and explicit primary classification keep distinct sampling units', () => {
  const x = fixture(), profile = x.content.value.profile
  const sample = profile.observations.find(o => o.mediaId === 'example-1')
  profile.observations.push(...Array.from({ length: 9 }, (_, i) => ({ ...sample, observation: 'lifetime', ageHours: null,
    collectedAt: day(-9 + i) + 'T00:00:00Z' })), sample)
  const result = evaluateMarkets(x)
  assert.equal(find(result, 'Budget recipes').content.current.n, 5)
  assert.equal(result.posts, 65)
  assert.equal(result.excluded['duplicate-content'], 1)
  const distinct = fixture()
  distinct.classifications = { ownerId: owner, accountId: x.identity.accountId, value: [
    { mediaId: sample.mediaId, dimension: 'language', label: 'Telugu', definition: 'explicit' },
    { mediaId: sample.mediaId, dimension: 'language', label: 'English', definition: 'explicit' },
    { mediaId: 'deleted', dimension: 'language', label: 'Korean', definition: 'explicit' },
  ] }
  assert.equal(evaluateMarkets(distinct).groups.some(g => g.family === 'language'), false)
})

test('14 A01 no eligible dated evidence yields no manufactured ranks and owner/account/provenance checks fail closed', () => {
  const x = fixture()
  x.audience.value.datasets.forEach(d => { d.collectedAt = null })
  x.content.value.profile.observations = []
  x.content.value.profile.metadata = []
  x.demand.value.records = []
  assert.deepEqual(evaluateMarkets(x).groups, [])
  const full = fixture()
  assert.deepEqual(evaluateMarkets({ ...full, actorId: 'someone-else' }).groups, [])
  assert.deepEqual(evaluateMarkets({ ...full, role: 'brand' }).groups, [])
  assert.deepEqual(evaluateMarkets({ ...full, identity: { ...full.identity, mode: 'account' } }).groups, [])
  const disconnected = evaluateMarkets({ ...full, connected: false })
  assert.equal(disconnected.available.audience, false)
  assert.equal(disconnected.available.content, false)
})

test('15 A07 overlapping observations are skipped, consistent histories use sequential compatible periods', () => {
  const x = fixture()
  const current = x.audience.value.datasets[2]
  x.audience.value.datasets = [current, { ...current, periodStart: day(-18), periodEnd: day(-11), collectedAt: day(-11) + 'T00:00:00Z' }]
  assert.equal(a(x).change, null)
  const make = (start, stop, n) => ({ ...current, periodStart: day(start), periodEnd: day(stop), collectedAt: day(stop) + 'T00:00:00Z',
    categories: [{ ...current.categories[0], value: n }, { ...current.categories[1], value: 1000 - n }] })
  x.audience.value.datasets.push(make(-21, -14, 160), make(-28, -21, 140))
  assert.equal(a(x).direction, 'rising')
  tolerance(a(x).change.points, 4)
  assert.equal(direction([1, 2, 1]), 'mixed')
  const invalid = fixture()
  invalid.audience.value.datasets[1].categories[0].value = Infinity
  invalid.audience.value.datasets[0].collectedAt = day(2) + 'T00:00:00Z'
  assert.equal(a(invalid).population, 'reached')
})

test('16 A10 UI consumer, C09 confirmation, persistence, privacy and stale-evidence lifecycle', () => {
  const x = fixture()
  const y = evaluateMarkets(x)
  const row = find(y, 'Budget recipes')
  const copy = explainOpportunity(row, x)
  assert.match(copy.reason, /6% versus 4%/)
  assert.match(copy.facts.join(' '), /\+2 percentage points/)
  assert.equal(row.experiment.dimension, 'category')
  const dates = suggestedDates(asOf)
  assert.equal(confirmMarketExperiment(x, row.id, false, undefined, dates).ok, false)
  const decision = confirmMarketExperiment(x, row.id, true, undefined, dates)
  assert.equal(decision.ok, true)
  assert.equal(readExperiments(decision.state)[0].account, x.identity.accountId)
  assert.equal(confirmMarketExperiment(x, row.id, true, decision.state, dates).created, false)
  const store = memory()
  saveMarketReference(store, x.identity, owner, row.id, 'saved', decision.entry.id)
  assert.deepEqual(restoreMarkets(store, x.identity, owner).get(row.id), { id: row.id, state: 'saved', experimentId: decision.entry.id })
  assert.equal(restoreMarkets(store, x.identity, 'wrong-owner').size, 0)
  assert.equal(restoreMarkets(store, { ...x.identity, accountId: 'elsewhere' }, owner).size, 0)
  assert.doesNotMatch([...store.data.values()][0], /median|observations|priority/)
  const later = { ...x, asOf: day(65), now: day(65) + 'T12:00:00Z' }
  assert.deepEqual(evaluateMarkets(later).groups, [])
  assert.equal(confirmMarketExperiment(later, row.id, true, decision.state, suggestedDates(later.asOf)).ok, false)
  const key = [...store.data.keys()][0]
  store.data.set(key, '{bad')
  assert.equal(restoreMarkets(store, x.identity, owner).size, 0)
  const policy = initialPortfolioSettings(owner)
  const published = publishPortfolio(initialPortfolio, policy, { id: owner, handle: verifiedCreatorProfile.handle }, [])
  assert.equal(published.ok, true)
  const projected = projectPortfolio({ profile: { ...published.value, c17: y }, policy, expectedOwnerId: owner,
    viewerRole: 'brand', surface: 'brand-profile', evidence: [], collaborations: [], asOf })
  assert.ok(projected)
  const mediaKit = composeMediaKit(projected, projected.sections.map(s => s.id), [])
  assert.doesNotMatch(JSON.stringify([projected, mediaKit]), /Budget recipes|Seasonal cooking|market-finder-example|compatibilitySignal|priority/)
})

test('17 indexed batch: thousands of mixed observations, duplicates, sorting and exact baseline complements', () => {
  const x = fixture(), profile = x.content.value.profile
  const originals = [...profile.observations], metas = [...profile.metadata]
  for (let i = 0; i < 2200; i++) {
    const j = i % originals.length
    const mediaId = 'mix-' + i
    const account = i % 4 ? x.identity.accountId : 'foreign-account'
    const meta = { ...metas[j], mediaId, account }
    const obs = { ...originals[j], mediaId, account }
    profile.metadata.push(meta)
    profile.observations.push(obs)
    if (i % 6 === 0) profile.observations.push(obs)
    if (i % 17 === 0) profile.observations.push({ ...obs, provider: 'unsupported' })
  }
  const forward = evaluateMarkets(x)
  profile.metadata.reverse()
  profile.observations.reverse()
  const backward = evaluateMarkets(x)
  assert.deepEqual(forward, backward)
  assert.equal(forward.posts, 1715)
  assert.equal(forward.excluded['content-definition-mismatch'], 130)
  assert.ok(forward.excluded['duplicate-content'] > 100)
  assert.equal(find(forward, 'Budget recipes').content.baseline.median, 4)
  assert.equal(find(forward, 'Budget recipes').content.current.median, 6)
  const expected = 5 + Array.from({ length: 2200 }, (_, i) => i).filter(i => i % 4 !== 0 && i % 65 >= 5 && i % 65 < 10).length
  assert.equal(find(forward, 'Budget recipes').content.baseline.n, expected)
})

test('18 A01/A07 honor provider withdrawal, partial denominators and explicit calendar constraints', () => {
  const x = fixture()
  const latest = x.audience.value.datasets[1]
  x.audience.value.datasets[1] = { ...latest, categories: [], availability: 'provider-withheld' }
  assert.equal(a(x).population, 'reached')
  assert.equal(a(x).representation, null)
  const y = fixture()
  y.audience.value.datasets = [{ ...latest, completeness: 'top-n', reportedTotal: null, populationTotal: null, categories: latest.categories.slice(0, 1) }]
  assert.equal(a(y).share, null)
  assert.equal(a(y).count, 900)
  assert.deepEqual(evaluateMarkets({ ...y, asOf: day(1) }).groups, [])
  const ambiguous = fixture()
  ambiguous.audience.value.datasets[1].categories = [{ label: 'Bengaluru, Karnataka', value: 500 },
    { label: 'bengaluru, karnataka', value: 400 }, { label: 'Pune, Maharashtra', value: 5100 }]
  assert.equal(evaluateMarkets(ambiguous).excluded['ambiguous-audience-category'], 1)
  assert.equal(a(ambiguous).population, 'reached')
  ambiguous.audience.value.datasets[1].collectedAt = '2026-11-31T00:00:00Z'
  assert.equal(evaluateMarkets(ambiguous).excluded['invalid-audience-date'], 1)
})

test('19 A04/A07 topic trends use distinct covered windows and language needs a real content association', () => {
  const x = fixture(), profile = x.content.value.profile
  const [meta] = profile.metadata, [obs] = profile.observations
  for (const [offset, value] of [[-55, 2], [-35, 4]]) for (let i = 0; i < 3; i++) {
    const mediaId = 'trend-' + offset + '-' + i
    const collectedAt = day(offset + 7) + 'T00:00:00Z'
    profile.metadata.push({ ...meta, mediaId, publishedAt: day(offset) + 'T00:00:00Z', collectedAt })
    profile.observations.push({ ...obs, mediaId, collectedAt, metrics: { ...obs.metrics, totalInteractions: value } })
  }
  x.classifications = { ownerId: owner, accountId: x.identity.accountId, value: [
    ...profile.metadata.slice(0, 5).map(row => ({ mediaId: row.mediaId, dimension: 'language', label: 'English', definition: 'declared-post-language' })),
    ...profile.metadata.slice(5, 10).map(row => ({ mediaId: row.mediaId, dimension: 'language', label: 'Telugu', definition: 'declared-post-language' })),
  ] }
  const result = evaluateMarkets(x)
  const topic = find(result, 'Budget recipes').content
  assert.deepEqual(topic.topicTrend.periods.map(p => p.median), [2, 4, 6])
  assert.equal(topic.topicTrend.direction, 'rising')
  assert.equal(topic.baseline.n, 5)
  const language = find(result, 'English')
  assert.equal(language.choice.dimension, 'language')
  assert.equal(language.content.lift, 0.5)
  assert.equal(language.capability, 1)
  const explore = evaluateMarkets({ ...x, content: undefined, interests: [{ family: 'language', dimension: 'language', label: 'Telugu' }] })
  assert.equal(find(explore, 'Telugu').grade, 'Exploratory hypothesis')
  assert.equal(find(explore, 'Telugu').score.priority, null)
})
