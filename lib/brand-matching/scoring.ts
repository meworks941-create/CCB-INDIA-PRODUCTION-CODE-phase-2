import { groups, groupFor, labels, type Group, type Rule } from './brief.ts'
import { measure, type Candidate, type Finding } from './features.ts'

export const policy = {version:'B03.1',threshold:0.6,weights:{profile:25,geography:25,demographic:15,engagement:15,content:10,growth:5,budget:5}}
export type Policy=typeof policy
export type Check=Finding & {key:Rule['key'];status:'PASS'|'FAIL'|'UNKNOWN'}
export type Factor=Finding & {key:Rule['key'];group:Group}
export function qualify(c:Candidate,required:readonly Rule[],cohort:readonly number[]):Check[] {
  return required.map(r=>{
    const result=measure(c,r,cohort)
    return {...result,key:r.key,status:result.value===null?'UNKNOWN':result.value===1?'PASS':'FAIL'}
  })
}
export function factors(c:Candidate,preferred:readonly Rule[],cohort:readonly number[]):Factor[] {
  return preferred.map(r=>({...measure(c,r,cohort),key:r.key,group:groupFor[r.key]!}))
}
export function summarize(items:readonly Pick<Factor,'group'|'value'>[],weights:Policy['weights']=policy.weights){
  const counts=new Map<Group,number>()
  for(const item of items) counts.set(item.group,(counts.get(item.group)??0)+1)
  let total=0,known=0,contribution=0
  for(const group of groups) {
    if(!Number.isFinite(weights[group]) || weights[group]<0) throw Error('Invalid matching policy weight')
    if(counts.has(group)) total+=weights[group]
  }
  for(const {group,value} of items) {
    if(value===null) continue
    if(!Number.isFinite(value)||value<0||value>1) throw Error('Invalid factor utility')
    const weight=weights[group]/counts.get(group)!
    known+=weight
    contribution+=weight*value
  }
  const coverage=total?Math.min(1,known/total):0
  const lower=total?contribution/total:0
  return {coverage,observed:known?contribution/known:null,lower,upper:Math.min(1,lower+1-coverage)}
}
export type GroupStatus='recommended'|'insufficient'|'confirmation'|'excluded'
export function classify(checks:readonly Check[], coverage:number, threshold:number):GroupStatus{
  if(checks.some(c=>c.status==='FAIL')) return 'excluded'
  if(checks.some(c=>c.status==='UNKNOWN')) return 'confirmation'
  return coverage>0 && coverage+1e-12>=threshold?'recommended':'insufficient'
}
export function assess(rows:readonly Candidate[],brief:readonly Rule[],cohort:readonly number[],day:string,config:Policy=policy){
  if(!brief.length || !(config.threshold>0 && config.threshold<=1)) throw Error('Invalid matching request or coverage threshold')
  const required=brief.flatMap(r=>r.requiredTerms?.length?[{...r,mode:'required' as const,terms:[...r.requiredTerms],target:r.requiredTarget??r.target}]
    :!r.preferredTerms?.length&&r.mode==='required'?[r]:[])
  const preferred=brief.flatMap(r=>r.preferredTerms?.length?[{...r,mode:'preferred' as const,terms:[...r.preferredTerms],target:r.preferredTarget??r.target}]
    :!r.requiredTerms?.length&&r.mode==='preferred'?[r]:[])
  return rows.map(c=>{
    const checks=qualify(c,required,cohort)
    const items=checks.some(x=>x.status==='FAIL')?[]:factors(c,preferred,cohort)
    const score=summarize(items,config.weights)
    return {id:c.row.id,name:c.row.name,source:c.row.source,checks,items,score,group:classify(checks,score.coverage,config.threshold),policy:config.version,asOf:day}
  })
}
export type Match=ReturnType<typeof assess>[number]
export function rank(results:readonly Match[],alternative=false){
  const ordered:GroupStatus[]=['recommended','insufficient','confirmation','excluded']
  return [...results].sort((a,b)=>{
    const group=ordered.indexOf(a.group)-ordered.indexOf(b.group)
    if(group) return group
    if(a.group==='recommended'){
      const diff=(alternative?(b.score.observed??0)-(a.score.observed??0):b.score.lower-a.score.lower) || b.score.coverage-a.score.coverage || (b.score.observed??0)-(a.score.observed??0)
      if(diff) return diff
    }
    return a.id<b.id?-1:a.id>b.id?1:0
  })
}
export function explain(match:Match,weights=policy.weights){
  const counts=new Map<Group,number>()
  for(const i of match.items) counts.set(i.group,(counts.get(i.group)??0)+1)
  const contribution=(f:Factor)=>weights[f.group]*(f.value??0)/counts.get(f.group)!
  const preferred=[...match.items].sort((a,b)=>contribution(b)-contribution(a))
  return [...match.checks.map(c=>labels[c.key]+' · '+c.status+' · '+c.detail),...preferred.map(f=>labels[f.key]+' · '+f.detail)]
}
