import type {Payer} from './agreement.ts'
export type Environment = 'simulator'|'sandbox'
export type Order = Readonly<{
  id:string; operation:string; obligation:string; payer:Payer; actor:string; environment:Environment;
  purpose:'campaign'; amount:number; currency:'INR'
}>
export type OrderEvidence = Readonly<{
  id:string; reference:string; customer:string; amount:number; currency:string; environment:Environment;
  status:'active'|'paid'|'expired'; session:string|null
}>
export type Payment = Readonly<{
  reference:string; order:string; environment:Environment; amount:number; currency:string;
  status:'pending'|'failed'|'success'; at:number
}>
export type Vendor = Readonly<{
  creator:string; reference:string; environment:Environment; onboarding:'pending'|'active'|'blocked';
  verification:'pending'|'verified'|'rejected'; settlementEligible:boolean
}>
export type Split = Readonly<{
  id:string; payment:string; order:string; vendor:string; creator:string; amount:number; currency:'INR';
  method:'after-payment'; status:'prepared'|'submitted'|'pending'|'confirmed'|'failed'|'uncertain';
  reference:string|null
}>
export type Settlement = Readonly<{
  reference:string; split:string; vendor:string; environment:Environment; amount:number; currency:string;
  status:'pending'|'processing'|'settled'|'failed'|'returned'; at:number
}>
export interface VendorDirectory {
  find(creator:string,environment:Environment):Vendor|null
}
export type Adjustment = Readonly<{
  reference:string; payment:string; environment:Environment; amount:number; currency:string; at:number;
  kind:'refund-requested'|'refund-pending'|'refund-success'|'refund-failed'|'chargeback'|'reversal'|'settlement-adjustment'
}>
export interface CampaignProvider {
  readonly environment:Environment
  create(order:Order):Promise<OrderEvidence>
  lookup(order:string):Promise<OrderEvidence>
  payment(order:string,payment:string):Promise<Payment>
  payments(order:string):Promise<readonly Payment[]>
}
export type HostedSession = Readonly<{environment:'sandbox';session:string}>
export interface HostedCampaignSdk {
  checkout(options:{paymentSessionId:string;redirectTarget:'_self'}):Promise<unknown>
}
export async function openCampaignCheckout(sdk:HostedCampaignSdk, session:HostedSession, refresh:()=>Promise<void>){
  if(session.environment!=='sandbox'||!session.session||session.session.length>4096)throw Error('Checkout unavailable.')
  try{await sdk.checkout({paymentSessionId:session.session,redirectTarget:'_self'})}
  finally{await refresh()}
}
