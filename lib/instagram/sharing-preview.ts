import {analyzeContent,prepareContent} from '../content-intelligence/engine.ts'
import {formatLabels} from '../content-intelligence/contracts.ts'
import {analyzeGrowth} from '../growth/engine.ts'
import {instagramReference,type SafeContent} from '../portfolio-references.ts'
import {previewGrants} from '../portfolio-sharing-controls.ts'
import {prepare,type Connected} from './prepare.ts'
import {buildDays,distribution} from './overview.ts'
import {reportAsOf} from './recommendations.ts'
import {analyzeEngagement} from '../engagement/engine.ts'
import {change} from '../engagement/statistics.ts'
import {periodLabels} from './period-display.ts'
import type {PortfolioMetricId} from '../portfolio-disclosure.ts'

const measures=['reach','views','likes','comments','shares','saves'] as const
const breakdowns=[
 ['audienceAges','age','Age groups'],
 ['audienceCities','city','Top cities'],
 ['audienceCountries','country','Countries']
] as const

function selectedContent(data:Connected,selected:ReadonlySet<PortfolioMetricId>,today:string,references:readonly SafeContent[]){
 if(!selected.has('views')||(!selected.has('formatViews')&&!selected.has('contentViews')))return
 const input=prepare({...data,activity:[],balances:[],audience:[],facts:[]})
 const report=analyzeContent(prepareContent(input.content,today),{period:30,basis:168})
 if(!report||report.status!=='available'||report.provenance!=='measured'||report.account!==data.account)return
 const eligible=report.cohort.filter(item=>item.observed&&item.ageHours===168&&item.views!=null)
 const formats=selected.has('formatViews')?report.formats.flatMap(group=>{
  const count=eligible.filter(item=>item.format===group.format).length
  return count>=3&&group.viewsMedian!=null?[{label:formatLabels[group.format],value:group.viewsMedian,count}]:[]
 }):[]
 // A public manual reference must match an observed owned post exactly.
 // Never use private captions, provider IDs, media URLs or unrelated posts.
 const posts=selected.has('contentViews')?references.flatMap(ref=>{
  if(ref.source==='Content Studio demo')return []
  const url=instagramReference(ref.url)
  if(!url)return []
  const matches=data.media.filter(item=>instagramReference(item.permalink)===url)
  if(matches.length!==1)return []
  const item=eligible.find(post=>post.id===matches[0].external)
  return item?.views!=null?[{label:ref.title,value:item.views}]:[]
 }).sort((a,b)=>b.value-a.value).slice(0,5):[]
 return formats.length||posts.length?{formats,posts}:undefined
}

// An owner-only visualization. Never use this projection for another viewer.
// Filter before selecting dates so a hidden metric cannot influence the window.
export function sharingPreview(data:Connected,selected:ReadonlySet<PortfolioMetricId>,today:string,references:readonly SafeContent[]=[]){
 selected=previewGrants(selected,()=>true)
 const keys=measures.filter(k=>selected.has(k))
 const dimensions=breakdowns.filter(([id])=>selected.has(id))
 const total=selected.has('interactions')
 const rate=selected.has('engagementPerReach')
 const balances=data.balances.filter(row=>keys.some(key=>row.key==='period_'+key)
  ||total&&row.key==='period_total_interactions'||selected.has('followers')&&row.key==='followers_count')
 const input=prepare({...data,balances,media:[],activity:[],
  facts:data.facts?.filter(f=>f.group==='account'&&keys.some(key=>key===f.key)),
  audience:data.audience.filter(d=>d.population==='follower'&&dimensions.some(([,key])=>key===d.dimension))})
 const performance=keys.length?([30,14,7] as const).flatMap(period=>{
  const end=reportAsOf(input,today,period)
  const {current,previous,changes}=analyzeEngagement(input.engagement,
   {asOf:end,period,basis:'lifetime',definition:'reach'}).periodComparison
  const metrics:{key:typeof measures[number]|'interactions'|'engagementPerReach';value:number|null;prior:number|null;delta:number|null;points:{date:string;value:number|null}[]}[]=keys.flatMap(key=>{
   const now=current?.values[key],before=previous?.values[key]
   const value=now?.availability==='available'?now.value:null
   const prior=before?.availability==='available'&&before.metricId===now?.metricId?before.value:null
   const points=key==='reach'||key==='views'
    ?buildDays(balances,key,period,end).points.map(({date,value})=>({date,value})):[]
   if(value==null&&!points.some(p=>p.value!=null))return []
   return [{key,value,prior,delta:change(prior,value,'count')?.relative??null,points}]
  })
  // C03 owns both calculations and comparisons. A classified subtotal
  // of likes, comments, saves and shares cannot replace total interactions.
  if(total&&current?.interactions.value!=null){
   const comparison=changes.totalInteractions
   metrics.push({key:'interactions',value:current.interactions.value,prior:comparison?.previous??null,
    delta:comparison?.relative??null,points:buildDays(balances,'total_interactions',period,end).points.map(({date,value})=>({date,value}))})
   if(rate&&!current.intensity.reason&&current.intensity.value!=null){
    metrics.push({key:'engagementPerReach',value:current.intensity.value,prior:changes.intensity?.previous??null,
     delta:changes.intensity?.absolute??null,points:buildDays(balances,'intensity',period,end).points.map(({date,value})=>({date,value}))})
   }
  }
  return metrics.length?[{period,end,...periodLabels(end,period),metrics}]:[]
 }):[]
 const audience=dimensions.flatMap(([,dimension,label])=>{
  const d=distribution(input,'followers',dimension)
  if(!d?.shares.length)return []
  const rows=d.shares.map(r=>({label:r.label,share:r.reportedShare}))
   .filter(r=>Number.isFinite(r.share)&&r.share>=0&&r.share<=1)
  if(!rows.length)return []
  if(dimension!=='age')rows.sort((a,b)=>b.share-a.share)
  else rows.sort((a,b)=>a.label.localeCompare(b.label,'en',{numeric:true}))
  const date=input.audience.datasets.filter(v=>v.breakdown[0]===dimension).map(v=>v.collectedAt).sort().at(-1)?.slice(0,10)
  return [{dimension,label,rows,timeframe:d.timeframe,date}]
 })
 const content=selectedContent(data,selected,today,references)
 const latest=selected.has('followers')?buildDays(balances,'followers_count',60,today).points.reverse().find(p=>p.value!=null):undefined
 const growth=selected.has('netGrowth')?analyzeGrowth(input.growth.records,input.growth.context,today,30).data?.current:null
 return {performance,audience,...(content?{content}:{}),
  ...(latest?{followers:{value:latest.value!,date:latest.date}}:{}),
  ...(growth?.net!=null?{growth:{net:growth.net,end:growth.end,percent:selected.has('growthPercent')?growth.percent:null}}:{})}
}
export type SharingPreview=ReturnType<typeof sharingPreview>
