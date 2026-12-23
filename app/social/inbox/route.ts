import {verifiedSubject,workspaceBinding} from '@/lib/foundation/auth.server'
import {withWorkspaceReader,workspacePool,transient,reason} from '@/lib/foundation/reader'
import {isUuid} from '@/lib/foundation/access'
import {internalRuntime} from '@/lib/finance/access'
import type {DatabaseScope} from '@/lib/finance/access'
import {checkedAccess,permits} from '@/lib/instagram/access'
import {destinations,filterValid,type Inbox} from '@/lib/notifications/canonical'

// The recurring notification read is independent of the Next page/action
// lifecycle. Only a verified session or membership result may lock the shell.
const headers={'Cache-Control':'private, no-store',Vary:'Cookie'}
function failure(status:number,state:string){
 return Response.json({state},{status,headers})
}
export async function POST(request:Request){
 try{
  if(request.headers.get('content-type')!=='application/json')return failure(400,'invalid')
  const {workspace,binding,category,unread,offset,preview}=await request.json()
  if(!isUuid(workspace)||typeof binding!=='string'||!filterValid(category,unread,offset))return failure(400,'invalid')
  const actor=await verifiedSubject(true)
  if(!actor)return failure(401,'expired')
  if(binding!==workspaceBinding(actor.subject,workspace))return failure(409,'changed')
  if(!internalRuntime(process.env))return failure(403,'restricted')
  const read=()=>withWorkspaceReader(workspacePool(),actor.subject,async db=>{
   const {rows}=await db.query<{eligible:boolean;scope?:DatabaseScope}>(`
    select eligible,case when eligible then ccb_private.p12_scope($1) end as scope
    from (select exists(select 1 from ccb_api.get_workspace_access($1) where eligible) as eligible) permitted`,[workspace])
   if(rows[0]?.eligible===false)return failure(403,'denied')
   if(rows[0]?.eligible!==true)throw Error()
   const access=checkedAccess(rows[0].scope,workspace)
   if(!permits(access,'Notifications'))return failure(403,'feature')
   const exclude=destinations.filter(page=>page!=='Brand access'&&!permits(access,page))
   const inbox=(await db.query<{data:Inbox}>('select ccb_private.p15_inbox($1,$2,$3,$4,$5) data',
     [workspace,category,unread,offset,exclude])).rows[0]?.data
   if(!inbox)throw Error()
   // The persistent bell renders at most four rows. Full pagination and
   // preferences are fetched only on the Notifications screen.
   if(preview===true)return Response.json({inbox:{...inbox,rows:inbox.rows.slice(0,4),preferences:{}}},{headers})
   return Response.json({inbox},{headers})
  })
  try{return await read()}catch(error){
   const code=reason(error)
   if(!transient.includes(code)||request.signal.aborted)throw error
   console.warn('[CCB] Inbox read interrupted code='+code+' retry=1')
   return await read()
  }
 }catch(error){
  console.warn('[CCB] Inbox read unavailable code='+reason(error))
  return failure(503,'unavailable')
 }
}
