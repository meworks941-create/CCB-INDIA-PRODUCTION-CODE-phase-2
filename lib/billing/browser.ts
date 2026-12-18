import {scopeFor,changed,localDemo} from '../entitlements/local.ts'
import {fixtureDirectory} from '../trust-access/fixtures.ts'
import type {Owner} from '../entitlements/engine.ts'
import {authorize,managementAuthority,projectAccess} from './ledger.ts'
import {execute,overview,type Command} from './simulator.ts'
import {billingKey,commitSimulation,loadSimulation} from './storage.ts'
export function simulatorEnabled(){
  return localDemo&&typeof window!=='undefined'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)
}
export function billingAuthority(owner:Owner){
  const {principal}=scopeFor(owner.workspace,owner.id)
  const member=fixtureDirectory().membership(principal.actor,owner.id)
  return managementAuthority(principal,member)
}
export function currentBilling(owner:Owner,offset=0){
  if(!simulatorEnabled())throw Error('Local checkout unavailable.')
  const auth=billingAuthority(owner)
  authorize(owner,auth)
  return overview(loadSimulation(localStorage,owner),auth,offset)
}
export async function billingCommand(owner:Owner,expectedActor:string,command:Command){
  if(!simulatorEnabled())throw Error('Local checkout unavailable.')
  await navigator.locks.request(billingKey(owner),()=>{
    const auth=billingAuthority(owner)
    authorize(owner,auth)
    if(auth.principal.actor!==expectedActor)throw Error('Account changed.')
    const s=loadSimulation(localStorage,owner),revision=s.book.revision
    execute(s,auth,command,Date.now())
    commitSimulation(localStorage,s,revision)
    window.dispatchEvent(new Event(changed))
  })
}
export async function recordDueExpiry(owner:Owner){
  if(!simulatorEnabled())return
  await navigator.locks.request(billingKey(owner),()=>{
    const scope=scopeFor(owner.workspace,owner.id)
    if(!scope.principal.authorized||scope.principal.owner.id!==owner.id||!scope.state?.id.startsWith('billing/')||
      !['active','scheduled-cancellation'].includes(scope.state.status)||scope.state.end===null||scope.state.end>scope.now)return
    const s=loadSimulation(localStorage,owner),revision=s.book.revision
    projectAccess(s.book,scope.now)
    s.book.revision++
    commitSimulation(localStorage,s,revision)
    window.dispatchEvent(new Event(changed))
  })
}
