import test from 'node:test'
import assert from 'node:assert/strict'
import {committedDecision,allowedDecisions} from '../lib/foundation/social-model.ts'
import {metricRegistry,metricIds} from '../lib/portfolio-disclosure.ts'
import {scopeFacts,mediaIndex} from '../lib/instagram/measurements.ts'
import {commercialInstagramDisclosure} from '../lib/release-scope.ts'
import {readFile} from 'node:fs/promises'
const row={target:'internal',pair_version:'3',version:'9007199254740993',decision:'requested',name:'Member'}
test('F02 request confirmation preserves exact revision and exposes only the next permitted actions',()=>{
 const result=committedDecision(row,row,'rejected')
 assert.equal(result.version,'9007199254740994')
 assert.deepEqual(allowedDecisions('creator',result.decision),[])
 assert.deepEqual(allowedDecisions('brand',result.decision),['requested'])
 assert.equal(row.decision,'requested')
 assert.equal(result.name,row.name)
})
test('F02 delayed acknowledgement cannot overwrite another recipient, reconnection or revoked permission',()=>{
 for(const override of [{target:'peer'},{pair_version:'4'},{version:'9007199254740995'},{decision:'revoked'}]){
  const latest={...row,...override}
  assert.equal(committedDecision(latest,row,'approved'),latest)
 }
 assert.equal(commercialInstagramDisclosure,false)
})
test('F02 switches cover each approved disclosure family without duplicate categories or unlabeled choices',()=>{
 const groups=new Set(metricIds.map(id=>metricRegistry[id].group))
 assert.deepEqual([...groups].sort(),['Audience','Content','Engagement','Profile'])
 assert.equal(new Set(metricIds.map(id=>metricRegistry[id].label)).size,17)
 assert.ok(metricIds.every(id=>metricRegistry[id].definition.trim()))
})
test('F02 permission invalidations contain no decisions, participant keys or message bodies in payloads',async()=>{
 const sql=await readFile(new URL('../database/increments/20261217006500_f02_permission_refresh.sql',import.meta.url),'utf8')
 assert.equal(sql.match(/perform realtime.send/g)?.length,1)
 assert.match(sql,/realtime.send\('\{\}'::jsonb,'invalidate','ccb-network:'\|\|recipient::text,true\)/)
 assert.match(sql,/not new.disclose_reads or old.through_sequence=new.through_sequence/)
 assert.match(sql,/no_pair_block/)
 assert.match(sql,/r.revision=d.relationship_revision/)
 assert.match(sql,/revoke all on function/)
})
test('F02 unrelated eligible accounts use identical page policies, retaining zero without a shared owner association',()=>{
 for(const ref of ['657821','95135524','513']){
  const row={ref,format:'image',group:'shared',key:'like_count',value:0,end:'2026-12-12T00:00:00Z'}
  const data=scopeFacts([row],'Content Analytics')
  assert.equal(data[0].value,0)
  assert.notEqual(data[0].ref,ref)
  assert.equal(mediaIndex([row],new Set([ref])).size,0)
  for(const page of ['Creator Comparison','Discover Creators','Discover Brands','Settings','Overview','Growth Forecast'])assert.deepEqual(scopeFacts([row],page),[])
 }
})
import {refreshQueue} from '../lib/foundation/refresh-queue.ts'
test('F02 overlapping permission invalidations collapse into one trailing read without starving the panel',async()=>{
 const received=[],release=[]
 const queue=refreshQueue(()=>new Promise(resolve=>release.push(resolve)),value=>received.push(value))
 const work=queue.refresh()
 for(let n=0;n<100;n++)void queue.refresh()
 assert.equal(release.length,1)
 release[0]('requested')
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(release.length,2)
 release[1]('withdrawn')
 await work
 assert.deepEqual(received,['requested','withdrawn'])
})
test('F02 cancelled permission reads cannot revive an earlier workspace or overwrite a mutation',async()=>{
 let finish
 const received=[]
 const queue=refreshQueue(()=>new Promise(resolve=>{finish=resolve}),value=>received.push(value))
 const work=queue.refresh()
 queue.dispose()
 finish('approved')
 await work
 assert.deepEqual(received,[])
 const denied=refreshQueue(async()=>{throw Error('denied')},value=>received.push(value))
 await denied.refresh()
 assert.deepEqual(received,[null])
})
