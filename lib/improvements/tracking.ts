import type {Window} from './contracts.ts'
export function trackKey(id:string,generation:number,window:Window){
 return JSON.stringify(['c18-anchor',generation,window.start,window.end,id])
}
export function savedAnchor(key:string,generation:number){
 try{
  const [tag,scope,start,end,id]=JSON.parse(key)
  if(tag==='c18-anchor'&&scope===generation&&typeof id==='string'&&typeof start==='string'&&typeof end==='string'&&
    [start,end].every(v=>/^\d{4}-\d{2}-\d{2}$/.test(v))&&start<end)return {id,window:{start,end}}
 }catch{}
 return null
}

