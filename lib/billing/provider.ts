import type {Attempt,Payment} from './ledger.ts'
export type ProviderSubscription={id:string;reference:string;status:string;session:string|null;plan:string|null;currency:string|null}
export type Contact={name:string;email:string;phone:string}
export interface SubscriptionProvider {
  create(a:Attempt,contact:Contact):Promise<ProviderSubscription>
  lookup(id:string):Promise<ProviderSubscription>
  payment(id:string,paymentId:string):Promise<Payment>
  payments(id:string,offset:number,limit:number):Promise<Payment[]>
  cancel(id:string,operation:string):Promise<ProviderSubscription>
}
export type CheckoutSession={environment:'sandbox';session:string}
export interface HostedSdk {subscriptionsCheckout(options:{subsSessionId:string;redirectTarget:'_self'}):Promise<unknown>}
// Only a server-authorized session should reach this boundary. SDK completion triggers retrieval.
export async function openHostedCheckout(sdk:HostedSdk,session:CheckoutSession,verify:()=>Promise<void>){
  if(session.environment!=='sandbox'||!session.session||session.session.length>4096)throw Error('Invalid checkout session.')
  await sdk.subscriptionsCheckout({subsSessionId:session.session,redirectTarget:'_self'})
  await verify()
}
