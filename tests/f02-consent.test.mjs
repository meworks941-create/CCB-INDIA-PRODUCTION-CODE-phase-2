import test from 'node:test'
import assert from 'node:assert/strict'
import {allowedDecisions} from '../lib/foundation/social-model.ts'
import {commercialInstagramDisclosure} from '../lib/release-scope.ts'
test('An Agent cannot request, accept or inherit analytics access',()=>{
 for(const state of ['none','requested','withdrawn','rejected','approved','revoked'])assert.deepEqual(allowedDecisions('agent',state),[])
 assert.equal(commercialInstagramDisclosure,false)
})
test('Brand owner requests are separate from Creator decisions and require a new decision after withdrawal',()=>{
 assert.deepEqual(allowedDecisions('creator','none'),[])
 assert.deepEqual(allowedDecisions('brand','none'),['requested'])
 assert.deepEqual(allowedDecisions('brand','requested'),['withdrawn'])
 assert.deepEqual(allowedDecisions('creator','requested'),['approved','rejected'])
 assert.deepEqual(allowedDecisions('creator','approved'),['revoked'])
 assert.deepEqual(allowedDecisions('brand','approved'),[])
 for(const state of ['rejected','revoked','withdrawn']){
  assert.deepEqual(allowedDecisions('creator',state),[])
  assert.deepEqual(allowedDecisions('brand',state),['requested'])
 }
})
