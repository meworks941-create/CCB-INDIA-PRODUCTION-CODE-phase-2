import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {indiaDay,monthRange,rupees,toMinor,tools} from '../lib/foundation/professional.ts'
import {authenticatedPages} from '../lib/foundation/workspace-navigation.ts'

test('professional amounts convert decimal strings without floating point roundoff',()=>{
 for(const [input,expected] of [['0','0'],['0.01','1'],['10.1','1010'],['999999999999.99','99999999999999']]){
  assert.equal(toMinor(input),expected)
  assert.equal(toMinor(rupees(expected)),expected)
 }
 assert.equal(rupees(String(BigInt(toMinor('525'))-BigInt(toMinor('525.43')))),'-0.43')
 assert.equal(rupees('9999999999999999999'),'99999999999999999.99')
})
import {trackKey,savedAnchor} from '../lib/improvements/tracking.ts'
test('saved finding anchors cannot cross connection generations or accept inverted periods',()=>{
 const window={start:'2026-12-01',end:'2026-12-08'}
 const key=trackKey('current',5,window)
 assert.deepEqual(savedAnchor(key,5),{id:'current',window})
 assert.equal(savedAnchor(key,6),null)
 assert.equal(savedAnchor('legacy',5),null)
 assert.equal(savedAnchor(trackKey('bad',5,{start:window.end,end:window.start}),5),null)
})
test('Creator country and action preference consumers retain the owner revision on reload',()=>{
 const action=source('app/instagram/actions.ts')
 const gate=action.split('\n').find(l=>l.includes('value.preferences=null'))
 for(const view of ['Notifications','Audience Intelligence','Weekly plan','Posting Intelligence'])assert.ok(gate.includes("'"+view+"'"))
 const ui=source('components/ccb/instagram-workspace.tsx')
 assert.match(ui,/save\('countries'.*data.preferences\?\.revision/)
 assert.match(ui,/save\('action-groups'.*data.preferences\?\.revision/)
})
test('prior settings history stores no provider values and denies direct table grants',()=>{
 const sql=source('database/increments/20261213005000_f01_history.sql')
 assert.match(sql,/old.revision<>new.revision/)
 assert.match(sql,/revoke all on ccb_private.report_setting_revisions/)
 assert.match(sql,/s.owner_id=p/)
 assert.match(sql,/p10_active\(p\) is null/)
 assert.doesNotMatch(sql,/account_observations|media_observation_sets/)
})

import {followerHistory} from '../lib/instagram/observation-history.ts'
import {commercialInstagramDisclosure} from '../lib/release-scope.ts'
test('snapshot history uses differences and does not interpolate duplicates, missing or future evidence',()=>{
 const now=Date.parse('2026-12-13T10:00Z')
 const row=(day,value)=>({key:'followers_count',value,at:'2026-12-'+day+'T10:00Z',collected:'2026-12-'+day+'T10:01Z'})
 const out=followerHistory([row(11,12),row(10,14),row(10,14),row(12,15),row(12,16),row(14,18),row('08',0),row('09',null),{...row(11,8),key:'reach'}],now)
 assert.deepEqual(out.map(x=>[x.value,x.change]),[[null,null],[12,-2],[14,null],[null,null],[0,null]])
})
test('commercial disclosure hold covers every external projection and preserves revocation',()=>{
 assert.equal(commercialInstagramDisclosure,false)
 const commercial=source('app/commercial/actions.ts')
 assert.match(commercial,/commercialInstagramDisclosure&&current.length/)
 assert.match(commercial,/row.followers=null;row.observed=null/)
 assert.match(source('app/instagram/actions.ts'),/enabled&&!commercialInstagramDisclosure/)
 assert.match(source('app/social/portfolio-actions.ts'),/commercialInstagramDisclosure&&permits/)
})
test('commercial exports reauthorize and use a bounded aggregate without private payloads',()=>{
 const sql=source('database/increments/20261213004900_f01_reports.sql')
 assert.match(sql,/k.owner_participant_id=p and k.id=c/)
 assert.match(sql,/d.mandatory and d.state<>'cancelled'/)
 assert.match(sql,/d.due_date <@ cfg.date_filter/)
 assert.match(sql,/revision=expected/)
 assert.doesNotMatch(sql,/immutable_profile_snapshot|instagram_|feedback|private_reason/)
 assert.match(source('app/professional/actions.ts'),/if\(download\)await requireFeature\(db,workspace,'Export'\)/)
 assert.match(source('components/ccb/delivery-report.tsx'),/JSON.stringify\(live.report\)!==JSON.stringify\(r\)/)
})
test('Agent inherits all commercial pages and adds discovery',()=>{
 const agent=new Set(authenticatedPages('agent'))
 for(const page of authenticatedPages('brand'))assert.ok(agent.has(page),page)
 assert.ok(agent.has('Discover Brands'))
})
test('money rejects negative, exponent, oversize, malformed and fractional paise',()=>{
 for(const bad of ['','10.','00','+1','-2','NaN',' 3','3.100','1e3','1000000000000','1,23'])assert.throws(()=>toMinor(bad))
})
test('India reporting periods cross UTC boundaries and year changes',()=>{
 assert.equal(indiaDay(new Date('2026-12-31T18:29:59Z')),'2026-12-31')
 const jan=new Date('2026-12-31T18:30:00Z')
 assert.deepEqual(monthRange(false,jan),['2027-01-01','2027-01-31'])
 assert.deepEqual(monthRange(true,jan),['2026-12-01','2026-12-31'])
 assert.deepEqual(monthRange(true,new Date('2024-03-31T12:00Z')),['2024-02-01','2024-02-29'])
})
test('professional tools resolve against actual participant entitlements',()=>{
 for(const side of ['creator','brand','agent']){
  const pages=authenticatedPages(side)
  for(const [kind,page] of Object.entries(tools)){
   if(kind==='amendment'||(side==='creator'?kind!=='brief':kind==='brief'))assert.ok(pages.includes(page),page)
  }
  assert.ok(!pages.includes('Publishing'))
 }
})
const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
test('delivery amendment requires counterparty and still-current unit, protects contracted money',()=>{
 const sql=source('database/increments/20261213004700_f01_product.sql')
 assert.match(sql,/a\.proposer=p.*withdraw.*a\.proposed_by=ac/)
 assert.match(sql,/revision=a\.unit_revision/)
 assert.match(sql,/unique index delivery_one_pending/)
 assert.match(sql,/normalized_payload_fingerprint<>finger/)
 assert.doesNotMatch(sql,/update (?:ccb_private\.)?(?:accepted_agreements|campaign_payment_obligations|finance_journal)/i)
})
test('seen is opt-in on a current relationship, mute gates notification delivery only',()=>{
 const sql=source('database/increments/20261213004800_f01_thread.sql')
 for(const guard of ['disclose_reads boolean not null default false','no_pair_block','q.disclose_reads','q.membership_generation=f01_member(peer,q.account_id)','through_sequence','preference_revision=rev',"t.k='message-received'","then 'disabled'"])assert.ok(sql.includes(guard))
 const ui=source('components/ccb/authenticated-messaging.tsx')
 assert.match(ui,/BigInt\(prefs.seen\)>=BigInt\(row.sequence\)/)
 assert.match(ui,/find\|\|!atEnd\|\|document.visibilityState==='hidden'/)
})

