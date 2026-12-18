import type {AccessEvent} from '../trust-access/requests.ts'
import {resolveEffectivePlan, validState, type Owner, type Subscription} from './engine.ts'
export type EntitlementEvent = Omit<AccessEvent,'type'> & {type:'subscription.changed'|'entitlement.changed'|'subscription.expired'|'authorization.invalidated'}
export type Ledger = {state:Subscription; events:EntitlementEvent[]}
export interface SubscriptionRepository {
  current(owner:Owner): Subscription|null
  commit(owner:Owner, expected:number, next:Subscription, actor:string, now:number): Ledger
}
export function transition(previous:Ledger|null, owner:Owner, expected:number, next:Subscription, actor:string, now:number): Ledger {
  if (!actor || !Number.isFinite(now) || !validState(next,owner) || next.updatedAt>now) throw Error('Invalid lifecycle update.')
  if (previous && previous.state.revision===next.revision && Object.keys(next).length===Object.keys(previous.state).length &&
      (Object.keys(next) as (keyof Subscription)[]).every(k=>k==='owner' || next[k]===previous.state[k]) &&
      validState(previous.state,owner)) return previous
  if ((previous?.state.revision??0)!==expected || next.revision!==expected+1 || previous &&
      (previous.state.id!==next.id || !validState(previous.state,owner) || previous.state.updatedAt>next.updatedAt)) throw Error('Stale subscription revision.')
  const principal={actor,authorized:true,owner}
  const before=resolveEffectivePlan({principal,state:previous?.state??null,now})
  const after=resolveEffectivePlan({principal,state:next,now})
  const expired=after.status==='expired' && previous?.state.status!=='expired'
  const types:EntitlementEvent['type'][]=['subscription.changed']
  if (before.tier!==after.tier || expired) types.push('entitlement.changed')
  if (expired) types.push('subscription.expired')
  types.push('authorization.invalidated')
  const events=types.map(type=>({type,id:JSON.stringify([owner.workspace,owner.id,next.revision,type]),actor,target:next.id,recipient:owner.id,
    organization:owner.workspace!=='creator'?owner.id:'',occurredAt:new Date(now).toISOString(),revision:next.revision}))
  return {state:next,events:[...(previous?.events??[]),...events]}
}
