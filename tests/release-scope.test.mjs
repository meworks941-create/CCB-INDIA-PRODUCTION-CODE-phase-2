import assert from 'node:assert/strict'
import test from 'node:test'
import { isReleasedWorkspacePage, releaseScope } from '../lib/release-scope.ts'
import { engine, initialSubscription } from '../lib/entitlements/local.ts'

test('release scope blocks publishing history and advertising pages while retaining planning and review', () => {
  for (const name of ['Published Content', 'Meta ads', 'Partnership ads', 'Partnership ads & actions']) {
    assert.equal(isReleasedWorkspacePage(name), false, name)
  }
  for (const name of ['Content Studio', 'Drafts', 'Content Calendar', 'Posting Intelligence', 'Content Approvals', 'Collaborations']) {
    assert.equal(isReleasedWorkspacePage(name), true, name)
  }
  assert.equal(releaseScope.instagramPublishing, false)
  assert.equal(releaseScope.googleSignIn, false)
})

test('workspace entitlement enforcement excludes advertising even for an authorized Pro principal', () => {
  for (const workspace of ['creator', 'brand', 'agent']) {
    const owner = { workspace, id: 'release-test-owner' }
    const scope = {
      principal: { owner, authorized: true, actor: 'release-test-actor' },
      state: { ...initialSubscription(owner), plan: workspace + '-pro', status: 'active', start: 0, end: 2000 },
      now: 1000,
    }
    for (const id of ['FUN-033', 'FUN-034']) {
      assert.equal(engine.decide(scope, id).allowed, false)
      assert.equal(engine.project(scope).some(row => row.id === id), false)
    }
  }
})
