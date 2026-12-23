import {ProviderError,retrieve,pagination,mediaRow,type Cursor,type ObservationPage} from './provider.ts'
import type {UnifiedInstagram} from './unified.ts'
import {definitions,validFact,type Fact} from './measurements.ts'

type Row=Record<string,any>
type Checkpoint=Cursor&{shared?:boolean}
type Page=ObservationPage&{next:Checkpoint|null;facts:Fact[];calls:number}
const seconds=86400
const iso=(s:number)=>new Date(s*1000).toISOString()
const groupKeys=(o:object)=>Object.keys(o).join(',')
const label=(s:unknown)=>typeof s==='string'&&/^[\p{L}\p{M}0-9_+ .,'()-]{1,100}$/u.test(s)
const zeroPage=(cursor:Checkpoint):Page=>({at:new Date().toISOString(),family:'media',calls:0,next:{phase:'audience',offset:0,anchor:cursor.anchor,historyDays:cursor.historyDays},
 account:[],media:[],activity:[],failures:[],audience:[],facts:[]})

// Optional detail rows are private, independent of the measured count page.
// Never merge a paginated, duplicated or mixed-dimension response into a series.
function audienceDetails(body:Row,key:string,dimension:string):Fact[]{
 if(!Array.isArray(body?.data)||body.paging?.next)return []
 const metrics=body.data.filter((m:Row)=>m?.name===key)
 const metric=metrics[0],total=metric?.total_value,groups=total?.breakdowns
 if(metrics.length!==1||metric.period!==undefined&&metric.period!=='lifetime'||
    metric.paging?.next||total?.paging?.next||!Array.isArray(groups)||groups.length!==1)return []
 const group=groups[0]
 if(group?.paging?.next||!Array.isArray(group?.dimension_keys)||group.dimension_keys.length!==1||
   group.dimension_keys[0]!==dimension||!Array.isArray(group.results)||group.results.length>300)return []
 const rows:Fact[]=[],seen=new Set<string>()
 for(const r of group.results){
  const values=r?.dimension_values
  if(!Array.isArray(values)||values.length!==1||!label(values[0])||!values[0].trim())return []
  const bucket=values[0].trim(),id=bucket.toLowerCase()
  const fact:Fact={group:'audience',key,dimension,bucket,value:r.value}
  if(seen.has(id)||!validFact(fact))return []
  seen.add(id)
  rows.push(fact)
 }
 return rows
}

export async function collect(api:UnifiedInstagram,token:string,id:string,cursor:Checkpoint,days:number,retention:number){
 const begin=api.calls
 const page:Page=cursor.shared?zeroPage(cursor):{...await retrieve(api,token,id,cursor,days,retention),facts:[]}
 const anchor=cursor.anchor,cutoff=anchor-retention*seconds
 const unique=new Set<string>()
 function add(f:Fact){
  const k=[f.group,f.key,f.ref,f.dimension,f.bucket,f.end].join('|')
  if(!validFact(f)||unique.has(k))return
  unique.add(k)
  page.facts.push(f)
 }
 async function optional(key:string,read:()=>Promise<void>){
  try{await read()}
  catch(e){
   if(e instanceof ProviderError&&key==='facebook_views,crossposted_views'&&e.providerCode===-1&&e.providerSubcode===2207086){
    page.failures.push({key,status:'unavailable'});return
   }
   if(!(e instanceof ProviderError)||!['permission-denied','unsupported'].includes(e.kind))throw e
   page.failures.push({key,status:e.providerCode===3006?'unavailable':e.kind})
  }
 }
 const account=(params:Record<string,string>)=>api.graph(token,id+'/insights',params)
 function breakdown(m:Row,dimension:string,base:Omit<Fact,'value'>){
  for(const b of m.total_value?.breakdowns??[]){
   if(b.dimension_keys?.length!==1||b.dimension_keys[0]!==dimension)continue
   for(const r of b.results??[]){
    const bucket=r.dimension_values?.[0]
    if(r.dimension_values?.length===1&&label(bucket))add({...base,dimension,bucket,value:r.value})
   }
  }
 }
 if(cursor.phase==='profile'){
  await optional('profile-fields',async()=>{
   const r=await api.profileIndicators(token)
   add({group:'profile',key:'follows_count',value:r.follows_count})
   for(const key of ['website','name','biography'])if(typeof r[key]==='string')
    add({group:'profile',key,value:key==='biography'?[...r[key]].length:Number(!!r[key].trim())})
  })
 }
 if(cursor.phase==='daily'&&!cursor.offset&&cursor.singleDay==null&&cursor.windowIndex==null){
  // Native provider dates may cross daylight-saving boundaries. Preserve every end timestamp.
  for(let i=0;i<retention;i+=30){
   const from=Math.max(cutoff,anchor-(i+30)*seconds),to=anchor-i*seconds
   await optional('active-history',async()=>{
    const data=await account({metric:'active_follower_count,viewers',period:'day',metric_type:'time_series',since:String(from),until:String(to)})
    for(const m of data.data??[])if(['active_follower_count','viewers'].includes(m.name)&&m.period==='day')
     for(const v of m.values??[]){
      const end=Date.parse(v.end_time)/1000
      if(end>=cutoff&&end<=anchor)add({group:'native',key:m.name,end:iso(end),value:v.value})
     }
   })
  }
 }
 if(cursor.phase==='daily'&&cursor.windowIndex!=null){
  const w=page.account.find(a=>a.start&&a.end)
  if(w?.start&&w.end){
   const start=w.start,end=w.end
   const period=async(metric:string,dimension?:string)=>optional(metric,async()=>{
    const r=await account({metric,period:'day',metric_type:'total_value',since:String(Date.parse(start)/1000),until:String(Date.parse(end)/1000),
     ...(dimension?{breakdown:dimension}:{})})
    for(const m of r.data??[])if(m.period==='day'&&metric.split(',').includes(m.name)){
     const base={group:'account' as const,key:m.name,start,end}
     if(dimension)breakdown(m,dimension,base)
     else add({...base,value:m.total_value?.value})
    }
   })
   await period('accounts_engaged,likes,comments,shares,saves,replies,reposts,profile_links_taps')
   await period('website_clicks,viewers')
   await period('follows_and_unfollows','follow_type')
   await period('reach,views','follow_type')
   await period('views,reach,total_interactions,likes,comments,shares,saves','media_product_type')
   await period('profile_links_taps','contact_button_type')
  }
 }
 if(cursor.phase==='audience'&&!page.limited){
  const i=cursor.offset??0
  const dimension=['age','gender','country','city'][i%4]
  await optional('audience-detail',async()=>{
   const key=i<4?'follower_demographics_percentage':i<8?'reached_audience_demographics':'engaged_audience_demographics'
   const r=await account({metric:key,period:'lifetime',...(i<4?{}:{timeframe:'this_week'}),breakdown:dimension,metric_type:'total_value'})
   for(const fact of audienceDetails(r,key,dimension))add(fact)
  })
 }
 if(cursor.phase==='activity'){
  for(const v of api.onlineHistory){
   const end=Date.parse(v.end_time)/1000
   if(end<cutoff||end>anchor||!Number.isFinite(end))continue
   for(const [hour,value] of Object.entries(v.value??{}))if(/^(?:[0-9]|1[0-9]|2[0-3])$/.test(hour))
    add({group:'native',key:'online_followers',dimension:'hour',bucket:hour,end:iso(end),value:value as number})
  }
 }
 if(cursor.shared){
  const offset=cursor.offset??0
  if(cursor.phase!=='media'||offset<0||offset>=40||!Number.isInteger(offset))throw new ProviderError('invalid')
  await optional('collaborations',async()=>{
   const params={fields:'id,timestamp,media_type,media_product_type,'+groupKeys(definitions.shared),
    limit:'3',...(cursor.after?{after:cursor.after}:{})}
   let data
   try{data=await api.graph(token,id+'/collaborative_media',params)}
   catch(e){
    if(!(e instanceof ProviderError&&e.kind==='temporary'))throw e
    data=await api.graph(token,id+'/collaborative_media',{...params,limit:'1'})
   }
   if(!Array.isArray(data.data)||data.data.length>5)throw new ProviderError('temporary')
   for(const raw of data.data){
    const m=mediaRow(raw),at=Date.parse(m.publishedAt)/1000
    if(at<cutoff||at>anchor)continue
    for(const key of Object.keys(definitions.shared))
     add({group:'shared',key,ref:m.id,format:m.format,end:m.publishedAt,value:raw[key]})
   }
   const after=pagination(data)
   if(after&&after===cursor.after)throw new ProviderError('temporary')
   if(after&&offset<39)page.next={...cursor,after,offset:offset+1}
   else if(after)page.failures.push({key:'collaborations',status:'truncated'})
  })
 }else if(cursor.phase==='media'){
  for(const m of page.media){
   const raw=api.nodeIndicators.get(m.id)??{}
   const base={ref:m.id,end:m.publishedAt,format:m.format}
   for(const key of Object.keys(definitions.node)){
    const v=raw[key]
    if(key==='media_audio_type'){
     if(v==='MUSIC'||v==='ORIGINAL_SOUND')add({...base,group:'node',key,value:Number(v==='MUSIC')})
    }else add({...base,group:'node',key,value:typeof v==='boolean'?Number(v):v as number})
   }
   async function read(metric:string,dimension?:string){
    await optional(metric,async()=>{
     const result=await api.graph(token,m.id+'/insights',{metric,...(dimension?{breakdown:dimension}:{})})
     for(const p of result.data??[])if(metric.split(',').includes(p.name)&&p.period==='lifetime'){
      const field={...base,group:'owned' as const,key:p.name}
      if(p.values?.length===1)add({...field,value:p.values[0].value})
      if(dimension)breakdown(p,dimension,field)
     }
    })
   }
   if(m.format==='reel'){
    await read('ig_reels_avg_watch_time,ig_reels_video_view_total_time,reels_skip_rate,reposts')
    await read('facebook_views,crossposted_views')
   }else{
    await read('profile_visits,follows,reposts')
    await read('profile_activity','action_type')
   }
  }
  if(page.next?.phase==='audience')page.next={...page.next,phase:'media',shared:true}
 }
 page.calls=api.calls-begin
 return page
}
