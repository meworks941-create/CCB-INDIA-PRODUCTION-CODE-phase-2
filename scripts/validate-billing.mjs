import {offers,purchaseTerms,validateBillingRelease} from '../lib/billing/offers.ts'
for(const offer of offers)purchaseTerms(offer.id,{workspace:offer.workspace,id:'validation'})
if(process.argv.includes('--release'))validateBillingRelease(new Set())
console.log('E08 controlled offer configuration validated.')
