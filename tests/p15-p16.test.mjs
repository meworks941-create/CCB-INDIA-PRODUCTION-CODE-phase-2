import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {destinations,filterValid,validInstruction} from '../lib/notifications/canonical.ts'
import {policies,categories,optionalCategories} from '../lib/notifications/policy.ts'
import {jobTypes} from '../lib/notifications/jobs.ts'
import {authenticatedPages} from '../lib/foundation/workspace-navigation.ts'
import {retryDelay,Instagram} from '../lib/instagram/provider.ts'
import {cycle} from '../scripts/p15-worker.mjs'
const read=path=>readFile(path,'utf8')
const deadline=await read('database/increments/20261213004600_p16_deadlines.sql')
const sql=await read('database/increments/20261213004500_p15_notifications.sql')
test('P15 mandatory channels cannot be disabled or accepted by a forged preference',()=>{
 for(const category of categories)assert.equal(validInstruction({cmd:'preference',category,enabled:false,seq:'0'}),optionalCategories.includes(category))
 for(const enabled of [null,'true',1])assert.equal(validInstruction({cmd:'preference',category:'campaign',enabled,seq:'2'}),false)
 assert.deepEqual(optionalCategories,['network','campaign','intelligence'])
})
test('P15 reject invalid IDs and lossy, negative or ambiguous watermarks',()=>{
 const id=randomUUID()
 for(const cmd of ['open','read','unread']){
  assert.equal(validInstruction({cmd,id,seq:'99999999999999999'}),true)
  for(const bad of [null,undefined,'','[object Object]','*'])assert.ok(!validInstruction({cmd,id:bad,seq:'1'}))
 }
 for(const seq of [-1,1e18,'1.1','-1','01','1e6','9'.repeat(19),'','0x10'])assert.ok(!validInstruction({cmd:'all',seq}))
 assert.equal(validInstruction({cmd:'all',seq:'0'}),true)
 assert.ok(!validInstruction(null))
})
test('P15 query inputs allow bounded offsets and exactly the E11 categories',()=>{
 for(const k of [...categories,''])assert.ok(filterValid(k,true,10000))
 for(const v of [NaN,Infinity,0.5,10001,-1,'2'])assert.ok(!filterValid('',false,v))
 assert.ok(!filterValid('hidden',true,0))
 assert.ok(!filterValid('network',1,0))
})
test('P15 registry keeps isolated delivery and restricts grouping to conversation activity',()=>{
 assert.equal(Object.keys(policies).length,49)
 assert.equal(jobTypes.length,8)
 assert.equal(Object.values(policies).filter(x=>x.resource==='reminder').length,5)
 assert.deepEqual(Object.keys(policies).filter(k=>policies[k].groupMinutes),['message-received'])
 assert.equal(policies['message-received'].groupMinutes,30)
 for(const d of destinations)assert.ok(d.startsWith('Admin ')||d==='Brand access'||['creator','brand','agent'].some(side=>authenticatedPages(side).includes(d)),d)
 assert.doesNotMatch(sql,/simulate-delivery|advertising-enabled|instagram-publish'/)
})
test('P15 bound a saturated worker cycle to four batches, preserve outcome counts',async()=>{
 const calls=[]
 const result=await cycle({query:async(q,args)=>{
  assert.match(q,/p15_worker/)
  calls.push([args[0],args[3]])
  return {rows:[{result:args[0]==='dispatch'?{queued:32,recovered:1}:Array.from({length:8},(_,i)=>({ok:i>0,effects:i===1?2:0}))}]}
 }})
 assert.deepEqual(calls,[['dispatch',32],...Array(4).fill(['batch',8])])
 assert.deepEqual(result,{queued:32,recovered:1,count:32,effects:8,failed:4})
})
test('P15 empty queue stops immediately and failed claims propagate to backoff',async()=>{
 let n=0
 const db={query:async()=>({rows:[{result:++n===1?{queued:0}:[]}]})}
 assert.equal((await cycle(db)).count,0)
 assert.equal(n,2)
 await assert.rejects(()=>cycle({query:async()=>{throw Error('offline')}}),/offline/)
})
test('P15 Retry-After delta seconds and dates survive provider error sanitization',async()=>{
 assert.equal(retryDelay('90'),90)
 assert.equal(retryDelay('Thu, 01 Jan 1970 00:01:00 GMT',500),60)
 for(const bad of [null,'bad','0','Thu, 01 Jan 1970 00:01:00 GMT'])assert.equal(retryDelay(bad),undefined)
 const api=new Instagram(async()=>new Response('private body',{status:429,headers:{'retry-after':'180'}}))
 await assert.rejects(()=>api.identity('controlled'),e=>e.kind==='rate-limited'&&e.retryAfter===180&&!e.message.includes('private body'))
})
test('P15 consumer effects are receipt checked under a scope lock and stale writes are fenced',()=>{
 const notify=sql.slice(sql.indexOf('create function ccb_private.p15_notify'),sql.indexOf('create function ccb_private.p15_wake'))
 assert.match(notify,/for update;[\s\S]+if exists\(select from event_consumer_receipts[\s\S]+update notifications/)
 assert.match(sql,/sort_sequence<=watermark/)
 assert.match(sql,/assert_live_job_claim[\s\S]*p15_notify\(e\)[\s\S]*finish_job/)
 assert.match(sql,/current_admin_permission\('events.replay'\)[\s\S]*state=expected and generation=gen/)
})
test('P15 timeout and reminder handlers verify current evidence without allowing external execution',()=>{
 assert.match(sql,/source_kind='platform' and lifecycle='completed' and completed_at\+interval '14 days'/)
 assert.match(sql,/b.published_at is null[\s\S]*completion_event_id/)
 assert.match(sql,/q.audience_ref=d.audience and d.due<=statement_timestamp/)
 assert.match(sql,/lifecycle='unpaid' and not exists\(select from collection_applications/)
 const fix=deadline
 assert.match(fix,/23:59/)
 assert.match(fix,/accepting_participant_id=p/)
})

test('P16 candidate reporting cannot delete source evidence or replay records',()=>{
 const retention=sql.slice(sql.indexOf('create function ccb_private.p15_retention'),sql.indexOf('create function ccb_private.p15_worker'))
 assert.match(retention,/'dryRun',true/)
 assert.equal(retention.match(/limit 100/g)?.length,6)
 assert.doesNotMatch(retention,/\b(delete|update|truncate|drop)\b/i)
})
test('P16 authenticated entry points cannot fall through to local inbox, demo data or an empty commercial projection',async()=>{
 for(const page of ['authenticated-workspace-pages','canonical-notifications','identity-workspace','verified-workspace']){
  const s=await read('components/ccb/'+page+'.tsx')
  assert.doesNotMatch(s,/localStorage|sessionStorage|projectBrandDashboard\(|useNotificationBook|WorkspaceEntry/)
 }
 assert.match(await read('components/ccb/identity-workspace.tsx'),/page==='Notifications'&&notices.panel/)
 assert.match(await read('lib/foundation/fixture.server.ts'),/NODE_ENV === 'production'/)
})

