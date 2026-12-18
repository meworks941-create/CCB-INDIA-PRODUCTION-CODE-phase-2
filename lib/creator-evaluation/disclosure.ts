import type { Item } from '../content-intelligence/performance'
import type { Zone, PaidScope, Basis } from '../content-intelligence/contracts'
import type { PortfolioProjection } from '../portfolio-projection'
import type { PortfolioProfile } from '../portfolio-data'
import { dayNumber, isoDay, retention } from '../growth/contracts.ts'
import { localDay } from '../content-intelligence/contracts.ts'
import { followerHistory, uniqueUnits } from './statistics.ts'
import type { SelectedPost } from './content'

export type EvaluationGrant = 'growthTrend' | 'postEngagement'
export const evaluationGrants = (raw:unknown): EvaluationGrant[] =>
  (['growthTrend','postEngagement'] as const).filter(k=>Array.isArray(raw)&&raw.includes(k))
export type ReleasedDetail = { owner:string; day:string; posts:SelectedPost[]; growth:ReturnType<typeof followerHistory> }

type DetailSources = {
  growth?:{accountId:string;result:{status:string;data:{zone:Zone;current:{start:string;end:string;quality:{provenance:string};series:readonly {date:string;followers:number|null}[]}}|null}}
  content?:{account:string;status:string;provenance:string;scope:PaidScope;zone:Zone;options:{basis:Basis};cohort:readonly Pick<Item,'id'|'format'|'observed'|'ageHours'|'published'|'collected'|'views'|'reach'|'interactions'>[]}
}
type GrantState = {published:boolean;publishedSnapshot?:Pick<NonNullable<PortfolioProfile['publishedSnapshot']>,'ownerId'|'handle'|'evaluationGrants'>;
  disclosure?:Pick<NonNullable<PortfolioProfile['disclosure']>,'ownerId'|'evaluationGrants'>}
/** Called only on the Brand surface, after current C14 projection. No raw follower series, review notes or unrelated media escape. */
export function releaseDetails(profile:GrantState,safe:Pick<PortfolioProjection,'handle'|'sections'|'content'|'metrics'>,owner:string,day:string,sources?:DetailSources):ReleasedDetail|undefined {
  const snapshot=profile.publishedSnapshot, policy=profile.disclosure
  if (!sources || !profile.published || !snapshot || snapshot.ownerId!==owner || snapshot.handle!==safe.handle
    || !policy || policy.ownerId!==owner || !safe.sections.includes('analytics')) return
  const grants=evaluationGrants(policy.evaluationGrants).filter(k=>evaluationGrants(snapshot.evaluationGrants).includes(k))
  let growth:ReleasedDetail['growth']=null
  const net=safe.metrics.find(r=>r.id==='netGrowth')
  const data=sources.growth?.result.data
  if (grants.includes('growthTrend') && net?.window && sources.growth?.accountId===owner && sources.growth.result.status==='available'
    && data?.current.quality.provenance==='measured' && data.zone===net.window.zone && net.window.endExclusive===data.current.end
    && data.current.start===isoDay(dayNumber(net.window.endExclusive)-net.window.days) && net.observedOn===data.current.end) {
    const summary=followerHistory(data.current.series.flatMap(s=>s.followers!==null ? [{date:s.date,followers:s.followers}] : []),day)
    if (summary && summary.start===data.current.start && summary.end===data.current.end && summary.change===net.value) growth={...summary,relative:null}
  }
  const posts:SelectedPost[]=[]
  const c=sources.content
  if (grants.includes('postEngagement') && c?.account===owner && c.status==='available' && c.provenance==='measured' && c.options.basis===168) {
    const allowed=new Map(safe.metrics.flatMap(m=>m.id==='contentViews' && m.referenceId ? [[m.referenceId,m] as const] : []))
    const selected=new Map(safe.content?.filter(ref=>ref.source==='Instagram reference').map(ref=>[ref.id,ref]))
    const today=dayNumber(day)
    for (const p of c.cohort) {
      const m=allowed.get(p.id), ref=selected.get(p.id)
      if (!m?.window || !ref || !p.observed || p.ageHours!==168 || p.published===null || p.collected===null
        || c.scope!==m.window.scope || c.zone!==m.window.zone || p.views!==m.value || p.format!==ref.format) continue
      const start=localDay(p.published,c.zone), end=localDay(p.collected,c.zone)
      if (!(end-start===7 && end<=today && start>=today-retention) || isoDay(end)!==m.observedOn || isoDay(start)!==ref.publishedOn) continue
      for (const metric of ['interactions','reach'] as const) {
        const value=p[metric]
        if (value!==null && Number.isSafeInteger(value) && value>=0) posts.push({creator:owner,account:owner,id:p.id,
          metric,value,published:isoDay(start),observed:isoDay(end),format:p.format,ageHours:168,zone:c.zone,scope:c.scope})
      }
    }
  }
  return posts.length || growth ? {owner,day,posts:uniqueUnits(posts,p=>JSON.stringify([p.id,p.metric]),p=>JSON.stringify(p)), growth} : undefined
}

