import {onlineGrid} from './signals.ts'
import {definitions,type Context,type Observation} from '../growth/contracts.ts'
import {definitionVersion as engagementVersion,type EngagementProfile,type AccountObservation,type MediaObservation} from '../engagement/contracts.ts'
import {definitionVersion as contentVersion,type ContentProfile,type ContentMetadata,type ContentObservation} from '../content-intelligence/contracts.ts'
import {definitionVersion as audienceVersion,providerMetrics,type AudienceProfile,type AudienceDataset} from '../audience/contracts.ts'
import {publishingConfig,definitionVersion as postingVersion,type PublishingProfile} from '../publishing-intelligence/contracts.ts'
import type {QualityProfile} from '../audience-quality/contracts.ts'
import {version} from './provider.ts'
import {validFact,type Fact} from './measurements.ts'

export type Draft={id:string;title:string;caption:string;format:string;status:string;revision:number;day:string|null;link:string|null}
type Base={route?:'instagram-login'|'unified-login';import?:import('./progress.ts').ImportStatus|null;lastSuccess?:string|null;progress?:{calls:number;records:number;error:string|null;started:string;finished:string|null}|null;drafts:Draft[];connection:string|null}
type Balance={start?:string|null;key:string;value:number|null;at:string|null;ending:string|null;collected:string}
export type HistorySample={collected:string;metrics:Record<string,number|null>|null}
type Media={history?:HistorySample[]|null;category?:string|null;tags?:string[];classificationRevision?:number;id:string;external:string;format:ContentMetadata['format'];product:string|null;published:string;caption:string|null;permalink:string|null;collected:string;metrics:Record<string,number|null>|null}
type Distribution={population:'follower'|'reached_audience'|'engaged_audience';dimension:'country'|'city'|'age'|'gender';timeframe:'last_30_days'|'this_month';collected:string;availability:string;categories:AudienceDataset['categories']|null}
export type Connected=Base&{state:'connected';account:string;generation:number;username:string;revision:number;lastSync:string|null;sync:string|null;
 facts?:Fact[];balances:Balance[];media:Media[];audience:Distribution[];activity:{hour:number;value:number|null;zone:string|null;collected:string}[];
 savedMarkets:string[];savedFindings:string[];targets:{id:string;revision:number;label:string;value:number}[];
 preferences:{groups?:('requires-attention'|'upcoming'|'awaiting-response')[];countries?:string[];schedule?:Partial<import('../publishing-intelligence/contracts.ts').SchedulePreferences>;weekly:number;objective:string;revision:number}|null;reports:{minimum?:number|null;from?:string|null;through?:string|null;collaboration:string;revision:number;metrics:string[]}[];
 goals:{revision?:number;id:string;start:string;target:number;baseline:number;deadline:string;status:string}[];
 actions:{id:string;snoozedUntil?:string|null;waiting:string|null;revision:number;title:string;status:string;start:string;ending:string}[];
 experiments:{archived?:string|null;id:string;metric?:string;current?:number;revision:number;title:string;hypothesis:string;start:string;ending:string;variants:{id:string;label:string;media:string[]}[]}[]}
export type WorkspaceData=Connected|Base&{state:'expired'|'disconnected'}
const iso=(time:string)=>new Date(time).toISOString()
const measured=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n:null
export function prepare(data:Connected){
 const common={account:data.account,provenance:'measured' as const,label:'Your account',
  ...(data.route==='unified-login'&&data.lastSuccess?{lifetimeThrough:Date.parse(data.lastSuccess)}:{})}
 const zone='Asia/Kolkata' as const
 const context={account:data.account,zone,source:'account-snapshot',provenance:'measured'} as const satisfies Context
 const records:Observation[]=[],accountObservations:AccountObservation[]=[]
 const totals={
  period_views:['views','views'],period_reach:['periodReach','reach'],
  period_total_interactions:['interactions','totalInteractions'],period_profile_views:['visits','profileVisits']
 } as const
 for(const row of data.balances){
  if(Object.hasOwn(totals,row.key)&&row.start&&row.ending){
   const [metric,interaction]=totals[row.key as keyof typeof totals]
   const begin=Date.parse(row.start)+19800000,finish=Date.parse(row.ending)+19800000
   const value=measured(row.value)
   if(value===null||begin%86400000!==0||finish%86400000!==0||
    ![7,14,30,60].includes((finish-begin)/86400000)||!(Date.parse(row.collected)>=finish-19800000))continue
   const start=new Date(begin).toISOString().slice(0,10),end=new Date(finish).toISOString().slice(0,10)
   const [unit,aggregation]=definitions[metric]
   records.push({...context,metric,unit,aggregation,scope:'account',version:1,start,end,observedAt:iso(row.collected),availability:'available',value})
   accountObservations.push({version:engagementVersion,scope:'account',account:data.account,metric:interaction,metricId:row.key.slice(7),
    periodStart:start,periodEnd:end,paidScope:'unknown',availability:'available',zone,batch:null,provider:data.route??'instagram-login',apiVersion:version,provenance:'measured',value,collectedAt:iso(row.collected)})
   continue
  }
  const end=row.key==='followers_count'?row.at:row.key==='reach'?row.ending:null
  if(!end)continue
  // C01 requires exact local midnight. Never round a current balance to an earlier boundary.
  const boundary=Date.parse(end)+19800000
  if(!Number.isFinite(boundary)||boundary%86400000!==0)continue
  const metric=row.key==='followers_count'?'followers':'dailyReach'
  const [unit,aggregation]=definitions[metric]
  const day=new Date(boundary).toISOString().slice(0,10)
  const value=measured(row.value)
  records.push({...context,metric,unit,aggregation,scope:'account',version:1,start:metric==='followers'?day:new Date(boundary-86400000).toISOString().slice(0,10),
   end:day,observedAt:iso(row.at??row.collected),availability:value===null?'unavailable':'available',value})
 }
 const growth={context,records}
 const native={account:data.account,zone:'UTC',source:'instagram.active_follower_count.v27',provenance:'measured'} as const
 const history:Observation[]=[]
 const extras=new Map<string,Record<string,number>>()
 const components={accounts_engaged:'accountsEngaged',likes:'likes',comments:'comments',saves:'saves',shares:'shares',replies:'replies',reposts:'reposts'} as const
 for(const f of data.facts??[]){
  if(!validFact(f)||f.dimension||!f.collected||!Number.isFinite(Date.parse(f.collected))||!f.end||!(Date.parse(f.end)<=Date.parse(f.collected)))continue
  if(f.group==='native'&&f.key==='active_follower_count'){
   const end=iso(f.end),date=end.slice(0,10)
   history.push({...native,metric:'followers',scope:'account',unit:'followers',aggregation:'snapshot',version:1,
    observedAt:end,start:date,end:date,value:f.value,availability:'available'})
  }
  if(f.group==='owned'&&f.ref){
   const k=f.ref+'|'+iso(f.collected)
   if(!extras.has(k))extras.set(k,{})
   extras.get(k)![f.key]=f.value
  }
  if(f.group==='account'&&Object.hasOwn(components,f.key)&&f.start){
   const start=Date.parse(f.start)+19800000,end=Date.parse(f.end)+19800000
   if(start%86400000||end%86400000||![7,14,30].includes((end-start)/86400000))continue
   accountObservations.push({account:data.account,metric:components[f.key as keyof typeof components],metricId:f.key,
    periodStart:new Date(start).toISOString().slice(0,10),periodEnd:new Date(end).toISOString().slice(0,10),paidScope:'unknown',
    scope:'account',availability:'available',provider:'unified-login',apiVersion:version,zone,batch:null,value:f.value,
    version:engagementVersion,provenance:'measured',collectedAt:iso(f.collected)})
  }
 }
 history.sort((a,b)=>a.observedAt.localeCompare(b.observedAt))
 const forecast=history.length?{records:history,context:native}:{records:records.filter(r=>r.metric==='followers'),context}
 const media:MediaObservation[]=[],metadata:ContentMetadata[]=[],observations:ContentObservation[]=[]
 const seen=new Set<string>()
 for(const row of data.media){
  if(seen.has(row.external)||!['image','reel','carousel','video','story'].includes(row.format))continue
  seen.add(row.external)
  const base={account:data.account,mediaId:row.external,provenance:'measured' as const,collectedAt:iso(row.collected)}
  const info={format:row.format,publishedAt:iso(row.published),title:row.caption?.slice(0,80)||null}
  metadata.push({...base,...info,scope:'metadata',version:contentVersion,productType:row.product,caption:row.caption,permalink:row.permalink,durationSeconds:null,durationSource:null,category:row.category??null,tags:row.tags??[]})
  for(const sample of [row,...(row.history??[])]){
   const metrics=Object.fromEntries(Object.entries(sample.metrics??{}).filter(([key])=>['total_interactions','saved','comments','likes','reach','views','shares'].includes(key))
    .map(([key,n])=>[key==='total_interactions'?'totalInteractions':key==='saved'?'saves':key,measured(n)]))
   const age=(Date.parse(sample.collected)-Date.parse(row.published))/3600000
   const extra=extras.get(row.external+'|'+iso(sample.collected))
   if(extra?.reposts!=null)metrics.reposts=extra.reposts
   const attention:Record<string,number>={}
   if(extra&&row.format==='reel'){
    for(const [key,target] of Object.entries({ig_reels_avg_watch_time:'avgWatchTime',ig_reels_video_view_total_time:'totalWatchTime',reels_skip_rate:'skipRate'}))
     if(extra[key]!=null)attention[target]=extra[key]
   }
   if(!Number.isFinite(age)||age<0)continue
   const add=(observation:'fixed-age'|'lifetime',ageHours:number|null)=>{
    const facts={...base,collectedAt:iso(sample.collected),metrics,provider:data.route??'instagram-login',apiVersion:version,observation,ageHours,paidScope:'unknown' as const}
    observations.push({...facts,metrics:{...metrics,...attention},scope:'observation',version:contentVersion,intervalStart:null,intervalEnd:null,
     units:{watchTime:attention.avgWatchTime!=null||attention.totalWatchTime!=null?'milliseconds':null,skipRate:attention.skipRate!=null?'percent':null}})
    media.push({...facts,...info,scope:'media',version:engagementVersion,followers:null,followersBasis:null})
   }
   add('lifetime',null)
   if(age===24||age===168)add('fixed-age',age)
  }
 }
 const content:ContentProfile={...common,zone,metadata,observations,componentSemantics:'partial'}
 const engagement={...common,zone,accountObservations,media,componentSemantics:{account:'partial',media:'partial'}} satisfies EngagementProfile
 const datasets:AudienceDataset[]=data.audience.map(d=>{
  const population=({follower:'followers',engaged_audience:'engaged',reached_audience:'reached'} as const)[d.population]
  return {version:audienceVersion,account:data.account,population,breakdown:[d.dimension],unit:'count',populationTotal:null,reportedTotal:null,
   timeframe:d.timeframe,periodStart:null,periodEnd:null,collectedAt:iso(d.collected),zone:null,provider:data.route??'instagram-login',metric:providerMetrics[population],
   apiVersion:version,availability:d.availability==='available'?'available':'not-collected',provenance:'measured',completeness:'unknown',truncationLimit:null,suppressed:false,categories:d.categories??[]}
 })
 const audience={...common,datasets} satisfies AudienceProfile
 const prefs=data.preferences
 // A count of interactions is not the engagement-per-reach objective.
 const publishing:PublishingProfile={...common,content,publishingCoverage:null,preferences:prefs?{
  ...prefs.schedule,
  ...(Number.isInteger(prefs.weekly)&&prefs.weekly>=1&&prefs.weekly<=publishingConfig.maxPlanPosts?{postsPerWeek:prefs.weekly}:{}),
  ...((prefs.objective==='reach'||prefs.objective==='views')?{objective:prefs.objective}:{})
 }:null,
  activity:data.activity.map(row=>({version:postingVersion,scope:'activity',account:data.account,metricId:'online_followers',aggregation:'aggregate-hour',date:null,weekday:null,
   hour:row.hour,value:row.value,availability:row.value===null?'not-collected':'available',sourceZone:row.zone,periodStart:null,periodEnd:null,
   collectedAt:iso(row.collected),provider:data.route??'instagram-login',apiVersion:version,completeness:'unknown',provenance:'measured'}))}
 const quality:QualityProfile={...common,audience,content,growth:history.length?forecast:growth,engagement,events:[]}
 const daily=data.balances.filter(r=>r.key==='reach'&&r.ending&&measured(r.value)!==null&&Date.parse(r.ending)<=Date.parse(r.collected))
  .sort((a,b)=>Date.parse(b.ending!)-Date.parse(a.ending!))[0]
 return {growth,forecast,content,engagement,audience,publishing,quality,online:onlineGrid((data.facts??[]).filter(f=>validFact(f))),dailyReach:daily?{value:daily.value,ending:daily.ending!}:null,followers:measured(data.balances.find(r=>r.key==='followers_count'&&measured(r.value)!==null)?.value)}
}
export type Prepared=ReturnType<typeof prepare>
