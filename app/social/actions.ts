'use server'
import { verifiedSubject } from '@/lib/foundation/auth.server'
import { withWorkspaceReader, workspacePool } from '@/lib/foundation/reader'
import { identityTransaction } from '@/lib/foundation/profile.server'
import { messageBody, networkKinds, networkLists, optionalId, relationshipLabels, requiredId, searchText, sequence, type NetworkKind,type NetworkList } from '@/lib/foundation/social-input'
import {requireFeature} from '@/lib/instagram/access'
import { decisionActions,type DecisionAction,type FollowerRequest,pageResult,type NetworkPerson,type ConversationRow,type InboxCursor,type MessageRow,type Recipient } from '@/lib/foundation/social-model'
import type {Action} from '@/lib/connections/model'

type Result<T>={ok:true;value:T}|{ok:false;message:string}
async function social<T>(operation:(subject:string)=>Promise<T>):Promise<Result<T>> {
 const actor=await verifiedSubject()
 if(!actor)return {ok:false,message:'Sign in to access this workspace.'}
 try{return {ok:true,value:await operation(actor.subject)}}
 catch(error){
  const code=(error as {code?:string}).code
  return {ok:false,message:code==='42501'?'This action is no longer available.':code==='P0001'?'The record changed. Refresh and retry.':'The request could not be completed.'}
 }
}
export async function getNetwork(workspace:string,list:NetworkList,kind:NetworkKind,query:string,after:string|null){
 return social(subject=>{
  const id=requiredId(workspace)
  if(!networkLists.includes(list)||!networkKinds.includes(kind))throw Error()
  return withWorkspaceReader(workspacePool(),subject,async db=>{
   let filter=kind
   if(list==='discover'&&(kind==='all'||kind==='creator')){
    const viewer=await requireFeature(db,id,'Connections')
    // Commercial creator searches go through the active-only directory. Scope
    // the other participant kind before the P03 cursor and limit are applied.
    if(viewer.kind!=='creator'){
     if(kind==='creator')return pageResult<NetworkPerson>([])
     filter=viewer.kind==='brand'?'agent':'brand'
    }
   }
   return pageResult((await db.query<NetworkPerson>(
    'select * from ccb_private.p03_network($1,$2,$3,$4,$5)',[id,list,filter,searchText(query),optionalId(after)])).rows)
  })
 })
}
export async function changeRelationship(workspace:string,target:string,action:Action,revision:string,operation:string){
 return social(subject=>{
  if(!Object.hasOwn(relationshipLabels,action))throw Error()
  return identityTransaction(subject,async db=>{
   await db.query('select ccb_private.p03_relationship($1,$2,$3,$4,$5)',
    [requiredId(workspace),requiredId(target),action,sequence(revision),requiredId(operation)])
  })
 })
}
export async function getInbox(workspace:string,query:string,unread:boolean,cursor:InboxCursor|null){
 return social(subject=>{
  if(typeof unread!=='boolean'||cursor && (typeof cursor.at!=='string'||cursor.at.length>45||!Number.isFinite(Date.parse(cursor.at))))throw Error()
  return withWorkspaceReader(workspacePool(),subject,async db=>pageResult((await db.query<ConversationRow>(
   'select * from ccb_private.p04_inbox($1,$2,$3,$4,$5,null)',[requiredId(workspace),searchText(query),unread,cursor?.at??null,optionalId(cursor?.id)])).rows))
 })
}
export async function getThread(workspace:string,selection:{conversation?:string;relationship?:string},before?:string){
 return social(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
  const actor=requiredId(workspace),relationship=optionalId(selection.relationship)
  let conversation=optionalId(selection.conversation),recipient:Recipient|undefined
  if(!conversation&&relationship) {
   recipient=(await db.query<Recipient>('select * from ccb_private.p04_recipient($1,$2)',[actor,relationship])).rows[0]
   conversation=recipient?.conversation_id??null
  }
  if(!conversation)return recipient?{recipient,summary:null,messages:[],more:false}:null
  const summary=(await db.query<ConversationRow>("select * from ccb_private.p04_inbox($1,'',false,null,null,$2)",[actor,conversation])).rows[0]
  if(!summary)return null
  const rows=(await db.query<MessageRow>('select * from ccb_api.list_messages($1,$2,$3,41)',[actor,conversation,before?sequence(before):null])).rows
  const options=(await db.query<{prefs:{revision:number;muted:boolean;share:boolean;seen:string|null}}>('select ccb_private.f01_thread($1,$2) prefs',[actor,conversation])).rows[0].prefs
  return {recipient:null,options,summary,messages:rows.slice(0,40).reverse(),more:rows.length>40}
 }))
}
export async function threadOptions(workspace:string,conversation:string,revision:number,mute:boolean,share:boolean){
 return social(subject=>identityTransaction(subject,async db=>{
  if(!Number.isSafeInteger(revision)||typeof mute!=='boolean'||typeof share!=='boolean')throw Error()
  const result=await db.query<{prefs:{revision:number;muted:boolean;share:boolean;seen:string|null}}>('select ccb_private.f01_thread_set($1,$2,$3,$4,$5) prefs',[requiredId(workspace),requiredId(conversation),revision,mute,share])
  return result.rows[0].prefs
 }))
}
export async function sendMessage(workspace:string,relationship:string,body:string,operation:string){
 return social(subject=>identityTransaction(subject,async db=>{
  const {rows}=await db.query<{result:{conversationId:string;sequence:number;replayed:boolean}}>('select ccb_api.send_message($1,$2,$3,$4) as result',
   [requiredId(workspace),requiredId(relationship),messageBody(body),requiredId(operation)])
  return rows[0].result
 }))
}
export async function acknowledgeMessages(workspace:string,conversation:string,through:string){
 return social(subject=>identityTransaction(subject,async db=>{
  await db.query('select ccb_api.mark_conversation_read($1,$2,$3)',[requiredId(workspace),requiredId(conversation),sequence(through)])
 }))
}

export async function followerRequests(workspace:string,after:string|null){
 return social(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
  const id=requiredId(workspace)
  const {kind,source}=await requireFeature(db,id,'Connections')
  if(!source?.manage||kind==='agent')throw Error()
  if(kind==='creator')await requireFeature(db,id,'Sharing')
  const target=kind==='creator'?'brand':'creator'
  const page=pageResult((await db.query<NetworkPerson>(
   "select * from ccb_private.p03_network($1,'connected',$2,'',$3)",[id,target,optionalId(after)])).rows)
  const ids=page.rows.map(r=>r.participant_id)
  const {rows}=await db.query<FollowerRequest>('select * from ccb_private.f02_follower_requests($1,$2)',[id,ids])
  const index=new Map(rows.map(r=>[r.target,r]))
  return {next:page.more?ids.at(-1)??null:null,rows:page.rows.flatMap(person=>{
   const row=index.get(person.participant_id)
   return row?[{...row,name:person.name}]:[]
  })}
 }))
}
export async function decideFollowerRequest(workspace:string,target:string,pair:string,version:string,action:DecisionAction){
 return social(subject=>identityTransaction(subject,async db=>{
  const id=requiredId(workspace)
  if(!decisionActions.includes(action))throw Error()
  const {kind,source}=await requireFeature(db,id,'Connections')
  if(!source?.manage||kind==='agent')throw Error()
  if(kind==='creator'&&action==='approved')await requireFeature(db,id,'Sharing')
  await db.query('select ccb_private.f02_follower_change($1,$2,$3,$4,$5)',
    [id,requiredId(target),sequence(pair),sequence(version),action])
 }))
}
