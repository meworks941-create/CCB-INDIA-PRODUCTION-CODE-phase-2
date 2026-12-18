import {performance} from 'node:perf_hooks'
import {mkdir,writeFile} from 'node:fs/promises'
import {financeFixture,anchor} from '../tests/fixtures/finance.mjs'
import {FinancialJournal} from '../lib/financial-admin/model.ts'
import {FinanceProjection,allTime,financeCsv,page} from '../lib/financial-admin/projection.ts'
import {refundAdjustment} from '../lib/financial-admin/allocation.ts'
import {financialFixtures,financialPrincipal} from '../lib/financial-admin/policy.ts'

const fixture=financeFixture(),maker=financialPrincipal(financialFixtures[0].id),report=[]
function measure(operation,iterations,fn,repetitions=15){
 const elapsed=[]
 for(let batch=0;batch<repetitions+3;batch++){
  const start=performance.now()
  for(let i=0;i<iterations;i++)fn(i)
  if(batch>=3)elapsed.push((performance.now()-start)*1000/iterations)
 }
 elapsed.sort((a,b)=>a-b)
 return {operation,iterations,repetitions,medianUs:elapsed[Math.floor(repetitions/2)],p95Us:elapsed[Math.ceil(repetitions*.95)-1]}
}
for(const size of [100,1000,10000,100000]){
 const source={transactions:Array.from({length:size},(_,i)=>({...fixture.sources.transactions[i%3],
  id:'tx-'+i,payment:'payment-'+i,at:anchor+i})),settlements:fixture.sources.settlements,
  discrepancies:fixture.sources.discrepancies,obligations:[],settledMovements:fixture.sources.settledMovements,unmatchedCollections:[]}
 const journal=new FinancialJournal(),counter=Math.min(size,5000),issue=source.discrepancies[0]
 journal.detect(maker,issue,anchor)
 for(let i=0;i<counter;i++)journal.perform(maker,{kind:'propose',transaction:source.transactions[i],amount:100,reason:'Fixture reservation.'},'bench-'+i,anchor+i)
 const projection=new FinanceProjection(source,journal),raw=journal.encode(),tx=source.transactions[0]
 const settlements=new Map(source.settlements.map(row=>[row.id,row]))
 const measurements=[
  measure('financial index preparation',1,()=>new FinanceProjection(source,journal),size===100000?5:9),
  measure('journal restore',1,()=>FinancialJournal.restore(raw),7),
  measure('direct transaction lookup',2048,i=>projection.find('tx-'+i%size)),
  measure('transaction pagination',128,i=>projection.queue(allTime,'','','',i%size)),
  measure('remaining refundable',2048,()=>journal.remaining(tx)),
  measure('refund reservation validation',64,i=>{
   const fresh=new FinancialJournal()
   fresh.perform(maker,{kind:'propose',transaction:source.transactions[i%size],amount:100,reason:'Fixture reservation.'},'reserve-'+i,anchor)
  }),
  measure('journal adjustment',2048,()=>refundAdjustment(tx,0,500000)),
  measure('warm financial summary',512,()=>projection.summary(allTime)),
  measure('settlement lookup',2048,()=>settlements.get(source.settlements[0].id)),
  measure('reconciliation case lookup',2048,()=>journal.case(issue.id)),
  measure('filtered admin queue',3,()=>projection.queue(allTime,'campaign','payment-','verified',2)),
  measure('bounded reconciliation',64,()=>{
   const fresh=new FinancialJournal()
   for(const evidence of page(source.discrepancies,0,30).rows)fresh.detect(maker,evidence,anchor)
  }),
  measure('CSV generation (100 rows)',64,()=>financeCsv(source.transactions.slice(0,100)))
 ]
 report.push({size,refundHistory:counter,journalBytes:Buffer.byteLength(raw),measurements})
}
const dir='docs/ccb-engineering/E10-financial-admin/verification'
await mkdir(dir,{recursive:true})
await writeFile(dir+'/benchmark.json',JSON.stringify({runtime:process.version,recordMix:'Brand campaign, Agent campaign and Creator subscription in round robin',units:'microseconds per operation',warmups:3,report},null,2)+'\n')
console.table(report.map(row=>({records:row.size,warmSummaryUs:row.measurements.find(m=>m.operation==='warm financial summary').medianUs,
 prepareMs:row.measurements[0].medianUs/1000})))
