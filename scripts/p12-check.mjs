import {run,subject,one,owner} from './p12-internal.mjs'
import assert from 'node:assert/strict'
await run(async function probe(db){
 for(let i=0;i<10;i++){
  await subject(db,i)
  const view=await one(db,'select ccb_private.p14_read($1) result',owner(i))
  assert.equal(view.scope.status,'free')
  assert.equal(view.offers.length,2)
 }
 console.log('10 explicit Free heads and 6 controlled offers checked')
})

