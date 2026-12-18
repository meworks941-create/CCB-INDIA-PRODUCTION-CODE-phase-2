import {analyzeAudience} from '../audience/engine.ts'
import {analyzeEngagement} from '../engagement/engine.ts'
import {audienceEvidenceFromAnalysis,performanceEvidenceFromEngagement} from '../opportunity-adapters.ts'
import type {CreatorOpportunityEvidence,MeasurementWindowDays,OpportunityCriteria,PerformanceMetricEvidence} from '../opportunity-contracts.ts'
import {prepare,type WorkspaceData} from './prepare.ts'
import {localCampaignDate} from '../campaigns/time.ts'

// Called only with p10_read(owner). Keep provider identities inside the owner
// projection and bind the validated results to the matching participant.
export function opportunityEvidence(owner:string,data:WorkspaceData,criteria:(OpportunityCriteria|undefined)[],now:string,
 access:{growth:boolean;engagement:boolean;audience:boolean}):CreatorOpportunityEvidence|undefined{
 const today=localCampaignDate(now,'Asia/Kolkata')
 if(data.state!=='connected'||!today||!owner||!data.account)return
 const periods=new Set<MeasurementWindowDays>()
 for(const item of criteria){
  for(const rule of [item?.performance?.reach,item?.performance?.engagementPerReach])if(rule&&access.engagement)periods.add(rule.windowDays)
 }
 const wantsAudience=access.audience&&criteria.some(c=>c?.audience)
 const performance:PerformanceMetricEvidence[]=[]
 if(access.growth){
  const balance=data.balances.find(b=>b.key==='followers_count')
  const at=Date.parse(balance?.at??'')
  if(balance&&at<=Date.parse(now)&&Number.isSafeInteger(balance.value)&&balance.value!>=0){
   performance.push({accountId:owner,metric:'followers',provenance:'measured',value:balance.value,observedOn:new Date(at).toISOString().slice(0,10)})
  }
 }
 const input=prepare({...data,media:[],activity:[],balances:periods.size?data.balances:[],audience:wantsAudience?data.audience:[]})
 for(const period of periods){
  const analysis=analyzeEngagement(input.engagement,{period,asOf:today,definition:'reach',basis:'lifetime'})
  for(const row of performanceEvidenceFromEngagement(analysis,data.account)){
   if(row.provenance==='measured')performance.push({...row,accountId:owner})
  }
 }
 const audience=wantsAudience?audienceEvidenceFromAnalysis(analyzeAudience(input.audience,{asOf:today}),data.account,today):null
 return {accountId:owner,performance,...(audience?.provenance==='measured'?{audience:{...audience,accountId:owner}}:{})}
}

