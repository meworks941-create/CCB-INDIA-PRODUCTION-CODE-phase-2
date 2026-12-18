import { dayNumber, retention } from '../growth/contracts.ts'
import { engagement, performance, uniqueUnits } from './statistics.ts'

/** Current-release adapter contract. Dates are reporting-zone calendar dates; age is fixed by the source. */
export type SelectedPost = { id:string; creator:string; account:string; published:string; observed:string; format:string;
  zone:string; scope:string; ageHours:number; metric:'views'|'reach'|'interactions'; value:number }
function qualifiedPosts(posts:readonly SelectedPost[], creator:string, account:string, asOf:string) {
  const today=dayNumber(asOf)
  const qualified=posts.filter(p=>{
    const start=dayNumber(p.published), end=dayNumber(p.observed)
    return p.creator===creator && p.account===account && !!p.format.trim() && p.ageHours===168 && end-start===7
      && today-start<=retention && end<=today && ['UTC','Asia/Kolkata'].includes(p.zone)
      && ['organic','organic-and-paid'].includes(p.scope) && ['views','reach','interactions'].includes(p.metric)
      && Number.isSafeInteger(p.value) && p.value>=0
  })
  const distinct=uniqueUnits(qualified,p=>JSON.stringify([p.id,p.metric]),p=>JSON.stringify([p.published,p.observed,p.format,p.scope,p.zone,p.value]))
  return distinct.filter(p=>p.id.trim())
}
export function contentFeatures(posts:readonly SelectedPost[], creator:string, account:string, asOf:string) {
  const distinct=qualifiedPosts(posts,creator,account,asOf)
  const groupedPairs=new Map<string,Map<string,{numerator:number|null;denominator:number|null}>>()
  const groups=new Map<string,SelectedPost[]>()
  for (const post of distinct) {
    if (post.metric!=='views') {
      const basis=JSON.stringify([post.format,post.scope,post.zone])
      const byItem=groupedPairs.get(basis) ?? new Map()
      const id=JSON.stringify([post.id,post.published,post.observed])
      const pair=byItem.get(id) ?? {numerator:null,denominator:null}
      if (post.metric==='reach') pair.denominator=post.value
      else pair.numerator=post.value
      byItem.set(id,pair)
      groupedPairs.set(basis,byItem)
    }
    const key=JSON.stringify([post.format,post.metric,post.zone,post.scope])
    const group=groups.get(key) ?? []
    group.push(post)
    groups.set(key,group)
  }
  const pairs=[...groupedPairs].sort(([a],[b])=>a.localeCompare(b)).flatMap(([key,items])=>{
    const [format,scope,zone]=JSON.parse(key) as string[]
    const rates=engagement([...items].map(([id,p])=>({...p,id,definition:'interactions/reach'})), 'interactions/reach')
    return rates.count ? [{format,scope,zone,rates}] : []
  })
  const content=[...groups].sort(([a],[b])=>a.localeCompare(b)).flatMap(([,group])=>{
    const p=group[0], stats=performance(group.map(x=>x.value),p.metric!=='reach')
    if (!stats) return []
    const dates=group.map(x=>x.published).sort()
    return [{format:p.format,metric:p.metric,scope:p.scope,zone:p.zone,start:dates[0],end:dates[dates.length-1],stats}]
  })
  return {content,pairs}
}

