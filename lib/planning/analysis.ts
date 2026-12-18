import {hhi,inverseHhi} from '../audience/statistics.ts'
import {packageCost,value,verify,context,type Spec,type Offer,type Objective,type Allocation} from './model.ts'
import {solve} from './solver.ts'
import { grossViewEfficiency } from './efficiency.ts'
export function metrics(s:Spec,offers:readonly Offer[],plan:Allocation){
  const index=new Map(offers.map(p=>[p.id,p]))
  const rows=plan.ids.map(id=>index.get(id)!)
  const shares=rows.map(p=>packageCost(s,p)!/plan.cost)
  const gross=rows.length && rows.every(p=>value(p,'typical')!==null && value(p,'conservative')!==null && p.views![2]<=Math.floor(Number.MAX_SAFE_INTEGER/500))?[0,1,2].map(i=>rows.reduce((n,p)=>n+p.views![i],0)):null
  const typical=gross?.[1]
  const stressed=rows.every(p=>Number.isSafeInteger(p.upper)&&p.upper!>=packageCost(s,p)!)?rows.reduce((n,p)=>n+BigInt(p.upper!),BigInt(0)):null
  return {remaining:s.budget-plan.cost,utilization:s.budget?plan.cost/s.budget:null,concentration:hhi(shares),effective:inverseHhi(shares),
    gross,...grossViewEfficiency(plan.cost,typical??null),
    stressWithinBudget:stressed===null?null:stressed<=BigInt(s.budget),delivery:Object.fromEntries(Object.entries(s.required).map(([f,q])=>[f,q*rows.length]))}
}
export function pareto<T extends {cost:number;utility:number}>(plans:T[]){
  return plans.filter(p=>!plans.some(q=>q.cost<=p.cost&&q.utility>=p.utility&&(q.cost<p.cost||q.utility>p.utility)))
}
export function alternatives(s:Spec,offers:Offer[],objective:Objective,plan:Allocation|null){
  const alternativeRuns:Allocation[]=plan?[plan]:[]
  const index=new Map(offers.map(p=>[p.id,p]))
  // Compare every alternative using the same selected objective, including the lowest-cost plan.
  for(const other of ['economy','conservative','typical','suitability'] as const){
    if(other===objective)continue
    const eligible=offers.filter(p=>value(p,objective)!==null)
    const alt=solve(s,eligible,other).plan
    if(alt&&!alternativeRuns.some(a=>JSON.stringify(a.ids)===JSON.stringify(alt.ids))){
      const candidate={...alt,context:context(s,objective),utility:alt.ids.reduce((n,id)=>n+value(index.get(id)!,objective)!,0)}
      if(verify(s,offers,objective,candidate))alternativeRuns.push(candidate)
    }
  }
  return pareto(alternativeRuns)
}
export function sensitivity(s:Spec,offers:Offer[],objective:Objective){
  const variations=[90,110].flatMap(percent=>{
    const amount=(BigInt(s.budget)*BigInt(percent)+BigInt(50))/BigInt(100)
    return amount<=BigInt(Number.MAX_SAFE_INTEGER)?[{label:percent+'% budget',spec:{...s,budget:Number(amount)}}]:[]
  })
  if(s.min===s.max && s.min>1)variations.push({label:'One fewer slot',spec:{...s,min:s.min-1,max:s.max-1}})
  return variations.map(v=>({label:v.label,spec:v.spec,result:solve(v.spec,offers,objective)}))
}
export function analyze(s:Spec,offers:Offer[],objective:Objective){
  const result=solve(s,offers,objective)
  return {result,metrics:result.plan?metrics(s,offers,result.plan):null,alternatives:result.plan?alternatives(s,offers,objective,result.plan):[],
    sensitivity:result.status!=='INVALID'?sensitivity(s,offers,objective):[]}
}

export function workedExample():{spec:Spec;offers:Offer[]} {
  const spec:Spec={owner:'fictional-studio',campaign:'worked-example',revision:1,requirementsRevision:1,currency:'INR',budget:10000000,min:2,max:2,
    required:{reel:2},scope:'fictional',locked:[],excluded:[]}
  const offers:Offer[]=[['Aster',60000,90,40000,100000],['Birch',50000,70,35000,55000],['Cedar',50000,70,25000,65000],['Dahlia',33000,48,42000,45000]].map(parts=>{
    const [id,cost,score,low,typical]=parts as [string,number,number,number,number]
    return {id,creator:id,capacity:true,eligibility:'pass',terms:'hypothetical',basis:'per-unit',unitFormat:'reel',units:{reel:2},price:{currency:'INR',minorUnits:cost*50},
      upper:cost*110,suitability:score*100,views:[low,typical,typical+10000]}
  })
  return {spec,offers}
}
