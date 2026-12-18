import { isReleasedFeature } from '../release-scope.ts'
import {accounts, fixtureDirectory} from '../trust-access/fixtures.ts'
import {sessionActor, workspaceAccess} from '../trust-access/browser.ts'
import {canAccessCreatorWorkspace} from '../trust-access/policy.ts'
import {developmentConfiguration, releaseApproved, pageIndex, type Feature, type Workspace} from './catalog.ts'
import {decision, EntitlementEngine, type Owner, type Scope, type Subscription, validState} from './engine.ts'
import {transition, type Ledger} from './lifecycle.ts'
import {readHead} from '../billing/storage.ts'

// Verification profiles are selected at build time. An ordinary optimized build has no fixture authority.
export const verification = process.env.NEXT_PUBLIC_CCB_E07_FIXTURE === 'controlled' || process.env.NEXT_PUBLIC_CCB_E07_FIXTURE === 'variant'
export const localDemo = process.env.NODE_ENV === 'development' || verification
export const fixturePolicy = {...developmentConfiguration,
  agent:{...developmentConfiguration.agent,'FUN-025':{free:false,pro:true}},
  creator:{...developmentConfiguration.creator,'FUN-017':{free:false,pro:true},'FUN-008':{free:false,pro:true}},
  brand:{...developmentConfiguration.brand,'FUN-025':{free:process.env.NEXT_PUBLIC_CCB_E07_FIXTURE==='variant',pro:true},
    'B05':{free:false,pro:true},'FUN-023':{free:false,pro:true}}}
export const engine=new EntitlementEngine(verification ? fixturePolicy : localDemo || releaseApproved ? developmentConfiguration : null, isReleasedFeature)
export const subscriptionPrefix='ccb:e07:fixture:'
export const changed='ccb:entitlement-change'
export const ownerKey=(owner:Owner)=>subscriptionPrefix+JSON.stringify([owner.workspace,owner.id])
const directory=fixtureDirectory()
export function initialSubscription(owner:Owner):Subscription {
  return {id:'fixture/'+owner.workspace+'/'+owner.id,owner,plan:`${owner.workspace}-free`,status:'free',start:null,end:null,revision:0,updatedAt:0}
}
export function readSubscription(owner:Owner):Subscription|null {
  if(!localDemo || verification && typeof window!=='undefined' && !['localhost','127.0.0.1','[::1]'].includes(window.location.hostname))return null
  try {
    const billing=readHead(localStorage,owner)
    if(billing)return billing.state
    const raw=localStorage.getItem(ownerKey(owner))
    const state=raw===null?initialSubscription(owner):JSON.parse(raw).state
    return validState(state,owner)?state:null
  } catch {return null}
}
export function scopeFor(workspace: Workspace, org: string, now=Date.now()): Scope {
  const owner={workspace,id:workspace!=='creator'?org:''}
  try {
    const actor=sessionActor(), identity=directory.user(actor)
    if (workspace==='creator') owner.id=identity?.creatorId??''
    const authorized=workspace==='creator'?canAccessCreatorWorkspace(identity).allowed:(directory.organization(org)?.kind==='agent')===(workspace==='agent') && workspaceAccess(actor,org).allowed
    const state=authorized?readSubscription(owner):null
    now=subscriptionTime(state,now)
    return {principal:{actor,owner,authorized},state,now}
  } catch {return {principal:{actor:'',owner,authorized:false},state:null,now}}
}
export function subscriptionTime(state:Subscription|null,now=Date.now()){
  return state?.id.startsWith('billing/')?now+(readHead(localStorage,state.owner)?.offset??0):now
}
export const pageDecision=(scope:Scope,page:string)=>{
  const id=pageIndex[scope.principal.owner.workspace].get(page)
  return id ? engine.decide(scope,id) : decision('policy-unavailable')
}
export const actorFeature=(feature:Feature)=>{
  try {
    const account=accounts.find(a=>a.id===sessionActor())
    return !!account && engine.decide(scopeFor(account.org?(directory.organization(account.org)?.kind==='agent'?'agent':'brand'):'creator',account.org),feature).allowed
  } catch {return false}
}
export async function changeFixture(workspace:Workspace,org:string,expectedActor:string,status:'free'|'active'|'expired',expiredRevision?:number) {
  if (!verification) throw Error('Controlled fixture build required.')
  const scope=scopeFor(workspace,org)
  const key=ownerKey(scope.principal.owner)
  return navigator.locks.request(key,()=>{
    const current=scopeFor(workspace,org)
    if (!expectedActor || current.principal.actor!==expectedActor || !current.principal.authorized || !current.state) throw Error('Workspace access denied.')
    if(expiredRevision!==undefined && (current.state.revision!==expiredRevision || !['active','scheduled-cancellation'].includes(current.state.status) || current.state.end===null || current.state.end>current.now))return
    if (current.state.status===status && (status!=='active' || current.state.end!==null && current.state.end>Date.now())) return
    const raw=localStorage.getItem(key), previous:Ledger|null=raw===null?null:JSON.parse(raw)
    const now=Date.now(), s=current.state
    const state:Subscription={...s,status,plan:status==='free'?`${workspace}-free`:`${workspace}-pro`,start:status==='active'?now:status==='expired'?s.start:null,end:status==='active'?now+86400000:status==='expired'?Math.min(now,s.end??now):null,updatedAt:now,revision:s.revision+1}
    const ledger=transition(previous?{...previous,events:[]}:null,s.owner,s.revision,state,expectedActor,now)
    // Stage the immutable event batch first. Readers consume only revisions committed by the owner head.
    localStorage.setItem(key+'/revision/'+state.revision,JSON.stringify(ledger))
    localStorage.setItem(key,JSON.stringify(ledger))
    window.dispatchEvent(new Event(changed))
  })
}
