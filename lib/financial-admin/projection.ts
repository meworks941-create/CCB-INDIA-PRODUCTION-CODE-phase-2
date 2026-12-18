import type {Transaction} from './contracts.ts'
import type {Sources} from './sources.ts'
import type {FinancialJournal} from './model.ts'
export type Period={from:number;until:number}
const zero=BigInt(0)
export const allTime={from:0,until:8.64e15}
export function reportingPeriod(first:string,last:string):Period{
 const day=(text:string)=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(text))throw Error('Select a valid reporting date.')
  const at=Date.parse(text+'T00:00:00.000Z')
  if(!Number.isFinite(at)||new Date(at).toISOString().slice(0,10)!==text)throw Error('Select a valid reporting date.')
  return at-19800000
 }
 const from=first?day(first):0,until=last?day(last)+86400000:allTime.until
 if(from>=until)throw Error('End date must be on or after start date.')
 return {from,until}
}
export const inPeriod=(at:number,p:Period)=>at>=p.from&&at<p.until
export function page<T>(rows:readonly T[],offset:number,size=10){
 if(!Number.isSafeInteger(offset)||offset<0||!Number.isInteger(size)||size<1||size>100)throw Error('Invalid financial page.')
 return {total:rows.length,rows:rows.slice(offset,offset+size)}
}
function series(rows:readonly {at:number;amount:number}[]){
 const ordered=[...rows].sort((a,b)=>a.at-b.at),prefix=[zero]
 for(const row of ordered)prefix.push(prefix.at(-1)!+BigInt(row.amount))
 function offset(at:number){
  let left=0,right=ordered.length
  while(left<right){
   const mid=Math.floor((left+right)/2)
   if(ordered[mid].at<at)left=mid+1
   else right=mid
  }
  return left
 }
 return (period:Period)=>prefix[offset(period.until)]-prefix[offset(period.from)]
}
export class FinanceProjection{
 readonly transactions:readonly Transaction[]
 readonly sources:Sources
 private readonly byId:Map<string,Transaction>
 private readonly totals:Record<string,(period:Period)=>bigint>
 constructor(source:Sources,journal:FinancialJournal){
  this.sources=source
  this.transactions=[...source.transactions].sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id))
  this.byId=new Map()
  const ambiguous=new Set<string>()
  for(const row of this.transactions){
   if(this.byId.has(row.id)){this.byId.delete(row.id);ambiguous.add(row.id)}
   else if(!ambiguous.has(row.id))this.byId.set(row.id,row)
  }
  const posted=[...this.byId.values()].filter(row=>row.collected)
  const refunds=journal.movements
  const payableReversals=new Map<string,bigint>()
  for(const refund of refunds){
   const obligation=this.byId.get(refund.transaction)?.obligation
   if(obligation)payableReversals.set(obligation,(payableReversals.get(obligation)??zero)+BigInt(refund.creator-refund.recovery))
  }
  this.totals={
   subscriptionGross:series(posted.filter(row=>row.source==='subscription')),
   campaignGross:series([...posted.filter(row=>row.source==='campaign'),...source.unmatchedCollections]),
   commission:series(posted.map(row=>({at:row.at,amount:row.commission}))),
   recognized:series(posted.map(row=>({at:row.at,amount:row.creatorShare}))),
   unallocated:series([...posted.map(row=>({at:row.at,amount:row.unallocated})),...source.unmatchedCollections]),
   outstanding:series(source.obligations),
   pendingSettlement:series(source.settlements.map(row=>{
    const pending=BigInt(row.expected)-BigInt(row.settled)-(payableReversals.get(row.obligation)??zero)
    return {at:row.at,amount:pending>zero?Number(pending):0}
   })),
   settled:series(source.settledMovements),
   refunds:series(refunds),
   commissionAdjustments:series(refunds.map(row=>({at:row.at,amount:row.commission}))),
   creatorAdjustments:series(refunds.map(row=>({at:row.at,amount:row.creator}))),
   recovery:series(refunds.map(row=>({at:row.at,amount:row.recovery}))),
   openCases:series(journal.caseRows.filter(row=>row.state!=='resolved').map(row=>({at:row.evidence.at,amount:1})))
  }
 }
 find(id:string){return this.byId.get(id)??null}
 summary(period:Period){return Object.fromEntries(Object.entries(this.totals).map(([name,total])=>[name,total(period)]))}
 queue(period:Period,source:''|'subscription'|'campaign',query:string,status:string,offset:number,size=10){
  if(!source&&!query&&!status&&period.from===0&&period.until===allTime.until)return page(this.transactions,offset,size)
  const search=query.trim().slice(0,120).toLowerCase()
  return page(this.transactions.filter(row=>inPeriod(row.at,period)&&(!source||row.source===source)&&(!status||row.status===status)&&
    [row.payment,row.order,row.owner.id,row.description].some(v=>v.toLowerCase().includes(search))),offset,size)
 }
}
export function financeCsv(transactions:readonly Transaction[]){
 if(transactions.length>100)throw Error('Choose a narrower export period.')
 const quoted=(raw:string)=>{
  const safe=/^[\s\u0000-\u001f]*[=+@\-]|^[\t\r\n]/u.test(raw)?"'"+raw:raw
  return '"'+safe.replaceAll('"','""')+'"'
 }
 return [
  ['Source','Payment reference','Occurred UTC','Currency','Paise','Status'],
  ...transactions.map(row=>[row.source,row.payment,new Date(row.at).toISOString(),row.currency,String(row.amount),row.status])
 ].map(row=>row.map(quoted).join(',')).join('\r\n')
}
