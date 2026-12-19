import {ReconnectAssignment,hosted,previewIssue,assignedReference,createReference,resolveAssignment} from './assigned.ts'
import {measure} from './progress.ts'
import {collect} from './collect.ts'
import type {Fact} from './measurements.ts'
import {UnifiedInstagram} from './unified.ts'
import {instagramClient,metaTransport} from './transport.ts'
import pg from 'pg'
import {postgresOptions} from '../foundation/postgres.ts'
import {Instagram,ProviderError,retrieve,version,type Cursor} from './provider.ts'
import {runtime,storeToken,destroyToken,readToken} from './vault.ts'

export async function withWorker<T>(use:(query:typeof workerQuery)=>Promise<T>):Promise<T>{
 if(process.env.CCB_NEW_PROJECT_REF!=='xwywyiinrwjelzcwwgyb')throw Error('Wrong project')
 const env=process.env
 if(hosted(env)&&previewIssue(env))throw Error('Instagram worker unavailable')
 const password=hosted(env)?env.CCB_INSTAGRAM_WORKER_PASSWORD!:(await runtime()).password
 const config=postgresOptions('workspace')
 const db=new pg.Client({...config,user:config.user.replace(/^ccb_p01_reader/,'ccb_p09_worker'),password,application_name:'ccb-p09'})
 try{await db.connect();return await use(async(sql,params)=>(await db.query(sql,params)).rows[0]?.result)}
 finally{await db.end()}
}
export async function workerQuery(sql:string,params:unknown[]=[]):Promise<any>{
 return withWorker(query=>query(sql,params))
}
export async function bind(owner:string,input:{id:string;kind:string;handle:string;token:string;expiresAt:number;app:string;businessId?:string},attempt:string|null){
 const preview=hosted(process.env)
 if(preview&&(previewIssue(process.env)||!attempt||!input.businessId||input.kind!=='PROFESSIONAL'||input.app!==process.env.INSTAGRAM_APP_ID))
  throw Error('Verified Preview assignment required')
 const ref=preview?createReference(owner,input):await storeToken(input.businessId?JSON.stringify({route:'unified-login',token:input.token,account:input.id,business:input.businessId,config:'91104028658647'}):input.token)
 const data=await workerQuery('select ccb_private.p09_bind($1,$2,$3,$4,$5,$6,$7,$8) result',
  [owner,input.app,input.id,input.kind,input.handle,ref,new Date(input.expiresAt),attempt]).catch(async e=>{
   if(!preview&&typeof e.code==='string'&&/^(42|23|P0)/.test(e.code))await destroyToken(ref)
   throw e
  })
 if(data.prior&&!assignedReference(data.prior)){
  if(preview)console.warn('[instagram] Retired local vault entry requires cleanup on its original host')
  else await destroyToken(data.prior)
 }
 return String(data.job)
}
const vault={readToken,storeToken,destroyToken}
export async function continueJob(scope:SyncScope){
 // 1 profile + 3 native + 7 windows + 12 daily + 40 owned + 40 shared + 12 demographic + 1 activity.
 return withWorker(async query=>{
  const deadline=hosted(process.env)?Date.now()+35000:Infinity
  // This cache never crosses a request or a change of credential reference.
  const verified=new Map<string,string>()
  for(let i=0;i<116&&Date.now()<deadline;i++){
   const result=await processPage({scope,api:instagramClient(),query,vault,verified,env:process.env})
   if(!result)return 'idle'
   if('error' in result)return result.error
   if(!result.more)return 'committed'
  }
 })
}
export function runFirstPage(scope:SyncScope,replacement?:{token:string;expiresAt:number}){
 return processPage({scope,api:instagramClient(),query:workerQuery,vault,env:process.env,replacement})
}

type Claim={clock?:string;calls?:number;route?:string;app?:string;attempt?:number;started?:string;totals?:Record<string,number>;account:string;ref:string;job:string;lease:number;run:string;issuedAt:string;expiresAt:string;days:number;cursor:Cursor;version:number}
export type SyncScope={job:string;account:string;owner?:string}
type PageRuntime={verified?:Map<string,string>;scope?:SyncScope;replacement?:{token:string;expiresAt:number};api:Instagram;query:typeof workerQuery;vault:{readToken:typeof readToken;storeToken:typeof storeToken;destroyToken:typeof destroyToken};env:NodeJS.ProcessEnv}
const definitiveFailure=(e:unknown)=>e instanceof Error&&'code' in e&&/^(23|40|42|P0)/.test(String(e.code))

// A lost database response may be a successful commit. Never send a second,
// contradictory outcome for that lease or unlink an ambiguously committed key.
export async function processPage(io:PageRuntime={api:instagramClient(),query:workerQuery,vault:{readToken,storeToken,destroyToken},env:process.env}){
 const {query,vault,env}=io
 if(hosted(env)&&(previewIssue(env)||!io.scope?.owner||!io.scope.job||!io.scope.account))throw Error('Scoped Preview job required')
 let api=io.api
 const retention=Number(env.INSTAGRAM_RETENTION_DAYS||60)
 if(!Number.isInteger(retention)||retention<1||retention>60||(env.INSTAGRAM_API_VERSION||version)!==version)throw Error('Configuration unavailable')
 const task:Claim|null=io.scope?await query(
  "with scope as materialized (select set_config('ccb.instagram_job',$1,true)) select ccb_private.p09_claim() result from scope",[io.scope.job]
 ):await query('select ccb_private.p09_claim() result')
 if(!task)return null
 if(io.scope&&(task.job!==io.scope.job||task.account!==io.scope.account))throw Error('Unexpected claim')
 if(!/^[0-9]{1,40}$/.test(task.account)||!task.ref)throw Error('Invalid worker claim')
 const localStart=Date.now()
 const clock=()=>Date.now()-localStart+(task.clock?Date.parse(task.clock):localStart)
 const log=(stage:string,details:object)=>{
  if(task.started&&env===process.env)console.info('[instagram-sync]',JSON.stringify({attempt:task.job,stage,retry:(task.attempt??1)-1,elapsedMs:Math.max(0,clock()-Date.parse(task.started)),...details}))
 }
 const observe:Instagram['observe']=event=>log('provider',event)
 const commit=(data:unknown)=>query(task.clock?
  "with saved as materialized (select ccb_private.p09_commit($1,$2,$3,$4)) select nullif(current_setting('ccb.instagram_receipt',true),'')::jsonb result from saved":
  'select ccb_private.p09_commit($1,$2,$3,$4) result',[task.job,task.lease,task.run,data])
 const fail=async(e:unknown)=>{
  const error=e instanceof ProviderError?e.kind:'temporary'
  log('interrupted',{error,calls:api.calls,retryAfter:e instanceof ProviderError?e.retryAfter:undefined})
  await commit({error,calls:api.calls,...(e instanceof ProviderError&&e.retryAfter?{retryAfter:e.retryAfter}:{})})
  if(!hosted(env)&&!assignedReference(task.ref)&&['expired','permission-denied','invalid'].includes(error))await vault.destroyToken(task.ref)
  return {error,calls:api.calls,...(e instanceof ReconnectAssignment?{reconnect:true}:{})}
 }
 let token:string,rotation:{ref:string;expiry:Date}|undefined
 try{
  if(task.route==='unified-login'){
   if(!task.app||task.app!==env.INSTAGRAM_APP_ID||!env.INSTAGRAM_APP_SECRET)throw new ProviderError('temporary')
   api=new UnifiedInstagram(metaTransport,task.account,task.app,env.INSTAGRAM_APP_SECRET,observe)
  }else if(task.started)api.observe=observe
  if(Date.parse(task.expiresAt)<=clock())throw new ProviderError('expired')
  if(assignedReference(task.ref)){
   if(!(api instanceof UnifiedInstagram))throw Error('Unexpected assignment route')
   const client=api
   token=await resolveAssignment(task,env,query,async credential=>{
    const cached=io.verified?.get(task.ref)
    if(cached&&task.cursor.phase!=='profile')return {businessId:cached}
    const evidence=await client.verify(credential)
    io.verified?.set(task.ref,evidence.businessId)
    return evidence
   },io.scope?.owner)
  }else{
   if(hosted(env))throw new ReconnectAssignment('Reconnect a local assignment before using Preview')
   token=await vault.readToken(task.ref)
  }
  if(api instanceof UnifiedInstagram){
   if(!assignedReference(task.ref)){
    const stored=JSON.parse(token)
    if(stored.route!=='unified-login'||stored.account!==task.account||typeof stored.token!=='string'||!stored.business)throw new ProviderError('invalid')
    token=stored.token
    if(task.cursor.phase==='profile'){
     const evidence=await api.verify(token)
     if(stored.business!==evidence.businessId)throw new ProviderError('invalid')
    }
   }
  }else if(io.replacement&&io.replacement.token!==token){
   if(io.replacement.expiresAt<=Date.now())throw new ProviderError('expired')
   token=io.replacement.token
   rotation={ref:await vault.storeToken(token),expiry:new Date(io.replacement.expiresAt)}
  }else if(Date.parse(task.expiresAt)-Date.now()<7*86400000&&Date.now()-Date.parse(task.issuedAt)>=86400000){
   const refreshed=await api.refresh(token)
   if((await api.identity(refreshed.token)).id!==task.account)throw new ProviderError('invalid')
   rotation={ref:await vault.storeToken(refreshed.token),expiry:new Date(refreshed.expiresAt)}
   token=refreshed.token
  }
 }catch(e){return fail(e)}
 if(rotation){
  try{await commit({rotation:rotation.ref,expiry:rotation.expiry,version:task.version})}
  catch(e){
   if(definitiveFailure(e))await vault.destroyToken(rotation.ref)
   throw e
  }
  await vault.destroyToken(task.ref)
  task.ref=rotation.ref
 }
 let page:Awaited<ReturnType<typeof retrieve>>&{facts?:Fact[]}
 try{page=api instanceof UnifiedInstagram?
  await collect(api,token,task.account,task.cursor,Math.min(task.days,retention),retention):
  await retrieve(api,token,task.account,task.cursor,Math.min(task.days,retention),retention)}
 catch(e){return fail(e)}
 const t=performance.now()
 const insights=[...page.account.filter(a=>page.family!=='profile').map(a=>a.value),...page.media.flatMap(m=>Object.values(m.values)),...page.audience.flatMap(d=>d.rows.map(row=>row.value)),...page.activity.map(a=>a.value)].filter(v=>v!=null).length+(page.facts?.length??0)
 const pages=Number(page.family==='media')
 const receipt=await commit({...page,retention,calls:api.calls,pages,insights})
 const calls=(task.calls??0)+api.calls,batches=(task.totals?.batches??0)+1
 const updated=receipt?.clock??new Date(clock()).toISOString()
 const stage=measure({historyDays:task.cursor.historyDays,started:task.started??updated,updated,available:updated,finished:page.next?null:updated,
  state:page.next?'pending':'succeeded',phase:page.next?.phase??'activity',offset:page.next?.offset??0,
  error:null,retry:0,computed:!page.next,totals:{batches},calls},Date.parse(updated))
 log(page.family,{result:receipt?.status??(page.next?'committed':'final-commit'),calls,saved:receipt?.saved,stagePercent:stage.percent,etaSeconds:stage.eta,writeMs:Math.round(performance.now()-t),pages:(task.totals?.pages??0)+pages,media:(task.totals?.media??0)+page.media.length,insights:(task.totals?.insights??0)+insights,batches,partial:page.failures.length,analytics:Number(!page.next)})
 return {phase:task.cursor.phase,more:!!page.next,partial:page.failures.length>0,permission:page.failures.some((f:{status:string})=>f.status==='permission-denied'),calls:api.calls,networkMs:api.networkMs,writeMs:performance.now()-t}
}
