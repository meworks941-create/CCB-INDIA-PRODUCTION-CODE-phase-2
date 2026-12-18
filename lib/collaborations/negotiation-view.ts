import type {Application} from '../ccb-data'
import type {CollaborationOffer,CollaborationNegotiation,AgreementSnapshot,OfferAcceptance} from './contracts'
import type {NegotiationCampaignContext} from './negotiation'
export type ApplicationSummary=Pick<Application,'id'|'brand'|'creatorId'|'creator'|'campaign'|'campaignId'|'status'|'invitation'|'stageHistory'>
export type NegotiationView=Pick<CollaborationNegotiation,'revision'|'state'>&{
 offers:(Pick<CollaborationOffer,'id'|'version'|'terms'>&{proposer:Pick<CollaborationOffer['proposer'],'role'>})[]
 acceptances:(Pick<OfferAcceptance,'offerId'>&{actor:Pick<OfferAcceptance['actor'],'role'>})[]
 agreement?:Pick<AgreementSnapshot,'offerVersion'|'acceptedAt'|'terms'>
}
export type NegotiationRow={application:ApplicationSummary & {revision:number};campaign:NegotiationCampaignContext;negotiation:NegotiationView;commercial_kind:'brand'|'agent';can_propose:boolean}

