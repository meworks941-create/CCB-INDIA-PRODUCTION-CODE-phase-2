import type { CampaignMoney } from '../ccb-data'
import { isCampaignMoney } from '../campaigns/money.ts'

export type Objective = 'suitability' | 'typical' | 'conservative' | 'economy'
export type Spec = {
  owner:string; campaign:string; revision:number; requirementsRevision:number; currency:string
  budget:number; min:number; max:number; required:Record<string,number>; cap?:number; unitCap?:number
  locked:string[]; excluded:string[]; scope:string
}
export type Offer = {
  id:string; creator:string; eligibility:'pass'|'fail'|'unknown'; capacity:boolean
  units:Record<string,number>; price:CampaignMoney|null; basis:'package'|'per-unit'; unitFormat?:string
  terms:'confirmed'|'indicative'|'hypothetical'; upper?:number
  suitability:number|null; views:[number,number,number]|null
}
export type Allocation = { context:string; ids:string[]; cost:number; utility:number }
export const integer=(n:unknown):n is number=>typeof n==='number' && Number.isSafeInteger(n) && n>=0
export function validSpec(s:Spec) {
  return s.owner.trim() && s.campaign.trim() && integer(s.revision) && integer(s.requirementsRevision)
    && s.revision>0 && s.requirementsRevision>0 && /^[A-Z]{3}$/.test(s.currency) && integer(s.budget)
    && integer(s.min) && integer(s.max) && s.max>=s.min && s.max<=500
    && [s.cap,s.unitCap].every(v=>v===undefined||integer(v)) && Object.keys(s.required).length>0
    && Object.entries(s.required).every(([f,n])=>f.trim() && integer(n) && n>0)
    && s.scope.trim().length>0 && [...s.locked,...s.excluded].every(id=>typeof id==='string' && id.trim())
    && new Set(s.locked).size===s.locked.length && !s.locked.some(id=>s.excluded.includes(id))
}
export function packageCost(s:Spec,p:Offer):number|null {
  if (!p.creator.trim() || !p.id.trim() || p.eligibility!=='pass'||p.capacity!==true || s.excluded.includes(p.creator)
    || !isCampaignMoney(p.price)||p.price.currency!==s.currency||p.price.minorUnits===0) return null
  const formats=Object.keys(s.required)
  if(Object.keys(p.units).length!==formats.length||formats.some(f=>p.units[f]!==s.required[f]))return null
  const unit=p.price.minorUnits
  if(!['package','per-unit'].includes(p.basis)||!['confirmed','indicative','hypothetical'].includes(p.terms))return null
  if(p.basis==='per-unit' && (formats.length!==1||p.unitFormat!==formats[0]))return null
  if(s.unitCap!==undefined && (p.basis!=='per-unit'||unit>s.unitCap))return null
  const cost=p.basis==='package'?unit:unit*s.required[formats[0]]
  return integer(cost) && (s.cap===undefined||cost<=s.cap)?cost:null
}
export function value(p:Offer,obj:Objective) {
  if(obj==='economy')return 0
  if(obj!=='suitability' && (!p.views||p.views.length!==3||!p.views.every(integer)||p.views[0]>p.views[1]||p.views[1]>p.views[2]))return null
  const v=obj==='suitability'?p.suitability:p.views?.[obj==='typical'?1:0]
  // Integer utility keeps dominance and objective comparisons exact, including aggregate sums.
  return integer(v)&&v<=Math.floor(Number.MAX_SAFE_INTEGER/500)?v:null
}
export const context=(s:Spec,o:Objective)=>JSON.stringify([1,s,o])
export function verify(s:Spec,offers:readonly Offer[],objective:Objective,plan:Allocation) {
  if(!validSpec(s)||plan.context!==context(s,objective)||plan.ids.length<s.min||plan.ids.length>s.max)return false
  const byId=new Map(offers.map(p=>[p.id,p]))
  if(byId.size!==offers.length)return false
  const creators=new Set<string>()
  let total=BigInt(0),utility=0
  for(const id of plan.ids){
    const p=byId.get(id)
    if(!p||!p.creator.trim()||!p.id.trim()||creators.has(p.creator))return false
    creators.add(p.creator)
    // Audit the source terms independently of the solver's precomputed cost coefficients.
    const formats=Object.keys(s.required)
    if(p.eligibility!=='pass'||p.capacity!==true||s.excluded.includes(p.creator)||!isCampaignMoney(p.price)
      ||p.price.currency!==s.currency||!p.price.minorUnits||!['confirmed','indicative','hypothetical'].includes(p.terms)
      ||formats.length!==Object.keys(p.units).length||formats.some(f=>p.units[f]!==s.required[f]))return false
    let amount=BigInt(p.price.minorUnits)
    if(p.basis==='per-unit'){
      if(formats.length!==1||p.unitFormat!==formats[0]||(s.unitCap!==undefined&&p.price.minorUnits>s.unitCap))return false
      amount*=BigInt(s.required[formats[0]])
    }else if(p.basis!=='package'||s.unitCap!==undefined)return false
    if(s.cap!==undefined && amount>BigInt(s.cap))return false
    const contribution=value(p,objective)
    if(contribution===null)return false
    total+=amount
    utility+=contribution
  }
  return s.locked.every(id=>creators.has(id)) && total<=BigInt(s.budget) && integer(plan.cost) && total===BigInt(plan.cost) && utility===plan.utility
}
