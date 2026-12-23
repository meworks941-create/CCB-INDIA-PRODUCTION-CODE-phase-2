'use server'
import {projectedInsights} from '@/lib/foundation/internal-insights'
import {serverAuth,verifiedSubject} from '@/lib/foundation/auth.server'
import {withWorkspaceReader,workspacePool} from '@/lib/foundation/reader'
import {identityTransaction} from '@/lib/foundation/profile.server'
import {requiredId} from '@/lib/foundation/social-input'
import {requireFeature,permits} from '@/lib/instagram/access'
import {internalRequestIssue,internalEnabled} from '@/lib/foundation/internal-directory.server'
import {reviewedCatalog} from '@/lib/foundation/internal-policy'
import {issueSettings,openSettings} from '@/lib/foundation/joint-review'
import {preferenceIntent} from '@/lib/portfolio-sharing-controls'

async function context(workspace:unknown){
 const owner=requiredId(workspace)
 const issue=await internalRequestIssue()
 if(issue)throw Object.assign(Error(),{code:issue})
 const subject=(await verifiedSubject(true))?.subject
 if(!subject)throw Object.assign(Error(),{code:'session'})
 // The access token is only additional form binding material. getUser verified the actor.
 const session=(await (await serverAuth()).auth.getSession()).data.session
 if(!session?.access_token)throw Object.assign(Error(),{code:'session'})
 return {subject,owner,session:session.access_token}
}
function message(error:unknown){
 switch((error as {code?:string})?.code){
  case '40001':return 'Settings changed or expired. Check the current switches and try again.'
  case '22023':return 'Earlier sharing limits this combination. Switch off the restricted category to save the other.'
  case '42501':return 'Check your Instagram connection and workspace eligibility.'
  case 'session':return 'Sign in again to manage analytics.'
  case 'address':return 'Open the protected internal-preview deployment or branch link.'
  case 'configuration':return 'The protected Preview address is not configured.'
  case 'environment':case 'origin':return 'Open the approved internal workspace directly.'
  default:return 'Unable to confirm preferences. Check the current status before retrying.'
 }
}
export async function analyticsSettings(workspace:string){
 try{
  const scope=await context(workspace)
  const settings=await withWorkspaceReader(workspacePool(),scope.subject,async db=>{
   // The SQL owner check remains usable even if plan or Instagram eligibility lapses.
   const started=Date.now()
   const data=(await db.query('select ccb_private.f69_preferences($1) as settings',[scope.owner])).rows[0]?.settings
   let enabled=false
   let previewAccess:Awaited<ReturnType<typeof requireFeature>>|null=null
   if(data?.enabled&&reviewedCatalog()){
    const access=await requireFeature(db,scope.owner,'Sharing').catch(()=>null)
    if(access&&permits(access,'View as Brand')&&permits(access,'Overview'))previewAccess=access
    enabled=!!access&&access.kind==='creator'&&access.source?.owner===scope.owner&&await internalEnabled(db,access)
   }
   const settings=issueSettings(data,scope,enabled,started)
   if(previewAccess&&(settings.effective.performance||settings.effective.audience)){
    // Check the same approved projection as View as Brand. A failed evidence
    // read must never prevent the owner from withdrawing an existing grant.
    const begin=Date.now()
    try{
     const row=(await db.query("select ccb_private.f69_preview($1,'profile') as insights,statement_timestamp() as as_of",[scope.owner])).rows[0]
     const parsed=projectedInsights(row.insights,'profile',row.as_of,begin).insights
     settings.available=row.insights!=null&&!parsed?null:{
      performance:!!parsed?.performance.length&&permits(previewAccess,'Engagement Analytics')||
       !!parsed?.content&&permits(previewAccess,'Content Analytics'),
      audience:!!parsed?.audience.length&&permits(previewAccess,'Audience Intelligence')}
    }catch{settings.available=null}
   }
   return settings
  })
  return {ok:true as const,settings}
 }catch(error){return {ok:false as const,message:message(error)}}
}
export async function saveAnalytics(form:FormData){
 try{
  const intent=preferenceIntent(form)
  const scope=await context(form.get('workspace'))
  const {owner,subject}=scope
  const state=openSettings(form.get('state'),scope)
  const args=[owner,state.draftRevision,state.revision]
  if(typeof intent!=='string'){
   if(!state.review||!state.enabled||!reviewedCatalog())throw Object.assign(Error(),{code:'42501'})
   await withWorkspaceReader(workspacePool(),subject,async db=>{
    const access=await requireFeature(db,owner,'Sharing')
    if(access.kind!=='creator'||access.source?.owner!==owner||!await internalEnabled(db,access)||
      !permits(access,'Overview')||intent.performance&&(!permits(access,'Engagement Analytics')||
       state.formatsAllowed&&!permits(access,'Content Analytics'))||intent.audience&&!permits(access,'Audience Intelligence'))
      throw Object.assign(Error(),{code:'42501'})
   })
  }
  const revision=await identityTransaction(subject,async db=>{
   if(typeof intent==='string'){
    return (await db.query('select ccb_private.f69_withdraw($1,$2,$3,$4)::text as revision',[...args,intent])).rows[0].revision
   }
   const access=await requireFeature(db,owner,'Sharing')
   if(access.kind!=='creator'||access.source?.owner!==owner||!access.source.internal||access.source.policy!=='e07.1-internal')throw Error()
   return (await db.query('select ccb_private.f69_save($1,$2,$3,$4,$5,$6,$7,$8)::text as revision',
    [...args,state.notice,state.issued,state.review,intent.performance,intent.audience])).rows[0].revision
  })
  return {ok:true as const,revision:String(revision)}
 }catch(error){return {ok:false as const,message:message(error)}}
}
