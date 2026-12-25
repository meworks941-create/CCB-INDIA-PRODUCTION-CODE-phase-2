import {rate} from '../engagement/statistics.ts'
import {previewGrants} from '../portfolio-sharing-controls.ts'
import {discloseMetrics,eligibleMetric,isPortfolioMetric, type MetricEvidence, type SafeMetric} from '../portfolio-disclosure.ts'
import {commercialInstagramDisclosure} from '../release-scope.ts'
import type {NetworkPerson} from './social-model.ts'

// Input is a projection from the authorized database function, never a client payload.
// An older directory has no eligibility proof, even if it has a follower count.
export type DirectorySource = NetworkPerson & {
 instagramActive:true
 publicUsername?:string
 publicPhoto?:string
 publicLanguages?:string[]
 verifiedCreator?:boolean
 disclosure?:{
  published:boolean
  permissions:string[]
  evidence:MetricEvidence[]
  contentIds?:string[]
 }
}
export type DirectoryPage = {
 activeOnly:true
 total:number
 categories:string[]
 locations:string[]
 rows:DirectorySource[]
}
export type CreatorProfile = NetworkPerson & {
 reviews?:{rating:number;feedback:string;completed:string;published:true}[]
 validUntil?:number
 validForMs?:number
 reported?:import('./reported-groups').ReportedGroups
 insights?:import('./internal-insights').Insights
 username:string|null
 photo:string|null
 languages:string[]
 verified:boolean
 metrics:SafeMetric[]
}

export function directoryReady(page:DirectoryPage){
 return page.activeOnly===true && page.rows.every(r=>r.instagramActive===true&&r.kind==='creator'&&r.own_block===false)
}

export function planningReady(pool:{activeOnly:boolean;settingsWithheld:boolean;people:{instagramActive:boolean}[];settings:unknown}){
 return pool.activeOnly===true&&typeof pool.settingsWithheld==='boolean'&&
  (!pool.settingsWithheld||pool.settings===null)&&pool.people.every(person=>person.instagramActive===true)
}

export function visibleMetrics(row:DirectorySource,viewer:string,day:string){
 const release=row.disclosure
 if(!row.instagramActive||row.own_block||row.kind!=='creator'||!release||viewer!=='brand')return []
 if(!Array.isArray(release.permissions)||!Array.isArray(release.evidence))return []
 const grants=previewGrants(new Set(release.permissions.filter(isPortfolioMetric)),()=>true)
 const selected=release.permissions.filter(key=>key==='completedCollaborations'||
  (commercialInstagramDisclosure&&isPortfolioMetric(key)&&grants.has(key)))
 const metrics=discloseMetrics({ownerId:row.participant_id,viewerRole:viewer,surface:'brand-profile',
  published:release.published===true,selected,evidence:release.evidence,asOf:day,contentIds:new Set(release.contentIds)})
 // C14 checks window compatibility and inference. Directory rates additionally
 // require both disclosed inputs and the precise C03 denominator and result.
 const reach=metrics.find(m=>m.id==='reach')
 const total=metrics.find(m=>m.id==='interactions')
 return metrics.filter(m=>m.id!=='engagementPerReach'||!!(reach&&total&&
  m.value===rate(total.value,reach.value)&&release.evidence.some(e=>
   e?.metric===m.id&&e.accountId===row.participant_id&&e.observedOn===m.observedOn&&
   e.value===m.value&&e.denominator===reach.value&&!!eligibleMetric(e,row.participant_id,day)&&
   e.windowEndExclusive===m.window?.endExclusive&&e.windowDays===m.window?.days&&
   e.scope===m.window?.scope&&e.zone===m.window?.zone)))
}

function safePhoto(raw?:string){
 // Only CCB-hosted images explicitly authorized for the directory.
 return raw && /^\/creator-photos\/[\w-]+\.(?:jpg|jpeg|png|webp|avif)$/i.test(raw)?raw:null
}

export function creatorProfile(row:DirectorySource,viewer:string,day:string):CreatorProfile|null{
 if(!['brand','agent'].includes(viewer)||row.kind!=='creator'||row.instagramActive!==true||row.own_block!==false)return null
 const {participant_id,name,category,location,description,revision,state,sender,relationship_id}=row
 return {participant_id,name,category,location,description,revision,state,sender,relationship_id,
  kind:'creator',own_block:false,can_message:state==='accepted'&&!!relationship_id&&row.can_message===true,
  username:row.publicUsername&&/^[\w.]{1,30}$/.test(row.publicUsername)?row.publicUsername:null,
  photo:safePhoto(row.publicPhoto),verified:row.verifiedCreator===true,
  languages:row.publicLanguages?.filter(s=>typeof s==='string'&&s.trim())??[],
  metrics:visibleMetrics(row,viewer,day)}
}
