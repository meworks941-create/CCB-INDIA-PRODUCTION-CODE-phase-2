'use server'
import {randomBytes,randomUUID} from 'node:crypto'
import {cookies,headers} from 'next/headers'
import {after} from 'next/server'
import {assignedReference,hosted,previewIssue} from '@/lib/instagram/assigned'
import {continueJob,workerQuery} from '@/lib/instagram/worker'
import {slotFor,configuredFor,internalEnabled,requestSync,syncFailure,syncMessages} from '@/lib/instagram/internal.server'
import {digest} from '@/lib/instagram/vault'
import {normalizePreferences} from '@/lib/publishing-intelligence/engine'
import {verifiedSubject} from '@/lib/foundation/auth.server'
import {requiredId} from '@/lib/foundation/social-input'
import {identityTransaction} from '@/lib/foundation/profile.server'
import {permits,accessFor,tools} from '@/lib/instagram/access'
import {withWorkspaceReader,workspacePool,reason,transient} from '@/lib/foundation/reader'
import {sessionProof} from '@/lib/instagram/session.server'
import {relayOrigin,relay,WorkerFailure} from '@/lib/instagram/relay'
import {authorizationURL,ProviderError,oauthBinding,oauthConfig} from '@/lib/instagram/provider'
import {destroyToken,runtime} from '@/lib/instagram/vault'
import {ownerReport,type Publication} from '@/lib/instagram/report'
import type {WorkspaceData} from '@/lib/instagram/prepare'
import {privateSummary} from '@/lib/instagram/private-summary'
import {attributionUrl,validDraft} from '@/lib/trends/draft'
import {settings} from '@/lib/trends/config'
import {safeSource} from '@/lib/trends/rss'
import {scopeFacts} from '@/lib/instagram/measurements'

async function action<T>(run:(subject:string)=>Promise<T>){
 const actor=await verifiedSubject(true).catch(()=>undefined)
 if(actor===undefined)return {ok:false as const,temporary:true as const,message:'Session check unavailable. Please retry.'}
 if(!actor)return {ok:false as const,message:'Sign in again.'}
 try{return {ok:true as const,value:await run(actor.subject)}}
 catch(error){return {ok:false as const,temporary:transient.includes(reason(error)),message:'This operation is unavailable. Check your access and refresh before retrying.'}}
}
async function requirePage(sub:string,p:string,page:string){
 const access=await withWorkspaceReader(workspacePool(),sub,db=>accessFor(db,requiredId(p)))
 if(access?.kind!=='creator'||!permits(access,page))throw Error()
}
// Owner-only preview. Sharing is protected independently of analytics entitlements.
export async function sharingInsights(p:string){
 return action(async sub=>withWorkspaceReader(workspacePool(),sub,async db=>{
  const access=await accessFor(db,requiredId(p))
  if(access.kind!=='creator'||!permits(access,'Sharing'))throw Error()
  if(!permits(access,'Overview'))return null
  const data=(await db.query<{data:WorkspaceData}>('select ccb_private.p10_read($1) data',[p])).rows[0].data
  if(data.state!=='connected')return null
  return privateSummary(data,{audience:permits(access,'Audience Intelligence'),content:permits(access,'Content Analytics'),
   performance:permits(access,'Engagement Analytics')},new Date(Date.now()+19800000).toISOString().slice(0,10))
 }))
}

// Coalesce local resumes only. The database lease still coordinates separate instances.
const resuming=new Set<string>()
export async function instagramPage(p:string,page:string){
 return action(async sub=>{
  const internal=internalEnabled(process.env)
  const read=()=>withWorkspaceReader(workspacePool(),sub,async db=>{
   const access=await accessFor(db,requiredId(p))
   if(access?.kind!=='creator'||!permits(access,page))throw Error()
   const value=(await db.query<{data:WorkspaceData}>('select ccb_private.p10_read($1) data',[p])).rows[0].data
   const show=(...pages:string[])=>pages.includes(page)
   if(!show('Content Studio','Drafts','Content Calendar'))value.drafts=[]
   if(value.state!=='connected')return value
   value.facts=scopeFacts(value.facts??[],page)
   const combined=page==='Growth & experiments'
   if(!show('Areas to Improve')){value.savedFindings=[];value.targets=[]}
   if(!show('Potential Market Finder'))value.savedMarkets=[]
   if(!show('Weekly plan','Content Studio','Growth & experiments','Posting Intelligence','Areas to Improve','Notifications','Audience Intelligence'))value.preferences=null
   if(!show('Reports','Reports & portfolio'))value.reports=[]
   if(!show('Goal planner','Weekly plan','Growth & experiments')||!permits(access,'Goal planner'))value.goals=[]
   if(!show('Notifications','Weekly plan','Growth & experiments')||!permits(access,'Weekly plan'))value.actions=[]
   if(!show('Experiment lab','Growth & experiments')||!permits(access,'Experiment lab'))value.experiments=[]
   if(combined&&!['Goal planner','Weekly plan','Experiment lab'].every(key=>permits(access,key)))throw Error()
   if(!show('Audience Intelligence','Posting Intelligence','Weekly plan','Growth & experiments','Overview','Areas to Improve'))value.activity=[]
   if(!show('Reports','Reports & portfolio','Content Analytics','Weekly plan','Experiment lab','Growth & experiments','Areas to Improve','Potential Market Finder','Posting Intelligence','Engagement Analytics','Audience Quality'))for(const post of value.media)delete post.history
   if(!show('Audience Intelligence','Audience Quality','Potential Market Finder','Areas to Improve','Overview'))value.audience=[]
   if(!show('Growth Analytics','Engagement Analytics','Growth Forecast','Goal planner','Weekly plan','Growth & experiments','Audience Quality','Areas to Improve','Overview'))value.balances=[]
   if(!show('Overview','Content Studio','Content Analytics','Engagement Analytics','Posting Intelligence','Audience Quality','Potential Market Finder','Areas to Improve','Experiment lab','Weekly plan','Growth & experiments','Reports','Reports & portfolio'))value.media=[]
   return value
  })
  // Replay only the read-only transaction. Never retry a denial or a job.
  const data=await read().catch(async error=>{
   const code=reason(error)
   console.warn('[instagram-page] reader',code)
   if(!transient.includes(code))throw error
   return read()
  })
  // A resume hint is emitted only for an existing, owner-authorized, due
  // checkpoint. Never enqueue new work from a read or send job IDs to a client.
  const resume=data.import?.resume
  if(data.import)delete data.import.resume
  const oauth=process.env.CCB_INSTAGRAM_CONNECTION_MODE==='oauth'
  const preview=hosted(process.env)&&!oauth&&!process.env.CCB_INSTAGRAM_WORKER_ORIGIN
  const issue=preview?previewIssue(process.env):null
  if(resume&&!(process.env.NODE_ENV==='development'&&process.env.CCB_LOCAL_SKIP_JOBS==='1')&&internal&&!oauth&&!issue&&!process.env.CCB_INSTAGRAM_WORKER_ORIGIN&&data.state==='connected'&&page!=='Notifications'){
   after(async()=>{
    const key=p+':'+resume
    if(resuming.has(key))return
    resuming.add(key)
    try{
     const job=requiredId(resume)
     const slot=await slotFor(p,process.env,workerQuery)
     const account=slot&&process.env['INSTAGRAM_TEST_'+slot+'_ACCOUNT_ID']?.trim()
     if(account)await continueJob({job,account,owner:p})
    }catch{console.warn('[instagram-sync] checkpoint resume deferred')}
    finally{resuming.delete(key)}
   })
  }
  let configured=false
  let setup=issue==='worker'?'The Preview sync worker is not configured. Ask your administrator to enable it.':
   issue==='application'?'Instagram app settings are incomplete on this Preview.':'Connection setup is incomplete. Contact your account administrator.'
  try{
   const remote=relayOrigin(process.env)
   if(internal&&(!hosted(process.env)||remote||(preview&&!issue))){
    if(oauth){
     const binding=remote?oauthBinding(process.env):oauthConfig(process.env)
     configured=new URL(binding.redirect).host===(await headers()).get('host')
    }else if(preview){
     configured=data.state==='connected'||await configuredFor(p)
     if(!configured)setup='No eligible Instagram account is assigned to this Creator.'
    }else configured=remote?!!process.env.INSTAGRAM_APP_ID:data.state==='connected'||await configuredFor(p)
   }
  }catch{
   configured=false
   if(preview)setup='Could not verify the Instagram assignment. Ask your administrator to check worker access.'
  }
  return {data,configured,internal,oauth,preview,setup:configured?'':setup}
 })
}
export async function syncInstagram(p:string,reconnect=false){
 return action(async sub=>{
  const started=performance.now()
  const attempt=randomUUID()
  const log=(stage:string,result:string,elapsedMs:number)=>console.info('[instagram-sync]',JSON.stringify({attempt,stage,result,elapsedMs}))
  log('requested','authenticated',0)
  const owner=requiredId(p)
  await requirePage(sub,owner,'Overview')
  log('workspace-authorization','allowed',Math.round(performance.now()-started))
  if(!internalEnabled(process.env)||!['assigned',undefined].includes(process.env.CCB_INSTAGRAM_CONNECTION_MODE)||typeof reconnect!=='boolean')throw Error()
  try{
   const authorize=async(app:string)=>{
    // Recheck after provider I/O. Only a fresh, explicit sign-in-bound
    // authorization may restore a retired or expired connection.
    const active=await withWorkspaceReader(workspacePool(),sub,async db=>{
     const access=await accessFor(db,owner)
     if(access?.kind!=='creator'||!permits(access,'Overview'))throw Error()
     return (await db.query("select ccb_private.p10_read($1)->>'state' as state",[owner])).rows[0].state==='connected'
    })
    if(active&&reconnect!==true)return null
    const nonce=randomBytes(32).toString('hex')
    const config=digest(JSON.stringify(['internal-instagram',owner,sub,app]))
    await identityTransaction(sub,async db=>{
     if((process.env.INSTAGRAM_LOGIN_MODE??'unified')==='unified')await db.query("select set_config('ccb.instagram_route','unified',true)")
     await db.query('select ccb_private.p09_start($1,$2,$3)',[owner,nonce,config])
     const proof=await db.query('select ccb_private.p09_consume($1,$2) owner',[nonce,config])
     if(proof.rows[0].owner!==owner)throw Error()
    })
    return nonce
   }
   if(relayOrigin(process.env)){
    const app=process.env.INSTAGRAM_APP_ID
    if(!app||!/^\d+$/.test(app))return 'Instagram setup is incomplete. Contact your account administrator.'
    const attempt=await authorize(app)
    if(attempt)await relay({op:'assigned',owner,attempt,app,login:process.env.INSTAGRAM_LOGIN_MODE??'unified'})
    else await identityTransaction(sub,db=>db.query('select ccb_private.p09_queue($1)',[owner]))
    return syncMessages.running
   }
   if(hosted(process.env)&&previewIssue(process.env))return 'Instagram Preview settings are incomplete. Contact your administrator.'
   const queueExisting=()=>identityTransaction(sub,async db=>{
    const result=await db.query('select ccb_private.p09_queue($1) job',[owner])
    return requiredId(result.rows[0].job)
   })
   return await requestSync(owner,authorize,scope=>after(async()=>{
    const continuationStarted=performance.now()
    try{
     const outcome=await continueJob(scope)
     log('background-continuation',outcome??'bounded',Math.round(performance.now()-continuationStarted))
    }catch{log('background-continuation','retry-required',Math.round(performance.now()-continuationStarted))}
   }),log,attempt,hosted(process.env)?queueExisting:undefined)
  }catch(e){
   if(e instanceof WorkerFailure){
    log('secure-worker','declined',Math.round(performance.now()-started))
    if(e.status===409)return 'No eligible Instagram assignment was found. Ask your administrator to check this Creator’s assigned account.'
    if(e.status===422)return 'Instagram authorization is invalid or expired. Ask your administrator to renew it, then retry.'
    if(e.status===424)return 'Instagram insights permission is missing. Review account access and retry.'
    if(e.status===429)return syncMessages['rate-limited']
    return 'The secure Instagram worker could not complete this request. Check the worker configuration and try again.'
   }
   const message=syncFailure(e)
   log('failed',e instanceof ProviderError?e.reason??e.kind:'temporary',Math.round(performance.now()-started))
   return message
  }
 })
}
export async function currentReport(p:string,id:string){
 return action(sub=>withWorkspaceReader(workspacePool(),sub,async db=>{
  const workspace=requiredId(p)
  const current=await accessFor(db,workspace)
  if(current?.kind!=='creator'||!permits(current,'Reports')||!permits(current,'Export'))throw Error()
  const {rows}=await db.query<{data:WorkspaceData;refs:Publication[]}>(
   "select ccb_private.p10_read($1) data,coalesce((select jsonb_agg(t) from ccb_private.p11_publications($1) t where t.collaboration=$2),'[]') refs",
   [workspace,requiredId(id)])
  return ownerReport(rows[0].data,rows[0].refs,id)
 }))
}
export async function publications(p:string){
 return action(sub=>withWorkspaceReader(workspacePool(),sub,async db=>{
  if(!permits(await accessFor(db,requiredId(p)),'Reports'))throw Error()
  return (await db.query<Publication>('select * from ccb_private.p11_publications($1)',[requiredId(p)])).rows
 }))
}
import {commercialInstagramDisclosure} from '@/lib/release-scope'
export async function shareViews(p:string,publication:string,association:string,enabled:boolean){
 return action(async sub=>{
  if(enabled&&!commercialInstagramDisclosure)throw Error()
  if(enabled)await requirePage(sub,p,'Reports')
  if(typeof enabled!=='boolean')throw Error()
  await identityTransaction(sub,db=>db.query('select ccb_private.p11_release($1,$2,$3,$4)',[requiredId(p),requiredId(publication),requiredId(association),enabled]))
 })
}
export async function associate(p:string,publication:string,media:string){
 return action(async sub=>{
  await requirePage(sub,p,'Reports')
  await identityTransaction(sub,db=>db.query('select ccb_private.p11_associate($1,$2,$3)',[requiredId(p),requiredId(publication),requiredId(media)]))
 })
}
export async function beginInstagram(p:string){
 return action(async sub=>{
  if(!internalEnabled(process.env)||process.env.CCB_INSTAGRAM_CONNECTION_MODE!=='oauth')throw Error()
  await requirePage(sub,p,'Overview')
  const remote=relayOrigin(process.env)
  if(process.env.VERCEL&&!remote)throw Error()
  const binding=remote?oauthBinding(process.env):oauthConfig(process.env)
  const request=await headers()
  if(new URL(binding.redirect).origin!==request.get('origin')||new URL(binding.redirect).host!==request.get('host'))throw Error()
  const state=randomBytes(32).toString('hex'),nonce=randomBytes(32).toString('hex')
  const proof=await sessionProof(state,nonce)
  if(!remote)await runtime()
  await identityTransaction(sub,db=>db.query('select ccb_private.p09_start($1,$2,$3)',[requiredId(p),proof.hash,proof.config]))
  ;(await cookies()).set('__Host-ccb-ig',nonce,{httpOnly:true,sameSite:'lax',secure:true,path:'/',maxAge:600})
  return authorizationURL(process.env,state)
 })
}
export async function changeInstagram(p:string,connection:string,command:'sync'|'disconnect'|'erase'){
 return action(async sub=>{
  if(command==='sync'){
   if(!internalEnabled(process.env)||process.env.CCB_INSTAGRAM_CONNECTION_MODE!=='oauth'||(process.env.VERCEL&&!relayOrigin(process.env)))throw Error()
   await requirePage(sub,p,'Overview')
  }
  const ref=await identityTransaction(sub,async db=>{
   if(command==='sync'){await db.query('select ccb_private.p09_queue($1)',[requiredId(p)]);return null}
   if(command==='erase')return (await db.query('select ccb_private.p09_erase($1,$2) ref',[requiredId(p),requiredId(connection)])).rows[0].ref
   if(command!=='disconnect')throw Error()
   return (await db.query('select ccb_private.p09_disconnect($1,$2) ref',[requiredId(p),requiredId(connection)])).rows[0].ref
  })
  if(ref&&!assignedReference(ref)){
   try{
    if(relayOrigin(process.env))await relay({op:'retire',ref})
    else if(!process.env.VERCEL)await destroyToken(ref)
    else throw Error()
   }catch{
    // Revocation is already committed. Never replay the destructive action.
    console.warn('[instagram] Retired credential cleanup requires the secure worker')
    return 'Connection revoked. Secure credential cleanup is pending.'
   }
  }
  return null
 })
}
export async function saveTool(p:string,cmd:string,id:string,revision:number,value:Record<string,string>,operation:string){
 return action(async sub=>{
  if(!Number.isSafeInteger(revision)||revision<0||Object.values(value).some(v=>typeof v!=='string'))throw Error()
  if(cmd==='draft'&&!validDraft(value))throw Error()
  if(value.link){
   const link=new URL(value.link)
   if(link.protocol!=='https:'||link.username||link.password||link.hash||value.link.length>2048)throw Error()
   if(link.search){
    if(cmd!=='draft')throw Error()
    if(!attributionUrl(value.link)){
     if(!safeSource(value.link,'source'))throw Error()
     const cfg=settings(process.env)
     const permitted=await withWorkspaceReader(workspacePool(),sub,async db=>{
      const access=await accessFor(db,requiredId(p))
      if(access.kind!=='creator'||!permits(access,'Content Studio'))return false
      const existing=(await db.query<{data:WorkspaceData}>('select ccb_private.p10_read($1) data',[p])).rows[0].data
      if(existing.drafts.some(d=>d.id===id&&d.link===value.link))return true
      if(!cfg.read||!cfg.links)return false
      return (await db.query("select exists(select 1 from unnest($2::text[]) g(geo) cross join lateral jsonb_array_elements(ccb_private.f04_read($1,g.geo,'current',null)->'items') t(item) cross join lateral jsonb_array_elements(item->'sources') s(src) where src->>'url'=$3) ok",[p,cfg.regions,value.link])).rows[0].ok
     })
     if(!permitted)throw Error()
    }
   }
  }
  if(!Object.hasOwn(tools,cmd))throw Error()
  if(cmd==='preferences'&&value.schedule){
   const checked=normalizePreferences(JSON.parse(value.schedule))
   if(checked.issues.length)throw Error()
   value={...value,schedule:JSON.stringify(checked.prefs)}
  }
  await requirePage(sub,p,tools[cmd])
  await identityTransaction(sub,db=>db.query('select ccb_private.p10_save($1,$2,$3,$4,$5,$6)',[requiredId(p),cmd,requiredId(id),revision,value,requiredId(operation)]))
 })
}
