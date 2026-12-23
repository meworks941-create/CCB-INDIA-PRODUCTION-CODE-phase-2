'use server'
import {after} from 'next/server'
import {runPreviewTrendCycle} from '@/lib/trends/runtime.server'
import {verifiedSubject} from '@/lib/foundation/auth.server'
import {withWorkspaceReader,workspacePool,workspaceContext,reason,transient} from '@/lib/foundation/reader'
import {requiredId} from '@/lib/foundation/social-input'
import {permits,accessFor} from '@/lib/instagram/access'
import type {WorkspaceData} from '@/lib/instagram/prepare'
import {settings} from '@/lib/trends/config'
import {personalEvidence} from '@/lib/trends/evidence'
import {chooseMarket,parseQuery,project,type Query,type Result} from '@/lib/trends/query'
import type {Region} from '@/lib/trends/rank'

export async function trendExplorer(workspace:string,page:string,input:Query):Promise<Result>{
 const cfg=settings(process.env)
 if(!cfg.read)return {status:'disabled'}
 try{
  const actor=await verifiedSubject(true)
  if(!actor)return {status:'denied'}
  const q=parseQuery(input,page)
  const read=()=>withWorkspaceReader(workspacePool(),actor.subject,async db=>{
   const ctx=await workspaceContext(db,requiredId(workspace),'creator')
   if(!ctx||ctx.current.kind!=='creator'||ctx.current.participant_id!==workspace)return null
   const p=ctx.current.participant_id
   const access=await accessFor(db,p)
   if(access.kind!=='creator'||!permits(access,page)||!permits(access,'Content Studio'))return null
   const profile=(await db.query('select category,revision::text from ccb_private.professional_profiles where participant_id=$1',[p])).rows[0]
   const rights={content:permits(access,'Content Analytics'),engagement:permits(access,'Engagement Analytics'),planning:permits(access,'Content Studio')}
   const data=(await db.query<{data:WorkspaceData}>('select ccb_private.p10_read($1) data',[p])).rows[0].data
   const geo=chooseMarket(q.geo,data.state==='connected'?data.preferences?.countries??[]:[],cfg.regions)
   if(!geo)return 'unsupported' as const
   const mode=q.view==='history'?'history':q.presence==='retained'?'library':'current'
   const region=(await db.query<{data:Region}>('select ccb_private.f04_read($1,$2,$3,$4) data',[p,geo,mode,q.topicId??null])).rows[0].data
   if(region.geo!==geo||!['fresh','stale','unavailable'].includes(region.state))throw Error()
   const revision=data.state==='connected'?[data.account,data.generation,data.revision,data.preferences?.revision,data.lastSuccess]:data.state
   const scope=[actor.subject,p,page,rights,access.source?.revision,access.source?.status,access.source?.plan,profile?.revision,revision]
   return {profile,rights,data,region,scope,calendar:permits(access,'Content Calendar')}
  })
  // Recheck authorization on a fresh read-only snapshot. Never replay a job.
  const record=await read().catch(error=>{
   const code=reason(error)
   if(!transient.includes(code))throw error
   console.warn('[trends] interrupted',code,'retry=1')
   return read()
  })
  if(!record)return {status:'denied'}
  if(record==='unsupported')return {status:'unavailable'}
  const {profile,rights,data,region,scope,calendar}=record
  const evidence=personalEvidence(data,profile?.category??'',rights,region.geo,Date.now())
  const view=project(region,q,evidence,scope,cfg.links)
  if(process.env.VERCEL==='1'&&(cfg.ingest||cfg.clean)){
   const geo=region.geo
   after(()=>runPreviewTrendCycle(geo))
  }
  return {status:'ok',view,regions:cfg.regions,calendar,objective:!!evidence.objective}
 }catch(error){console.warn('[trends] unavailable',reason(error));return {status:'error'}}
}
