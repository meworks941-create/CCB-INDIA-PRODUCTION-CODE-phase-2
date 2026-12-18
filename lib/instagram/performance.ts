import {grossViewEfficiency} from '../planning/efficiency.ts'
import type {ExecutionHeader} from '../collaborations/execution-view.ts'
import type {CollaborationDeliverable} from '../collaborations/contracts.ts'

export type ReleasedView={collaboration:string;unit:string;views:string;observed:string}
// The database returns at most one current-generation fact per explicitly released unit.
export function campaignViews(header:ExecutionHeader,units:CollaborationDeliverable[],rows:ReleasedView[]){
 const published=new Set(units.filter(u=>u.collaborationId===header.id&&u.requiresPublication&&u.state==='published').map(u=>u.id))
 const seen=new Set<string>()
 let total=0,first='',last=''
 for(const r of rows){
  if(r.collaboration!==header.id||!published.has(r.unit))continue
  if(seen.has(r.unit)||!/^\d+$/.test(r.views)||!/^\d{4}-\d\d-\d\d$/.test(r.observed))return null
  seen.add(r.unit);total+=Number(r.views)
  if(!first||first>r.observed)first=r.observed
  if(!last||last<r.observed)last=r.observed
 }
 if(!seen.size||!Number.isSafeInteger(total))return null
 const end=new Date(Date.parse(last)+86400000).toISOString().slice(0,10)
 const complete=seen.size===units.length&&published.size===units.length
 return {grossViews:total,withViews:seen.size,eligibleMedia:published.size,weightedEngagement:null,engagementPairs:0,
  efficiency:grossViewEfficiency(header.amount,complete?total:null),currency:header.currency,
  context:{start:first,end,scope:'unknown' as const,basis:'lifetime' as const,provider:'instagram-login',timezone:'UTC' as const}}
}

