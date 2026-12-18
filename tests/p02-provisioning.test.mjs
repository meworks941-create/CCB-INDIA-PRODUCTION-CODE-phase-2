import test from 'node:test'
import assert from 'node:assert/strict'
import {provisioningStep} from '../scripts/p02-reconcile.mjs'
const row={email:'creator01@example.com',operation:'unique-operation',state:'creating'}
const existing={email:row.email,operation:row.operation,id:'existing'}
test('interrupted registration reconciles both provider outcomes',()=>{
 assert.equal(provisioningStep(row,undefined),'create')
 assert.equal(provisioningStep(row,existing),'recover')
})
test('duplicate registration validates the existing reserved identity',()=>{
 assert.equal(provisioningStep({...row,state:'created',id:existing.id},existing),'verify')
 assert.throws(()=>provisioningStep({...row,state:'created',id:existing.id},undefined))
 assert.throws(()=>provisioningStep(row,{...existing,operation:'another-provisioner'}))
})
