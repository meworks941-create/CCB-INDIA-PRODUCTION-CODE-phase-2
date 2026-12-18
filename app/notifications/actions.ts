'use server'
import {verifiedSubject} from '@/lib/foundation/auth.server'
import {withWorkspaceReader,workspacePool} from '@/lib/foundation/reader'
import {identityTransaction} from '@/lib/foundation/profile.server'
import {requiredId} from '@/lib/foundation/social-input'
import {internalRuntime} from '@/lib/finance/access'
import {permits,requireFeature,type Access} from '@/lib/instagram/access'
import type {Category} from '@/lib/notifications/policy'
import {destinations,filterValid,validInstruction,type Inbox,type Instruction,type Operations} from '@/lib/notifications/canonical'

async function authorized<T>(task:(sub:string)=>Promise<T>){
 try{
  const user=await verifiedSubject()
  if(!user||!internalRuntime(process.env))throw Error()
  return await task(user.subject)
 }catch{return null}
}
const exclude=(access:Access)=>destinations.filter(page=>page!=='Brand access'&&!permits(access,page))
export async function readNotices(workspace:string,category:Category|'',unread:boolean,offset:number){
 return authorized(sub=>withWorkspaceReader(workspacePool(),sub,async db=>{
  if(!filterValid(category,unread,offset))throw Error()
  const access=await requireFeature(db,requiredId(workspace),'Notifications')
  return (await db.query<{data:Inbox}>('select ccb_private.p15_inbox($1,$2,$3,$4,$5) data',[workspace,category,unread,offset,exclude(access)])).rows[0].data
 }))
}
export async function changeNotice(workspace:string,input:Instruction){
 return authorized(sub=>identityTransaction(sub,async db=>{
  if(!validInstruction(input))throw Error()
  const access=await requireFeature(db,requiredId(workspace),'Notifications')
  const page=(await db.query<{page:string|null}>('select ccb_private.p15_update($1,$2,$3,$4,$5,$6,$7) page',
    [workspace,input.cmd,'id' in input?requiredId(input.id):null,input.seq,input.cmd==='preference'?input.category:null,input.cmd==='preference'?input.enabled:null,exclude(access)])).rows[0].page
  if(page&&page!=='Brand access'&&!permits(access,page))throw Error()
  const relationship=page==='Messages'&&input.cmd==='open'?(await db.query<{ref:string|null}>('select ccb_private.f01_notice_thread($1,$2,$3) ref',[workspace,input.id,input.seq])).rows[0]?.ref:null
  return {page,relationship}
 }))
}
export async function operationStatus(){
 return authorized(sub=>withWorkspaceReader(workspacePool(),sub,async db=>
  (await db.query<{data:Operations}>('select ccb_private.p15_ops() data')).rows[0].data))
}
export async function operateJob(id:string,gen:string,state:string,action:string,reason:string,op:string){
 return authorized(sub=>identityTransaction(sub,async db=>{
  if(!/^[0-9]{1,18}$/.test(gen))throw Error()
  await db.query('select ccb_private.p15_operate($1,$2,$3,$4,$5,$6)',[requiredId(id),gen,state,action,reason,requiredId(op)])
  return true
 }))
}
