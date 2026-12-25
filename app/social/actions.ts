'use server'
import {agenciesVisible} from '@/lib/release-scope'
import { verifiedSubject } from '@/lib/foundation/auth.server'
import { withWorkspaceReader, workspacePool } from '@/lib/foundation/reader'
import { identityTransaction } from '@/lib/foundation/profile.server'
import { messageBody, networkKinds, networkLists, optionalId, relationshipLabels, requiredId, searchText, sequence, type NetworkKind,type NetworkList } from '@/lib/foundation/social-input'
import {requireFeature} from '@/lib/instagram/access'
import { decisionActions,type DecisionAction,type FollowerRequest,pageResult,type NetworkPerson,type ConversationRow,type InboxCursor,type MessageRow,type Recipient } from '@/lib/foundation/social-model'
import type {Action} from '@/lib/connections/model'

type Result<T>={ok:true;value:T}|{ok:false;message:string;denied?:boolean}
async function social<T>(operation:(subject:string)=>Promise<T>):Promise<Result<T>> {
 const actor=await verifiedSubject(true).catch(()=>undefined)
 if(actor===undefined)return {ok:false,message:'Could not verify your session. Please retry.'}
 if(!actor)return {ok:false,denied:true,message:'Sign in to access this workspace.'}
 try{return {ok:true,value:await operation(actor.subject)}}
 catch(error){
  const code=(error as {code?:string}).code
  return {ok:false,denied:code==='42501',message:code==='42501'?'This action is no longer available.':code==='P0001'?'The record changed. Refresh and retry.':'The request could not be completed.'}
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
    agenciesVisible?'select * from ccb_private.p03_network($1,$2,$3,$4,$5)':
    `select p.* from unnest(case when $3::text='all' then array['creator','brand'] else array[$3::text] end) k
      cross join lateral ccb_private.p03_network($1,$2,k,$4,$5) p
      where k<>'agent' and p.kind<>'agent' order by p.participant_id limit 21`,[id,list,filter,searchText(query),optionalId(after)])).rows)
  })
 })
}
// P03 is the authority on pair visibility. Page its bounded projection inside
// one reader snapshot so badges and results always describe the same access.
// Only request/connection lists need a second, revision-matched clock.
const connectionQuery=`
with recursive batches(tab,kind,items) as (
 select t,k,array(select to_jsonb(p)||jsonb_build_object('revision',p.revision::text)
  from ccb_private.p03_network($1,t,k,'',null) p order by p.participant_id)
 from unnest($2::text[]) k cross join unnest($3::text[]) t
 union all
 select tab,kind,array(select to_jsonb(p)||jsonb_build_object('revision',p.revision::text)
  from ccb_private.p03_network($1,b.tab,b.kind,'',(b.items[21]->>'participant_id')::uuid) p order by p.participant_id)
 from batches b where cardinality(items)=21
), people as materialized (
 select tab,item from batches cross join lateral unnest(items) item
), clocks(items) as (
 select array(select to_jsonb(r) from ccb_api.list_relationships($1,null,null,100) r order by updated_at desc,id desc)
 where $4 in ('received','sent','connected') and exists(select from people where tab=$4)
 union all
 select array(select to_jsonb(r) from ccb_api.list_relationships($1,(c.items[100]->>'updated_at')::timestamptz,
    (c.items[100]->>'id')::uuid,100) r order by updated_at desc,id desc)
 from clocks c where cardinality(items)=100
), dates as (
 select entry from clocks cross join lateral unnest(items) entry
), matches as (
 select item,entry->>'updated_at' as changed from people
 left join dates on entry->>'id'=item->>'relationship_id' and entry->>'revision'=item->>'revision'
 where tab=$4 and ($5='all' or item->>'kind'=$5)
 and strpos(lower(concat_ws(' ',item->>'name',item->>'location',item->>'category')),lower($6))>0
), results as (
 select item||jsonb_build_object('changed',changed) person from matches
 order by case when $7='new' then changed::timestamptz end desc nulls last,
  case when $7='old' then changed::timestamptz end asc nulls last,
  case when $7='reverse' then lower(item->>'name') end desc, lower(item->>'name'),item->>'participant_id'
 limit 20 offset $8
), directory as (
 select to_jsonb(p)||jsonb_build_object('revision',p.revision::text) person
 from unnest($9::text[]) k cross join lateral ccb_private.p03_network($1,'discover',k,$6,$10) p
 order by p.participant_id limit 21
)
select count(*) filter(where tab='received')::int received,count(*) filter(where tab='sent')::int sent,
 count(*) filter(where tab='connected')::int connected,(select count(*)::int from matches) total,
 case when $4='discover' then array(select person from directory) else array(select person from results) end as rows
from people`

type Listing={received:number;sent:number;connected:number;total:number;rows:(NetworkPerson&{changed?:string|null})[]}
export async function connectionPage(workspace:string,list:NetworkList,kind:NetworkKind,query:string,order:string,offset:number,after:string|null){
 return social(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
  const actor=requiredId(workspace)
  if(!networkLists.includes(list)||list==='recipient'||!networkKinds.includes(kind)||
   !['new','old','name','reverse'].includes(order)||!Number.isSafeInteger(offset)||offset<0)throw Error()
  const viewer=await requireFeature(db,actor,'Connections')
  if(!agenciesVisible&&viewer.kind==='agent')throw Error()
  const kinds=agenciesVisible?['creator','brand','agent']:['creator','brand']
  const tabs=['received','sent','connected']
  if(list==='blocked')tabs.push(list)
  // Commercial creator discovery is exclusively the consent-aware F05 endpoint.
  const discover=list!=='discover'?[]:kinds.filter(k=>(kind==='all'||k===kind)&&
   (viewer.kind==='creator'||(viewer.kind==='brand'?k==='agent':k==='brand')))
  const {rows:[result]}=await db.query<Listing>(connectionQuery,[actor,kinds,tabs,list,kind,searchText(query),order,offset,discover,optionalId(after)])
  const page=pageResult(result.rows)
  return {...result,rows:page.rows,more:list==='discover'?page.more:offset+20<result.total}
 }))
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
// P04 owns conversation visibility. Its cursor keeps microseconds intact.
// Walk only as far as needed for a filtered page or an exact unread count.
const inboxPage=`
with recursive batches(items) as (
 select array(select to_jsonb(p)||jsonb_build_object('last_sequence',p.last_sequence::text,'count_unread',p.count_unread::text)
   from ccb_private.p04_inbox($1,$2,$3,$4,$5,null) p order by p.latest_at::timestamptz desc,p.id desc)
 union all
 select array(select to_jsonb(p)||jsonb_build_object('last_sequence',p.last_sequence::text,'count_unread',p.count_unread::text)
   from ccb_private.p04_inbox($1,$2,$3,(b.items[21]->>'latest_at')::timestamptz,(b.items[21]->>'id')::uuid,null) p
   order by p.latest_at::timestamptz desc,p.id desc)
 from batches b where cardinality(items)=21
), visible as (select item from batches cross join lateral unnest(items) item)
`
export async function getInbox(workspace:string,query:string,unread:boolean,cursor:InboxCursor|null,kind='all'){
 return social(subject=>{
  if(typeof unread!=='boolean'||!['all','creator','brand'].includes(kind)||cursor && (typeof cursor.at!=='string'||cursor.at.length>45||!Number.isFinite(Date.parse(cursor.at))))throw Error()
  return withWorkspaceReader(workspacePool(),subject,async db=>{
   const actor=requiredId(workspace),term=searchText(query)
   const {rows}=await db.query<{item:ConversationRow}>(inboxPage+`
    select item||jsonb_build_object('own',latest.sender_participant_id=$1) item
    from (select item from visible where ($6='all' or item->>'kind'=$6) limit 21) v
    left join lateral ccb_api.list_messages($1,(item->>'id')::uuid,null,1) latest on true
    order by (item->>'latest_at')::timestamptz desc,(item->>'id')::uuid desc`,
    [actor,term,unread,cursor?.at??null,optionalId(cursor?.id),kind])
   const page=pageResult(rows.map(r=>r.item))
   const count=!term&&!cursor&&!page.more&&kind==='all'?page.rows.filter(r=>Number(r.count_unread)>0).length:
    (await db.query<{n:number}>(inboxPage+'select count(*)::int n from visible',[actor,'',true,null,null])).rows[0].n
   return {...page,unread:count}
  })
 })
}

function beforeParticipant(id:string){
 const numeric=BigInt('0x'+id.replaceAll('-',''))
 return numeric?(numeric-BigInt(1)).toString(16).padStart(32,'0'):null
}
// Seek directly before this UUID in the existing ordered P03 projection.
// Never grant a profile from an inbox name or a client-provided role.
export async function messageProfile(workspace:string,target:string,relationship:string|null){
 return social(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
  const actor=requiredId(workspace),id=requiredId(target),pair=relationship===null?null:requiredId(relationship)
  await requireFeature(db,actor,'Connections')
  const after=beforeParticipant(id)
  const row=(await db.query<NetworkPerson>(`select * from ccb_private.p03_network($1,'discover','all','',$2)
    where participant_id=$3 and ($4::uuid is null or relationship_id=$4)`,[actor,after,id,pair])).rows[0]
  return row&&(agenciesVisible||row.kind!=='agent')?row:null
 }))
}
export async function getThread(workspace:string,selection:{conversation?:string;relationship?:string},before?:string){
 return social(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
  const actor=requiredId(workspace),relationship=optionalId(selection.relationship)
  let conversation=optionalId(selection.conversation),recipient:Recipient|undefined
  if(!conversation&&relationship) {
   recipient=(await db.query<Recipient>('select * from ccb_private.p04_recipient($1,$2)',[actor,relationship])).rows[0]
   conversation=recipient?.conversation_id??null
   // A removed connection is absent from the recipient list. Historical
   // access must still be decided by P04, even on an old relationship link.
   if(!recipient)conversation=(await db.query<{id:string}>(inboxPage+
    "select item->>'id' id from visible where item->>'relationship_id'=$6 limit 1",[actor,'',false,null,null,relationship])).rows[0]?.id??null
  }
  if(!conversation){
   if(!recipient)return null
   // Before the first send there is no P04 summary. Resolve the role from
   // the same eligible recipient projection as the connection picker.
   const {participant_id:id,relationship_id:pair}=recipient
   const peer=(await db.query<Pick<NetworkPerson,'kind'>>(`select kind from
    ccb_private.p03_network($1,'recipient','all','',$2)
    where participant_id=$3 and relationship_id=$4`,[actor,beforeParticipant(id),id,pair])).rows[0]
   if(!peer||(!agenciesVisible&&peer.kind==='agent'))return null
   return {recipient:{...recipient,kind:peer.kind},summary:null,messages:[] as MessageRow[],more:false}
  }
  const summary=(await db.query<ConversationRow>("select * from ccb_private.p04_inbox($1,'',false,null,null,$2)",[actor,conversation])).rows[0]
  if(!summary||relationship&&summary.relationship_id!==relationship)return null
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
  if(!decisionActions.includes(action)||action==='requested'||action==='approved')throw Error()
  const {kind,source}=await requireFeature(db,id,'Connections')
  if(!source?.manage||kind==='agent')throw Error()
  await db.query('select ccb_private.f02_follower_change($1,$2,$3,$4,$5)',
    [id,requiredId(target),sequence(pair),sequence(version),action])
 }))
}
