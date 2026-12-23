import {internalRuntime} from '../finance/access.ts'
import {definition,developmentConfiguration as plans,pageIndex} from '../entitlements/catalog.ts'
import {previewGrants} from '../portfolio-sharing-controls.ts'
import {isPortfolioMetric,type PortfolioMetricId} from '../portfolio-disclosure.ts'

export const recipientTypes=['brand','agent'] as const
export type Recipient=typeof recipientTypes[number]
export const recipient=(s:unknown):s is Recipient=>s==='brand'||s==='agent'
export const policy68='internal-directory-v1'

// Server runtime only. This switch cannot confer access without the 69
// workspace and origin checks and a separately authorized 70A projection.
export function reportedEnabled(env:NodeJS.ProcessEnv){
 return env.CCB_F05_AUDIENCE_70A==='1'&&env.CCB_F05_INTERNAL_DIRECTORY_69==='1'
}

export function reviewedCatalog(){
 const creator={'Overview':'FUN-001','Engagement Analytics':'CR04','Audience Intelligence':'FUN-003','Content Analytics':'FUN-004'} as const
 if(pageIndex.creator.get('Sharing')!=='FUN-044'||definition('FUN-044').kind!=='protected')return false
 for(const [page,id] of Object.entries(creator)){
  const item=plans.creator[id]
  if(pageIndex.creator.get(page)!==id||!item?.free||!item.pro||definition(id).kind!=='commercial'||definition(id).dependencies.length)return false
 }
 return recipientTypes.every(role=>pageIndex[role].get('Discover Creators')==='FUN-021'&&
  plans[role]['FUN-021']?.free&&plans[role]['FUN-021'].pro&&definition('FUN-021').kind==='commercial'&&!definition('FUN-021').dependencies.length)
}

export function internalHostIssue(env:NodeJS.ProcessEnv,branch:string|undefined,headers:Pick<Headers,'get'>){
 if(!internalRuntime(env)||env.CCB_ENVIRONMENT!=='internal_test'||branch!=='internal-preview'||
   env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/,'')!=='https://xwywyiinrwjelzcwwgyb.supabase.co')return 'environment'
 const host=headers.get('host')?.toLowerCase()
 if(!host||headers.get('x-forwarded-host')&&headers.get('x-forwarded-host')!==host)return 'origin'
 if(env.VERCEL||env.VERCEL_ENV){
  if(env.VERCEL!=='1'||env.VERCEL_ENV!=='preview'||env.VERCEL_GIT_COMMIT_REF!==branch)return 'environment'
  const alias=env.VERCEL_BRANCH_URL?.toLowerCase()
  if(!alias||!/^[a-z0-9-]+\.vercel\.app$/.test(alias)||
     env.CCB_F05_PROTECTED_PREVIEW_HOST?.toLowerCase()!==alias)return 'configuration'
  if(headers.get('x-forwarded-proto')!=='https'||headers.get('origin')!=='https://'+host)return 'origin'
  if(host===alias)return null
  // Trust only Vercel's exact generated hostname for this protected Preview build.
  const deployment=env.VERCEL_URL?.toLowerCase()
  return deployment && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/.test(deployment) &&
   host===deployment ? null : 'address'
 }
 if(env.NODE_ENV!=='development'||env.DEPLOYMENT_ENV)return 'environment'
 return /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host)&&headers.get('origin')==='http://'+host?null:'origin'
}
export function internalHost(...args:Parameters<typeof internalHostIssue>){
 return internalHostIssue(...args)===null
}

const supported=new Set(['reach','views','interactions','engagementPerReach','likes','comments','shares','saves',
 'followers','formatViews','audienceAges','audienceCities','audienceCountries'])
export function releaseKeys(initial:string[],permits:(feature:string)=>boolean):PortfolioMetricId[]{
 if(!permits('Sharing')||!permits('Overview'))return []
 const saved=new Set(initial.filter(isPortfolioMetric))
 const available=previewGrants(saved,permits)
 const keys=[...available].filter(id=>supported.has(id)&&
  !(available.has('interactions')&&['likes','comments','saves','shares'].includes(id))&&
  !(saved.has('followers')&&id.startsWith('audience'))&&
  !(saved.has('contentViews')&&id==='formatViews'))
 return keys.sort()
}

export type RecipientState={revision:string;current:boolean;expires:string|null;keys:PortfolioMetricId[];handle:boolean}
export type OwnerState={policy:string;binding:string|null;recipients:Record<Recipient,RecipientState>}
export function ownerState(input:unknown):OwnerState{
 const data=input as OwnerState
 if(data?.policy!==policy68||data.binding!==null&&(typeof data.binding!=='string'||!/^[a-f0-9]{64}$/.test(data.binding)))throw Error()
 for(const recipient of recipientTypes){
  const r=data.recipients?.[recipient]
  if(!r||typeof r.revision!=='string'||!/^(0|[1-9]\d{0,18})$/.test(r.revision)||typeof r.current!=='boolean'||
    typeof r.handle!=='boolean'||!Array.isArray(r.keys)||!r.keys.every(id=>supported.has(id))||
    r.expires!==null&&!Number.isFinite(Date.parse(r.expires))||r.current&&(!data.binding||!r.expires||!r.keys.length))throw Error()
 }
 return data
}
