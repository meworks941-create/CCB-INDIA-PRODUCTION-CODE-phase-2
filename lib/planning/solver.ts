import {context,integer,packageCost,validSpec,value,verify,type Allocation,type Objective,type Offer,type Spec} from './model.ts'
type Choice={id:string;creator:string;cost:number;utility:number}
export type Result={status:'OPTIMAL'|'FEASIBLE'|'INVALID'|'INFEASIBLE'|'UNKNOWN';plan:Allocation|null;baseline:Allocation|null;explored:number;pruned:number;reason:string}
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0
const ranked=(a:Allocation,b:Allocation)=>b.utility-a.utility||a.cost-b.cost||cmp(JSON.stringify(a.ids),JSON.stringify(b.ids))

export function solve(s:Spec,offers:readonly Offer[],objective:Objective,limit=40000,stage?:(name:'prepared'|'baseline')=>void):Result {
  const result:Result={status:'INVALID',plan:null,baseline:null,explored:0,pruned:0,reason:'Review the campaign constraints and package identities.'}
  if(!['suitability','typical','conservative','economy'].includes(objective)||!validSpec(s)||!integer(limit)||new Set(offers.map(p=>p.id)).size!==offers.length)return result
  if(offers.length>50000)return {...result,status:'UNKNOWN',reason:'This pool exceeds the local planning limit. Choose a smaller explicit pool.'}
  limit=Math.min(limit,40000)
  const locked=new Set(s.locked), groups=new Map<string,Choice[]>()
  const cheapest=new Map<string,number>()
  for(const p of offers){
    const cost=packageCost(s,p),utility=value(p,objective)
    if(cost===null||utility===null)continue
    cheapest.set(p.creator,Math.min(cost,cheapest.get(p.creator)??Infinity))
    if(cost>s.budget)continue
    const choices=groups.get(p.creator)??[]
    choices.push({id:p.id,creator:p.creator,cost,utility})
    groups.set(p.creator,choices)
  }
  const pending=offers.some(p=>!s.excluded.includes(p.creator)&&p.eligibility!=='fail'&&
    (p.price===null||!p.capacity||p.eligibility==='unknown'||value(p,objective)===null))
  function noPlanReason(){
    if(cheapest.size<s.min||locked.size>s.max||s.locked.some(id=>!cheapest.has(id)))return 'The qualified packages cannot fill the required slots or locked choices.'
    const optional=[...cheapest].filter(([creator])=>!locked.has(creator)).map(([,cost])=>cost).sort((a,b)=>a-b)
    const minimum=[...s.locked.map(id=>cheapest.get(id)!),...optional.slice(0,Math.max(0,s.min-locked.size))]
      .reduce((sum,cost)=>sum+BigInt(cost),BigInt(0))
    if(minimum<=BigInt(s.budget))return 'No combination satisfies the specified budget, slots and locks.'
    const shortfall=minimum-BigInt(s.budget)
    return 'Qualified packages need an additional '+s.currency+' '+(shortfall/BigInt(100)).toString()+'.'+(shortfall%BigInt(100)).toString().padStart(2,'0')+'. Review slots or budget.'
  }
  if(groups.size<s.min||locked.size>s.max||s.locked.some(id=>!groups.has(id))){
    if(pending && locked.size<=s.max)return {...result,status:'UNKNOWN',reason:'Insufficient qualified evidence to fill the requested slots. Review prices, capacity and objective inputs.'}
    return {...result,status:'INFEASIBLE',reason:noPlanReason()}
  }
  // Only compare alternatives for the same person. All admitted options cover exactly the same format obligations.
  const buckets=[...groups].sort(([a],[b])=>Number(locked.has(b))-Number(locked.has(a))||cmp(a,b)).map(([creator,rows])=>{
    let best=-1
    const choices=rows.sort((a,b)=>a.cost-b.cost||b.utility-a.utility||cmp(a.id,b.id)).filter(row=>{
      if(row.utility<=best){result.pruned++;return false}
      best=row.utility;return true
    })
    return {creator,choices}
  })
  const token=context(s,objective)
  function allocation(rows:Choice[]):Allocation {
    return {context:token,ids:rows.map(r=>r.id).sort(),cost:rows.reduce((n,r)=>n+r.cost,0),utility:rows.reduce((n,r)=>n+r.utility,0)}
  }
  const flat=buckets.flatMap(b=>b.choices)
  function greedy(order:'ratio'|'cost'|'utility'){
    const selected:Choice[]=[],seen=new Set<string>()
    let cost=0
    for(const row of [...flat].sort((a,b)=>Number(locked.has(b.creator))-Number(locked.has(a.creator))||
      (order==='ratio'?b.utility/b.cost-a.utility/a.cost:order==='utility'?b.utility-a.utility:0)||a.cost-b.cost||cmp(a.id,b.id))){
      if(selected.length>=s.max)break
      if(seen.has(row.creator)||row.cost>s.budget-cost)continue
      if(selected.length>=s.min && !locked.has(row.creator) && row.utility===0)continue
      selected.push(row);seen.add(row.creator);cost+=row.cost
    }
    const p=allocation(selected)
    return verify(s,offers,objective,p)?p:null
  }
  stage?.('prepared')
  result.baseline=greedy('ratio')
  stage?.('baseline')
  let incumbent:Allocation|null=[result.baseline,greedy('cost'),greedy('utility')].filter((p):p is Allocation=>!!p).sort(ranked)[0]??null
  // For large pools, improve the verified seed with a deterministic, bounded one-for-one exchange.
  if(buckets.length>48 && incumbent && limit){
    const byId=new Map(flat.map(p=>[p.id,p]))
    const picked=incumbent.ids.map(id=>byId.get(id)!)
    const used=new Set(picked.map(p=>p.creator))
    exchange: for(const candidate of flat){
      for(let i=0;i<picked.length;i++){
        if(++result.explored>=limit)break exchange
        const old=picked[i]
        if(old.creator!==candidate.creator && (used.has(candidate.creator)||locked.has(old.creator)))continue
        if(candidate.utility<old.utility || (candidate.utility===old.utility && candidate.cost>=old.cost))continue
        if(candidate.cost>s.budget-(incumbent.cost-old.cost))continue
        used.delete(old.creator);used.add(candidate.creator);picked[i]=candidate
        incumbent=allocation(picked)
        break
      }
    }
  }
  const rows:Choice[]=[]
  let limited=buckets.length>48
  // Relax budget and cardinality. The best remaining option in each group is an upper bound.
  const suffix=Array<number>(buckets.length+1).fill(0)
  if(!limited)for(let i=buckets.length-1;i>=0;i--){
    const bound=suffix[i+1]+buckets[i].choices.reduce((n,p)=>Math.max(n,p.utility),0)
    suffix[i]=integer(bound)?bound:Infinity
  }
  function explore(i:number,cost:number,utility:number){
    if(limited)return
    if(result.explored>=limit){limited=true;return}
    result.explored++
    if(incumbent && suffix[i]<incumbent.utility-utility){result.pruned++;return}
    if(rows.length+buckets.length-i<s.min){result.pruned++;return}
    if(i===buckets.length || rows.length===s.max){
      if(rows.length<s.min || i<locked.size)return
      const plan=allocation(rows)
      if(!incumbent||ranked(plan,incumbent)<0)incumbent=plan
      return
    }
    const group=buckets[i]
    for(const row of group.choices){
      if(limited)break
      if(row.cost>s.budget-cost){result.pruned++;continue}
      rows.push(row);explore(i+1,cost+row.cost,utility+row.utility);rows.pop()
    }
    if(!locked.has(group.creator))explore(i+1,cost,utility)
  }
  explore(0,0,0)
  if(incumbent && !verify(s,offers,objective,incumbent))return {...result,reason:'Allocation failed independent verification.'}
  if(!limited && !incumbent && pending)return {...result,status:'UNKNOWN',reason:'Confirmed packages exceed the budget. Additional price, capacity or objective evidence may change feasibility.'}
  return {...result,plan:incumbent,status:limited?(incumbent?'FEASIBLE':'UNKNOWN'):(incumbent?'OPTIMAL':'INFEASIBLE'),
    reason:limited?(incumbent?'Verified allocation from bounded search.':'Search ended without a verified allocation.'):
    incumbent?'Best allocation for the selected objective and qualified candidate pool.':noPlanReason()}
}
