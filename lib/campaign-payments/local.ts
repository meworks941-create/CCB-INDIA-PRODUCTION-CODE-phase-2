import {simulatorEnabled} from '../billing/browser.ts'
import {currentActor} from '../connections/local.ts'
import {actorKey,sessionActor,subscribe,workspaceAccess} from '../trust-access/browser.ts'
import {fixtureDirectory} from '../trust-access/fixtures.ts'
import {canAccessCreatorWorkspace} from '../trust-access/policy.ts'
import type {Actor,Party} from '../connections/participants.ts'
import {DEMO_STORAGE_KEY} from '../portfolio-data.ts'
import {executionContext,indexExecution} from '../collaborations/execution-view.ts'
import {obligationFor,owns} from './agreement.ts'
import {CampaignLedger,type FinancialAuthority} from './ledger.ts'
import {simulate,type SimulationAction} from './simulator.ts'

export const campaignPaymentKey='ccb:e09:campaign-payments:v1'
const change='ccb:campaign-payment-change'
const directory=fixtureDirectory()
const unavailable=()=>Error('Campaign payment unavailable for this account.')
let cached:{raw:string|null;ledger:CampaignLedger}|undefined
function read(){
  const raw=localStorage.getItem(campaignPaymentKey)
  if(cached?.raw!==raw)cached={raw,ledger:CampaignLedger.restore(raw)}
  return cached.ledger
}
function authority(expected:Actor):FinancialAuthority{
  if(!simulatorEnabled())throw unavailable()
  const actor=currentActor(expected.side,expected.participant)
  if(!actor.user||actor.user!==expected.user||actor.participant!==expected.participant||actor.user!==sessionActor())throw unavailable()
  const {side,participant,user}=actor,party={side,id:participant},identity=directory.user(user)
  if(side==='creator'){
    if(identity?.creatorId!==participant||!canAccessCreatorWorkspace(identity).allowed)throw unavailable()
    return {actor,canPay:false}
  }
  const org=directory.organization(participant),membership=directory.membership(user,participant)
  if(!org||side!==(org.kind??'brand')||!membership?.active||!workspaceAccess(user,participant).allowed)throw unavailable()
  // Social restrictions leave existing contractual and financial history accessible.
  // A current organizational owner is the only controlled financial operator.
  return {actor,canPay:membership.role==='owner'&&membership.userId===user&&membership.orgId===party.id}
}
function currentCommitment(collaboration:string,party:Party){
  const raw=JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY)??'{}')
  const index=indexExecution(raw.campaigns??[],raw.applications??[],raw.professional?.deals??[])
  const id=party.side==='creator'?party.id:directory.organization(party.id)?.legacyWorkspace
  if(!id)return null
  const context=executionContext(index,collaboration,{role:party.side==='creator'?'creator':'brand',id})
  return context?obligationFor(context):null
}
function owner(a:Actor):Party{return {side:a.side,id:a.participant}}
export function campaignPayments(expected:Actor,offset:number){
  const auth=authority(expected),ledger=read()
  return {...ledger.rows(owner(auth.actor),offset),summary:ledger.summary(owner(auth.actor)),canPay:auth.canPay}
}
export function subscribeCampaignPayments(callback:()=>void){
  const stop=subscribe(callback),storage=(e:StorageEvent)=>{if(!e.key||[campaignPaymentKey,DEMO_STORAGE_KEY,actorKey].includes(e.key))callback()}
  window.addEventListener(change,callback)
  window.addEventListener('storage',storage)
  return ()=>{stop();window.removeEventListener(change,callback);window.removeEventListener('storage',storage)}
}
export async function campaignPaymentCommand(expected:Actor,command:{kind:'create';collaboration:string}|
  {kind:SimulationAction;id:string;verifiedVendor?:boolean}){
  if(!simulatorEnabled()||!navigator.locks)throw unavailable()
  await navigator.locks.request(campaignPaymentKey,()=>{
    const auth=authority(expected),ledger=CampaignLedger.restore(localStorage.getItem(campaignPaymentKey)),before=ledger.revision,now=Date.now()
    if(command.kind==='create'){
      const commitment=currentCommitment(command.collaboration,owner(auth.actor))
      if(!commitment||!owns(commitment,owner(auth.actor)))throw unavailable()
      ledger.create(auth,commitment,now);ledger.request(auth,commitment.id,now)
    }else simulate(ledger,auth,command.id,command.kind,crypto.randomUUID(),now,command.verifiedVendor!==false)
    if(before===ledger.revision)return
    const saved=ledger.encode()
    if(saved.length>750000)throw Error('Local campaign payment storage limit reached.')
    localStorage.setItem(campaignPaymentKey,saved)
    cached={raw:saved,ledger}
    window.dispatchEvent(new Event(change))
  })
}
