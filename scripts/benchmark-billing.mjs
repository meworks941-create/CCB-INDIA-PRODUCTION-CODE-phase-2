import {writeFileSync,mkdirSync} from 'node:fs'
import {createHmac} from 'node:crypto'
import {performance} from 'node:perf_hooks'
import {boundary,offers} from '../lib/billing/offers.ts'
import {emptyBook,findAttempt,history,key,projectAccess,settle} from '../lib/billing/ledger.ts'
import {initialSimulation,execute,reconcile} from '../lib/billing/simulator.ts'
import {billingKey,commitSimulation,loadSimulation,readHead} from '../lib/billing/storage.ts'
import {verifyWebhook} from '../lib/billing/server/cashfree.ts'
import {resolveEffectivePlan,EntitlementEngine} from '../lib/entitlements/engine.ts'
import {developmentConfiguration} from '../lib/entitlements/catalog.ts'
const rows=[],now=Date.UTC(2024,0,31),engine=new EntitlementEngine(developmentConfiguration)
let checksum=0
function measure(label,size,batch,fn){
  const samples=[]
  for(let i=0;i<23;i++){
    const t=performance.now();let answer=0
    for(let n=0;n<batch;n++)answer+=Number(fn(n))||0
    const elapsed=performance.now()-t;checksum+=answer
    if(i>=3)samples.push(elapsed)
  }
  samples.sort((a,b)=>a-b)
  rows.push({label,size,batch,medianMs:samples[10],p95Ms:samples[18]})
}
const owner={workspace:'creator',id:'fixture'},auth={principal:{actor:'fixture',owner,authorized:true},billingManager:true}
const s=initialSimulation(owner)
const run=(kind,extra={})=>execute(s,auth,{id:'sub',kind,...extra},now)
run('checkout',{offer:offers[0].id,operation:'operation'});run('authorize');run('pay')
const a=findAttempt(s.book,'sub'),p=Object.values(s.book.payments)[0],scope={principal:auth.principal,state:s.book.access,now}
for(const size of [100,1000,10000]){
  const ids=Array.from({length:size},(_,i)=>'owner-'+i)
  const setup=()=>new Map(ids.map(id=>[id,{...s.book.access,owner:{workspace:'creator',id}}]))
  measure('Build owner index',size,1,()=>setup().size)
  const owners=setup()
  measure('Current subscription lookup',size,10000,i=>owners.get(ids[i%size]).revision)
  const attempts=Object.fromEntries(ids.map(id=>[key(id),{...a,id}]))
  const index={...s.book,attempts}
  measure('Checkout lookup',size,10000,i=>findAttempt(index,ids[i%size]).nextCycle)
}
const count=100000,book=emptyBook(owner)
book.attempts=s.book.attempts
for(let n=0;n<count;n++){
  const ref='p'+n.toString().padStart(6,'0'),pk=key('simulator:'+ref)
  book.payments[pk]={...p,ref,at:now+n};book.history.push(pk);book.deliveries[key(ref)]='seen'
}
measure('Payment lookup',count,10000,n=>book.payments[book.history[(n*79)%count]].amount)
measure('Delivery index lookup',count,10000,n=>book.deliveries[key(book.payments[book.history[n]].ref)].length)
measure('History page of 25',count,100,n=>history(book,auth,n*17,25).length)
measure('UTC calendar boundary',10000,10000,n=>boundary(now,offers[0],n%240))
measure('Effective plan',10000,10000,()=>resolveEffectivePlan(scope).tier==='pro')
measure('Recompute E07 feature projection',62,100,()=>engine.project(scope).length)
measure('Verify and allocate first payment (includes isolated book copy)',1,100,()=>{
  const next=emptyBook(owner);next.attempts[key(a.id)]={...a,nextCycle:0};next.current=a.id
  settle(next,p,'delivery',now);projectAccess(next,now);return next.access.revision
})
const raw=Buffer.from(JSON.stringify({type:'SUBSCRIPTION_PAYMENT_SUCCESS',event_time:new Date(now).toISOString(),data:{
  subscription_id:a.id,cf_subscription_id:'subref',payment_id:'p1',cf_payment_id:'cf1',payment_type:'CHARGE',
  payment_status:'SUCCESS',payment_currency:'INR',payment_amount:123.45,payment_initiated_date:new Date(now).toISOString(),payment_schedule_date:new Date(now).toISOString()}}))
const ts=String(now),h=new Headers({'x-webhook-timestamp':ts,'x-webhook-signature':createHmac('sha256','test').update(ts).update(raw).digest('base64')})
measure('HMAC and envelope normalization',1,1000,()=>verifyWebhook(raw,h,'test',now).payment.amount)
for(let i=0;i<24;i++)run('pending')
measure('Reconcile 25 observed payments',25,25,()=>{reconcile(s,a,now);return s.book.history.length})
const memory=new Map(),port={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}
measure('Local JSON staging and head commit (RAM storage port)',25,25,()=>{
  const r=readHead(port,owner)?.revision??0;s.book.revision=r+1;commitSimulation(port,s,r)
  return loadSimulation(port,owner).book.history.length
})
const dir='docs/ccb-engineering/E08-billing/verification'
mkdirSync(dir,{recursive:true})
writeFileSync(dir+'/benchmark.json',JSON.stringify({node:process.version,units:'milliseconds per batch',warmups:3,repetitions:20,checksum,headBytes:port.getItem(billingKey(owner)).length,rows},null,2)+'\n')
console.log(rows)
