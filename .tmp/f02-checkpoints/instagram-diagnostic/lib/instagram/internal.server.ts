import 'server-only'
import {slots,assertInstagramEvidence,readInstagramSettings} from '../foundation/instagram.server.ts'
import {instagramClient} from './transport.ts'
import {Instagram,ProviderError,version} from './provider.ts'
import {bind,runFirstPage,workerQuery,type SyncScope} from './worker.ts'

type Env=NodeJS.ProcessEnv
type Query=typeof workerQuery
const prefix=(slot:string)=>'INSTAGRAM_TEST_'+slot+'_'
const configuration='Instagram configuration required. Set the assigned Instagram account ID and access token for this Creator in .env.local, then restart the server and retry.'
export const syncMessages={
 configuration,
 expired:'The Instagram token expired. Replace the server-side test token and restart the server, then retry.',
 invalid:'Instagram could not verify this account and token. Check the assigned account and app, then retry.',
 'permission-denied':'Instagram permissions are missing or incompatible. Authorize only profile and insights access, update the server token and retry.',
 'rate-limited':'Instagram is limiting requests. Wait a few minutes before retrying.',
 unsupported:'This Instagram request is unsupported. Check the API version and account type.',
 temporary:'Instagram sync could not finish. Check the connection and retry.',
 running:'Sync in progress. New measurements will appear as they arrive.',
 partial:'Some insights are unavailable. Check Instagram permissions before retrying.',
 complete:'Instagram sync complete.',
 idle:'No new sync page is due. Recent requests are combined for up to 15 minutes.'
} as const
export function syncFailure(e:unknown){
 return e instanceof ProviderError&&Object.hasOwn(syncMessages,e.kind)?syncMessages[e.kind]:syncMessages.temporary
}

export function internalEnabled(env:Env){
 return env.CCB_NEW_PROJECT_REF==='xwywyiinrwjelzcwwgyb'&&env.CCB_OLD_PROJECT_REF!==env.CCB_NEW_PROJECT_REF&&
  ![env.CCB_ENVIRONMENT,env.VERCEL_ENV,env.DEPLOYMENT_ENV].some(x=>x&&/^(prod|production)$/i.test(x))
}

// Resolve a public CCB ID on the trusted server. No slot number, credential,
// external ID, consent or identity supplied by a browser participates here.
export async function slotFor(owner:string,env:Env,query:Query){
 if(!internalEnabled(env)||env.INSTAGRAM_API_VERSION&&env.INSTAGRAM_API_VERSION!==version)return null
 if(!slots.some(s=>env[prefix(s)+'ACCOUNT_ID']?.trim()&&env[prefix(s)+'ACCESS_TOKEN']?.trim()))return null
 const mapped=slots.map(s=>'ccb-demo-creator'+s)
 const label=await query('select label as result from unnest($1::text[]) label where ccb_private.p09_slot(label)=$2 limit 1',[mapped,owner])
 const index=mapped.indexOf(label)
 if(index<0||!label||mapped.lastIndexOf(label)!==index)return null
 const slot=slots[index],key=prefix(slot)
 const account=env[key+'ACCOUNT_ID']?.trim(),token=env[key+'ACCESS_TOKEN']?.trim()
 if(!account||!token||!/^\d{1,40}$/.test(account))return null
 // An incomplete unrelated slot cannot disable a correctly configured Creator.
 if(slots.some(other=>other!==slot&&(env[prefix(other)+'ACCOUNT_ID']?.trim()===account||env[prefix(other)+'ACCESS_TOKEN']?.trim()===token)))return null
 try{
  const selected=readInstagramSettings({INSTAGRAM_APP_ID:env.INSTAGRAM_APP_ID,INSTAGRAM_API_VERSION:env.INSTAGRAM_API_VERSION,
    [key+'ACCOUNT_ID']:account,[key+'ACCESS_TOKEN']:token})
  if(selected.accounts.get(slot)?.creatorHandle!==label)return null
 }catch{return null}
 return slot
}
export async function configuredFor(owner:string){
 if(!internalEnabled(process.env)||!slots.some(s=>process.env[prefix(s)+'ACCOUNT_ID']))return false
 return !!(await slotFor(owner,process.env,workerQuery))
}
export async function acquireInternal(owner:string,env:Env,query:Query,api:Instagram){
 const slot=await slotFor(owner,env,query)
 if(!slot)return null
 const key=prefix(slot),token=env[key+'ACCESS_TOKEN']!.trim()
 const identity=await api.inspect(token)
 const app=env.INSTAGRAM_APP_ID?.trim()||identity.appId
 try{assertInstagramEvidence(identity,app,env[key+'ACCOUNT_ID']!.trim())}catch{throw new ProviderError('invalid')}
 return {id:identity.id,handle:identity.handle,kind:identity.kind,token,app,expiresAt:identity.expiresAt}
}

export async function requestSync(owner:string,authorize:(app:string)=>Promise<string|null>,schedule:(scope:SyncScope)=>void,progress?:(stage:string,result:string,elapsedMs:number)=>void){
 const started=performance.now(),mark=(stage:string,result='ok')=>progress?.(stage,result,Math.round(performance.now()-started))
 mark('credential-resolution','started')
 const credential=await acquireInternal(owner,process.env,workerQuery,instagramClient())
 mark('credential-resolution',credential?'verified':'unavailable')
 if(!credential)return syncMessages.configuration
 const proof=await authorize(credential.app)
 mark('authorization')
 const job=await bind(owner,credential,proof)
 mark('job-created')
 const scope={job,account:credential.id}
 const result=await runFirstPage(scope,credential)
 if(!result){mark('first-page','idle');return syncMessages.idle}
 if('error' in result){mark('first-page',result.error);return syncMessages[result.error]}
 mark('first-page',result.permission?'permission-denied':result.partial?'partial':result.more?'continuing':'complete')
 if(result.more){schedule(scope);mark('background-continuation','scheduled')}
 return result.permission?syncMessages['permission-denied']:result.more?syncMessages.running:result.partial?syncMessages.partial:syncMessages.complete
}

