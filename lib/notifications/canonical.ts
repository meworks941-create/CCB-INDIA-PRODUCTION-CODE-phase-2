import {categories,optionalCategories,policies,type Category,type EventKind,type OptionalCategory} from './policy.ts'
export type Notice={id:string;kind:EventKind;created:string;seq:string;read:boolean;count:number}
export type Inbox={count:number;total:number;watermark:string;rows:Notice[];preferences:Partial<Record<OptionalCategory,{rev:string;value:boolean}>>}
export type Instruction={cmd:'preference';category:OptionalCategory;enabled:boolean;seq:string}|{cmd:'all';seq:string}|{cmd:'open'|'read'|'unread';id:string;seq:string}
export const destinations=[...new Set(Object.values(policies).map(p=>p.destination))]
export function filterValid(category:Category|'',unread:boolean,offset:number){
 return (category===''||categories.includes(category))&&typeof unread==='boolean'&&Number.isInteger(offset)&&offset>=0&&offset<=10000
}
export function validInstruction(input:Instruction){
 return !!input&&typeof input.seq==='string'&&/^(0|[1-9][0-9]{0,17})$/.test(input.seq)&&
 (input.cmd==='preference'?optionalCategories.includes(input.category)&&typeof input.enabled==='boolean':input.cmd==='all'||(['open','read','unread'].includes(input.cmd)&&'id' in input&&typeof input.id==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.id)))
}
export type Operations={operate:boolean;health:{state:string;count:number;oldest:string}[];retention:Record<string,number|boolean>;
 jobs:{id:string;type:string;state:string;due:string;lease:string|null;attempts:number;generation:string;failure:string|null;eligible:boolean}[];
 audit:{action:string;at:string;reason:string}[]}

