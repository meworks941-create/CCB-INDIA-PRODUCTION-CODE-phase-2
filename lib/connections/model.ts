import type { AccessEvent } from '../trust-access/requests.ts'

import {kinds,pairKey,pairPolicy,partyOf,position,other,type Side,type Pair,type Actor} from './participants.ts'
export {pairKey,type Side,type Pair,type Actor} from './participants.ts'
export type Action = 'request' | 'accept' | 'decline' | 'withdraw' | 'remove' | 'block' | 'unblock'
export type State = 'none' | 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'removed'
export type Relationship = Pair & { revision:number; state:State; sender:'creator'|'brand'|null; attempt:string|null; creatorBlock:boolean; brandBlock:boolean; connectedAt:string|null }
export type Command = { action:Action; operation:string; revision:number; attempt:string|null }
export type RecordEntry = Pair & Command & { actor:Actor; at:string }
export type RelationshipEvent = Omit<AccessEvent,'type'|'recipient'> & {type:Action|'permissions-changed';recipient:string|null;recipientSide?:Side}
export interface Authority {
  actor(user:string,side:Side,participant:string):boolean
  creator(id:string):boolean
  organization(id:string):boolean
  agent?(id:string):boolean
  social?(side: Side, id: string): boolean
}
const actions:Action[]=['request','accept','decline','withdraw','remove','block','unblock']
const validId=(id:unknown):id is string=>typeof id==='string' && /^[a-z0-9][\w:-]{0,127}$/i.test(id)
export const opposite=(side:Side):Side=>side==='brand'?'creator':'brand'
const empty=(p:Pair):Relationship=>({creator:p.creator,org:p.org,...(p.kinds?{kinds:p.kinds}:{}),revision:0,state:'none',sender:null,attempt:null,creatorBlock:false,brandBlock:false,connectedAt:null})
const blocked=(r:Relationship)=>r.creatorBlock||r.brandBlock
const ownBlock=(r:Relationship,s:Side)=>s==='brand'?r.brandBlock:r.creatorBlock
export function eligible(auth:Authority,a:Actor,p:Pair){
  const exists=(s:Side,id:string)=>s==='creator'?auth.creator(id):s==='agent'?!!auth.agent?.(id):auth.organization(id)
  const [left,right]=kinds(p)
  return pairPolicy(p).connect && !!position(partyOf(a),p) && auth.actor(a.user,a.side,a.participant) && exists(left,p.creator) && exists(right,p.org)
}
// E06 can describe a hypothetical relationship without constructing an actor or pair.
export type BrandProfileAccess = 'basic' | 'connected' | 'unavailable'
export function brandProfileAccess(visible: boolean, connected: boolean): BrandProfileAccess {
  return visible ? connected ? 'connected' : 'basic' : 'unavailable'
}
export function profileSubjectEligible(auth: Authority, creator: string) {
  return auth.creator(creator) && (auth.social?.('creator', creator) ?? true)
}
export function permissions(auth:Authority,a:Actor,r:Relationship){
  const participant=eligible(auth,a,r),slot=position(partyOf(a),r),policy=pairPolicy(r),[left,right]=kinds(r)
  const available=participant && (auth.social?.(left,r.creator) ?? true) && (auth.social?.(right,r.org) ?? true), visible=available&&!blocked(r), connected=visible&&r.state==='accepted'
  const incoming=visible&&r.state==='pending'&&r.sender!==slot
  const outgoing=visible&&r.state==='pending'&&r.sender===slot
  return {visible,profile:brandProfileAccess(visible,connected),message:connected&&policy.message,initiateCommercial:visible&&policy.commercial,
    request:visible&&!connected&&!incoming&&!outgoing,accept:incoming,decline:incoming,withdraw:outgoing,remove:connected,
    block:participant&&!ownBlock(r,slot??'creator'),unblock:participant&&ownBlock(r,slot??'creator'),
    status:!available?'Unavailable':ownBlock(r,slot??'creator')?'Blocked by you':!visible?'Unavailable':incoming?'Received':outgoing?'Sent':connected?'Connected':r.state==='removed'?'Removed':r.state==='declined'?'Declined':r.state==='withdrawn'?'Withdrawn':'Available'} as const
}
function advance(r:Relationship,a:Actor,cmd:Command,at:string):Relationship {
  const slot=position(partyOf(a),r)!
  const next={...r,revision:r.revision+1}
  switch(cmd.action){
    case 'request': return {...next,state:'pending',sender:slot,attempt:cmd.operation}
    case 'accept': return {...next,state:'accepted',connectedAt:at}
    case 'decline': return {...next,state:'declined'}
    case 'withdraw': return {...next,state:'withdrawn'}
    case 'remove': return {...next,state:'removed',connectedAt:null}
    case 'block': case 'unblock':
      // Clear an active social link without exposing the other party's block after unblock.
      return {...next,[slot==='brand'?'brandBlock':'creatorBlock']:cmd.action==='block',state:'none',sender:null,attempt:null,connectedAt:null}
  }
}
const structural:Authority={actor:()=>true,creator:()=>true,organization:()=>true,agent:()=>true}
export class RelationshipIndex {
  private pairs=new Map<string,Relationship>()
  private operations=new Map<string,string>()
  private participants=new Map<string,Set<string>>()
  readonly entries:RecordEntry[]=[]
  readonly events:RelationshipEvent[]=[]
  get(p:Pair){return this.pairs.get(pairKey(p))??empty(p)}
  forParticipant(side:Side,id:string){return Array.from(this.participants.get(side+':'+id)??[],key=>this.pairs.get(key)!)}
  apply(auth:Authority,a:Actor,p:Pair,cmd:Command,at:string){
    if(!a || !p || !cmd || ![a.user,a.participant,p.creator,p.org,cmd.operation].every(validId)||!eligible(auth,a,p)||!actions.includes(cmd.action))throw Error('Action unavailable.')
    const operation=JSON.stringify([a.user,cmd.operation])
    const signature=JSON.stringify([a.side,a.participant,pairKey(p),cmd.action,cmd.revision,cmd.attempt])
    const prior=this.operations.get(operation)
    if(prior){if(prior!==signature)throw Error('Operation reference already used.');return false}
    const r=this.get(p), permit=permissions(auth,a,r)
    if(!permit[cmd.action])throw Error(permit.accept&&cmd.action==='request'?'Review your incoming request.':'Action unavailable.')
    if(r.revision!==cmd.revision || cmd.attempt!==r.attempt)throw Error('The relationship changed. Review its current state.')
    if(typeof at!=='string'||!Number.isFinite(Date.parse(at)))throw Error('Invalid timestamp.')
    const next=advance(r,a,cmd,at), key=pairKey(p)
    const internal=cmd.action==='block'||cmd.action==='unblock'
    const event={id:key+'/'+next.revision,actor:a.user,target:key,organization:kinds(p)[1]==='creator'?'':p.org,occurredAt:at,revision:next.revision}
    this.events.push({...event,type:cmd.action,recipient:internal?null:other(a,p).id,...(p.kinds&&!internal?{recipientSide:other(a,p).side}:{})})
    if(internal||cmd.action==='accept'||cmd.action==='remove')this.events.push({...event,id:event.id+'/permissions',type:'permissions-changed',recipient:null})
    this.entries.push({creator:p.creator,org:p.org,...(p.kinds?{kinds:p.kinds}:{}),actor:{...a},action:cmd.action,operation:cmd.operation,revision:cmd.revision,attempt:cmd.attempt,at})
    this.pairs.set(key,Object.freeze(next));this.operations.set(operation,signature)
    if(!r.revision)for(const participant of [kinds(p)[1]+':'+p.org,kinds(p)[0]+':'+p.creator]){
      if(!this.participants.has(participant))this.participants.set(participant,new Set())
      this.participants.get(participant)!.add(key)
    }
    return true
  }
  static restore(raw:string|null,identity:Authority=structural){
    const index=new RelationshipIndex()
    if(raw===null)return index
    const data=JSON.parse(raw)
    if(![1,2].includes(data?.version)||!Array.isArray(data.entries))throw Error('Connection records unavailable.')
    for(const e of data.entries as RecordEntry[])if((data.version===1 && e.kinds!==undefined) || !index.apply(identity,e.actor,e,e,e.at))throw Error('Duplicate stored operation.')
    return index
  }
}
export type Listing={id:string;name:string;description:string}
export function listPage(rows:readonly Listing[],query:string,page:number,size=8){
  size=Number.isSafeInteger(size)?Math.max(1,Math.min(100,size)):8
  page=Number.isSafeInteger(page)?page:1
  const needle=query.trim().toLowerCase()
  const matches=rows.filter(r=>r.name.toLowerCase().includes(needle)).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
  const pages=Math.max(1,Math.ceil(matches.length/size)),current=Math.min(Math.max(1,page),pages)
  return {rows:matches.slice((current-1)*size,current*size),page:current,pages}
}


// Each caller supplies evidence from its canonical owner, publication or agreement policy.
export type ProfileContext =
  | {kind:'public';published:boolean}
  | {kind:'owner';owner:string;actor:Actor}
  | {kind:'obligation';authorized:boolean}
  | {kind:'participant';actor:Actor;relationship:Relationship}
export function profileScope(auth:Authority,context:ProfileContext){
  switch(context.kind){
    case 'public': return context.published?'published':'unavailable'
    case 'obligation': return context.authorized?'obligation-only':'unavailable'
    case 'owner': return context.owner===context.actor.participant && auth.actor(context.actor.user,context.actor.side,context.owner)?'owner':'unavailable'
    case 'participant': return permissions(auth,context.actor,context.relationship).profile
  }
}
export function professionalCard(auth:Authority,actor:Actor,relationship:Relationship,listing:Listing){
  const target=position(partyOf(actor),relationship) ? other(actor,relationship).id : null
  const scope=profileScope(auth,{kind:'participant',actor,relationship})
  if(target!==listing.id || scope==='unavailable')return null
  return {id:listing.id,name:listing.name,description:listing.description,
    ...(scope==='connected' && relationship.connectedAt?{connectedSince:relationship.connectedAt}:{})}
}
