import type {Actor,Party} from '../connections/participants.ts'
import {policies,type Destination,type EventKind,type OptionalCategory} from './policy.ts'
export type Recipient=Party|{side:'reviewer'|'finance';id:string}
export type Event=Readonly<{
 id:string;version:1;kind:EventKind;actor:string;organization:string;recipient:Recipient;resource:string;
 at:number;correlation:string;causation:string|null;destination:Destination;versionReference:string|null
}>
export type ReminderKind='deliverable-due'|'negotiation-due'|'payment-due'|'coverage-due'|'planning-due'
export type Reminder=Readonly<{key:string;version:1;event:Event;due:number;expires:number}>
export type Notification=Readonly<{id:string;source:Event;templateVersion:1;created:number;expires:number;count:number;readAt:number|null}>
export type Preferences=Partial<Record<OptionalCategory,boolean>>
export type Access={actor:Actor|null;recipient:Recipient;user:string;allows:(event:Event)=>boolean}
const id=(value:unknown)=>typeof value==='string'&&value.length>0&&value.length<=6000&&!/[\u0000-\u001f]/.test(value)
export const ownerKey=(p:Recipient)=>JSON.stringify([p.side,p.id])
export function validateEvent(value:Event){
 if(!value||value.version!==1||!Object.hasOwn(policies,value.kind)||!value.recipient||
    !['creator','brand','agent','reviewer','finance'].includes(value.recipient.side)||!id(value.recipient.id)||
    ![value.id,value.actor,value.resource,value.correlation].every(id)||
    typeof value.organization!=='string'||value.organization&&!id(value.organization)||
    !Number.isSafeInteger(value.at)||value.at<0||value.at>=8.64e15||
    value.causation!==null&&!id(value.causation)||value.versionReference!==null&&!id(value.versionReference))throw Error('Invalid notification event.')
 const policy=policies[value.kind]
 const alternative=value.kind.startsWith('refund-')&&['Campaign Payments','Earnings'].includes(value.destination)
 if(value.destination!==policy.destination&&!alternative)throw Error('Invalid notification destination.')
 return {id:value.id,version:1 as const,kind:value.kind,actor:value.actor,organization:value.organization,
  recipient:{side:value.recipient.side,id:value.recipient.id},resource:value.resource,at:value.at,
  correlation:value.correlation,causation:value.causation,destination:value.destination,versionReference:value.versionReference}
}
export function event(kind:EventKind,source:string,resource:string,recipient:Recipient,at:number,
 options:{actor?:string;organization?:string;correlation?:string;causation?:string;destination?:Destination;reference?:string}={}):Event{
 return validateEvent({version:1,id:JSON.stringify([kind,source,ownerKey(recipient)]),kind,recipient,resource,at,
  actor:options.actor||'system',organization:options.organization??(recipient.side==='brand'||recipient.side==='agent'?recipient.id:''),
  correlation:options.correlation??resource,causation:options.causation??source,destination:options.destination??policies[kind].destination,
  versionReference:options.reference??null})
}
