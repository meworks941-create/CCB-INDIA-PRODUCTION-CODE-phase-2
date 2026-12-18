import assert from 'node:assert/strict'
import test from 'node:test'
import { pageIndex } from '../lib/entitlements/catalog.ts'
import { isReleasedWorkspacePage } from '../lib/release-scope.ts'
import { commercialIntelligenceTab, commercialIntelligenceTabs, workspacePage } from '../lib/participants/commercial-navigation.ts'

test('commercial deep links preserve access parity and ignore a different participant in the URL', () => {
  for (const page of pageIndex.brand.keys()) {
    const brand = workspacePage('brand', 'brand', page)
    const agent = workspacePage('agent', 'agent', page)
    assert.equal(brand, agent, page)
    assert.equal(workspacePage('agent', 'brand', page), 'Overview')
    assert.equal(workspacePage('brand', 'agent', page), 'Overview')
    if (!isReleasedWorkspacePage(page)) assert.equal(agent, 'Overview', page)
  }
  assert.equal(workspacePage('creator', 'creator', 'Discover Creators'), 'Overview')
  assert.equal(workspacePage('agent', 'agent', 'Creator matching'), 'Recommended Creators')
})

test('commercial intelligence links resolve to the shared tabs and can never resolve a deferred ad tab', () => {
  for (const tab of commercialIntelligenceTabs) {
    assert.equal(commercialIntelligenceTab(tab), isReleasedWorkspacePage(tab) ? tab : undefined)
  }
  assert.equal(commercialIntelligenceTab('Campaign Analytics'), 'Health monitor')
  assert.equal(commercialIntelligenceTab('Campaign reporting'), 'Health monitor')
  assert.equal(commercialIntelligenceTab('Campaign Planner'), 'Budget optimizer')
  assert.equal(commercialIntelligenceTab('Creator CRM'), 'Relationships')
  assert.equal(commercialIntelligenceTab('Reports & Finance'), 'Campaign finance')
  assert.equal(commercialIntelligenceTab('toString'), undefined)
})
