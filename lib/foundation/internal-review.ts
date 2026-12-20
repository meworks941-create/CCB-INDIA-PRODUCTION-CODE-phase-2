import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {policy68,type Recipient,type OwnerState} from './internal-policy.ts'

export type Decision='approve'|'withdraw'
export type Review={subject:string;owner:string;audience:Recipient;decision:Decision;handle:boolean;keys:string[];revision:string;binding:OwnerState['binding']}
export const reviewLifetime=5*60*1000
// Process-local in development. Protected preview instances must share a dedicated secret.
const local=randomBytes(32)
function signature(review:Review,expires:number){
 const configured=process.env.CCB_F05_REVIEW_SECRET
 if(process.env.VERCEL&&(!configured||configured.length<32))throw Error('Review key unavailable')
 const {subject,owner,audience,decision,handle,keys,revision,binding}=review
 return createHmac('sha256',configured||local).update(JSON.stringify([
  policy68,subject,owner,audience,decision,handle,keys,revision,binding,expires
 ])).digest()
}
export function issueReview(review:Review,now=Date.now()){
 const expires=now+reviewLifetime
 return {expires,proof:signature(review,expires).toString('hex')}
}
export function matchesReview(review:Review,expires:number,proof:string,now=Date.now()){
 return Number.isSafeInteger(expires)&&expires>now&&expires<=now+reviewLifetime&&
  typeof proof==='string'&&/^[a-f0-9]{64}$/.test(proof)&&timingSafeEqual(signature(review,expires),Buffer.from(proof,'hex'))
}
