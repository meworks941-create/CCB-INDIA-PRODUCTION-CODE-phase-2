import {markets,type Market} from './topics.ts'
export const attribution=(geo:Market)=>'https://trends.google.com/trending?geo='+geo
export const attributionUrl=(url:string)=>Object.keys(markets).some(g=>attribution(g as Market)===url)
export function dayValid(day:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return false
 const ms=Date.parse(day+'T00:00:00Z')
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===day
}
export function validDraft(v:Record<string,string>){
 const encoded=JSON.stringify(v)
 return !!v.title?.trim()&&Array.from(v.title).length<=140&&typeof v.caption==='string'&&Array.from(v.caption).length<=2200&&
  ['reel','image','carousel','story','video'].includes(v.format)&&['draft','planned','idea'].includes(v.status)&&
  (v.status==='planned'?dayValid(v.day):!v.day)&&new TextEncoder().encode(encoded).length+2*Object.keys(v).length-1<=16000
}
export function draftAttempt(){
 let previous='',operation=''
 const target=crypto.randomUUID()
 return (payload:Record<string,string>,id=target,revision=0)=>{
  const key=JSON.stringify([id,revision,Object.entries(payload).sort(([a],[b])=>a.localeCompare(b))])
  if(key!==previous){operation=crypto.randomUUID();previous=key}
  return {id,revision,operation}
 }
}
