import {change,rate} from '../engagement/statistics.ts'
import {categoryIdentity,type Dimension} from '../audience/contracts.ts'
import {proportions,total} from '../audience/statistics.ts'
import {periodLabels} from '../instagram/period-display.ts'
import type {SharingPreview} from '../instagram/sharing-preview.ts'

const units={reach:'accounts',views:'views',interactions:'actions',engagementPerReach:'%',likes:'actions',comments:'actions',shares:'actions',saves:'actions'}
const components=['likes','comments','shares','saves']
const dimensions={audienceAges:['age','Age groups'],audienceCities:['city','Top cities'],audienceCountries:['country','Countries']} as const
const formats={reel:'Reels',image:'Photos',carousel:'Carousels',video:'Videos',story:'Stories'}
const scopes={'unknown':'Instagram totals · paid activity may be included',organic:'Organic','organic-and-paid':'Organic and paid'}
const day=86400000,ist=19800000
type Metric=keyof typeof units
type Scope=keyof typeof scopes
type Observation={id:Metric;days:number;value:number;period:'current'|'previous'|'day';start:string;endExclusive:string;scope:Scope;collectedAt:string}
type Measure=SharingPreview['performance'][number]['metrics'][number]
export type Insights={
 performance:{period:number;end:string;current:string;prior:string;metrics:(Measure&{scope?:string;measured?:string})[]}[]
 audience:(Omit<SharingPreview['audience'][number],'dimension'|'label'>&{dimension:Dimension;label:string;reported?:boolean})[]
 followers?:{value:number;date:string}
 content?:{formats:{label:string;value:number;count:number;scope?:string;context?:string}[];posts:{label:string;value:number}[]}
 growth?:SharingPreview['growth']
}
export type InternalResult={insights?:Insights;username?:string}

function object(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==='object'&&!Array.isArray(x)}
function int(x:unknown):x is number{return typeof x==='number'&&Number.isSafeInteger(x)&&x>=0}
function validDate(s:unknown):s is string{
 return typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
}
function stamp(s:unknown,now:number,days=60):s is string{
 return typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(s)&&
  validDate(s.slice(0,10))&&Date.parse(s)<=now&&Date.parse(s)>=now-days*day
}
const date=(ms:number)=>new Date(ms).toISOString().slice(0,10)
const localDate=(s:string)=>date(Date.parse(s)+ist)
const scope=(x:unknown):x is Scope=>typeof x==='string'&&Object.hasOwn(scopes,x)
function observation(x:unknown,card:boolean,now:number):x is Observation{
 if(!object(x)||typeof x.id!=='string'||!Object.hasOwn(units,x.id)||units[x.id as Metric]!==x.unit||
  x.zone!=='Asia/Kolkata'||!scope(x.scope)||!stamp(x.collectedAt,now)||!validDate(x.start)||!validDate(x.endExclusive))return false
 const days=(Date.parse(x.endExclusive)-Date.parse(x.start))/day
 const age=(Date.parse(date(now+ist))-Date.parse(x.endExclusive))/day
 if(x.days!==days||age<0||age+days>60||localDate(x.collectedAt)<x.endExclusive)return false
 if(x.id==='engagementPerReach'?typeof x.value!=='number'||!Number.isFinite(x.value)||x.value<0:!int(x.value))return false
 if(card&&(days!==30||x.period!=='current'||components.includes(x.id)))return false
 if(x.period==='day')return days===1&&!components.includes(x.id)
 return [7,14,30,60].includes(days)&&(x.period==='current'?age<=2:x.period==='previous'&&days!==60)
}
function performance(raw:unknown,card:boolean,now:number):Insights['performance']{
 if(!Array.isArray(raw)||raw.length>320||!raw.every(x=>observation(x,card,now)))return []
 const rows=raw as Observation[]
 const index=new Map<string,Observation>()
 const anchors=new Map<number,string>()
 for(const row of rows){
  const key=[row.id,row.period,row.days,row.endExclusive].join('/')
  if(index.has(key))return []
  index.set(key,row)
  if(row.period==='current'){
   if(anchors.has(row.days)&&anchors.get(row.days)!==row.endExclusive)return []
   anchors.set(row.days,row.endExclusive)
  }
 }
 const totals=rows.some(r=>r.id==='interactions')
 function get(id:Metric,period:Observation['period'],days:number,end:string,basis?:Scope){
  const r=index.get([id,period,days,end].join('/'))
  if(!r||basis&&r.scope!==basis||totals&&components.includes(id))return
  if(id==='engagementPerReach'){
   const reach=index.get(['reach',period,days,end].join('/'))
   const total=index.get(['interactions',period,days,end].join('/'))
   if(!reach||!total||total.scope!==r.scope||reach.scope!==r.scope)return
   const calculated=rate(total.value,reach.value)
   // PostgreSQL jsonb can serialize float8 to 15 significant digits.
   // Require the exact C03 value or its exact wire representation.
   if(calculated===null||r.value!==calculated&&r.value!==Number(calculated.toPrecision(15)))return
   return {...r,value:calculated}
  }
  return r
 }
 return [30,14,7,60].flatMap(period=>{
  const end=anchors.get(period)
  if(!end)return []
  const metrics=(Object.keys(units) as Metric[]).flatMap(key=>{
   const r=get(key,'current',period,end)
   if(!r)return []
   const prior=get(key,'previous',period,r.start,r.scope)?.value??null
   const ratio=key==='engagementPerReach'
   const delta=change(prior,r.value,ratio?'rate':'count')
   const points=card||components.includes(key)?[]:Array.from({length:period},(_,i)=>{
    const start=Date.parse(r.start)+day*i
    return {date:date(start),value:get(key,'day',1,date(start+day),r.scope)?.value??null}
   })
   return [{key,value:r.value,prior,delta:ratio?delta?.absolute??null:delta?.relative??null,
    points:points.some(p=>p.value!=null)?points:[],scope:scopes[r.scope],measured:localDate(r.collectedAt)}]
  })
  return metrics.length?[{period,end,...periodLabels(end,period),metrics}]:[]
 })
}

function audience(raw:unknown,card:boolean,now:number):Insights['audience']{
 if(!Array.isArray(raw)||raw.length>3)return []
 return raw.flatMap(r=>{
  if(!object(r)||typeof r.id!=='string'||!Object.hasOwn(dimensions,r.id)||raw.filter(a=>a?.id===r.id).length!==1||
    r.unit!=='fraction'||r.timeframe!=='last_30_days'||!stamp(r.collectedAt,now,7)||!Array.isArray(r.cells)||
    (card?r.cells.length!==1:r.cells.length<2||r.cells.length>300))return []
  const rows:{label:string;share:number}[]=[]
  const seen=new Set<string>()
  for(const c of r.cells){
   if(!object(c)||typeof c.label!=='string'||!c.label.trim()||c.label.length>120||/[\x00-\x1f\x7f]/.test(c.label)||
    typeof c.share!=='number'||!Number.isFinite(c.share)||c.share<=0||c.share>=1)return []
   const name=c.label.trim().toLowerCase()
   if(seen.has(name))return []
   seen.add(name)
   rows.push({label:c.label.trim(),share:c.share})
  }
  if(!card&&Math.abs(rows.reduce((n,c)=>n+c.share,0)-1)>1e-6)return []
  const [dimension,label]=dimensions[r.id as keyof typeof dimensions]
  rows.sort((a,b)=>dimension==='age'?a.label.localeCompare(b.label,'en',{numeric:true}):b.share-a.share)
  return [{dimension,label,timeframe:'last_30_days' as const,date:localDate(r.collectedAt),rows}]
 })
}

// Shared measurement parser. The active directory must first validate the 69 envelope.
export function internalInsights(raw:unknown,surface:'card'|'profile',now=Date.now()):InternalResult{
 if(!object(raw))return {}
 const card=surface==='card'
 const result:InternalResult={}
 if(typeof raw.handle==='string'&&/^[A-Za-z0-9_.]{1,30}$/.test(raw.handle))result.username=raw.handle
 const data:Insights={performance:performance(raw.performance,card,now),audience:[]}
 const f=raw.followers
 if(object(f)&&int(f.value)&&f.unit==='followers'&&stamp(f.observedAt,now)&&stamp(f.collectedAt,now)&&Date.parse(f.observedAt)<=Date.parse(f.collectedAt)){
  data.followers={value:f.value,date:localDate(f.observedAt)}
 }else if(f===undefined)data.audience=audience(raw.audience,card,now)
 const groups=raw.formats
 if(Array.isArray(groups)&&groups.length<=5){
  const eligible=groups.flatMap(g=>{
   if(!object(g)||typeof g.format!=='string'||!Object.hasOwn(formats,g.format)||card&&g.format!=='reel'||
    groups.filter(v=>v?.format===g.format).length!==1||g.unit!=='views'||g.zone!=='Asia/Kolkata'||!scope(g.scope)||
    !int(g.count)||g.count<3||g.basisHours!==168||g.publicationDays!==30||!stamp(g.latestCollection,now,30)||
    typeof g.median!=='number'||!Number.isFinite(g.median)||g.median<0||g.median>Number.MAX_SAFE_INTEGER||g.median%0.5!==0||
    g.count%2===1&&!int(g.median))return []
   return [{label:formats[g.format as keyof typeof formats],value:g.median,count:g.count,scope:g.scope,context:scopes[g.scope]+' · '+localDate(g.latestCollection)}]
  })
  if(eligible.length)data.content={formats:eligible,posts:[]}
 }
 if(data.performance.length||data.audience.length||data.followers||data.content)result.insights=data
 return result
}

const fields={
 performance:['id','days','value','period','start','endExclusive','scope','collectedAt','zone','unit'],
 formats:['format','unit','scope','count','median','basisHours','publicationDays','zone','latestCollection'],
 audience:['id','unit','timeframe','collectedAt','cells']
}
function exact(value:unknown,names:string[]):value is Record<string,unknown>{
 return object(value)&&Object.keys(value).length===names.length&&names.every(key=>Object.hasOwn(value,key))
}
export function jointInsights(raw:unknown,surface:'card'|'profile',now=Date.now()):{insights?:Insights;validUntil?:number}{
 if(!exact(raw,['data','version','validUntil'])||!object(raw.data)||
  typeof raw.version!=='string'||!/^[a-f0-9]{64}$/.test(raw.version)||
  !stamp(raw.validUntil,now+31000,1))return {}
 const until=Date.parse(raw.validUntil)
 if(until<=now)return {}
 for(const [name,rows] of Object.entries(raw.data)){
  if(!Object.hasOwn(fields,name)||!Array.isArray(rows)||rows.length>320)return {}
  for(const row of rows){
   if(!exact(row,fields[name as keyof typeof fields]))return {}
   if(name==='audience'&&(!Array.isArray(row.cells)||row.cells.length>300||
    !row.cells.every(c=>exact(c,['label','share'])&&typeof c.label==='string'&&!/(?:https?:|www\.|\/\/)/i.test(c.label))))return {}
  }
 }
 const {insights}=internalInsights(raw.data,surface,now)
 return insights?{insights,validUntil:Math.min(until,now+30000)}:{}
}

// f69_project timestamps the envelope at statement start. Use that same clock
// for validation, then charge query time against the remaining lifetime.
// The 71 envelope is only accepted from the profile reader. Apply the same
// label normalization and reported shares as Creator Overview on the server.
// No source counts or database metadata are included in the client model.
function profile71(raw:Record<string,unknown>,now:number):{insights?:Insights;validUntil?:number}{
 if(!exact(raw,['policy','base','groups','validUntil'])||raw.policy!=='reported-followers-71.1'||
    !stamp(raw.validUntil,now+31000,1)||Date.parse(raw.validUntil)<=now||
    !Array.isArray(raw.groups)||!raw.groups.length||raw.groups.length>4)return {}
 const base=jointInsights(raw.base,'profile',now)
 if(raw.base!==null&&!base.insights)return {}
 const insights:Insights=base.insights??{performance:[],audience:[]}
 const allowed={...dimensions,audienceGender:['gender','Gender']} as const
 const seen=new Set<string>()
 for(const g of raw.groups){
  if(!exact(g,['id','unit','timeframe','collectedAt','cells'])||typeof g.id!=='string'||
     !Object.hasOwn(allowed,g.id)||seen.has(g.id)||g.unit!=='reported_count'||
     g.timeframe!=='last_30_days'||!stamp(g.collectedAt,now,7)||
     !Array.isArray(g.cells)||g.cells.length<2||g.cells.length>300)return {}
  seen.add(g.id)
  const [dimension,label]=allowed[g.id as keyof typeof allowed]
  const labels=new Set<string>(),values:number[]=[],names:string[]=[]
  for(const cell of g.cells){
   if(!exact(cell,['value','label'])||!int(cell.value)||typeof cell.label!=='string'||
      /[\x00-\x1f\x7f]|https?:|www\.|\/\//i.test(cell.label))return {}
   const item=categoryIdentity(dimension,cell.label)
   if(!item?.recognized||labels.has(item.id.toLowerCase()))return {}
   labels.add(item.id.toLowerCase())
   names.push(item.label)
   values.push(cell.value)
  }
  const sum=total(values)
  if(!Number.isSafeInteger(sum)||sum<100||values.filter(v=>v>0).length<2)return {}
  const shares=proportions(values)
  if(!shares)return {}
  const rows=names.map((name,i)=>({label:name,share:shares[i]}))
  rows.sort((a,b)=>dimension==='age'?a.label.localeCompare(b.label,'en',{numeric:true}):b.share-a.share)
  if(!insights.audience.some(group=>group.dimension===dimension))
   insights.audience.push({dimension,label,rows,reported:true,timeframe:'last_30_days',date:localDate(g.collectedAt)})
 }
 return {insights,validUntil:Math.min(Date.parse(raw.validUntil),base.validUntil??Infinity,now+30000)}
}

export function projectedInsights(raw:unknown,surface:'card'|'profile',asOf:Date,started:number,allowReported=false){
 if(!(asOf instanceof Date)||!Number.isFinite(asOf.getTime()))return {}
 const {insights,validUntil}=allowReported&&surface==='profile'&&object(raw)&&raw.policy==='reported-followers-71.1'
  ?profile71(raw,asOf.getTime()):jointInsights(raw,surface,asOf.getTime())
 if(!insights||!validUntil)return {}
 const validForMs=validUntil-asOf.getTime()
 const deadline=started+validForMs
 if(deadline<=Date.now())return {}
 return {insights,validUntil:deadline,validForMs}
}
