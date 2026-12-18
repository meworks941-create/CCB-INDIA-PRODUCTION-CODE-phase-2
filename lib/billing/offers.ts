import type {Owner} from '../entitlements/engine.ts'
import {releaseApproved, type PlanId, type Workspace} from '../entitlements/catalog.ts'

export type Environment = 'simulator' | 'sandbox'
export type Offer = Readonly<{id:string; version:number; workspace:Workspace; plan:PlanId; currency:'INR'; paise:number;
  interval:'month'|'year'; count:number; providerPlan:string; available:boolean; approval:'fixture'|'approved'}>
export const offers: readonly Offer[] = Object.freeze((['creator','brand','agent'] as const).flatMap(workspace=>
  (['month','year'] as const).map(interval=>Object.freeze({id:'demo-'+workspace+'-'+interval,version:1,workspace,
    plan:`${workspace}-pro` as const,currency:'INR' as const,paise:interval==='month'?12345:123450,
    interval,count:1,providerPlan:'fixture-'+workspace+'-'+interval,available:true,approval:'fixture' as const}))))
export function purchaseTerms(id:string,owner:Owner,catalog:readonly Offer[]=offers):Offer {
  const offer=catalog.find(o=>o.id===id && o.available && o.workspace===owner.workspace)
  if(!offer||offer.plan!==owner.workspace+'-pro'||offer.currency!=='INR'||!Number.isSafeInteger(offer.paise)||offer.paise<=0||
    !Number.isSafeInteger(offer.version)||offer.version<1||!Number.isSafeInteger(offer.count)||offer.count<1||
    !['month','year'].includes(offer.interval))throw Error('Offer unavailable for this account.')
  return {...offer}
}
export function toPaise(decimal:string,currency:string):number {
  if(currency!=='INR' || typeof decimal!=='string' || decimal.length>20 || !/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(decimal))throw Error('Invalid INR amount.')
  const [whole,fraction='']=decimal.split('.')
  const exact=BigInt(whole)*BigInt(100)+BigInt(fraction.padEnd(2,'0'))
  if(exact>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Amount exceeds supported range.')
  return Number(exact)
}
export function decimalAmount(paise:number):string {
  if(!Number.isSafeInteger(paise)||paise<0)throw Error('Invalid minor units.')
  const exact=BigInt(paise)
  return String(exact/BigInt(100))+'.'+String(exact%BigInt(100)).padStart(2,'0')
}
// UTC anniversaries use the original day, so Jan 31 -> Feb 28 -> Mar 31.
export function boundary(anchor:number,offer:Pick<Offer,'interval'|'count'>,cycle:number):number {
  if(!Number.isSafeInteger(anchor)||!Number.isSafeInteger(cycle)||cycle<0||cycle>2400||
    !Number.isSafeInteger(offer.count)||offer.count<1||!['month','year'].includes(offer.interval))throw Error('Invalid schedule.')
  const date=new Date(anchor),day=date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth()+cycle*offer.count*(offer.interval==='year'?12:1))
  const last=new Date(date)
  last.setUTCMonth(last.getUTCMonth()+1,0)
  date.setUTCDate(Math.min(day,last.getUTCDate()))
  const instant=date.getTime()
  if(!Number.isFinite(instant))throw Error('Invalid schedule date.')
  return instant
}
export const releaseRequirements=['prices','intervals','taxAndTerms','retention','merchant','verifiedWebhooks','authenticatedOwners','durableTransactions'] as const
export function validateBillingRelease(approved:ReadonlySet<string>,catalog:readonly Offer[]=offers) {
  const missing:string[]=releaseRequirements.filter(key=>!approved.has(key))
  if(!releaseApproved)missing.push('E07 feature allocations')
  for(const side of ['creator','brand','agent'])if(!catalog.some(o=>o.workspace===side&&o.approval==='approved'&&o.available&&o.paise>0&&Number.isSafeInteger(o.paise)))missing.push(side+' approved offer')
  if(missing.length)throw Error('Commercial billing blocked. Pending '+missing.join(', ')+'.')
}
