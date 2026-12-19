import 'server-only'
import {readFile} from 'node:fs/promises'
import {parseEnv} from 'node:util'
import {slots,assertInstagramEvidence,readInstagramSettings} from '../foundation/instagram.server.ts'
import {UnifiedInstagram} from './unified.ts'
import {instagramClient,metaTransport} from './transport.ts'
import {Instagram,ProviderError,version} from './provider.ts'
import {bind,runFirstPage,workerQuery,type SyncScope} from './worker.ts'

type Env=NodeJS.ProcessEnv
type Query=typeof workerQuery
const prefix=(slot:string)=>'INSTAGRAM_TEST_'+slot+'_'
const configuration='Instagram configuration required. Set the assigned Instagram account ID and access token for this Creator and verify the Meta app ID and secret in .env.local, then restart the server and retry.'
export const syncMessages={
 configuration,
 expired:'The Instagram token expired. Replace the server-side test token and restart the server, then retry.',
 invalid:'Instagram rejected this credential. Check the test authorization and reconnect.',
 unparseable:'Instagram could not read the token. Check the login route and the assigned test token.',
 revoked:'Instagram access was removed. Authorize the app again and reconnect.',
 account:'Check the assigned professional account and Instagram user ID.',
 issuer:'The token belongs to a different app. Check the configured app ID and secret.',
 inspection:'Instagram could not confirm the credential details. Check app authorization.',
 format:'Check the server token for spaces or an Authorization prefix.',
 stale:'The server configuration differs from .env.local. Check environment overrides and restart the server.',
 short:'This short-lived token needs a matching Instagram app ID and secret for exchange.',
 'permission-denied':'Instagram permissions are missing or incompatible. Check profile and insights access, update the server token and retry.',
 'rate-limited':'Instagram is limiting requests. Wait a few minutes before retrying.',
 unsupported:'This Instagram request is unsupported. Check the API version and account type.',
 temporary:'Instagram sync could not finish. Check the connection and retry.',
 running:'Sync in progress. New measurements will appear as they arrive.',
 partial:'Some insights are unavailable. Check Instagram permissions before retrying.',
 complete:'Instagram sync complete.',
 idle:'No new sync page is due. Recent requests are combined for up to 15 minutes.'
} as const
export function syncFailure(e:unknown){
 if(e instanceof ProviderError&&e.reason)return syncMessages[e.reason]
 return e instanceof ProviderError&&Object.hasOwn(syncMessages,e.kind)?syncMessages[e.kind]:syncMessages.temporary
}

export function internalEnabled(env:Env){
 return env.CCB_NEW_PROJECT_REF==='xwywyiinrwjelzcwwgyb'&&env.CCB_OLD_PROJECT_REF!==env.CCB_NEW_PROJECT_REF&&
  ![env.CCB_ENVIRONMENT,env.VERCEL_ENV,env.DEPLOYMENT_ENV].some(x=>x&&/^(prod|production)$/i.test(x.trim()))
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
 const key=prefix(slot)
 let token=env[key+'ACCESS_TOKEN']!.trim()
 if(/\s|^Bearer/i.test(token))throw new ProviderError('invalid',undefined,{reason:'format'})
 if(env===process.env&&env.VERCEL!=='1'){
  const file=await readFile(/* turbopackIgnore: true */ '.env.local','utf8').catch(()=>null)
  if(file){
   const local=parseEnv(file)
   const match=[key+'ACCESS_TOKEN',key+'ACCOUNT_ID','INSTAGRAM_APP_ID'].every(k=>local[k]===undefined||env[k]?.trim()===local[k]?.trim())
   console.info('[instagram-sync]',JSON.stringify({stage:'runtime-configuration',matchesFile:match}))
   if(!match)throw new ProviderError('invalid',undefined,{reason:'stale'})
  }
 }
 if(env.INSTAGRAM_LOGIN_MODE==='unified'||env===process.env&&!env.INSTAGRAM_LOGIN_MODE){
  if(!env.INSTAGRAM_APP_ID||!env.INSTAGRAM_APP_SECRET)return null
  const client=new UnifiedInstagram(metaTransport,env[key+'ACCOUNT_ID']!.trim(),env.INSTAGRAM_APP_ID??'',env.INSTAGRAM_APP_SECRET??'',api.observe)
  const evidence=await client.verify(token)
  const profile=await client.identity(token)
  return {...profile,...evidence,token}
 }
 if(env.INSTAGRAM_LOGIN_MODE&&env.INSTAGRAM_LOGIN_MODE!=='instagram')throw new ProviderError('invalid',undefined,{reason:'issuer'})
 let identity=await api.inspect(token)
 const app=env.INSTAGRAM_APP_ID?.trim()||identity.appId
 const validate=()=>{
  if(app!==identity.appId)throw new ProviderError('invalid',undefined,{reason:'issuer'})
  try{assertInstagramEvidence(identity,app,env[key+'ACCOUNT_ID']!.trim())}catch{throw new ProviderError('invalid',undefined,{reason:'account'})}
 }
 validate()
 if(identity.short){
  if(!env.INSTAGRAM_APP_SECRET||!env.INSTAGRAM_APP_ID)throw new ProviderError('invalid',undefined,{reason:'short'})
  token=(await api.extend(token,env.INSTAGRAM_APP_SECRET)).token
  identity=await api.inspect(token)
  validate()
  if(identity.short)throw new ProviderError('invalid',undefined,{reason:'short'})
 }
 return {id:identity.id,handle:identity.handle,kind:identity.kind,token,app,expiresAt:identity.expiresAt}
}

const connecting=new Set<string>()
export async function requestSync(owner:string,authorize:(app:string)=>Promise<string|null>,schedule:(scope:SyncScope)=>void,progress?:(stage:string,result:string,elapsedMs:number)=>void,attempt?:string){
 if(connecting.has(owner))return syncMessages.running
 connecting.add(owner)
 try{
 const started=performance.now(),mark=(stage:string,result='ok')=>progress?.(stage,result,Math.round(performance.now()-started))
 mark('credential-resolution','started')
 const credential=await acquireInternal(owner,process.env,workerQuery,instagramClient(event=>console.info('[instagram-sync]',JSON.stringify({stage:'credential-check',attempt,...event}))))
 mark('credential-resolution',credential?'verified':'unavailable')
 if(!credential)return syncMessages.configuration
 const proof=await authorize(credential.app)
 mark('authorization')
 const job=await bind(owner,credential,proof)
 mark('job-created',job)
 const scope={job,account:credential.id}
 const result=await runFirstPage(scope,credential)
 if(!result){mark('first-page','idle');return syncMessages.idle}
 if('error' in result){mark('first-page',result.error);return syncMessages[result.error]}
 mark('first-page',result.permission?'permission-denied':result.partial?'partial':result.more?'continuing':'complete')
 if(result.more){schedule(scope);mark('background-continuation','scheduled')}
 return result.permission?syncMessages['permission-denied']:result.more?syncMessages.running:result.partial?syncMessages.partial:syncMessages.complete
 }finally{connecting.delete(owner)}
}

