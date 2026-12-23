import {campaignFixturePolicy} from './legacy-commission.mjs'
import {executionFixture} from './execution.mjs'
import {accounts,agentName,agentUser} from '../../lib/trust-access/fixtures.ts'
import {obligationFor} from '../../lib/campaign-payments/agreement.ts'
import {CampaignLedger} from '../../lib/campaign-payments/ledger.ts'
import {simulate,fictionalVendor} from '../../lib/campaign-payments/simulator.ts'
import {execute,initialSimulation} from '../../lib/billing/simulator.ts'
import {commitSimulation} from '../../lib/billing/storage.ts'
import {campaignSource,subscriptionSource} from '../../lib/financial-admin/sources.ts'

export const anchor=Date.parse('2026-12-10T10:00:00.000Z')
export function financeFixture(){
 const campaigns=new CampaignLedger()
 const work=['FinEdge India',agentName].map((name,i)=>{
  const actor={role:'brand',id:name}
  const accepted={...executionFixture({id:i?'E10-agent':'E10-brand',commercialActor:actor,single:true}),actor}
  const obligation=obligationFor(accepted,campaignFixturePolicy),id=obligation.id
  const payer={actor:{user:i?agentUser:accounts[1].id,side:obligation.payer.side,participant:obligation.payer.id},canPay:true}
  campaigns.create(payer,obligation,anchor);campaigns.request(payer,id,anchor)
  simulate(campaigns,payer,id,'prepare','e10-order-'+i,anchor)
  simulate(campaigns,payer,id,'paid','e10-payment-'+i,anchor+1)
  const vendor=fictionalVendor(obligation.creator)
  const split=campaigns.prepareSplit(id,{find:()=>vendor},anchor+2)
  campaigns.observeSplit(id,{...split,status:'confirmed',reference:'verified-split-'+i},anchor+3)
  if(i)campaigns.observeSettlement(id,{split:split.id,vendor:vendor.reference,reference:'e10-short-settlement',at:anchor+4,
   amount:1750000,currency:'INR',environment:'simulator',status:'settled'})
  return accepted
 })
 const owner={workspace:'creator',id:accounts[0].creatorId},subscription=initialSimulation(owner)
 const auth={principal:{actor:accounts[0].id,owner,authorized:true},billingManager:true}
 const run=(kind,extra)=>execute(subscription,auth,{id:'e10-subscription',kind,...extra},anchor)
 run('checkout',{offer:'demo-creator-month',operation:'finance-coverage'});run('open');run('authorize');run('pay')
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
 // The simulator stores one commit per command. Construct the final test head from its current revision.
 commitSimulation(storage,{...subscription,book:{...subscription.book,revision:1}},0)
 data.set('ccb:e09:campaign-payments:v1',campaigns.encode())
 const campaign=campaignSource(campaigns),billing=subscriptionSource(subscription.book)
 return {campaigns,work,subscription,storage:Object.fromEntries(data),
  sources:{...campaign,transactions:[...campaign.transactions,...billing.transactions]}}
}
