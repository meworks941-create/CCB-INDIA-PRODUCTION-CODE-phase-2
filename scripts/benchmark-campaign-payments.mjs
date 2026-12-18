import {mkdir,writeFile} from 'node:fs/promises'
import {performance} from 'node:perf_hooks'
import {CampaignLedger} from '../lib/campaign-payments/ledger.ts'
import {allocate,campaignFixturePolicy} from '../lib/campaign-payments/policy.ts'
import {obligationFor} from '../lib/campaign-payments/agreement.ts'
import {fictionalVendor} from '../lib/campaign-payments/simulator.ts'
import {executionFixture} from '../tests/fixtures/execution.mjs'
const context={...executionFixture({id:'benchmark-e09',single:true}),actor:{role:'brand',id:'FinEdge India'}}
const sample=obligationFor(context),start=Date.parse('2026-12-10T10:00:00Z')
const auth={actor:{side:'brand',participant:sample.payer.id,user:'fixture'},canPay:true}
const beneficiary={side:'creator',id:sample.creator},sizes=[100,1000,10000],report=[]
function measure(operation,calls,fn,repeats=15){
 const times=[]
 for(let i=0;i<repeats+3;i++){
  const start=performance.now()
  for(let j=0;j<calls;j++)fn(j)
  if(i>=3)times.push((performance.now()-start)*1000/calls)
 }
 times.sort((a,b)=>a-b)
 return {operation,calls,repeats,medianUs:times[Math.floor(times.length/2)],p95Us:times[Math.ceil(times.length*.95)-1]}
}
function build(size){
 const ledger=new CampaignLedger(),ids=[],vendors=new Map()
 for(let i=0;i<size;i++){
  const creator=i%8===0?beneficiary.id:'fixture-creator-'+i%64
  const agreement=sample.agreement+'-'+i,id=JSON.stringify([agreement,'full'])
  ledger.create(auth,{...sample,id,agreement,creator},start);ledger.request(auth,id,start)
  const order=ledger.checkout(auth,id,{id:'order-'+i,operation:'op-'+i},'simulator',start)
  ledger.observeOrder({id:order.id,reference:'ref-'+i,customer:order.payer.id,environment:'simulator',status:'active',
   amount:order.amount,currency:'INR',session:null},start)
  ledger.observePayment({reference:'payment-'+i,order:order.id,environment:'simulator',amount:order.amount,currency:'INR',status:'success',at:start})
  const vendor=fictionalVendor(creator)
  vendors.set(creator,vendor)
  if(i%2===0){
   const split=ledger.prepareSplit(id,{find:()=>vendor},start)
   ledger.observeSplit(id,{...split,status:'confirmed',reference:'split-'+i},start)
   ledger.observeSettlement(id,{reference:'settlement-'+i,split:split.id,vendor:vendor.reference,amount:split.amount,currency:'INR',
    environment:'simulator',status:'settled',at:start})
  }
  ids.push(id)
 }
 return {ledger,ids,vendors}
}
for(const size of sizes){
 const preparation=measure('prepare ledger',1,()=>build(size),5)
 const {ledger,ids,vendors}=build(size),raw=ledger.encode()
 let sampleIndex=0
 const rows=[preparation,measure('codec replay',1,()=>CampaignLedger.restore(raw),7),
  measure('encode snapshot',1,()=>ledger.encode(),7),measure('obligation lookup',2048,j=>ledger.obligation(ids[j%size])),
  measure('payment-reference lookup',2048,j=>ledger.payment('simulator','payment-'+j%size)),
  measure('commission and allocation',2048,()=>allocate(2000000,campaignFixturePolicy)),
  measure('duplicate detection',2048,j=>ledger.observePayment(ledger.payment('simulator','payment-'+j%size))),
  measure('warm Creator earnings summary',2048,()=>ledger.summary(beneficiary)),
  measure('paged payment history',32,j=>ledger.rows(beneficiary,j,8)),
  measure('vendor lookup',2048,()=>vendors.get(beneficiary.id)),
  measure('settlement lookup',2048,j=>ledger.settlement(ids[j%size],'settlement-'+j%size)),
  measure('bounded reconciliation of duplicate payment evidence',16,j=>ledger.observePayment(ledger.payment('simulator','payment-'+j))),
  measure('journal append',16,j=>ledger.observePayment({reference:'history-'+(++sampleIndex),order:'order-'+j,environment:'simulator',
   amount:sample.terms.payerTotal,currency:'INR',status:'failed',at:start+sampleIndex}))]
 report.push({size,records:ledger.revision,bytes:Buffer.byteLength(raw),rows})
}
const historical=build(10000)
for(let i=0;i<35000;i++)historical.ledger.observePayment({reference:'historical-'+i,order:'order-'+i%10000,environment:'simulator',
 amount:sample.terms.payerTotal,currency:'INR',status:'failed',at:start+i})
report.push({size:10000,records:historical.ledger.revision,rows:[
 measure('warm summary',2048,()=>historical.ledger.summary(beneficiary)),
 measure('historical page',32,j=>historical.ledger.rows(beneficiary,j,8))]})
const dir='docs/ccb-engineering/E09-campaign-payments/verification'
await mkdir(dir,{recursive:true})
await writeFile(dir+'/benchmark.json',JSON.stringify({runtime:process.version,units:'microseconds per operation',warmup:3,report},null,2)+'\n')
console.table(report.map(r=>({obligations:r.size,records:r.records,earningsUs:r.rows.find(x=>x.operation.includes('summary')).medianUs})))
