import {rate} from '../engagement/statistics.ts'
import {isoDay,dayMs} from '../growth/contracts.ts'
import type {Connected} from './prepare.ts'
import {normalizeDataset} from '../audience/normalization.ts'
import {summarize} from '../audience/distribution.ts'
import type {Prepared} from './prepare.ts'

export const trendNames={
 views:'Views',reach:'Reach',provider_reach:'Reach (Meta day)',total_interactions:'Interactions',intensity:'Engagement rate',profile_views:'Profile visits',follower_count:'Follower activity',followers_count:'Follower balance'
}
export type Trend=keyof typeof trendNames
const ist=19800000
export function buildDays(rows:Connected['balances'],metric:Trend,days:number,today:string){
 const byDay=new Map<string,Map<string,{value:number;asOf:number}>>()
 const providerDay=metric==='follower_count'||metric==='provider_reach'
 for(const r of rows){
  if(r.value==null||!Number.isSafeInteger(r.value)||r.value<0)continue
  const end=Date.parse(r.ending??''),start=Date.parse(r.start??''),asOf=Date.parse(r.collected)
  if(!Number.isFinite(asOf))continue
  let date:string,key:string
  if(r.key==='followers_count'&&r.at){
   if(!Number.isFinite(Date.parse(r.at)))continue
   date=isoDay(Math.floor((Date.parse(r.at)+ist)/dayMs));key=r.key
  }else if((r.key==='follower_count'||r.key==='reach')&&end<=asOf){
   date=isoDay(Math.floor(end/dayMs));key=r.key==='reach'?'provider_reach':r.key
  }else if(r.key.startsWith('period_')&&end-start===dayMs&&(start+ist)%dayMs===0&&end<=asOf){
   date=isoDay((start+ist)/dayMs);key=r.key.slice(7)
  }else continue
  const bucket=byDay.get(date)??new Map()
  if(!bucket.has(key)||bucket.get(key).asOf<asOf)bucket.set(key,{value:r.value,asOf})
  byDay.set(date,bucket)
 }
 const values=new Map<string,number>()
 for(const [day,m] of byDay){
  const interactions=m.get('total_interactions'),reach=m.get('reach')
  const value=metric==='intensity'?interactions&&reach?rate(interactions.value,reach.value):null:m.get(metric)?.value
  if(value!=null&&Number.isFinite(value))values.set(day,value)
 }
 // Day totals use complete IST days. Native reach and follower activity retain Meta's UTC ending date.
 const through=Date.parse(today)/dayMs-(metric==='followers_count'?0:1)
 const points=Array.from({length:days},(_,i)=>{
  const n=through-days+i+1,date=isoDay(n),priorDate=isoDay(n-days)
  return {date,priorDate,value:values.get(date)??null,previous:values.get(priorDate)??null}
 })
 return {points,providerDay,coverage:points.filter(p=>p.value!=null).length,previous:points.filter(p=>p.previous!=null).length}
}
export function distribution(input:Prepared,population:string,dimension:string){
 const row=input.audience.datasets.filter(d=>d.population===population&&d.breakdown[0]===dimension)
  .sort((a,b)=>(b.collectedAt??'').localeCompare(a.collectedAt??''))[0]
 if(!row)return null
 const summary=summarize(normalizeDataset(row,{account:input.audience.account,provenance:'measured'}))
 return summary?{...summary,timeframe:row.timeframe}:null
}
export const formats:Record<string,string>={image:'Photo',carousel:'Carousel',video:'Video',reel:'Reel',story:'Story',unknown:'Other'}
export function rankedMedia(media:Connected['media'],format:string,key:string,ascending=false){
 return media.filter(m=>format==='all'||m.format===format).sort((a,b)=>{
  const x=key==='published'?Date.parse(a.published):a.metrics?.[key],y=key==='published'?Date.parse(b.published):b.metrics?.[key]
  return (x==null?y==null?0:1:y==null?-1:(ascending?1:-1)*(x-y))||Date.parse(b.published)-Date.parse(a.published)
 })
}
