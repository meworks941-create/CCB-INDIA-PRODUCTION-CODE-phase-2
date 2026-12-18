import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {linkedCreators,candidatePage} from '../lib/foundation/commercial-links.ts'
import {authenticatedPages,workspaceHref} from '../lib/foundation/workspace-navigation.ts'
import {comparisonIds} from '../lib/creator-comparison/selection.ts'
import {historyModes} from '../lib/foundation/contract-history.ts'
import {deliveryComparison} from '../lib/foundation/professional.ts'
test('period changes are percentage points and publication uses only required references',()=>{
 const current={total:8,done:6,required:4,published:1},prior={total:4,done:2,required:2,published:1}
 assert.equal(deliveryComparison(current,prior,'fulfillment'),25)
 assert.equal(deliveryComparison(current,prior,'publication'),-25)
 assert.equal(deliveryComparison({...current,published:0},prior,'publication'),-50)
 for(const required of [0,-1,0.5,NaN])assert.equal(deliveryComparison(current,{...prior,required},'publication'),null)
 assert.equal(deliveryComparison({...current,done:9},prior,'fulfillment'),null)
})
const id=n=>'aaaaaaaa-1111-2222-3333-'+String(n).padStart(12,'0')
const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const increment=file=>source('database/increments/2026121300'+file+'.sql')

test('commercial links discard malformed ids, normalize before deduplication and cap a comparison',()=>{
 const params=new URLSearchParams({compare:['bad',id(1).toUpperCase(),id(1),id(2),id(3),id(4),id(5)].join(','),evaluate:'invalid'})
 const {compare,evaluate}=linkedCreators(params)
 assert.deepEqual(compare,[id(1),id(2),id(3),id(4)])
 assert.equal(evaluate,'')
 assert.deepEqual(comparisonIds(compare,new Map([[id(3),{}],[id(1),{}]])),[id(1),id(3)])
 params.set('evaluate',id(10))
 assert.equal(linkedCreators(params).evaluate,id(10))
})
test('a 501st sentinel never displaces an authorized match when pinning cross-page choices',()=>{
 const all=Array.from({length:1001},(_,n)=>id(n))
 const batch=candidatePage(all.slice(0,501),[id(0),id(500),id(600),id(600)])
 assert.equal(batch.more,true)
 assert.deepEqual(batch.ids,all.slice(0,500))
 assert.deepEqual(batch.pinned,[id(500),id(600)])
 const last=candidatePage(all.slice(1000),[id(0)])
 assert.deepEqual(last,{ids:[id(1000)],pinned:[id(0)],more:false})
 assert.equal(candidatePage(all.slice(0,500),[]).more,false)
 assert.throws(()=>candidatePage([],all.slice(0,6)))
 assert.throws(()=>candidatePage([],['not-an-id']))
})
test('all commercial destinations use shared authorized routes and a separate Creator passport',()=>{
 for(const side of ['brand','agent']){
  const pages=authenticatedPages(side)
  for(const page of ['Creator Evaluation','Campaign reporting','Creator Comparison','Budget optimizer','Saved Creators','Campaign Payments']){
   assert.ok(pages.includes(page),page)
   const url=new URL(workspaceHref(id(3),page),'https://example.test')
   assert.equal(url.searchParams.get('page'),page)
   assert.equal(url.searchParams.get('participant'),id(3))
  }
 }
 assert.equal(historyModes.Passport,'passport')
 assert.equal(historyModes['Creator CRM'],historyModes.Relationships)
 assert.equal(historyModes['Affiliate & Attribution'],historyModes['Campaign reporting'])
 assert.notEqual(historyModes.Conflicts,historyModes['Intelligence feed'])
})
test('amendment proposals are versioned, restricted to the delivery fields and preserve deadlines for instruction edits',()=>{
 const sql=increment('5100_f01_scope')
 for(const guard of ["'day','body','unit','instructions','unitRevision'",'is distinct from d.revision','coalesce(day_,d.due_date)','requirements=a.prior_requirements','a.proposed_date is distinct from a.prior_date'])assert.ok(sql.includes(guard))
 assert.doesNotMatch(sql,/update (accepted_agreements|campaign_payment_obligations|collaboration_offers)/i)
})
test('case snapshots require both reporter identities, current private note and active case, with no new trust score',()=>{
 const sql=increment('5100_f01_scope')
 for(const guard of ['reporter_account_id=ac and reporter_participant_id=p','owner_id=p and revision=ver and not archived',"w.status not in ('submitted','needs-information')",'source_revision=t.revision','Self-reported external feedback','revoke all on function'])assert.ok(sql.includes(guard))
 assert.doesNotMatch(sql,/insert into (?:collaboration_reviews|moderation_restrictions)/i)
})
test('filter history before pagination and keep selection metadata out of statement rows',()=>{
 const sql=increment('5300_f01_search')
 for(const guard of ["visibility_kind='owner'","(source_kind='subscription')=billing","at time zone 'Asia/Kolkata'",'limit 11 offset n','no_pair_block(p,f.participant_id)','limit 501 offset n'])assert.ok(sql.includes(guard))
 assert.doesNotMatch(sql,/source_ref|merchant_scope_id|provider_payload/)
 const contract=increment('5200_f01_contracts')
 assert.ok(contract.indexOf('over(partition by party)')<contract.indexOf('limit 11 offset'))
 assert.match(contract,/over\(partition by u.due_date\)/)
})
