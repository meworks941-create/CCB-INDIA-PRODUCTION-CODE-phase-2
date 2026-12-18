import assert from 'node:assert/strict'
import test from 'node:test'
import {createHmac} from 'node:crypto'
import {FinancialJournal} from '../lib/financial-admin/model.ts'
import {FinanceProjection,allTime,reportingPeriod,financeCsv} from '../lib/financial-admin/projection.ts'
import {financialPrincipal,financialFixtures,validateFinancialRelease,requirements} from '../lib/financial-admin/policy.ts'
import {refundAdjustment} from '../lib/financial-admin/allocation.ts'
import {campaignSource} from '../lib/financial-admin/sources.ts'
import {CashfreeRefundAdapter,verifyRefundWebhook} from '../lib/financial-admin/server/cashfree.ts'
import {anchor,financeFixture} from './fixtures/finance.mjs'
const [maker,checker,operator]=financialFixtures.map(row=>financialPrincipal(row.id))
const fixture=financeFixture(),[brand,agent,subscription]=fixture.sources.transactions
const reason='Controlled customer request.'
const newJournal=()=>new FinancialJournal()
function proposal(journal,amount=500000,transaction=brand,operation='one'){
 journal.perform(maker,{kind:'propose',transaction,amount,reason},operation,anchor+10)
 return 'refund-'+operation
}
let operation=0
function change(journal,id,action,principal,revision=journal.refund(id)?.revision){
 return journal.perform(principal,{kind:'refund',id,revision,action,reason},'step-'+(++operation),anchor+11)
}
function workflow(journal,id){
 change(journal,id,'review',checker)
 change(journal,id,'approve',checker)
 change(journal,id,'reserve-execution',operator)
}
function evidence(refund,status='completed',overrides={}){
 return {refund:refund.id,originalPayment:refund.original.payment,order:refund.original.order,reference:refund.providerId,
  amount:refund.amount,currency:'INR',environment:'simulator',status,at:anchor+20,...overrides}
}
test('E08 and E09 source records keep subscription coverage, campaign gross, commission and settlement separate',()=>{
 const projection=new FinanceProjection(fixture.sources,newJournal()),summary=projection.summary(allTime)
 assert.equal(summary.subscriptionGross,12345n)
 assert.equal(summary.campaignGross,4000000n)
 assert.equal(summary.recognized,3600000n)
 assert.equal(summary.commission,400000n)
 assert.equal(summary.settled,1750000n)
 assert.equal(summary.pendingSettlement,1850000n)
 const issue=fixture.sources.discrepancies.find(row=>row.kind==='settlement-amount-difference')
 assert.equal(issue.expected-issue.observed,50000)
 assert.equal(agent.settled,1750000)
 assert.equal(brand.settled,0)
})
test('Finance permissions are independent from moderation, customer identities and revoked grants',()=>{
 assert.equal(financialPrincipal('fixture-reviewer'),null)
 for(const actor of [null,{id:'revoked',active:false,rights:['propose']},{id:'demo-creator',active:true,rights:[]},operator,checker])
  assert.throws(()=>newJournal().perform(actor,{kind:'propose',transaction:brand,amount:100,reason},'denied',anchor))
 assert.throws(()=>newJournal().perform(maker,{kind:'export',reference:''},'bad-export',anchor))
})
test('Reservations are exact, bounded across concurrent attempt order, and replay is idempotent',()=>{
 for(const [first,second] of [[1200000,1000000],[1000000,1200000]]){
  const journal=newJournal()
  proposal(journal,first)
  assert.throws(()=>proposal(journal,second,brand,'two'))
  assert.equal(journal.remaining(brand),2000000-first)
  assert.equal(journal.perform(maker,{kind:'propose',transaction:brand,amount:first,reason},'one',anchor+11),false)
  assert.throws(()=>proposal(journal,100,brand,'one'))
  assert.equal(journal.refundRows.length,1)
 }
 assert.throws(()=>proposal(newJournal(),1.01))
 assert.throws(()=>proposal(newJournal(),-1))
 assert.throws(()=>proposal(newJournal(),2000001))
 assert.throws(()=>proposal(newJournal(),100,{...brand,collected:false}))
})
test('Maker-checker and stale revision checks enforce independent approval and execution',()=>{
 const journal=newJournal(),id=proposal(journal)
 assert.throws(()=>change(journal,id,'approve',maker))
 change(journal,id,'review',checker)
 assert.throws(()=>change(journal,id,'approve',{...maker,rights:['approve']}))
 assert.throws(()=>change(journal,id,'approve',checker,1))
 change(journal,id,'request-information',checker);change(journal,id,'resubmit',maker)
 change(journal,id,'review',checker);change(journal,id,'approve',checker)
 assert.equal(journal.movements.length,0)
 assert.throws(()=>change(journal,id,'reserve-execution',{...checker,rights:['execute']}))
 change(journal,id,'reserve-execution',operator)
 assert.equal(journal.refund(id).state,'execution-pending')
})
test('Fixture B and C process one INR 5,000 partial refund and balance its exact allocation',()=>{
 const journal=newJournal(),id=proposal(journal)
 workflow(journal,id)
 const success=evidence(journal.refund(id))
 assert.equal(journal.observe(success,anchor+30),true)
 assert.equal(journal.observe(success,anchor+31),false)
 assert.throws(()=>journal.observe({...success,amount:1},anchor+31),/Conflicting verified refund evidence/)
 assert.equal(journal.observe({...success,status:'failed',at:anchor+21},anchor+31),false)
 const [adjustment]=journal.movements
 assert.equal(adjustment.creator,450000);assert.equal(adjustment.commission,50000)
 assert.equal(brand.amount-adjustment.amount,1500000)
 assert.equal(brand.creatorShare-adjustment.creator,1350000)
 assert.equal(brand.commission-adjustment.commission,150000)
 assert.equal(adjustment.entries.reduce((sum,e)=>sum+e.paise,0),0)
 const summary=new FinanceProjection(fixture.sources,journal).summary(allTime)
 assert.equal(summary.pendingSettlement,1400000n)
 assert.equal(summary.campaignGross,4000000n)
 assert.equal(summary.refunds,500000n)
 assert.equal(journal.events.filter(event=>event.type==='refund-completed').length,1)
 assert.deepEqual(FinancialJournal.restore(journal.encode()).movements,journal.movements)
 assert.deepEqual(FinancialJournal.restore(journal.encode()).events,journal.events)
})
test('A successful collection without a matched obligation remains gross unallocated evidence',()=>{
 const {campaigns}=financeFixture()
 campaigns.observePayment({reference:'unmatched-finance-fixture',order:'absent',environment:'simulator',amount:101,currency:'INR',status:'success',at:anchor})
 const source=campaignSource(campaigns),summary=new FinanceProjection(source,newJournal()).summary(allTime)
 assert.equal(summary.campaignGross,4000101n)
 assert.equal(summary.unallocated,101n)
 assert.equal(source.transactions.length,2)
 assert.ok(source.discrepancies.some(row=>row.kind==='unknown-order'))
})
test('A full refund after verified settlement records unresolved recovery and preserves source contract',()=>{
 const before=JSON.stringify(fixture.work)
 const journal=newJournal(),id=proposal(journal,agent.amount,agent)
 workflow(journal,id)
 journal.observe(evidence(journal.refund(id)),anchor+30)
 assert.equal(journal.movements[0].recovery,1750000)
 assert.equal(journal.caseRows[0].evidence.kind,'settled-creator-recovery')
 assert.equal(JSON.stringify(fixture.work),before)
 assert.equal(agent.settled,1750000)
 assert.equal(journal.remaining(agent),0)
})
test('Settlement evidence that changes between request and confirmation changes recovery, not the immutable contract',()=>{
 const journal=newJournal(),id=proposal(journal)
 workflow(journal,id)
 journal.observe(evidence(journal.refund(id)),anchor+30,1800000)
 assert.equal(journal.movements[0].recovery,450000)
 assert.equal(journal.refund(id).original.settled,0)
})
test('Uncertain execution retains the reservation, provider failure releases it, and retry uses a new request',()=>{
 const journal=newJournal(),id=proposal(journal)
 workflow(journal,id)
 change(journal,id,'uncertain',operator)
 assert.equal(journal.remaining(brand),1500000)
 assert.throws(()=>change(journal,id,'reserve-execution',operator))
 const failed=evidence(journal.refund(id),'failed')
 journal.observe(failed,anchor+30)
 assert.equal(journal.remaining(brand),2000000)
 assert.equal(journal.movements.length,0)
 assert.equal(proposal(journal,2000000,brand,'retry'),'refund-retry')
})
test('Success after reported failure preserves the contradiction and blocks another refund',()=>{
 const journal=newJournal(),id=proposal(journal)
 workflow(journal,id)
 journal.observe(evidence(journal.refund(id),'failed'),anchor+30)
 const success=evidence(journal.refund(id),'completed',{at:anchor+21})
 assert.equal(journal.observe(success,anchor+31),true)
 assert.equal(journal.observe(success,anchor+32),false)
 assert.equal(journal.movements.length,0)
 assert.equal(journal.caseRows[0].evidence.observed,500000)
 assert.throws(()=>proposal(FinancialJournal.restore(journal.encode()),100,brand,'after-conflict'))
})
test('Refund lookup evidence must match order, payment, environment, provider reference, amount and currency',()=>{
 const journal=newJournal(),id=proposal(journal)
 workflow(journal,id)
 for(const changed of [{reference:'wrong'},{originalPayment:'wrong'},{order:'other'},{currency:'USD'},{amount:99},{environment:'sandbox'}])
  assert.throws(()=>journal.observe(evidence(journal.refund(id),'completed',changed),anchor+30))
 assert.equal(journal.movements.length,0)
})
test('Subscription refund is separate from funded coverage and cancellation',()=>{
 const before=JSON.stringify(fixture.subscription.book)
 const journal=newJournal(),id=proposal(journal,100,subscription)
 workflow(journal,id);journal.observe(evidence(journal.refund(id)),anchor+30)
 assert.equal(journal.movements[0].entries[0].account,'subscription-refunds')
 assert.deepEqual(journal.refund(id).original.coverage,subscription.coverage)
 assert.equal(JSON.stringify(fixture.subscription.book),before)
})
test('Customer refund pages isolate Brand, Agent, Creator and subscription records',()=>{
 const journal=newJournal()
 proposal(journal,100,brand,'brand')
 proposal(journal,100,agent,'agent')
 proposal(journal,100,subscription,'subscription')
 const creator={side:'creator',id:brand.creator}
 assert.equal(journal.customerRows(brand.owner,'campaign',0).total,1)
 assert.equal(journal.customerRows(agent.owner,'campaign',0).total,1)
 assert.equal(journal.customerRows(creator,'campaign',0).total,2)
 assert.equal(journal.customerRows(creator,'subscription',0).total,1)
 assert.equal(journal.customerRows({side:'creator',id:'unrelated'},'campaign',0).total,0)
 assert.equal(FinancialJournal.restore(journal.encode()).customerRows(creator,'campaign',0).total,2)
})
test('Cumulative rounding and unallocated refunds conserve every paise',()=>{
 let commission=0
 for(let i=0;i<11;i++)commission+=refundAdjustment({...brand,amount:11,commission:1,creatorShare:10},i,1).commission
 assert.equal(commission,1)
 const row=refundAdjustment({...agent,unallocated:agent.amount,commission:0,creatorShare:0,settled:0},0,17)
 assert.equal(row.unallocated,17);assert.equal(row.creator,0);assert.equal(row.recovery,0)
})
test('Reconciliation refuses unsupported status changes and permits verified resolution',()=>{
 const journal=newJournal(),issue=fixture.sources.discrepancies.find(row=>row.kind==='settlement-amount-difference')
 assert.equal(journal.detect(maker,issue,anchor+10),true)
 const step=(action,options={})=>journal.perform(maker,{kind:'case',id:issue.id,revision:journal.case(issue.id).revision,action,reason,...options},'case-'+(++operation),anchor+20)
 for(const action of ['review-case','propose-action','await-resolution'])step(action)
 assert.throws(()=>step('resolve'))
 step('resolve',{evidence:{...issue,observed:issue.expected,at:anchor+21}})
 assert.equal(journal.case(issue.id).state,'resolved')
 step('reopen')
 assert.equal(journal.detect(maker,issue,anchor+10),false)
 assert.equal(journal.caseRows.length,1)
})
test('Date boundaries use Asia/Kolkata and CSV bounds and escaping are enforced',()=>{
 const period=reportingPeriod('2026-12-10','2026-12-10')
 assert.equal(new Date(period.from).toISOString(),'2026-12-09T18:30:00.000Z')
 assert.throws(()=>reportingPeriod('2026-02-30',''))
 assert.throws(()=>reportingPeriod('2026-12-11','2026-12-10'))
 const csv=financeCsv([{...brand,payment:' =2+2'}])
 assert.match(csv,/"' =2\+2"/)
 assert.ok(!csv.includes(brand.owner.id))
 assert.throws(()=>financeCsv(Array(101).fill(brand)))
 assert.throws(()=>validateFinancialRelease(new Set(requirements)))
})
test('Interrupted journal persistence rolls back the verified adjustment and retry restores one effect',()=>{
 const journal=newJournal(),id=proposal(journal)
 workflow(journal,id)
 const stored=journal.encode(),fresh=FinancialJournal.restore(stored),event=evidence(journal.refund(id))
 fresh.observe(event,anchor+30) // fixture persistence fails after computing the next snapshot
 const retry=FinancialJournal.restore(stored)
 assert.equal(retry.movements.length,0)
 retry.observe(event,anchor+30)
 assert.equal(FinancialJournal.restore(retry.encode()).movements.length,1)
})
test('Cashfree refund transport and signed raw callback are bound to one PG refund reference',async()=>{
 const target={refund:'r1',reference:'test-refund',order:'order-1',payment:'991',amount:500000,source:'campaign',split:false}
 const row={refund_id:target.reference,cf_refund_id:'1991',cf_payment_id:'991',order_id:'order-1',
  refund_amount:5000,refund_currency:'INR',refund_status:'SUCCESS',processed_at:new Date(anchor).toISOString()}
 const calls=[]
 const provider=new CashfreeRefundAdapter({app:'fixture',secret:'fixture'},async(url,init)=>{calls.push([url,init]);return new Response(JSON.stringify(row))})
 assert.equal((await provider.submit(target,'5e7387ad-a69a-4e31-b22d-383915a3d0d6',anchor)).status,'submitted')
 assert.equal((await provider.lookup(target,anchor)).status,'completed')
 assert.match(calls[0][1].body,/"refund_amount":5000\.00/)
 assert.equal(calls[0][1].headers['x-api-version'],'2026-01-01')
 await assert.rejects(()=>provider.lookup({...target,source:'subscription'},anchor))
 await assert.rejects(()=>provider.submit({...target,split:true},'5e7387ad-a69a-4e31-b22d-383915a3d0d6',anchor))
 await assert.rejects(()=>provider.lookup({...target,payment:'different'},anchor))
 const bytes=Buffer.from(JSON.stringify({type:'REFUND_STATUS_WEBHOOK',data:{refund:row}}))
 const headers=new Headers({'x-webhook-version':'2025-01-01','x-webhook-timestamp':String(anchor),
  'x-webhook-signature':createHmac('sha256','secret').update(String(anchor)).update(bytes).digest('base64')})
 assert.equal(verifyRefundWebhook(bytes,headers,'secret',anchor).reference,target.reference)
 assert.throws(()=>verifyRefundWebhook(Buffer.concat([bytes,Buffer.from(' ')]),headers,'secret',anchor))
})
