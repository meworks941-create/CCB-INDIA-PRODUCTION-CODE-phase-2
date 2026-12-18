import {campaignOwnerMatches,demoBrandId} from '../campaigns/identity.ts'
import {resolveExecutionAgreement,type ExecutionContext} from '../collaborations/execution.ts'
import {normalizeOfferTerms} from '../collaborations/negotiation.ts'
import {partyFor} from '../connections/local.ts'
import type {Party} from '../connections/participants.ts'
import {agentOrg} from '../trust-access/fixtures.ts'
import {allocate,campaignFixturePolicy,type CampaignPolicy,type Allocation} from './policy.ts'

export type Payer={side:'brand'|'agent';id:string}
export type Installment = Readonly<{key:string;paise:number;condition:{kind:'on-acceptance'|'milestone'|'date'; reference:string|null}}>
export type Obligation=Readonly<{
  id:string; agreement:string; offerVersion:number; acceptedAt:string; campaign:string; title:string;
  collaboration:string; payer:Payer; creator:string; installment:Installment; terms:Allocation
}>
export const partyKey=(party:Party)=>JSON.stringify([party.side,party.id])
export const owns=(obligation:Obligation,party:Party)=>
  party.side==='creator'?obligation.creator===party.id:partyKey(obligation.payer)===partyKey(party)

/** The B10 agreement has a total but no accepted installment schedule. The only current
 * schedule is the explicit full-amount fixture on agreement acceptance. */
export function obligationFor(context:ExecutionContext,policy:CampaignPolicy=campaignFixturePolicy):Obligation|null{
  const agreement=resolveExecutionAgreement(context)
  const org=demoBrandId(context.campaign.brand)
  if(!agreement||!org||!campaignOwnerMatches(context.campaign,org)||
    !['Open','Active','Completed','Archived','Closed'].includes(context.campaign.status))return null
  const party=partyFor(org)
  if(party.side==='creator'||party.side==='agent'&&(org!==agentOrg||context.campaign.ownerBrandId!==org))return null
  const normalized=normalizeOfferTerms(agreement.terms)
  if(!normalized.ok||normalized.value.currency!=='INR')return null
  const amount=normalized.value.amount
  const installment={key:'full',paise:amount.minorUnits,condition:{kind:'on-acceptance' as const,reference:null}}
  try{
    return {id:JSON.stringify([agreement.id,installment.key]),agreement:agreement.id,offerVersion:agreement.offerVersion,
      acceptedAt:agreement.acceptedAt,campaign:agreement.campaignId,title:context.campaign.title,collaboration:agreement.collaborationId,
      payer:{side:party.side,id:org},creator:agreement.creatorId,installment,terms:allocate(amount.minorUnits,policy)}
  }catch{return null}
}
