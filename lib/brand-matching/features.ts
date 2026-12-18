import type { DiscoveryRow } from '../discovery/projection'
import { buildIndex, normalize } from '../discovery/search.ts'
import type { PortfolioProjection } from '../portfolio-projection'
import { canonical, type Rule, type Key } from './brief.ts'
import { isDateOnly } from '../collaborations/scheduling.ts'

export type Candidate = {
  row:DiscoveryRow; attributes:Partial<Record<Key,Set<string>>>; netGrowth?:number
  /** Reserved for a separately authorized dated quote/capacity adapter. Current marketplace listing prices have no unit. */
  quote?:{ currency:string; unit:string; amount:number; negotiable?:boolean; confirmed?:boolean }
  capacity?:{ start:string; end:string; zone:'Asia/Kolkata'; state:'confirmed'|'blocked' }
}
export function candidates(index:ReturnType<typeof buildIndex>, published:PortfolioProjection|null, day:string):Candidate[] {
  return index.map(({row,fields})=>{
    const attributes:Candidate['attributes']={}
    for(const key of ['category','skill','service','language','location'] as const) attributes[key]=new Set(fields[key].map(s=>canonical(key,s)))
    const growth = row.source==='published' && row.handle===published?.handle ? published.metrics.find(m=>m.id==='netGrowth' && m.window?.days===30 && m.window.endExclusive===day && m.observedOn===day) : undefined
    return {row,attributes,netGrowth:growth?.value}
  })
}
export function engagementCohort(rows:readonly Candidate[]) {
  return rows.flatMap(c=>Number.isFinite(c.row.values.engagement)?[c.row.values.engagement!]:[]).sort((a,b)=>a-b)
}
export function midrank(sorted:readonly number[], x:number, minimum=10) {
  if (!Number.isFinite(x) || !sorted.length || sorted.length<minimum) return null
  function bound(upper:boolean) {
    let lo=0,hi=sorted.length
    while(lo<hi){const mid=Math.floor((lo+hi)/2); if(sorted[mid]<x || upper && sorted[mid]===x) lo=mid+1; else hi=mid}
    return lo
  }
  return (bound(false)+bound(true))/(2*sorted.length)
}
export function intersectionBounds(p:number,q:number){return [Math.max(0,p+q-1),Math.min(p,q)]}
export type Finding = {value:number|null; detail:string}
const unknown = ():Finding=>({value:null,detail:'Requires confirmation'})
const rating = (value:number,detail:string):Finding=>({value,detail})
const percent=(x:number)=>Number((100*x).toFixed(1))+'%'
export function measure(c:Candidate,r:Rule,cohort:readonly number[]):Finding {
  const set=c.attributes[r.key]
  if(set){
    if(!set.size) return unknown()
    const matched=r.terms.filter(t=>set.has(t))
    return rating(matched.length/r.terms.length,matched.length+'/'+r.terms.length+' requested attributes'+(matched.length?' · '+matched.join(', '):''))
  }
  if(['country','city','age','distribution'].includes(r.key)){
    const values=c.row.audience[r.key==='age'?'audienceAges':r.key==='city'?'audienceCities':'audienceCountries']
    if(!values?.length) return unknown()
    const shares=new Map(values.map(s=>[normalize(s.label),s.share]))
    if(shares.size!==values.length || values.some(v=>!Number.isFinite(v.share)||v.share<0||v.share>1) || Math.abs(values.reduce((s,v)=>s+v.share,0)-1)>1e-6) return unknown()
    if(r.key==='distribution'){
      if(shares.size!==r.shares.size || [...shares.keys()].some(k=>!r.shares.has(k))) return unknown()
      const distance=[...shares].reduce((sum,[k,v])=>sum+Math.abs(v-r.shares.get(k)!),0)/2
      return rating(Math.max(0,1-distance),'Complete follower country distribution · '+percent(1-distance)+' alignment')
    }
    if(r.terms.some(t=>!shares.has(t))) return unknown()
    const share=Math.min(1,r.terms.reduce((sum,t)=>sum+shares.get(t)!,0))
    return rating(Math.min(1,share/r.target),percent(share)+' of reported followers · '+r.terms.join(', '))
  }
  if(r.key==='availability'){
    const a=c.capacity
    if(!a || a.zone!=='Asia/Kolkata' || !isDateOnly(a.start) || !isDateOnly(a.end) || a.end<a.start) return unknown()
    if(a.state==='blocked' && a.start<=r.terms[1] && a.end>=r.terms[0]) return rating(0,'Confirmed conflict in requested period')
    if(a.state==='confirmed' && a.start<=r.terms[0] && a.end>=r.terms[1]) return rating(1,'Confirmed capacity covers requested period')
    return unknown()
  }
  if(r.key==='price'){
    const q=c.quote
    if(!q || q.currency!=='INR' || q.unit!=='per-reel' || q.negotiable || !Number.isFinite(q.amount) || q.amount<0) return unknown()
    return rating(q.amount<=r.target?1:r.mode==='required'?0:r.target/q.amount,'Declared INR '+q.amount+' per Reel')
  }
  const n=r.key==='growth'?c.netGrowth:c.row.values[r.key==='followers'?'followers':r.key==='reel'?'reelViews':'engagement']
  if(n===undefined || !Number.isFinite(n) || (r.key!=='growth' && n<0)) return unknown()
  if(r.key==='growth') return rating(Number(n>=r.target),'30-day net change '+n+' followers · target '+r.target)
  if(r.key==='followers') return rating(Number(n>=r.target && n<=r.end),n+' followers')
  if(r.key==='percentile'){
    const v=midrank(cohort,n)
    return v===null ? unknown() : rating(v,'Midrank in '+cohort.length+' comparable creator profiles')
  }
  return rating(Math.min(1,n/r.target),n+' / '+r.target+(r.key==='reel'?' median seven-day Reel views':' interactions per 100 reached')+' · 30 days, organic')
}
