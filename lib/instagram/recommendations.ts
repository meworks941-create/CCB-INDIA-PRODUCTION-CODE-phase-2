import {analyzePublishing,preparePublishing} from '../publishing-intelligence/engine.ts'
import {contentActions,engagementActions,profileActions,publishingActions} from '../growth-planner/evidence.ts'
import {analyzeContent,prepareContent} from '../content-intelligence/engine.ts'
import {analyzeEngagement} from '../engagement/engine.ts'
import {contentInsights} from '../content-intelligence/insights.ts'
import {summarizeComparison} from '../content-experiments/analysis.ts'
import type {Period} from '../growth/contracts.ts'
import type {Prepared,Connected} from './prepare.ts'

// An IST account total is a snapshot of an exact completed window. The prior
// window arrives in the same import and must never become the current one.
export function reportAsOf(input:Prepared|null,today:string,days=30){
 let latest=''
 for(const row of input?.engagement.accountObservations??[]){
  const {periodStart:start,periodEnd:end,collectedAt}=row
  if(!start||!end||!collectedAt||end>today||end<=latest||row.availability!=='available'||
   row.account!==input?.engagement.account||row.zone!=='Asia/Kolkata'||row.value==null||
   Date.parse(end)-Date.parse(start)!==days*86400000)continue
  const age=Date.parse(collectedAt)+19800000-Date.parse(end)
  if(age>=0&&age<86400000)latest=end
 }
 return latest||today
}

// Data adapters keep the eligibility decisions in the original engines.
export function plannerEvidence(input:Prepared,today:string){
 const account=input.content.account
 const options={period:30,basis:168,objective:'views',definition:'reach',asOf:today} as const
 const content=analyzeContent(prepareContent(input.content,today),options)
 const engagement=analyzeEngagement(input.engagement,{...options,asOf:reportAsOf(input,today)})
 const prefs=input.publishing.preferences
 const source=preparePublishing(input.publishing,today)
 const posting=source?analyzePublishing(source,{...options,objective:prefs?.objective??'views'}):null
 return [...contentActions(content,account),...engagementActions(engagement,account),...profileActions(engagement,account),
  ...publishingActions(posting,account,prefs?.postsPerWeek!=null)]
}

export function dashboardInsights(input:Prepared,today:string){
 const options={period:30,basis:'lifetime',objective:'views',definition:'reach',asOf:today} as const
 const content=analyzeContent(prepareContent(input.content,today),options)
 return {...overviewPerformance(input,today,30),insights:content?.status==='available'?contentInsights(content,'views').slice(0,3):[]}
}

// Account windows use C03 exact measurements. Never sum daily reach or
// substitute the 30-day total when a different window is selected.
export function overviewPerformance(input:Prepared,today:string,period:Period){
 const asOf=reportAsOf(input,today,period)
 const analysis=analyzeEngagement(input.engagement,{period,basis:'lifetime',definition:'reach',asOf})
 const account=analysis.periodComparison.current
 const metrics:Record<string,{value:number|null;note:string}>={
  Followers:{value:input.followers,note:'Latest observed balance'}
 }
 for(const [label,value] of Object.entries({Views:account?.values.views?.value,Reach:account?.values.reach?.value,
   Interactions:account?.interactions.value,'Profile visits':account?.values.profileVisits?.value,'Engagement rate':account?.intensity.value})){
  metrics[label]={value:value??null,note:'Account · '+period+' completed days'}
 }
 // C03 has already checked compatible periods and rate denominators.
 const {changes}=analysis.periodComparison
 const comparisons=[
  {label:'Views',change:changes.views},{label:'Reach',change:changes.reach},
  {label:'Profile visits',change:changes.profileVisits},{label:'Interactions',change:changes.totalInteractions},{label:'Engagement rate',change:changes.intensity}
 ].flatMap(({label,change})=>change&&metrics[label]?.value===change.current?[{label,...change}]:[])
 return {asOf:account?asOf:null,metrics,comparisons}
}

export function compareAssignments(experiment:Connected['experiments'][number],media:ReadonlyMap<string,Connected['media'][number]>){
 if(experiment.variants.length!==2||experiment.variants[0].id===experiment.variants[1].id)return null
 const metric=experiment.metric??'reach'
 if(!['views','reach','shares','saved','total_interactions'].includes(metric))return null
 const seen=new Set<string>(),cohort=new Set<string>()
 const samples:[{value:number}[],{value:number}[]]=[[],[]]
 for(const [i,variant] of experiment.variants.entries()){
  for(const id of variant.media){
   const item=media.get(id)
   if(!item||seen.has(item.external))return null
   seen.add(item.external)
   const age=Date.parse(item.collected)-Date.parse(item.published)
   if(!Number.isFinite(age)||age<0)return null
   const day=new Date(Date.parse(item.published)+19800000).toISOString().slice(0,10)
   if(day<experiment.start||day>experiment.ending)return null
   cohort.add(JSON.stringify([item.format,item.product,age]))
   if(cohort.size!==1)return null
   const value=item.metrics?.[metric]
   if(value!=null&&Number.isSafeInteger(value)&&value>=0)samples[i].push({value})
  }
 }
 return summarizeComparison(samples[0],samples[1],'max')
}

