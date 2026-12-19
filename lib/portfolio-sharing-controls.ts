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
