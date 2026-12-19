import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {version} from './provider.ts'

type Env=Readonly<Record<string,string|undefined>>
export const slots=['01','02','03','04'] as const
export function internalEnabled(env:Env){
 return env.CCB_NEW_PROJECT_REF==='xwywyiinrwjelzcwwgyb'&&env.CCB_OLD_PROJECT_REF!==env.CCB_NEW_PROJECT_REF&&
  ![env.CCB_ENVIRONMENT,env.VERCEL_ENV,env.DEPLOYMENT_ENV].some(x=>x&&/^(prod|production)$/i.test(x.trim()))
}
export const hosted=(env:Env)=>!!(env.VERCEL||env.VERCEL_ENV)
export function previewIssue(env:Env){
 if(!internalEnabled(env)||env.VERCEL!=='1'||env.VERCEL_ENV!=='preview'||env.CCB_ENVIRONMENT!=='internal_test'||
    env.VERCEL_GIT_COMMIT_REF!=='internal-preview'||env.CCB_INSTAGRAM_WORKER_ORIGIN||env.CCB_INSTAGRAM_WORKER_SECRET||
    (env.CCB_INSTAGRAM_CONNECTION_MODE??'assigned')!=='assigned'||(env.INSTAGRAM_LOGIN_MODE??'unified')!=='unified')return 'environment'
 if(!env.CCB_INSTAGRAM_WORKER_PASSWORD?.trim())return 'worker'
 if(!/^\d+$/.test(env.INSTAGRAM_APP_ID??'')||!env.INSTAGRAM_APP_SECRET?.trim()||
    (env.INSTAGRAM_API_VERSION||version)!==version)return 'application'
 return null
}

export function assignedPair(slot:typeof slots[number],env:Env){
 const key='INSTAGRAM_TEST_'+slot+'_'
 const account=env[key+'ACCOUNT_ID']?.trim(),token=env[key+'ACCESS_TOKEN']?.trim()
 if(!account||!token||!/^\d{1,40}$/.test(account))return null
 if(slots.some(other=>other!==slot&&(env['INSTAGRAM_TEST_'+other+'_ACCOUNT_ID']?.trim()===account||
     env['INSTAGRAM_TEST_'+other+'_ACCESS_TOKEN']?.trim()===token)))return null
 return {account,token}
}

// An assigned test credential already lives in protected deployment variables.
// Keep only a randomized, authenticated pointer in the existing reference field.
// New assignments and changed tokens require a fresh owner-authorized connection.
const marker='ccba5519ed01'
export const assignedReference=(ref:string)=>ref.startsWith(marker)&&/^[a-f0-9]{64}$/.test(ref)
type Binding={id:string;app:string;token:string;businessId?:string}
function pointer(owner:string,value:Binding,nonce:string){
 if(!owner||!value.businessId||!value.token)throw Error('Assignment unavailable')
 const tag=createHmac('sha256',value.token)
  .update(JSON.stringify(['ccb-ig-assigned-v1',nonce,owner,value.app,value.id,value.businessId])).digest('hex')
 return marker+nonce+tag.slice(0,32)
}
export function createReference(owner:string,value:Binding){
 return pointer(owner,value,randomBytes(10).toString('hex'))
}

export class ReconnectAssignment extends Error {}
type Claim={account:string;app?:string;ref:string;route?:string}
type Lookup=(sql:string,params:unknown[])=>Promise<unknown>
export async function resolveAssignment(task:Claim,env:Env,query:Lookup,verify:(token:string)=>Promise<{businessId:string}>,expectedOwner?:string){
 const unavailable=()=>new ReconnectAssignment('Assignment requires reconnection')
 if(!assignedReference(task.ref)||!internalEnabled(env)||task.route!=='unified-login'||!task.app||task.app!==env.INSTAGRAM_APP_ID||
    (env.CCB_INSTAGRAM_CONNECTION_MODE??'assigned')!=='assigned'||(env.INSTAGRAM_LOGIN_MODE??'unified')!=='unified'||
    (hosted(env)&&(previewIssue(env)||!expectedOwner)))throw unavailable()
 const slot=slots.find(s=>env['INSTAGRAM_TEST_'+s+'_ACCOUNT_ID']?.trim()===task.account)
 const pair=slot&&assignedPair(slot,env)
 if(!pair||/\s|^Bearer/i.test(pair.token))throw unavailable()
 const owner=await query('select ccb_private.p09_slot($1) result',['ccb-demo-creator'+slot])
 if(typeof owner!=='string'||!owner||(expectedOwner&&owner!==expectedOwner))throw unavailable()
 const {businessId}=await verify(pair.token)
 const expected=pointer(owner,{id:task.account,token:pair.token,app:task.app,businessId},task.ref.slice(marker.length,32))
 if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(task.ref,'hex')))throw unavailable()
 return pair.token
}
