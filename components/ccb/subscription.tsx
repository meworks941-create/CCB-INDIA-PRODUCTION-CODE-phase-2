'use client'
import {createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode, type SyntheticEvent} from 'react'
import {WorkspaceOperations} from '@/lib/entitlements/operations'
import {BillingPanel} from './subscription-billing'
import {billingKey} from '@/lib/billing/storage'
import {recordDueExpiry} from '@/lib/billing/browser'
import {subscribe} from '@/lib/trust-access/browser'
import {definition, pageIndex, plans, type Feature, type Workspace} from '@/lib/entitlements/catalog'
import {decision,resolveEffectivePlan,type Decision,type Reason} from '@/lib/entitlements/engine'
import {changed,changeFixture,engine,localDemo,initialSubscription,ownerKey,pageDecision,scopeFor,verification} from '@/lib/entitlements/local'

const messages:Record<Reason,string>={
  available:'Available', 'plan-denied':'This feature is outside your current plan.', expired:'Your Pro access period has ended.',
  'subscription-unavailable':'Your subscription status is unavailable.', 'policy-unavailable':'Feature availability is awaiting policy approval.',
  'permission-denied':'You do not have permission to access this resource.', 'data-unavailable':'Eligible data is unavailable.',
}
export function useWorkspaceSubscription(workspace:Workspace, org:string, ready:boolean) {
  const [revision,refresh]=useReducer((n:number)=>n+1,0)
  const scope=useMemo(()=>scopeFor(workspace,org),[workspace,org,ready,revision])
  useEffect(()=>{
    const update=()=>refresh(), key=ownerKey(scope.principal.owner)
    if(scope.state?.id.startsWith('billing/')&&scope.state.end!==null&&scope.state.end<=scope.now&&
      ['active','scheduled-cancellation'].includes(scope.state.status))void recordDueExpiry(scope.principal.owner).catch(()=>{})
    if(verification && scope.state && !scope.state.id.startsWith('billing/') && ['active','scheduled-cancellation'].includes(scope.state.status) && scope.state.end!==null && scope.state.end<=scope.now){
      void changeFixture(workspace,org,scope.principal.actor,'expired',scope.state.revision).catch(()=>{})
    }
    const storage=(e:StorageEvent)=>{if(!e.key || e.key===key || e.key===billingKey(scope.principal.owner)) refresh()}
    window.addEventListener('storage',storage);window.addEventListener(changed,update)
    const unsubscribe=subscribe(update)
    const next=[scope.state?.start,scope.state?.end].filter((v):v is number=>typeof v==='number' && v>scope.now).sort((a,b)=>a-b)[0]
    const timer=next===undefined?undefined:window.setTimeout(update,Math.min(2147483647,Math.max(1,next-scope.now)))
    return ()=>{window.clearTimeout(timer);unsubscribe();window.removeEventListener('storage',storage);window.removeEventListener(changed,update)}
  },[scope])
  return useMemo(()=>{
    const currentScope=()=>{
      const current=scopeFor(workspace,org)
      if(current.principal.actor!==scope.principal.actor || current.principal.owner.id!==scope.principal.owner.id)return {...current,principal:{...current.principal,authorized:false}}
      return current
    }
    const fresh=(id:Feature)=>engine.decide(currentScope(),id)
    return {scope,fresh,operations:new WorkspaceOperations(engine,currentScope),feature:(id:Feature)=>engine.decide(scope,id),page:(name:string)=>pageDecision(scope,name),refresh}
  },[scope,workspace,org])
}
type Access=ReturnType<typeof useWorkspaceSubscription>
export const SubscriptionContext=createContext<Access|null>(null)
export function usePlan(){const ctx=useContext(SubscriptionContext);if(!ctx)throw Error('Workspace subscription required.');return ctx}
export function Locked({result,manage}:{result:Decision;manage?:()=>void}){
  return <section className="panel panel-spaced" role="status" data-entitlement={result.reason}><h2 className="panel-title">Feature access</h2><p>{messages[result.reason]}</p>{manage&&<button className="small-button" onClick={manage}>View subscription</button>}</section>
}
export function FeatureSection({id,children}:{id:Feature;children:()=>ReactNode}){
  const access=usePlan(), result=access.feature(id)
  function guard(event:SyntheticEvent){if(!access.fresh(id).allowed){event.preventDefault();event.stopPropagation();access.refresh()}}
  return result.allowed?<div style={{display:'contents'}} onClickCapture={guard} onSubmitCapture={guard} onChangeCapture={guard}>{children()}</div>:<Locked result={result}/>
}
export function SubscriptionPage(){
  const access=usePlan(), {scope}=access,{workspace,id}=scope.principal.owner
  const [notice,setNotice]=useState('')
  const {tier,status}=resolveEffectivePlan(scope)
  return <section aria-label="Workspace subscription" data-policy="e07"><h1 className="page-title">Subscription</h1><div className="panel panel-spaced"><h2 className="panel-title">{tier?plans[`${workspace}-${tier}`]:'Plan unavailable'}</h2>
    <p>{localDemo?'Local development subscription':'Subscription policy pending approval'} · {status}</p>
    {scope.state?.end!=null&&<p>Access period ends {new Date(scope.state.end).toISOString()}</p>}
    <p>Pricing and upgrades await commercial approval.</p>
    {verification&&!scope.state?.id.startsWith('billing/')&&<div><strong>Controlled verification fixture</strong><div className="dialog-actions">{(['free','active','expired'] as const).map(value=><button className="small-button" key={value} onClick={()=>void changeFixture(workspace,id,scope.principal.actor,value).catch(()=>setNotice('Fixture change unavailable.'))}>{value==='active'?'Activate fixture Pro':value==='free'?'Use fixture Free':'Expire fixture Pro'}</button>)}</div></div>}
    <p role="status">{notice}</p></div><BillingPanel key={workspace+id+scope.principal.actor} scope={scope}/><PlanFeatures scope={scope}/></section>
}
export function PlanFeatures({scope,policy=engine,internal=true}:{scope:import('@/lib/entitlements/engine').Scope;policy?:typeof engine;internal?:boolean}){
  const {workspace}=scope.principal.owner
  const freeScope={...scope,state:{...initialSubscription(scope.principal.owner)}}
  const proScope={...scope,state:{...initialSubscription(scope.principal.owner),status:'active' as const,plan:`${workspace}-pro` as const,start:scope.now,end:scope.now+1}}
  return <div className="panel panel-spaced"><h2 className="panel-title">Feature availability</h2>{policy.project(scope).map(row=><div className="notification-row" key={row.id}><strong>{definition(row.id).name}{!policy.decide(freeScope,row.id).allowed && policy.decide(proScope,row.id).allowed && <small className="data-badge">Pro</small>}</strong><span>{!internal&&definition(row.id).kind==='commercial'?'Internal grant required.':messages[row.reason]}</span></div>)}</div>
}
export const surfaceFeature=(access:Access,page:string)=>pageIndex[access.scope.principal.owner.workspace].get(page)
