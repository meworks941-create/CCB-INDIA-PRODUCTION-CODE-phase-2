import {allocate,campaignFixturePolicy,validateCampaignRelease} from '../lib/campaign-payments/policy.ts'
if(process.argv.includes('--release'))validateCampaignRelease()
const terms=allocate(2000000,campaignFixturePolicy)
if(terms.creator+terms.commission!==terms.payerTotal)throw Error('Unbalanced campaign configuration.')
console.log('E09 fixture policy validated.')
