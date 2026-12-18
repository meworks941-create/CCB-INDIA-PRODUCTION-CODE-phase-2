import { definition, features, plans, registry, releaseApproved, type Allocation, type Configuration, type Feature, type PlanId, type Tier, type Workspace } from './catalog.ts'

export type Owner = {workspace: Workspace; id: string}
export type Principal = {actor: string; owner: Owner; authorized: boolean}
export type Status = 'free' | 'pending' | 'active' | 'scheduled-cancellation' | 'expired' | 'suspended' | 'revoked' | 'unknown'
export type Subscription = {id: string; owner: Owner; plan: PlanId; status: Status; start: number | null; end: number | null; revision: number; updatedAt: number; providerReference?: string}
export interface SubscriptionReader { current(owner: Owner): Subscription | null }
export type Clock = () => number
export type Reason = 'available' | 'plan-denied' | 'expired' | 'subscription-unavailable' | 'policy-unavailable' | 'permission-denied' | 'data-unavailable'
export type Decision = {allowed: boolean; reason: Reason}
export const decision = (reason: Reason): Decision => ({allowed: reason === 'available', reason})
export type Scope = { principal: Principal; state: Subscription | null; now: number }
const statuses: Status[] = ['free','pending','active','scheduled-cancellation','expired','suspended','revoked','unknown']
export const sameOwner = (a: Owner, b: Owner) => a.workspace === b.workspace && a.id === b.id && !!a.id
export function validState(s: Subscription | null, owner: Owner): s is Subscription {
  if (!s || !s.owner || !sameOwner(s.owner,owner) || typeof s.id!=='string' || !s.id.trim() || !statuses.includes(s.status) ||
    !Object.hasOwn(plans,s.plan) || !s.plan.startsWith(owner.workspace+'-') ||
    !Number.isSafeInteger(s.revision) || s.revision < 0 || !Number.isFinite(s.updatedAt)) return false
  if ([s.start,s.end].some(v=>v!==null && !Number.isFinite(v))) return false
  if (s.start!==null && s.end!==null && s.end<=s.start) return false
  if (s.status==='free') return s.plan===owner.workspace+'-free'
  if (s.status==='active' || s.status==='scheduled-cancellation') return s.plan===owner.workspace+'-pro' && s.start!==null && s.end!==null
  return true
}
export function resolveEffectivePlan({principal,state,now}: Scope): {tier: Tier | null; status: Status} {
  if (!principal.actor || !principal.authorized || !Number.isFinite(now) || !validState(state,principal.owner)) return {tier:null,status:'unknown'}
  if (state.status==='unknown') return {tier:null,status:'unknown'}
  if (state.status==='active' || state.status==='scheduled-cancellation') {
    if (now >= state.end!) return {tier:'free',status:'expired'}
    if (now < state.start!) return {tier:'free',status:'pending'}
    return {tier:'pro',status:state.status}
  }
  return {tier:'free',status:state.status}
}

export function validateConfiguration(config: Configuration, release = false) {
  if (release && !releaseApproved) throw Error('Commercial allocations await owner approval.')
  if (!config || Object.keys(config).some(k=>k!=='creator' && k!=='brand' && k!=='agent')) throw Error('Invalid policy workspace.')
  for (const side of ['creator','brand','agent'] as const) {
    const rows: Partial<Record<Feature,Allocation>> = config[side]
    if (!rows || typeof rows !== 'object') throw Error('Missing workspace configuration.')
    for (const key of Object.keys(rows)) {
      if (!Object.hasOwn(registry,key) || definition(key as Feature).kind !== 'commercial' || !definition(key as Feature).pages[side])
        throw Error('Invalid feature allocation '+key)
    }
    for (const key of features) {
      const def=definition(key)
      if (!def.pages[side] || def.kind==='protected') continue
      const row=rows[key]
      if (!row || Object.keys(row).length!==2 || typeof row.free!=='boolean' || typeof row.pro!=='boolean') throw Error('Invalid allocation '+key)
      for (const dep of def.dependencies) for (const tier of ['free','pro'] as const) {
        if (!Object.hasOwn(registry,dep) || row[tier] && !rows[dep as Feature]?.[tier]) throw Error('Invalid dependency '+key)
      }
    }
  }
}
export class EntitlementEngine {
  private readonly config: Configuration | null
  private readonly featureReleased: (feature: Feature) => boolean
  constructor(config: Configuration | null, featureReleased: (feature: Feature) => boolean = () => true) {
    if (config) validateConfiguration(config)
    this.config=config
    this.featureReleased=featureReleased
  }
  decide(scope: Scope, feature: Feature, resourceAllowed=true, dataAvailable=true): Decision {
    if (!this.featureReleased(feature) || !Object.hasOwn(registry, feature)) return decision('policy-unavailable')
    const {principal}=scope, def=definition(feature), side=principal.owner.workspace
    if (!principal.authorized || !principal.actor || !principal.owner.id || !resourceAllowed || !def.pages[side]) return decision('permission-denied')
    if (def.kind==='commercial') {
      if (!this.config) return decision('policy-unavailable')
      const {tier,status}=resolveEffectivePlan(scope)
      if (!tier) return decision('subscription-unavailable')
      const rows: Partial<Record<Feature,Allocation>>=this.config[side]
      if (!rows[feature]?.[tier]) return decision(status==='expired'?'expired':'plan-denied')
    }
    return decision(dataAvailable?'available':'data-unavailable')
  }
  project(scope: Scope) {
    return features.filter(id=>this.featureReleased(id)&&definition(id).pages[scope.principal.owner.workspace]).map(id=>({id,...this.decide(scope,id)}))
  }
  run<T>(read: ()=>Scope, feature: Feature, authorized: ()=>boolean, work: ()=>T) {
    const access=this.decide(read(),feature,authorized())
    if (!access.allowed) throw Error(access.reason)
    return work()
  }
}
export type HistoricalPolicy = 'current-entitlement' | 'retained-owner-copy' | 'undecided'
export function historicalAccess(current: Decision, authorizedOwner: boolean, previouslyGenerated: boolean, policy: HistoricalPolicy) {
  if (!authorizedOwner) return decision('permission-denied')
  return previouslyGenerated && (current.reason==='plan-denied' || current.reason==='expired') && policy==='retained-owner-copy' ? decision('available') : current
}
