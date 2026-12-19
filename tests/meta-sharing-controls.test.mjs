import test from 'node:test'
import assert from 'node:assert/strict'
import {metricIds} from '../lib/portfolio-disclosure.ts'
import {primarySharing,otherSharing,groupSelection,editSharing} from '../lib/portfolio-sharing-controls.ts'

test('Two primary controls cover only the requested, authorized dimensions',()=>{
 assert.deepEqual(primarySharing.map(row=>row.name),['My Performance','My Audience'])
 assert.deepEqual(primarySharing[0].ids,['reach','views','likes','comments','shares','saves'])
 assert.deepEqual(primarySharing[1].ids,['audienceAges','audienceCities','audienceCountries'])
 const all=[...primarySharing,otherSharing].flatMap(row=>row.ids)
 assert.equal(all.length,17)
 assert.deepEqual(all.sort(),[...metricIds].sort())
})
test('A partial permission remains custom. One switch cannot expand the other or edit any advanced field',()=>{
 const initial=['reach','audienceCities','followers','completedCollaborations']
 const [performance,audience]=primarySharing
 const current=new Set(initial)
 assert.deepEqual(groupSelection(performance,current),{count:1,all:false,mixed:true})
 assert.deepEqual(groupSelection(audience,current),{count:1,all:false,mixed:true})
 const values=edits=>metricIds.filter(id=>edits.get(id)??initial.includes(id)).sort()
 const disabled=editSharing(new Map(),initial,performance.ids,false)
 assert.deepEqual(values(disabled),initial.slice(1).sort())
 const audienceOn=editSharing(disabled,initial,audience.ids,true)
 assert.deepEqual(values(audienceOn),[...audience.ids,'followers','completedCollaborations'].sort())
 assert.deepEqual(values(disabled),initial.slice(1).sort())
 assert.deepEqual(values(editSharing(disabled,initial,['reach'],true)),[...initial].sort())
})
