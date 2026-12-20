import type {PortfolioMetricId} from './portfolio-disclosure.ts'

export type SharingGroup={name:string; description:string; ids:PortfolioMetricId[]}
export const primarySharing:SharingGroup[]=[
 {name:'My Performance',description:'Reach, views, likes, comments, shares and saves',ids:['reach','views','likes','comments','shares','saves']},
 {name:'My Audience',description:'Age groups, cities and countries',ids:['audienceAges','audienceCities','audienceCountries']}
]
export const otherSharing:SharingGroup={
 name:'Other preferences',description:'Followers, growth, detailed performance and collaborations',
 ids:['followers','netGrowth','growthPercent','interactions','engagementPerReach','contentViews','formatViews','completedCollaborations']
}

export function groupSelection(group:SharingGroup,choices:ReadonlySet<PortfolioMetricId>){
 const count=group.ids.filter(id=>choices.has(id)).length
 return {count,all:count===group.ids.length,mixed:count>0&&count<group.ids.length}
}

export function editSharing(current:ReadonlyMap<string,boolean>,initial:readonly string[],ids:PortfolioMetricId[],value:boolean){
 const next=new Map(current)
 for(const id of ids){
  if(value===initial.includes(id))next.delete(id)
  else next.set(id,value)
 }
 return next
}

// A fresh explicit Performance switch action includes engagement. Existing
// six-key and partial selections are read verbatim until the creator edits them.
export const engagementKeys:PortfolioMetricId[]=['interactions','engagementPerReach']
export const performanceOptions:PortfolioMetricId[]=[
 ...primarySharing[0].ids,...engagementKeys,'followers','netGrowth','growthPercent','formatViews','contentViews'
]
export function switchSharing(current:ReadonlyMap<string,boolean>,initial:readonly string[],group:SharingGroup,on:boolean){
 const ids=group===primarySharing[0]?[...group.ids,...engagementKeys]:group.ids
 return editSharing(current,initial,ids,on)
}

export function previewGrants(saved:ReadonlySet<PortfolioMetricId>,allowed:(feature:string)=>boolean){
 const grants=new Set<PortfolioMetricId>()
 const [performance,audience]=primarySharing
 if(allowed('Audience Intelligence'))for(const id of audience.ids)if(saved.has(id))grants.add(id)
 if(!performance.ids.some(id=>saved.has(id)))return grants
 if(allowed('Engagement Analytics')){
  for(const id of performance.ids)if(saved.has(id))grants.add(id)
  if(saved.has('views')&&saved.has('interactions')){
   grants.add('interactions')
   if(saved.has('reach')&&saved.has('engagementPerReach'))grants.add('engagementPerReach')
  }
 }
 if(allowed('Overview')&&saved.has('followers')){
  grants.add('followers')
  if(allowed('Growth Analytics')&&saved.has('netGrowth')){
   grants.add('netGrowth')
   if(saved.has('growthPercent'))grants.add('growthPercent')
  }
 }
 if(allowed('Content Analytics')&&grants.has('views')){
  if(saved.has('formatViews'))grants.add('formatViews')
  if(saved.has('contentViews'))grants.add('contentViews')
 }
 return grants
}
