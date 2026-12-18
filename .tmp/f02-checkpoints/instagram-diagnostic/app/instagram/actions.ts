'use server'
import {randomBytes} from 'node:crypto'
import {cookies} from 'next/headers'
import {after} from 'next/server'
import {continueJob} from '@/lib/instagram/worker'
import {configuredFor,internalEnabled,requestSync,syncFailure,syncMessages} from '@/lib/instagram/internal.server'
import {digest} from '@/lib/instagram/vault'
import {normalizePreferences} from '@/lib/publishing-intelligence/engine'
import {verifiedSubject} from '@/lib/foundation/auth.server'
import {requiredId} from '@/lib/foundation/social-input'
import {identityTransaction} from '@/lib/foundation/profile.server'
import {permits,accessFor,tools} from '@/lib/instagram/access'
import {withWorkspaceReader,workspacePool} from '@/lib/foundation/reader'
import {sessionProof} from '@/lib/instagram/session.server'
import {authorizationURL} from '@/lib/instagram/provider'
import {destroyToken,runtime} from '@/lib/instagram/vault'
import {ownerReport,type Publication} from '@/lib/instagram/report'
import type {WorkspaceData} from '@/lib/instagram/prepare'

async function action<T>(run:(subject:string)=>Promise<T>){
 const actor=await verifiedSubject()
 if(!actor)return {ok:false as const,message:'Sign in again.'}
 try{return {ok:true as const,value:await run(actor.subject)}}
 catch{return {ok:false as const,message:'This operation is unavailable. Check your access and refresh before retrying.'}}
}
async function requirePage(sub:string,p:string,page:string){
 const access=await withWorkspaceReader(workspacePool(),sub,db=>accessFor(db,requiredId(p)))
 if(access?.kind!=='creator'||!permits(access,page))throw Error()
}
export async function instagramPage(p:string,page:string){
 return action(async sub=>{
  const internal=internalEnabled(process.env)
  const data=await withWorkspaceReader(workspacePool(),sub,async db=>{
   const access=await accessFor(db,requiredId(p))
   if(access?.kind!=='creator'||!permits(access,page))throw Error()
   const value=(await db.query<{data:WorkspaceData}>('select ccb_private.p10_read($1) data',[p])).rows[0].data
   const show=(...pages:string[])=>pages.includes(page)
   if(!show('Content Studio','Drafts','Content Calendar'))value.drafts=[]
   if(value.state!=='connected')return value
   const combined=page==='Growth & experiments'
   if(!show('Areas to Improve')){value.savedFindings=[];value.targets=[]}
   if(!show('Potential Market Finder'))value.savedMarkets=[]
   if(!show('Weekly plan','Content Studio','Growth & experiments','Posting Intelligence','Areas to Improve','Notifications','Audience Intelligence'))value.preferences=null
   if(!show('Reports','Reports & portfolio'))value.reports=[]
   if(!show('Goal planner','Weekly plan','Growth & experiments')||!permits(access,'Goal planner'))value.goals=[]
   if(!show('Notifications','Weekly plan','Growth & experiments')||!permits(access,'Weekly plan'))value.actions=[]
   if(!show('Experiment lab','Growth & experiments')||!permits(access,'Experiment lab'))value.experiments=[]
   if(combined&&!['Goal planner','Weekly plan','Experiment lab'].every(key=>permits(access,key)))throw Error()
   if(!show('Posting Intelligence','Weekly plan','Growth & experiments','Overview','Areas to Improve'))value.activity=[]
   if(!show('Reports','Reports & portfolio','Content Analytics','Weekly plan','Experiment lab','Growth & experiments','Areas to Improve','Potential Market Finder','Posting Intelligence','Engagement Analytics','Audience Quality'))for(const post of value.media)delete post.history
   if(!show('Audience Intelligence','Audience Quality','Potential Market Finder','Areas to Improve','Overview'))value.audience=[]
   if(!show('Growth Analytics','Engagement Analytics','Growth Forecast','Goal planner','Weekly plan','Growth & experiments','Audience Quality','Areas to Improve','Overview'))value.balances=[]
   if(!show('Overview','Content Studio','Content Analytics','Engagement Analytics','Posting Intelligence','Audience Quality','Potential Market Finder','Areas to Improve','Experiment lab','Weekly plan','Growth & experiments','Reports','Reports & portfolio'))value.media=[]
   return value
  })
  const configured=internal?await configuredFor(p).catch(()=>false):false
  return {data,configured,internal}
 })
}
export async function syncInstagram(p:string){
 return action(async sub=>{
  const started=performance.now()
  const log=(stage:string,result:string,elapsedMs:number)=>console.info('[instagram-sync]',JSON.stringify({stage,result,elapsedMs}))
  log('requested','authenticated',0)
  const owner=requiredId(p)
  await requirePage(sub,owner,'Overview')
  log('workspace-authorization','allowed',Math.round(performance.now()-started))
  if(!internalEnabled(process.env))throw Error()
  try{
   return await requestSync(owner,async app=>{
    // Recheck after provider I/O. Only a fresh, explicit sign-in-bound
    // authorization may restore a retired or expired connection.
    const active=await withWorkspaceReader(workspacePool(),sub,async db=>{
     const access=await accessFor(db,owner)
     if(access?.kind!=='creator'||!permits(access,'Overview'))throw Error()
     return (await db.query("select ccb_private.p10_read($1)->>'state' as state",[owner])).rows[0].state==='connected'
    })
    if(active)return null
    const nonce=randomBytes(32).toString('hex')
    const config=digest(JSON.stringify(['internal-instagram',owner,sub,app]))
    await identityTransaction(sub,async db=>{
     await db.query('select ccb_private.p09_start($1,$2,$3)',[owner,nonce,config])
     const proof=await db.query('select ccb_private.p09_consume($1,$2) owner',[nonce,config])
     if(proof.rows[0].owner!==owner)throw Error()
    })
    return nonce
   },scope=>after(async()=>{
    const continuationStarted=performance.now()
    try{
     await continueJob(scope)
     log('background-continuation','finished',Math.round(performance.now()-continuationStarted))
    }catch{log('background-continuation','retry-required',Math.round(performance.now()-continuationStarted))}
   }),log)
  }catch(e){
   const message=syncFailure(e)
   log('failed',message===syncMessages.expired?'expired':message===syncMessages['permission-denied']?'permission-denied':message===syncMessages.invalid?'invalid':message===syncMessages['rate-limited']?'rate-limited':message===syncMessages.unsupported?'unsupported':'temporary',Math.round(performance.now()-started))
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
  const state=randomBytes(32).toString('hex'),nonce=randomBytes(32).toString('hex')
  const proof=await sessionProof(state,nonce)
  await runtime()
  await identityTransaction(sub,db=>db.query('select ccb_private.p09_start($1,$2,$3)',[requiredId(p),proof.hash,proof.config]))
  ;(await cookies()).set('__Host-ccb-ig',nonce,{httpOnly:true,sameSite:'lax',secure:true,path:'/',maxAge:600})
  return authorizationURL(process.env,state)
 })
}
export async function changeInstagram(p:string,connection:string,command:'sync'|'disconnect'|'erase'){
 return action(async sub=>{
  if(command==='sync'){
   if(internalEnabled(process.env))throw Error()
   await requirePage(sub,p,'Overview')
  }
  const ref=await identityTransaction(sub,async db=>{
   if(command==='sync'){await db.query('select ccb_private.p09_queue($1)',[requiredId(p)]);return null}
   if(command==='erase')return (await db.query('select ccb_private.p09_erase($1,$2) ref',[requiredId(p),requiredId(connection)])).rows[0].ref
   if(command!=='disconnect')throw Error()
   return (await db.query('select ccb_private.p09_disconnect($1,$2) ref',[requiredId(p),requiredId(connection)])).rows[0].ref
  })
  await destroyToken(ref)
 })
}
export async function saveTool(p:string,cmd:string,id:string,revision:number,value:Record<string,string>,operation:string){
 return action(async sub=>{
  if(!Number.isSafeInteger(revision)||revision<0||Object.values(value).some(v=>typeof v!=='string'))throw Error()
  if(value.link){
   const link=new URL(value.link)
   if(link.protocol!=='https:'||link.username||link.password||link.search||link.hash||value.link.length>2048)throw Error()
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
