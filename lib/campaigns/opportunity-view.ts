import type { FollowerMetricEvidence, CreatorOpportunityEvidence } from '../opportunity-contracts'
import type { ApplicationStatus } from '../ccb-data'
import type { MatchCampaign } from '../opportunity-factors'
import { evaluateOpportunity } from '../opportunity-intelligence.ts'
import { localCampaignDate } from './time.ts'

export type OpportunityRow = {
 listing:MatchCampaign;profile_category:string|null;profile_revision:string;saved:boolean;stage:ApplicationStatus|null
}
// The caller supplies only the latest snapshot from the current owner's active generation.
export function opportunityView(workspace:string,row:OpportunityRow,now:string,snapshot?:FollowerMetricEvidence|CreatorOpportunityEvidence) {
 const today=localCampaignDate(now,row.listing.timezone??'Asia/Kolkata')??''
 // P02's free-text location cannot establish a city, state or country.
 const creator={id:workspace,category:row.profile_category??'',language:'',city:'',state:''}
 const evidence=snapshot&& !('metric' in snapshot)?(snapshot.accountId===workspace?snapshot:undefined):snapshot?.accountId===workspace&&snapshot.provenance==='measured'&&snapshot.metric==='followers'
  &&Number.isSafeInteger(snapshot.value)&&snapshot.value!>=0&&snapshot.observedOn&&snapshot.observedOn<=today
  ?{accountId:workspace,performance:[snapshot]}:undefined
 return {match:evaluateOpportunity(row.listing,creator,{today,allowSimulatedEvidence:false,creatorEvidence:evidence}),saved:row.saved,stage:row.stage}
}

