import type {Connected} from './prepare.ts'

// Current generation, non-superseded rows only, supplied by p10_read.
// Balances are level observations. They never form an additive series.
export function followerHistory(rows:Connected['balances'],now:number){
 const times=new Map<number,number|null>()
 for(const r of rows){
  if(r.key!=='followers_count'||!r.at)continue
  const t=Date.parse(r.at),seen=Date.parse(r.collected)
  if(!Number.isFinite(t)||!Number.isFinite(seen)||t>seen||seen>now)continue
  const value=r.value!==null&&Number.isSafeInteger(r.value)&&r.value>=0?r.value:null
  times.set(t,times.has(t)&&times.get(t)!==value?null:value)
 }
 const points=Array.from(times,([at,value])=>({at,value})).sort((a,b)=>a.at-b.at)
 return points.map(({at,value},i)=>{
  const prior=points[i-1]?.value
  return {at,value,change:value===null||prior==null?null:value-prior}
 }).reverse()
}

