import type { Action, Side } from '../connections/model.ts'

export type NetworkPerson = {
 participant_id:string;kind:Side;name:string;description:string|null;location:string|null;category:string|null
 relationship_id:string|null;revision:string;state:string;sender:string|null;own_block:boolean;can_message:boolean
}

export const decisionActions = ['requested','withdrawn','approved','rejected','revoked'] as const
export type DecisionAction = typeof decisionActions[number]
export type FollowerRequest = {
 target:string
 pair_version:string
 version:string
 decision:DecisionAction|'none'
}
// Acknowledge only a committed command against the same row and relationship generation.
// A later read can also invalidate an approval without changing its decision revision.
export function committedDecision<T extends FollowerRequest>(current:T,submitted:FollowerRequest,action:DecisionAction):T{
 if(current.target!==submitted.target||current.pair_version!==submitted.pair_version||
    current.version!==submitted.version||current.decision!==submitted.decision)return current
 return {...current,decision:action,version:String(BigInt(submitted.version)+BigInt(1))}
}

export function allowedDecisions(side:Side,state:FollowerRequest['decision']):DecisionAction[]{
 if(side==='brand'){
  if(state==='requested')return ['withdrawn']
  if(['none','withdrawn','rejected','revoked'].includes(state))return ['requested']
 }
 if(side==='creator'){
  if(state==='requested')return ['approved','rejected']
  if(state==='approved')return ['revoked']
 }
 return []
}
export type ConversationRow = {
 id:string;relationship_id:string;participant_id:string;name:string;kind:Side;latest_at:string;last_sequence:string
 count_unread:string;preview:string;can_send:boolean;own?:boolean
}
export type MessageRow={id:string;sequence:string;sender_participant_id:string;body:string;created_at:Date}
export type Recipient={relationship_id:string;participant_id:string;name:string;conversation_id:string|null;kind?:Side}
export type InboxCursor={at:string;id:string}

export function relationshipActions(row:NetworkPerson,actor:string):Action[] {
 if(row.own_block)return ['unblock']
 if(row.state==='pending')return row.sender===actor?['withdraw','block']:['accept','decline','block']
 if(row.state==='accepted')return ['remove','block']
 return ['request','block']
}
export function pageResult<T>(rows:T[]){
 return {rows:rows.slice(0,20),more:rows.length>20}
}

export function mergeMessagePages(older:readonly MessageRow[],latest:readonly MessageRow[]) {
 const unique=new Map([...older,...latest].map(row=>[row.id,row]))
 return [...unique.values()].sort((a,b)=>{
  const first=BigInt(a.sequence),second=BigInt(b.sequence)
  return first===second?0:first<second?-1:1
 })
}
