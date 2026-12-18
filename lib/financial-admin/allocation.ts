import {balanced} from '../campaign-payments/journal.ts'
import {safePaise} from '../campaign-payments/policy.ts'
import type {Transaction} from './contracts.ts'
export function refundAdjustment(payment:Transaction,prior:number,refund:number){
  if(!payment.collected||!Number.isSafeInteger(prior)||prior<0||!Number.isSafeInteger(refund)||refund<=0||
     BigInt(prior)+BigInt(refund)>BigInt(payment.amount))throw Error('Refund exceeds verified collection.')
  const proportional=(share:number,total:number)=>BigInt(total)*BigInt(share)/BigInt(payment.amount)
  const delta=(share:number)=>safePaise(proportional(share,prior+refund)-proportional(share,prior))
  if(payment.source==='subscription')return {creator:0,commission:0,recovery:0,unallocated:0,entries:balanced([
    {account:'subscription-refunds',paise:refund},{account:'provider-clearing',paise:-refund}
  ])}
  // Round the cumulative commission down and assign its exact residual to the Creator.
  // For unallocated collections the entire refund reverses that account only.
  const unallocated=payment.unallocated===payment.amount?refund:0
  const commission=delta(payment.commission),creator=refund-commission-unallocated
  const alreadyReversed=prior-safePaise(proportional(payment.commission,prior))-(unallocated?prior:0)
  const unsettled=Math.max(0,payment.creatorShare-payment.settled-alreadyReversed)
  const recovery=Math.max(0,creator-unsettled)
  return {creator,commission,recovery,unallocated,entries:balanced([
    {account:'creator-payable',paise:creator-recovery},{account:'unresolved-creator-recovery',paise:recovery},
    {account:'platform-commission',paise:commission},{account:'unallocated',paise:unallocated},
    {account:'provider-clearing',paise:-refund}
  ])}
}
