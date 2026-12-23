// Isolated migration 68 replay only. No application action may issue v1 approvals.
import 'server-only'
import {verifiedSubject} from '@/lib/foundation/auth.server'
import {withWorkspaceReader,workspacePool} from '@/lib/foundation/reader'
import {identityTransaction} from '@/lib/foundation/profile.server'
import {requiredId} from '@/lib/foundation/social-input'
import {requireFeature,permits} from '@/lib/instagram/access'
import {internalEnabled,internalRequestIssue} from '@/lib/foundation/internal-directory.server'
import {recipient,ownerState,policy68,releaseKeys,type Recipient} from '@/lib/foundation/internal-policy'
import {issueReview,matchesReview,type Decision,type Review} from '@/lib/foundation/internal-review'

type Request={workspace:string;audience:Recipient;decision:Decision;handle:boolean;selection:'all'|'performance'|'audience'|'basic'}
type Confirmation={expires:number;proof:string}
class SharingUnavailable extends Error{
 constructor(readonly issue:NonNullable<Awaited<ReturnType<typeof internalRequestIssue>>>|'session'){super()}
}
async function snapshot(workspace:string){
 const issue=await internalRequestIssue()
 if(issue!==null)throw new SharingUnavailable(issue)
 const subject=(await verifiedSubject(true))?.subject
 if(!subject)throw new SharingUnavailable('session')
 const owner=requiredId(workspace)
 return withWorkspaceReader(workspacePool(),subject,async db=>{
  const access=await requireFeature(db,owner,'Sharing')
  if(access.kind!=='creator'||access.source?.owner!==owner)throw Error()
  const {rows}=await db.query(`select ccb_private.f68_preferences($1) as preferences,
   ccb_private.p03_portfolio_draft($1)->'metrics' as metrics`,[owner])
  const data=ownerState(rows[0]?.preferences)
  const keys=releaseKeys(rows[0].metrics??[],page=>permits(access,page))
  const enabled=await internalEnabled(db,access)
  return {subject,owner,data,keys,enabled}
 })
}
export async function internalSharing(workspace:string){
 try{
  const {data,keys,enabled}=await snapshot(workspace)
  const summary=(role:Recipient)=>{
   const r=data.recipients[role]
   return {current:r.current,record:r.revision!=='0',expires:r.current?r.expires:null,
    keys:r.current?r.keys:[],handle:r.current&&r.handle}
  }
  return {enabled,ready:!!data.binding,keys,brand:summary('brand'),agent:summary('agent')}
 }catch(error){
  return {issue:error instanceof SharingUnavailable?error.issue:'settings' as const}
 }
}

async function reviewed(input:Request):Promise<Review>{
 const {audience,decision,handle,selection}=input
 if(!recipient(audience)||!['approve','withdraw'].includes(decision)||typeof handle!=='boolean'||
  !['all','performance','audience','basic'].includes(selection))throw Error()
 const {owner,subject,data,keys,enabled}=await snapshot(input.workspace)
 const withdrawing=decision==='withdraw'
 const selected=withdrawing?[]:keys.filter(id=>selection==='all'||(selection==='basic'?
   id==='views'||id==='reach':id.startsWith('audience')===(selection==='audience')))
 if(withdrawing?handle||data.recipients[audience].revision==='0':!enabled||!data.binding||!selected.length)throw Error()
 return {subject,owner,audience,decision,handle,keys:selected,revision:data.recipients[audience].revision,binding:withdrawing?null:data.binding}
}
export async function reviewInternal(input:Request){
 try{
  const review=await reviewed(input)
  return {...issueReview(review),keys:review.keys,handle:review.handle,audience:review.audience,decision:review.decision}
 }catch{return null}
}
export async function confirmInternal(input:Request,confirmation:Confirmation){
 try{
  const review=await reviewed(input)
  if(!matchesReview(review,confirmation.expires,confirmation.proof))return 'stale'
  const {subject,owner,audience,revision,keys,handle,binding}=review
  const ack=binding?[policy68,audience,binding].join('/'):null
  await identityTransaction(subject,async db=>{
   await db.query('select ccb_private.f68_save($1,$2,$3::bigint,$4,$5::text[],$6)',[owner,audience,revision,ack,keys,handle])
  })
  return 'saved'
 }catch(e){
  const code=(e as {code?:string}).code
  return code==='22023'?'conflict':code==='40001'||code==='42501'?'stale':'unavailable'
 }
}
