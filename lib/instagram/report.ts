import type {Connected,WorkspaceData} from './prepare.ts'
import {descriptiveComparison,evaluateTarget} from '../campaign-reporting/calculations.ts'

export type Publication={publication:string;collaboration:string;title:string;link:string;media:string|null;association:string|null;brand:string|null;shared:boolean}
export type PrivateSummary={metric:string;observations:{number:number;value:number;day:string}[];references:number;total:number|null}

export function reportSample(media:Connected['media'][number],settings?:Connected['reports'][number]){
 if(!settings?.from&&!settings?.through)return media
 if(!settings.from||!settings.through||settings.from>settings.through)return null
 // The range selects a snapshot, not conversions or increments inside that interval.
 const start=Date.parse(settings.from),end=Date.parse(settings.through)+86400000
 let selected=null
 for(const sample of [media,...media.history??[]]){
  const time=Date.parse(sample.collected)
  if(time>=start&&time<end&&(!selected||time>Date.parse(selected.collected)))selected=sample
 }
 return selected
}

// Owner export contains only ordinal, collection date and measurement. No links,
// identities, captions, terms, action plans or internal reference IDs.
export function ownerReport(data:WorkspaceData,rows:Publication[],id:string):PrivateSummary|null{
 if(data.state!=='connected')return null
 const settings=data.reports.find(x=>x.collaboration===id)
 const key=settings?.metrics[0]??'views'
 if(!['views','reach','total_interactions'].includes(key))return null
 const selected=rows.filter(r=>r.collaboration===id)
 const media=new Map(data.media.map(m=>[m.id,m]))
 const seen=new Set<string>()
 const observations:PrivateSummary['observations']=[]
 for(const [i,r] of selected.entries()){
  if(!r.association||!r.media)continue
  if(seen.has(r.media))return null
  seen.add(r.media)
  const post=media.get(r.media)
  const current=post&&reportSample(post,settings)
  const value=current?.metrics?.[key]
  if(!current||value==null||!Number.isSafeInteger(value)||value<0)continue
  observations.push({number:i+1,value,day:new Date(current.collected).toISOString().slice(0,10)})
 }
 if(!observations.length)return null
 const sum=observations.reduce((total,r)=>total+r.value,0)
 return {metric:key.replaceAll('_',' '),observations,references:selected.length,
  total:observations.length===selected.length&&key!=='reach'&&Number.isSafeInteger(sum)?sum:null}
}
export function assessReport(r:PrivateSummary,target:number|null){
 const days=r.observations.map(o=>o.day).sort()
 const context={metric:r.metric,unit:'count',scope:'lifetime per publication',windowStart:days[0],windowEnd:days.at(-1)!}
 return {target:evaluateTarget(target===null?null:{...context,direction:'minimum',value:target},r.total===null?null:{...context,value:r.total},false),
  difference:descriptiveComparison(r.total,target,false)}
}

