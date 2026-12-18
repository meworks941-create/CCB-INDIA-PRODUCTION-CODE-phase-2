import type {PortfolioProjection} from '../portfolio-projection.ts'
import type {Tier} from './catalog.ts'
import type {EntitlementEngine, Scope} from './engine.ts'

export type ProfileAccess = { metrics:boolean; detail:boolean }
export function profileAccess(engine:EntitlementEngine,scope:Scope):ProfileAccess {
  return {metrics:engine.decide(scope,'FUN-023').allowed,detail:engine.decide(scope,'B05').allowed}
}
// Only the read projection can consume this hypothetical context.
export function hypotheticalProfile(engine:EntitlementEngine,tier:Tier):ProfileAccess {
  const owner={workspace:'brand' as const,id:'hypothetical-preview'}
  return profileAccess(engine,{principal:{actor:'preview',owner,authorized:true},now:1,state:{id:'preview',owner,
    revision:0,updatedAt:0,status:tier==='pro'?'active':'free',plan:`brand-${tier}`,start:0,end:2}})
}
export function narrowProfile<T extends PortfolioProjection>(profile:T, rights:ProfileAccess):T {
  const result={...profile}
  if (!rights.metrics){result.metrics=[];result.sections=result.sections.filter(section=>section!=='analytics')}
  if (!rights.detail || !rights.metrics)delete result.evaluationDetail
  return result
}
