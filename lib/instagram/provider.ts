// Server transport. Keep provider URLs, response bodies and credentials out of thrown errors.
export const version='v27.0'
export const scopes=['instagram_business_basic','instagram_business_manage_insights'] as const
export type Failure='permission-denied'|'expired'|'unsupported'|'temporary'|'rate-limited'|'invalid'
export type Reason='unparseable'|'revoked'|'account'|'issuer'|'inspection'|'format'|'short'|'stale'
export type RequestEvent={operation:string;http?:number;code?:number;subcode?:number;result:string;ms:number;request:number}
export class ProviderError extends Error {
  kind:Failure
  retryAfter?:number
 providerCode?:number
 providerSubcode?:number
 httpStatus?:number
 reason?:Reason
 constructor(kind:Failure,retryAfter?:number,details:{code?:unknown;subcode?:unknown;status?:number;reason?:Reason}={}){
  super(kind);this.kind=kind;this.reason=details.reason;this.retryAfter=retryAfter
  if(Number.isSafeInteger(details.code))this.providerCode=details.code as number
  if(Number.isSafeInteger(details.subcode))this.providerSubcode=details.subcode as number
  if(Number.isSafeInteger(details.status))this.httpStatus=details.status
 }
}
export function retryDelay(value:string|null,now=Date.now()){
 if(!value)return undefined
 const seconds=/^\d+$/.test(value)?Number(value):Math.ceil((Date.parse(value)-now)/1000)
 return Number.isSafeInteger(seconds)&&seconds>0?seconds:undefined
}
type Json=Record<string,any>
export function identifier(v:unknown){
 if(typeof v!=='string'||!/^\d{1,40}$/.test(v))throw new ProviderError('invalid')
 return v
}
export function grants(list:unknown){
 const items=typeof list==='string'?list.split(',').map(s=>s.trim()):list
 if(!Array.isArray(items)||items.length!==scopes.length||!scopes.every(s=>items.includes(s)))throw new ProviderError('permission-denied')
 return [...scopes]
}
export function count(value:unknown){
 return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null
}
export function validLink(value:unknown){
 if(typeof value!=='string')return null
 const match=/^https:\/\/(?:www\.)?instagram\.com\/(p|reel|tv)\/([\w-]{1,64})\/?$/.exec(value)
 return match?'https://www.instagram.com/'+match[1]+'/'+match[2]+'/':null
}
export function mediaRow(row:Json){
 const time=Date.parse(row.timestamp)
 if(!Number.isFinite(time)||time>Date.now()+60000)throw new ProviderError('invalid')
 const format=row.media_product_type==='REELS'?'reel':row.media_product_type==='STORY'?'story':
  ({IMAGE:'image',CAROUSEL_ALBUM:'carousel',VIDEO:'video'} as Record<string,string>)[row.media_type]??'unknown'
 return {id:identifier(row.id),format,publishedAt:new Date(time).toISOString(),product:String(row.media_product_type??'').slice(0,40),
  caption:typeof row.caption==='string'?row.caption.slice(0,2200):null,permalink:validLink(row.permalink)}
}
export function pagination(body:Json){
 if(!body.paging?.next)return null
 const next=body.paging.cursors?.after
 if(typeof next!=='string'||!/^[a-zA-Z0-9_.=+\/-]{1,2048}$/.test(next))throw new ProviderError('invalid')
 return next
}
export function breakdown(body:Json,name:string,dimension:string){
 // A partial page is never a distribution. Do not follow arbitrary provider URLs
 // or infer a population total from the returned rows.
 if(!Array.isArray(body?.data)||body.paging?.next)throw new ProviderError('invalid')
 const metrics=body.data.filter((v:Json)=>v?.name===name)
 if(!metrics.length)return []
 const metric=metrics[0]
 const groups=metric.total_value?.breakdowns??[]
 if(metrics.length!==1||metric.period!==undefined&&metric.period!=='lifetime'||
   !Array.isArray(groups)||metric.paging?.next||metric.total_value?.paging?.next)throw new ProviderError('invalid')
 if(!groups.length)return []
 const group=groups[0]
 if(groups.length!==1||!Array.isArray(group?.dimension_keys)||group.dimension_keys.length!==1||
  group.paging?.next||!Array.isArray(group.results)||group.results.length>300)
  throw new ProviderError('invalid')
 if(group.dimension_keys[0]!==dimension)return []
 const labels=new Set<string>()
 return group.results.map((row:Json)=>{
  const label=row?.dimension_values?.[0]
  if(!Array.isArray(row?.dimension_values)||typeof label!=='string'||!label.trim()||label.length>160||
   /[\x00-\x1f\x7f]/.test(label)||labels.has(label.trim().toLowerCase())||row.dimension_values.length!==1)throw new ProviderError('invalid')
  labels.add(label.trim().toLowerCase())
  return {label,value:count(row.value)}
 })
}
export function oauthBinding(env:NodeJS.ProcessEnv){
 const app=identifier(env.INSTAGRAM_APP_ID),uri=new URL(env.INSTAGRAM_REDIRECT_URI??'')
 if((env.INSTAGRAM_API_VERSION||version)!==version||uri.protocol!=='https:'||uri.username||uri.password||uri.search||uri.hash||
  uri.pathname!=='/instagram/callback'||uri.href!==env.INSTAGRAM_REDIRECT_URI)throw new ProviderError('invalid')
 return {app,redirect:uri.href}
}
export function oauthConfig(env:NodeJS.ProcessEnv){
 const secret=env.INSTAGRAM_APP_SECRET
 if(!secret)throw new ProviderError('invalid')
 return {...oauthBinding(env),secret}
}
export function authorizationURL(env:NodeJS.ProcessEnv,state:string){
 const {app,redirect}=oauthBinding(env)
 return 'https://www.instagram.com/oauth/authorize?'+new URLSearchParams({client_id:app,redirect_uri:redirect,response_type:'code',scope:scopes.join(','),state,enable_fb_login:'0',force_authentication:'1'})
}
function tokenResponse(data:Json){
 if(typeof data.access_token!=='string'||!data.access_token||!count(data.expires_in))throw new ProviderError('invalid')
 return {token:data.access_token as string,expiresAt:Date.now()+data.expires_in*1000}
}
export class Instagram {
 calls=0
 networkMs=0
 private send:typeof fetch
 observe?:(event:RequestEvent)=>void
 constructor(send=fetch,observe?:(event:RequestEvent)=>void){this.send=send;this.observe=observe}
 protected async request(url:string,token?:string,body?:URLSearchParams):Promise<Json>{
  const start=performance.now()
  const path=new URL(url).pathname.split('/').pop()!
  const operation=path==='debug_token'?'inspection':path==='assigned_instagram_accounts'?'assignment':path==='me'||/^\d+$/.test(path)?'profile':path==='insights'?'insights':path==='media'?'media':path==='debug_access_token'?'inspection':path==='refresh_access_token'?'refresh':'exchange'
  const request=++this.calls
  let http:number|undefined, failure:ProviderError|undefined
  try{
   const response=await this.send(url,{method:body?'POST':'GET',body,redirect:'error',cache:'no-store',
    headers:token?{Authorization:'Bearer '+token}:undefined,signal:AbortSignal.timeout(8000)})
   http=response.status
   const backoff=retryDelay(response.headers?.get?.('retry-after')??null)
   const text=await response.text()
   const transient=http===429||http>=500
   if(transient&&!text.trim().startsWith('{'))throw new ProviderError(http===429?'rate-limited':'temporary',backoff,{status:http})
   // Graph can emit unquoted decimal IDs. Read the original numeric lexeme in
   // supported server runtimes, never an already rounded JS number.
   const data=JSON.parse(text,(key,value,ctx?:{source?:string})=>{
    if(typeof value!=='number'||!['id','user_id','app_id','client_business_id'].includes(key))return value
    return ctx?.source??(Number.isSafeInteger(value)?String(value):null)
   }) as Json
   if(!response.ok||data.error){
    const code=data.error?.code
    const subcode=data.error?.error_subcode
    const reason=code===190&&subcode===458?'revoked':code===190&&/cannot parse access token/i.test(data.error?.message??'')?'unparseable':undefined
    const kind=http===429?'rate-limited':http>=500?'temporary':
     code===190||http===401?(subcode===463?'expired':'invalid'):
     [4,17,32,613,80002,80004].includes(code)?'rate-limited':
     code===10||code>=200&&code<300||http===403?'permission-denied':code===100||code===3006&&subcode===2874010?'unsupported':'temporary'
    throw new ProviderError(kind,backoff,{code,subcode,status:http,reason})
   }
   return data
  }catch(e){
   failure=e instanceof ProviderError?e:new ProviderError(http===429?'rate-limited':'temporary',undefined,{status:http})
   throw failure
  }finally{
   const elapsed=performance.now()-start
   this.networkMs+=elapsed
   this.observe?.({operation,http,request,ms:Math.round(elapsed),code:failure?.providerCode,subcode:failure?.providerSubcode,result:failure?.reason??failure?.kind??'ok'})
  }
 }
 async graph(token:string,path:string,fields:Record<string,string>={}){
  if(!/^(me|\d+)(\/(media|insights))?$/.test(path))throw new ProviderError('invalid')
  return this.request('https://graph.instagram.com/'+version+'/'+path+'?'+new URLSearchParams(fields),token)
 }
 async identity(token:string){
  const me=await this.graph(token,'me',{fields:'user_id,username,account_type,followers_count,media_count'})
  if(!['BUSINESS','MEDIA_CREATOR','CREATOR'].includes(me.account_type)||typeof me.username!=='string')throw new ProviderError('invalid',undefined,{reason:'account'})
  return {id:identifier(me.user_id),handle:me.username.slice(0,64),kind:String(me.account_type),followers:count(me.followers_count),mediaCount:count(me.media_count)}
 }
 async inspect(token:string){
  const identity=await this.identity(token)
  const {data}=await this.request('https://graph.instagram.com/debug_access_token?'+new URLSearchParams({input_token:token}),token)
  if(count(data?.expires_at)&&data.expires_at*1000<=Date.now())throw new ProviderError('expired')
  if(data?.is_valid!==true||identifier(data.user_id)!==identity.id||!count(data.expires_at))throw new ProviderError('invalid',undefined,{reason:'inspection'})
  return {...identity,appId:identifier(data.app_id),accountId:identity.id,scopes:grants(data.scopes),short:!!count(data.issued_at)&&data.expires_at>data.issued_at&&data.expires_at-data.issued_at<=3600,expiresAt:data.expires_at*1000}
 }
 async extend(token:string,secret:string){
  return tokenResponse(await this.request('https://graph.instagram.com/access_token?'+new URLSearchParams({grant_type:'ig_exchange_token',client_secret:secret,access_token:token})))
 }
 async exchange(env:NodeJS.ProcessEnv,code:string){
  const {app,secret,redirect}=oauthConfig(env)
  const result=await this.request('https://api.instagram.com/oauth/access_token',undefined,new URLSearchParams({client_id:app,client_secret:secret,redirect_uri:redirect,code,grant_type:'authorization_code'}))
  const short=result.data?.[0]??result
  grants(short.permissions)
  const id=identifier(short.user_id)
  if(typeof short.access_token!=='string'||!short.access_token)throw new ProviderError('invalid')
  const long=await this.extend(short.access_token,secret)
  const identity=await this.identity(long.token)
  if(identity.id!==id)throw new ProviderError('invalid')
  return {...identity,...long,app}
 }
 async refresh(token:string){
  return tokenResponse(await this.request('https://graph.instagram.com/refresh_access_token?'+new URLSearchParams({grant_type:'ig_refresh_token',access_token:token})))
 }
}
export type Cursor={shared?:boolean;historyDays?:number|null;singleDay?:number;windowIndex?:number;phase:'profile'|'daily'|'audience'|'activity'|'media';offset?:number;after?:string;anchor:number}
export const dimensions=['age','gender','country','city']
export const populations=['follower','reached_audience','engaged_audience']
export const metrics=['views','reach','total_interactions','likes','comments','shares','saved']
const windowMetrics=['reach','views','total_interactions','profile_views'] as const
const windowRequests=[[7,0],[7,7],[14,0],[14,14],[30,0],[30,30],[60,0]] as const
export type ObservationPage={
 family:Cursor['phase'];at:string;next:Cursor|null;profile?:{handle:string;kind:string}
 account:{key:'follower_count'|'reach'|'followers_count'|'media_count'|`period_${typeof windowMetrics[number]}`;value:number|null;end?:string;start?:string}[]
 media:(ReturnType<typeof mediaRow>&{values:Record<string,number|null>})[]
 activity:{hour:number;value:number|null}[]
 limited?:boolean
 audience:{population:string;dimension:string;timeframe?:string;rows:{label:string;value:number|null}[]}[]
 failures:{key:string;status:Failure|'truncated'|'unavailable'}[]
}
export async function retrieve(api:Instagram,token:string,id:string,cursor:Cursor,days:number,retention=days){
 const start=api.calls,at=new Date().toISOString(),next=(phase:Cursor['phase'],offset=0,after?:string)=>({phase,offset,after,anchor:cursor.anchor,...(cursor.historyDays?{historyDays:cursor.historyDays}:{})})
 const page:ObservationPage={family:cursor.phase,at,account:[],media:[],audience:[],activity:[],failures:[],next:null}
 const partial=async(key:string,fn:()=>Promise<void>)=>{
  try{await fn()}catch(e){
   if(!(e instanceof ProviderError)||!['permission-denied','unsupported'].includes(e.kind))throw e
   if(e.providerCode===3006&&e.providerSubcode===2874010){
    page.limited=true
    page.failures.push({key,status:'unavailable'})
   }else page.failures.push({key,status:e.kind})
  }
 }
 const offset=cursor.offset??0,anchor=cursor.anchor
 if(cursor.historyDays!=null&&(!Number.isInteger(cursor.historyDays)||cursor.historyDays<1||cursor.historyDays>60))throw new ProviderError('invalid')
 const history=Math.min(cursor.historyDays??days,retention)
 if(!Number.isInteger(retention)||retention<1||retention>60||!Number.isInteger(days)||days<1||days>60||!Number.isSafeInteger(anchor)||anchor<=0||!Number.isInteger(offset)||offset<0||
   cursor.phase==='audience'&&offset>11||cursor.phase==='media'&&offset>39)throw new ProviderError('invalid')
 if(cursor.phase==='profile'){
  const me=await api.identity(token)
  if(me.id!==id)throw new ProviderError('invalid')
  page.profile={handle:me.handle,kind:me.kind}
  page.account=[{key:'followers_count',value:me.followers},{key:'media_count',value:me.mediaCount}]
  for(const row of page.account)if(row.value===null)page.failures.push({key:row.key,status:'unavailable'})
  page.next=next('daily')
 }else if(cursor.phase==='daily'){
  if(cursor.singleDay!=null){
   // v27 rejects a multi-day time_series for views, interactions and profile
   // visits. Ask for explicit, disjoint, complete days, fenced in groups of five.
   const first=cursor.singleDay
   if(!Number.isInteger(first)||first<0||first>=history)throw new ProviderError('invalid')
   const last=Math.min(first+5,history)
   for(let i=first;i<last;i++){
    const end=Math.floor((anchor+19800)/86400)*86400-19800-i*86400,begin=end-86400
    await partial('account-day',async()=>{
     const body=await api.graph(token,id+'/insights',{metric:windowMetrics.join(','),period:'day',metric_type:'total_value',since:String(begin),until:String(end)})
     for(const name of windowMetrics){
      const rows=(body.data??[]).filter((m:Json)=>m.name===name&&m.period==='day')
      const value=rows.length===1?count(rows[0].total_value?.value):null
      if(value==null)page.failures.push({key:name,status:'unavailable'})
      else page.account.push({key:`period_${name}`,value,start:new Date(begin*1000).toISOString(),end:new Date(end*1000).toISOString()})
     }
    })
   }
   page.next=last<history?{...cursor,singleDay:last}:next('media')
   return {...page,calls:api.calls-start}
  }
  if(cursor.windowIndex!=null){
   // Only explicit provider totals over the requested window can populate period metrics.
   // Do not add daily reach or infer account totals from the media list.
   const i=cursor.windowIndex
   if(!Number.isInteger(i)||!windowRequests[i])throw new ProviderError('invalid')
   const [span,lag]=windowRequests[i]
   const end=Math.floor((anchor+19800)/86400)*86400-19800-lag*86400
   const begin=end-span*86400
   // v27 account insights only accepts up to 30 days. Never sum unique reach.
   if(span>30&&span<=retention){page.failures.push({key:'period_60',status:'unsupported'})}
   else if(span+lag<=retention){
    for(const names of [windowMetrics.slice(0,3),windowMetrics.slice(3)])await partial(names.join(','),async()=>{
     const body=await api.graph(token,id+'/insights',{metric:names.join(','),period:'day',metric_type:'total_value',since:String(begin),until:String(end)})
     for(const name of names){
      const metrics=(body.data??[]).filter((m:Json)=>m.name===name&&m.period==='day')
      const value=metrics.length===1?count(metrics[0].total_value?.value):null
      if(value!==null)page.account.push({key:`period_${name}`,value,start:new Date(begin*1000).toISOString(),end:new Date(end*1000).toISOString()})
      else page.failures.push({key:name,status:'unavailable'})
     }
    })
   }
   page.next=i+1<windowRequests.length?{...cursor,windowIndex:i+1}:cursor.historyDays?{...next('daily'),singleDay:0}:next('media')
   return {...page,calls:api.calls-start}
  }
  if(offset>=history)return {...page,next:next('media'),calls:0}
  const n=Math.min(28,history-offset)
  await partial('reach',async()=>{
   const body=await api.graph(token,id+'/insights',{metric:'reach',period:'day',since:String(anchor-(offset+n)*86400),until:String(anchor-offset*86400)})
   for(const v of body.data?.find((m:Json)=>m.name==='reach'&&m.period==='day')?.values??[]){
    const end=Date.parse(v.end_time)
    if(!Number.isFinite(end)||end>anchor*1000||end<(anchor-history*86400)*1000)continue
    page.account.push({key:'reach',value:count(v.value),end:new Date(end).toISOString()})
   }
  })
  if(!page.failures.length&&(!page.account.length||page.account.some(row=>row.value===null)))page.failures.push({key:'reach',status:'unavailable'})
  // The incremental cursor is based on views. Late or missing follow activity
  // can predate that cursor. Reconcile the full eligible series in one call.
  if(cursor.historyDays&&offset===0)await partial('follower_count',async()=>{
   const since=anchor-Math.min(30,retention)*86400
   const body=await api.graph(token,id+'/insights',{metric:'follower_count',period:'day',since:String(since),until:String(anchor)})
   for(const v of body.data?.find((m:Json)=>m.name==='follower_count'&&m.period==='day')?.values??[]){
    const end=Date.parse(v.end_time)
    if(Number.isFinite(end)&&end<=anchor*1000&&end>=since*1000&&count(v.value)!==null)
     page.account.push({key:'follower_count',value:count(v.value),end:new Date(end).toISOString()})
   }
   if(!page.account.some(row=>row.key==='follower_count'))page.failures.push({key:'follower_count',status:'unavailable'})
  })
  page.next=offset+n<history?next('daily',offset+n):retention>=7?{...next('daily',history),windowIndex:0}:cursor.historyDays?{...next('daily'),singleDay:0}:next('media')
 }else if(cursor.phase==='audience'){
  const dimension=dimensions[offset%4],population=populations[Math.floor(offset/4)],name=population+'_demographics'
  const timeframe=population==='follower'?'last_30_days':'this_month'
  await partial(name+'.'+dimension,async()=>{
   const body=await api.graph(token,id+'/insights',{metric:name,period:'lifetime',metric_type:'total_value',timeframe,breakdown:dimension})
   let rows
   try{rows=breakdown(body,name,dimension)}
   catch(error){
    if(!(error instanceof ProviderError&&error.kind==='invalid'))throw error
    // Record an unavailable observation for this dimension, then continue the sync.
    rows=[]
   }
   if(!rows.length||rows.some((row:{value:number|null})=>row.value===null))page.failures.push({key:name+'.'+dimension,status:'unavailable'})
   page.audience.push({population,dimension,timeframe,rows})
  })
  // A handled denial/unsupported metric is a newer unavailable observation.
  // Keep the failure code and supersede older rows in this exact dimension.
  if(!page.audience.length&&page.failures.length)page.audience.push({population,dimension,timeframe,rows:[]})
  page.next=page.limited&&offset>=8?next('activity'):offset<11?next('audience',offset+1):next('activity')
 }else if(cursor.phase==='activity'){
  await partial('online_followers',async()=>{
   const body=await api.graph(token,id+'/insights',{metric:'online_followers',period:'lifetime',
    ...(cursor.historyDays?{since:String(anchor-Math.min(retention,30)*86400),until:String(anchor)}:{})})
   const rows=body.data?.find((m:Json)=>m.name==='online_followers')?.values
   // Use a single most recent populated observation. Do not add days together.
   const candidates:Json[]=Array.isArray(rows)?rows.filter((r:Json)=>r.value&&typeof r.value==='object'&&!Array.isArray(r.value)&&Object.keys(r.value).length&&
    (rows.length===1&&!r.end_time||Date.parse(r.end_time)<=Date.now()+60000)).sort((a:Json,b:Json)=>Date.parse(b.end_time)-Date.parse(a.end_time)):[]
   if(candidates.length)for(const [hour,v] of Object.entries(candidates[0].value)){
    if(/^(?:[0-9]|1[0-9]|2[0-3])$/.test(hour))page.activity.push({hour:Number(hour),value:count(v)})
   }
  })
  if(!page.failures.length&&(!page.activity.length||page.activity.some(row=>row.value===null)))page.failures.push({key:'online_followers',status:'unavailable'})
 }else{
  // Fence every Unified Login page to the same run. Otherwise out-of-policy
  // rows consume the 40-page budget and transfer unnecessary captions.
  const since=anchor-retention*86400
  const body=await api.graph(token,id+'/media',{fields:'id,media_type,media_product_type,timestamp,caption,permalink',limit:'5',
   ...(cursor.historyDays?{since:String(since),until:String(anchor)}:{}),...(cursor.after?{after:cursor.after}:{})})
  if(!Array.isArray(body.data)||body.data.length>5)throw new ProviderError('invalid')
  const seen=new Set<string>()
  for(const raw of body.data){
   const row=mediaRow(raw)
   // Incremental account windows do not bound lifetime post measurements.
   // Refresh every retained post in this page, including older posts still gaining views.
   if(seen.has(row.id)||Date.parse(row.publishedAt)<since*1000||cursor.historyDays&&Date.parse(row.publishedAt)>anchor*1000)continue
   seen.add(row.id)
   const values:Record<string,number|null>={}
   await partial(row.id,async()=>{
    const insights=await api.graph(token,row.id+'/insights',{metric:metrics.join(',')})
    for(const m of insights.data??[])if(metrics.includes(m.name)&&m.period==='lifetime'&&m.values?.length===1)values[m.name]=count(m.values[0].value)
   })
   if(!Object.values(values).some(v=>v!==null)&&!page.failures.some((f:{key:string})=>f.key===row.id))page.failures.push({key:row.id,status:'unavailable'})
   page.media.push({...row,values})
  }
  for(const row of page.media)if(!page.failures.some(f=>f.key===row.id)&&metrics.some(key=>row.values[key]==null))
   page.failures.push({key:row.id,status:'unavailable'})
  const after=pagination(body)
  if(after&&offset>=39)page.failures.push({key:'media',status:'truncated'})
  if(after&&after===cursor.after)throw new ProviderError('invalid')
  // Pinned or non-chronological results can follow an entirely old page.
  page.next=after&&offset<39?next('media',offset+1,after):next('audience')
 }
 return {...page,calls:api.calls-start}
}
