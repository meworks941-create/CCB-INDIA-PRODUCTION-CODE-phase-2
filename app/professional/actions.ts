'use server'
import {verifiedSubject} from '@/lib/foundation/auth.server'
import {identityTransaction} from '@/lib/foundation/profile.server'
import {withWorkspaceReader,workspacePool} from '@/lib/foundation/reader'
import {requiredId} from '@/lib/foundation/social-input'
import {requireFeature} from '@/lib/instagram/access'
import {tools,type Tool,type Entries,type Amendments} from '@/lib/foundation/professional'

export async function listEntries<K extends Tool>(workspace:string,kind:K,resource:string|null,offset:number,archive:boolean,query='',oldest=false){
 try{
  const actor=await verifiedSubject()
  if(!actor||!Object.hasOwn(tools,kind)||!Number.isInteger(offset)||typeof archive!=='boolean')throw Error()
  return await withWorkspaceReader(workspacePool(),actor.subject,async db=>{
   await requireFeature(db,requiredId(workspace),tools[kind])
   if(typeof query!=='string'||query.length>120||typeof oldest!=='boolean')throw Error()
   const params=[workspace,kind,resource===null?null:requiredId(resource),offset,archive]
   const result=kind==='amendment'||(!query.trim()&&!oldest)
    ?await db.query('select ccb_private.f01_read($1,$2,$3,$4,$5) result',params)
    :await db.query('select ccb_private.f01_find_notes($1,$2,$3,$4,$5,$6,$7) result',[...params,query.trim(),oldest])
   return result.rows[0].result as K extends 'amendment'?Amendments:Entries
  })
 }catch{return null}
}

export async function reportHistory(workspace:string,id:string,creator:boolean,offset:number){
 try{
  const actor=await verifiedSubject()
  if(!actor||typeof creator!=='boolean'||!Number.isInteger(offset))throw Error()
  return await withWorkspaceReader(workspacePool(),actor.subject,async db=>{
   await requireFeature(db,requiredId(workspace),creator?'Reports':'Campaign reporting')
   return (await db.query('select ccb_private.f01_history($1,$2,$3,$4) history',[workspace,requiredId(id),creator,offset])).rows[0].history as {version:number;objective:string;minimum:number|null;from:string|null;through:string|null;replaced:string}[]
  })
 }catch{return null}
}

export async function publicationHistory(workspace:string,offset:number){
 try{
  const actor=await verifiedSubject()
  if(!actor||!Number.isInteger(offset))throw Error()
  return await withWorkspaceReader(workspacePool(),actor.subject,async db=>{
   await requireFeature(db,requiredId(workspace),'Portfolio activity')
   return (await db.query('select ccb_private.f01_publications($1,$2) history',[workspace,offset])).rows[0].history as {number:number;published:string;draft:number;active:boolean}[]
  })
 }catch{return null}
}

type Counts={done:number;total:number;published:number;required:number}
export async function deliveryBreakdown(workspace:string,campaign:string,revision:number,offset:number){
 try{
  const actor=await verifiedSubject()
  if(!actor||!Number.isSafeInteger(offset)||!Number.isSafeInteger(revision))throw Error()
  return await withWorkspaceReader(workspacePool(),actor.subject,async db=>{
   await requireFeature(db,requiredId(workspace),'Campaign reporting')
   const row=await db.query('select ccb_private.f01_contributions($1,$2,$3,$4) detail',[workspace,requiredId(campaign),revision,offset])
   return row.rows[0].detail as {rows:(Counts&{name:string})[];previous:null|Counts&{from:string;through:string}}
  })
 }catch{return null}
}

export async function deliveryReport(workspace:string,campaign:string,download=false){
 try{
  const actor=await verifiedSubject()
  if(!actor)throw Error()
  return await withWorkspaceReader(workspacePool(),actor.subject,async db=>{
   const scope=await requireFeature(db,requiredId(workspace),'Campaign reporting')
   if(download)await requireFeature(db,workspace,'Export')
   const row=await db.query('select ccb_private.f01_report($1,$2) report',[workspace,requiredId(campaign)])
   return {manage:scope.source?.manage===true,report:row.rows[0].report as {
    title:string;revision:number;objective:'fulfillment'|'publication';from:string|null;through:string|null
    total:number;done:number;required:number;published:number;contributors:number
   }}
  })
 }catch{return null}
}

export async function saveDeliveryReport(workspace:string,campaign:string,revision:number,objective:string,from:string,through:string){
 try{
  const actor=await verifiedSubject()
  if(!actor||!Number.isSafeInteger(revision)||![from,through].every(v=>typeof v==='string'&&(!v||/^\d{4}-\d{2}-\d{2}$/.test(v))))throw Error()
  await identityTransaction(actor.subject,async db=>{
   await requireFeature(db,requiredId(workspace),'Campaign reporting')
   await db.query('select ccb_private.f01_save_report($1,$2,$3,$4,$5,$6)',[workspace,requiredId(campaign),revision,objective,from||null,through||null])
  })
  return true
 }catch{return false}
}
export async function writeEntry(workspace:string,kind:Tool,resource:string|null,id:string,revision:number,cmd:string,data:Record<string,string>,operation:string){
 try{
  const actor=await verifiedSubject()
  if(!actor||!Object.hasOwn(tools,kind)||!Number.isSafeInteger(revision)||Object.values(data).some(v=>typeof v!=='string'))throw Error()
  await identityTransaction(actor.subject,async db=>{
   await requireFeature(db,requiredId(workspace),tools[kind])
   await db.query('select ccb_private.f01_write($1,$2,$3,$4,$5,$6,$7,$8)',[workspace,kind,resource===null?null:requiredId(resource),requiredId(id),revision,cmd,data,requiredId(operation)])
  })
  return true
 }catch{return false}
}

