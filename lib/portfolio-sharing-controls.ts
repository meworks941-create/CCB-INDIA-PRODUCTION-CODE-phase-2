import type {PortfolioMetricId} from './portfolio-disclosure.ts'

export type SharingGroup={name:string; description:string; ids:PortfolioMetricId[]}
export const primarySharing:SharingGroup[]=[
 {name:'My Performance',description:'Reach, views, total engagement, engagement rate and format medians. Totals take priority over likes, comments, shares and saves.',ids:['reach','views','likes','comments','shares','saves']},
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
export const categories=['performance','audience'] as const
export type Category=typeof categories[number]
export type AnalyticsPreferences=Record<Category,boolean>
export const preferenceVersion='joint-internal-69.1'
export const reportedVersion='reported-leader-pilot-1'
export const distributionVersion='reported-followers-71.1'
export type Withdrawal=Category|'all'
export type SharingSettings={
 distributionNotice?:typeof distributionVersion
 reportedNotice?:typeof reportedVersion
 available?:AnalyticsPreferences|null
 proposed:AnalyticsPreferences;authorized:AnalyticsPreferences;effective:AnalyticsPreferences
 performanceConflict:boolean;audienceConflict:boolean;formatsAllowed:boolean
 expires:string|null;status:'paused'|'missing_draft'|'ineligible'|'expired'|'save_required'|'restricted'|'authorized'
 revision:string;draftRevision:string;state:string;refreshAt:number;canSave:boolean
}

export function sharingStatus(data:SharingSettings,key:Category){
 if(data.status==='paused')return 'Sharing paused'
 if(data.effective[key]){
  if(!data.available)return 'Sharing on · Data check unavailable'
  return data.available[key]?'Sharing on':'Sharing on · No eligible data yet'
 }
 if(data.authorized[key])return 'Authorized · inactive'
 return data.proposed[key]?'Saved · private':'Off'
}

export function preferenceIntent(form:FormData){
 const intent=form.get('intent')
 if(intent!=='save'&&intent!=='performance'&&intent!=='audience'&&intent!=='all')throw Error()
 const fields=['workspace','notice','state','intent',...(intent==='save'?categories:[])]
 for(const name of form.keys())if(!fields.includes(name))throw Error()
 for(const name of fields)if(form.getAll(name).length!==1||typeof form.get(name)!=='string')throw Error()
 if(form.get('notice')!==preferenceVersion&&form.get('notice')!==reportedVersion&&form.get('notice')!==distributionVersion)throw Error()
 function enabled(key:Category){
  const value=form.get(key)
  if(value!=='on'&&value!=='off')throw Error()
  return value==='on'
 }
 if(intent!=='save')return intent
 const performance=enabled('performance'),audience=enabled('audience')
 return performance||audience?{performance,audience}:'all' as const
}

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
