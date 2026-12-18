import type {Objective} from './model'
export type Preferences={owner:string;id:string;revision:number;requirementsRevision:number;scope:string;explicit:string[];locked:string[];excluded:string[];objective:Objective}
export function restorePreferences(raw:string|null,owner:string,campaign:string,revision:number,requirementsRevision:number,eligible:ReadonlySet<string>):Preferences|null{
  try{
    const p=JSON.parse(raw??'null')
    if(!p||p.owner!==owner||p.id!==campaign||p.revision!==revision||p.requirementsRevision!==requirementsRevision||
      !['all','shortlist','explicit'].includes(p.scope)||!['suitability','economy','typical','conservative'].includes(p.objective))return null
    const clean=(list:unknown):string[]=>{
      if(!Array.isArray(list)||list.length>10000||!list.every(id=>typeof id==='string'))throw Error()
      return [...new Set(list.filter(id=>eligible.has(id)))]
    }
    const locked=clean(p.locked)
    if(locked.length!==p.locked.length)return null
    return {owner,id:campaign,revision,requirementsRevision,scope:p.scope,objective:p.objective,locked,explicit:clean(p.explicit),excluded:clean(p.excluded)}
  }catch{return null}
}
