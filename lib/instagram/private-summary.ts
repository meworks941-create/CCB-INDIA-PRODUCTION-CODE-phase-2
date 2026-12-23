import {rate} from '../engagement/statistics.ts'
import {prepare,type Connected} from './prepare.ts'
import {buildDays,distribution,rankedMedia,formats} from './overview.ts'
import {reportAsOf} from './recommendations.ts'
import {analyzeEngagement} from '../engagement/engine.ts'
import {periodLabels} from './period-display.ts'

export const rankOptions={views:'Views',reach:'Reach',total_interactions:'Interactions',likes:'Likes',comments:'Comments',shares:'Shares',saved:'Saves'}
export type RankKey=keyof typeof rankOptions
export const dimensions={age:'Age',gender:'Gender',city:'Cities',country:'Countries'}
export type Dimension=keyof typeof dimensions
export const populations={followers:'Followers',reached:'Reached',engaged:'Engaged'}
export type Population=keyof typeof populations
export function privateSummary(data:Connected,allowed:{audience:boolean;content:boolean;performance:boolean},today:string){
 const input=prepare(data)
 const audience=allowed.audience?Object.keys(populations).map(population=>({
  population,groups:Object.keys(dimensions).map(dimension=>{
   const summary=distribution(input,population,dimension)
   return {dimension,rows:(summary?.shares??[]).map(row=>({label:row.label,count:row.value,share:row.reportedShare*100})),
    timeframe:summary?.timeframe,day:input.audience.datasets.filter(d=>d.population===population&&d.breakdown[0]===dimension)
     .map(d=>d.collectedAt).sort().at(-1)?.slice(0,10)}
  })
 })):null
 // Only ranked, owned items and their measured lifetime fields. No provider IDs, links or shared posts.
 const content=allowed.content?(Object.keys(rankOptions) as RankKey[]).map(metric=>({
  metric,rows:rankedMedia(data.media,'all',metric).filter(p=>p.metrics?.[metric]!=null).slice(0,3).map(p=>({
   title:p.caption?.trim().split('\n')[0].slice(0,72)||null,format:formats[p.format],date:p.published.slice(0,10),
   engagement:allowed.performance?rate(p.metrics?.total_interactions??null,p.metrics?.reach??null):null,
   metrics:Object.fromEntries(Object.keys(rankOptions).map(k=>[k,p.metrics?.[k]??null]))
  }))
 })):null
 const performance=allowed.performance?([7,14,30] as const).map(period=>{
  const end=reportAsOf(input,today,period)
  const {current,changes}=analyzeEngagement(input.engagement,{asOf:end,period,basis:'lifetime',definition:'reach'}).periodComparison
  const metrics=[
   {key:'views',label:'Views',value:current?.values.views?.value,delta:changes.views?.relative},
   {key:'reach',label:'Reach',value:current?.values.reach?.value,delta:changes.reach?.relative},
   {key:'total_interactions',label:'Interactions',value:current?.interactions.value,delta:changes.totalInteractions?.relative},
   {key:'intensity',label:'Engagement rate',value:current?.intensity.value,delta:changes.intensity?.absolute},
   {key:'profile_views',label:'Profile visits',value:current?.values.profileVisits?.value,delta:changes.profileVisits?.relative}
  ] as const
  return {period,...periodLabels(end,period),metrics:metrics.map(m=>({...m,points:buildDays(data.balances,m.key,period,end).points.map(p=>({date:p.date,value:p.value}))}))}
 }):null
 return {audience,content,performance,updated:data.lastSuccess??null}
}
export type PrivateSummary=ReturnType<typeof privateSummary>
