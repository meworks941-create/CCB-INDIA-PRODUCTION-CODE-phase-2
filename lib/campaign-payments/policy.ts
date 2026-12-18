export type Commission = {kind:'percentage'; basisPoints:number} | {kind:'fixed'; paise:number} | {kind:'zero'}
export type CampaignPolicy = Readonly<{version:string; commission:Commission; method:'deducted'|'additional'; fixture:true}>
export const campaignFixturePolicy: CampaignPolicy = Object.freeze({
  version:'e09-fixture-1', commission:Object.freeze({kind:'percentage',basisPoints:1000}), method:'deducted', fixture:true
})
export type AdjustmentComponent = Readonly<{kind:'commission-tax'|'withholding'|'provider-fee'|'settlement-adjustment'|'refund'; paise:number; evidence:string}>
export const releaseRequirements = ['approved-commission','agreed-payment-timing','tax-and-fees','merchant','easy-split',
  'vendor-verification','authenticated-financial-owners','server-provider','durable-repository','webhooks','refunds-and-disputes',
  'settlement','agent-payer-responsibility'] as const
export function validateCampaignRelease(approved:ReadonlySet<string> = new Set()){
  const missing=releaseRequirements.filter(item=>!approved.has(item))
  throw Error('Campaign payment release disabled. '+(missing.length?missing.join(', '):'Fixture policy cannot be released.'))
}
export const isMoney=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0
export function safePaise(amount:bigint){
  if(amount<BigInt(0)||amount>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Amount outside supported INR range.')
  return Number(amount)
}
export function allocate(compensation:number,policy:CampaignPolicy){
  if(!isMoney(compensation)||!compensation||policy.fixture!==true||!policy.version||
    !['deducted','additional'].includes(policy.method))throw Error('Invalid campaign payment terms.')
  const amount=BigInt(compensation),commission=policy.commission
  let fee:bigint
  switch(commission.kind){
    case 'percentage':
      if(!Number.isInteger(commission.basisPoints)||commission.basisPoints<0||commission.basisPoints>10000)throw Error('Invalid commission rate.')
      fee=(amount*BigInt(commission.basisPoints)+BigInt(5000))/BigInt(10000)
      break
    case 'fixed':
      if(!isMoney(commission.paise))throw Error('Invalid fixed commission.')
      fee=BigInt(commission.paise)
      break
    case 'zero':fee=BigInt(0);break
    default:throw Error('Unknown commission schedule.')
  }
  const deducted=policy.method==='deducted'
  return Object.freeze({currency:'INR' as const, compensation, commissionBasis:'agreed-compensation' as const,
    policy:Object.freeze({...policy,commission:Object.freeze({...commission})}),
    commission:safePaise(fee),payerTotal:safePaise(deducted?amount:amount+fee),
    creator:safePaise(deducted?amount-fee:amount),adjustments:Object.freeze([] as AdjustmentComponent[])})
}
export type Allocation = ReturnType<typeof allocate>
