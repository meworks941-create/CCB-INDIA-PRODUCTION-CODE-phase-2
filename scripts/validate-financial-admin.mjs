import {refundPolicy,validateFinancialRelease} from '../lib/financial-admin/policy.ts'
if(process.argv.includes('--release'))validateFinancialRelease()
if(refundPolicy.currency!=='INR'||refundPolicy.subscriptionCoverage!=='preserve-verified-period')throw Error('Invalid local refund policy.')
console.log('E10 fictional refund policy validated.')
