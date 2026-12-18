import { groups, type Rule } from './brief.ts'
import type { Candidate } from './features.ts'
import { assess, policy, rank } from './scoring.ts'

export function rankingQuality(order:readonly string[], grades:ReadonlyMap<string,number>, k:number){
  if(!Number.isSafeInteger(k)||k<1 || new Set(order).size!==order.length || [...grades.values()].some(x=>!Number.isInteger(x)||x<0||x>10)) throw Error('Invalid evaluation inputs')
  const selected=order.slice(0,k).map(id=>grades.get(id)??0)
  const relevant=selected.filter(x=>x>0).length, total=[...grades.values()].filter(v=>v>0).length
  const dcg=(scores:number[])=>scores.reduce((s,g,i)=>s+(2**g-1)/Math.log2(i+2),0)
  const ideal=dcg([...grades.values()].sort((a,b)=>b-a).slice(0,k))
  return {precision:relevant/k,recall:total?relevant/total:null,ndcg:ideal?dcg(selected)/ideal:null}
}
export function compareRanks(a:readonly string[],b:readonly string[],k:number){
  const first=new Set(a.slice(0,k)),second=new Set(b.slice(0,k)),union=new Set([...first,...second])
  const overlap=[...first].filter(x=>second.has(x)).length
  const positions=new Map(b.map((id,i)=>[id,i]))
  const shifts=a.flatMap((id,i)=>positions.has(id)?[{id,shift:positions.get(id)!-i}]:[])
  return {overlap,jaccard:union.size?overlap/union.size:null,largestShifts:shifts.filter(s=>s.shift).sort((a,b)=>Math.abs(b.shift)-Math.abs(a.shift)).slice(0,3),
    entered:[...second].filter(id=>!first.has(id)),left:[...first].filter(id=>!second.has(id))}
}
export function sensitivity(rows:Candidate[],rules:Rule[],cohort:number[],day:string,k:number){
  const base=assess(rows,rules,cohort,day)
  const ids=(values:typeof base,observed=false)=>rank(values,observed).filter(m=>m.group==='recommended').map(m=>m.id)
  const baseline=ids(base)
  return {alternative:compareRanks(baseline,ids(base,true),k),perturbations:groups.flatMap(group=>[-.2,-.1,.1,.2].map(change=>{
    const weights={...policy.weights,[group]:policy.weights[group]*(1+change)}
    const results=assess(rows,rules,cohort,day,{...policy,weights})
    return {group,change,...compareRanks(baseline,ids(results),k)}
  }))}
}
