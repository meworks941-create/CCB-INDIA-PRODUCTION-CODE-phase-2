import {Instagram,ProviderError,identifier,pagination,count,version} from './provider.ts'

// The system user is not the Instagram account. Only the pinned, independently
// assigned asset is eligible. Never reuse Instagram Login's /me or token refresh.
const root='https://graph.facebook.com/'+version+'/'
const required=['instagram_basic','instagram_manage_insights']
const denied=(reason:'account'|'issuer'|'inspection')=>new ProviderError('invalid',undefined,{reason})
export class UnifiedInstagram extends Instagram {
 private verified=false
 private account:string
 private app:string
 #secret:string
 constructor(send:typeof fetch,id:string,app:string,secret:string,observe?:Instagram['observe']){
  super(send,observe)
  this.account=identifier(id)
  this.app=identifier(app)
  if(!secret)throw denied('issuer')
  this.#secret=secret
 }
 async verify(token:string){
  this.verified=false
  const {data}=await this.request(root+'debug_token?'+new URLSearchParams({input_token:token}),this.app+'|'+this.#secret)
  if(data?.app_id!==this.app)throw denied('issuer')
  if(data.type!=='SYSTEM_USER')throw denied('inspection')
  const now=Date.now()
  // Zero is explicit no scheduled expiry. Limit internal authorization to
  // 60 days regardless, then require a fresh owner-authorized verification.
  let expiresAt=now+60*86400000
  for(const v of [data.expires_at,data.data_access_expires_at??0]){
   if(count(v)===null)throw denied('inspection')
   if(v>0)expiresAt=Math.min(expiresAt,v*1000)
  }
  if(expiresAt<=now)throw new ProviderError('expired')
  if(data.is_valid!==true)throw denied('inspection')
  if(!Array.isArray(data.scopes)||!required.every(scope=>data.scopes.includes(scope)))throw new ProviderError('permission-denied')
  const business=await this.request(root+'me?fields=client_business_id',token)
  const businessId=identifier(business.client_business_id)
  const seen=new Set<string>()
  let after:string|null=null
  for(let page=0;page<40;page++){
   const result=await this.request(root+'me/assigned_instagram_accounts?'+new URLSearchParams({fields:'id',limit:'100',...(after?{after}:{})}),token)
   if(!Array.isArray(result.data))throw denied('inspection')
   if(result.data.some((a:{id:string})=>a.id===this.account)){
    this.verified=true
    return {app:this.app,businessId,expiresAt,permanent:data.expires_at===0&&data.data_access_expires_at===0}
   }
   after=pagination(result)
   if(!after||seen.has(after))break
   seen.add(after)
  }
  throw denied('account')
 }
 override async identity(token:string){
  if(!this.verified)await this.verify(token)
  const row=await this.request(root+this.account+'?fields=id,username,followers_count,media_count',token)
  if(row.id!==this.account||typeof row.username!=='string'||!row.username)throw denied('account')
  return {id:this.account,handle:row.username.slice(0,64),kind:'PROFESSIONAL',followers:count(row.followers_count),mediaCount:count(row.media_count)}
 }
 override async graph(token:string,path:string,fields:Record<string,string>={}){
  // Only the assigned account's media edge, account insights and media
  // insights for IDs returned by that edge in this page may be read.
  if(path!==this.account+'/collaborative_media'&&path!==this.account+'/media'&&path!==this.account+'/insights'&&!this.mediaIds.has(path))throw denied('account')
  const media=path.endsWith('/media')
  const params=media&&fields.fields?.includes('caption')?{...fields,fields:fields.fields+',comments_count,like_count,is_comment_enabled,is_ai_generated,is_shared_to_feed,media_audio_type'}:fields
  let result
  try{result=await this.request(root+path+'?'+new URLSearchParams(params),token)}
  catch(e){
   if(params===fields||!(e instanceof ProviderError&&['unsupported','permission-denied'].includes(e.kind)))throw e
   result=await this.request(root+path+'?'+new URLSearchParams(fields),token)
  }
  if(path.endsWith('/media')){
   this.mediaIds.clear()
   this.nodeIndicators.clear()
   for(const item of result.data??[]){
    const id=identifier(item.id)
    this.mediaIds.add(id+'/insights')
    this.nodeIndicators.set(id,item)
   }
  }
  if(fields.metric==='online_followers')this.onlineHistory=result.data?.find((x:{name:string})=>x.name==='online_followers')?.values??[]
  return result
 }
 private mediaIds=new Set<string>()
 async profileIndicators(token:string){
  const row=await this.request(root+this.account+'?fields=id,name,biography,website,follows_count',token)
  if(row.id!==this.account)throw denied('account')
  return row
 }
 readonly nodeIndicators=new Map<string,Record<string,unknown>>()
 onlineHistory:{end_time:string;value:Record<string,number>}[]=[]
 override async refresh():Promise<never>{throw denied('inspection')}
}
