import {createCipheriv,createDecipheriv,randomBytes,createHash} from 'node:crypto'
import {categories,preferenceVersion,reportedVersion,distributionVersion,type AnalyticsPreferences,type SharingSettings} from '../portfolio-sharing-controls.ts'

type Scope={subject:string;owner:string;session:string}
type State=Omit<SharingSettings,'state'|'refreshAt'|'canSave'>&{
 notice:string;issued:string;review:string|null;enabled:boolean
}
const local=randomBytes(32)
const statuses=['paused','missing_draft','ineligible','expired','save_required','restricted','authorized']
const number=(v:unknown)=>typeof v==='string'&&/^(0|[1-9]\d{0,18})$/.test(v)&&BigInt(v)<=BigInt('9223372036854775807')
function pair(x:AnalyticsPreferences){
 if(!x||categories.some(key=>typeof x[key]!=='boolean'))throw Error()
 return {performance:x.performance,audience:x.audience}
}
function validate(input:unknown,version:string=preferenceVersion){
 const x=input as State
 if(x?.notice!==version||!number(x.issued)||!number(x.revision)||!number(x.draftRevision)||
  !statuses.includes(x.status)||[x.performanceConflict,x.audienceConflict,x.enabled,x.formatsAllowed].some(v=>typeof v!=='boolean')||
  x.review!==null&&(typeof x.review!=='string'||!/^[a-f0-9]{64}$/.test(x.review))||
  x.expires!==null&&(typeof x.expires!=='string'||!Number.isFinite(Date.parse(x.expires))))throw Error()
 const {notice,issued,review,revision,draftRevision,status,enabled,performanceConflict,audienceConflict,formatsAllowed,expires}=x
 const proposed=pair(x.proposed),authorized=pair(x.authorized),effective=pair(x.effective)
 for(const k of categories)if(effective[k]&&(!enabled||!authorized[k]||!proposed[k]||!expires))throw Error()
 return {notice,issued,review,revision,draftRevision,status,enabled,performanceConflict,audienceConflict,formatsAllowed,expires,proposed,authorized,effective}
}
type PilotProof={issued:string;review:string}
function pilotProof(input:unknown,summary:object):PilotProof|undefined{
 // A malformed or mismatched optional contract must not block withdrawals.
 try{
  const {issued,review,notice,enabled,...other}=validate(input,reportedVersion)
  if(enabled&&review&&notice===reportedVersion&&JSON.stringify(other)===JSON.stringify(summary))
   return {issued,review}
 }catch{return undefined}
}
function key(){
 const secret=process.env.CCB_F05_REVIEW_SECRET
 if(secret&&secret.trim().length>=32)return createHash('sha256').update(secret).digest()
 if(process.env.NODE_ENV==='development'&&!process.env.VERCEL&&!process.env.VERCEL_ENV)return local
 throw Error('Review unavailable')
}
function aad({subject,owner,session}:Scope,version:string){
 if(!subject||!owner||!session)throw Error()
 return Buffer.from(JSON.stringify([version,subject,owner,session]))
}
export function issueSettings(input:unknown,scope:Scope,enabled:boolean,started=Date.now(),reported?:unknown,distributions=false):SharingSettings{
 const data=validate(input)
 const iv=randomBytes(12)
 const cipher=createCipheriv('aes-256-gcm',key(),iv)
 const {issued,notice,review,enabled:open,...summary}=data
 const canSave=!!(enabled&&open&&review)
 // Retain the base proof for Performance alone. Never derive the new
 // approval from a 69 proof. Only SQL can issue a usable pilot review.
 const pilot=canSave&&reported?pilotProof(reported,summary):undefined
 const distributionNotice=canSave&&distributions?distributionVersion:undefined
 cipher.setAAD(aad(scope,distributionNotice??(pilot?reportedVersion:preferenceVersion)))
 // SQL separately validates issued against its own clock. Bind a conservative
 // local deadline too, so a slightly faster database never blocks an immediate Save.
 const reviewedAt=Math.min(Math.floor(started/1000),Number(issued),Number(pilot?.issued??issued))
 const encrypted=cipher.update(JSON.stringify({...data,pilot,reviewedAt,review:canSave?review:null}))
 const state=Buffer.concat([iv,encrypted,cipher.final(),cipher.getAuthTag()]).toString('base64url')
 if(!enabled||!open){
  summary.status='paused'
  summary.effective={performance:false,audience:false}
 }
 return {...summary,...(distributionNotice?{distributionNotice}:{}),...(pilot?{reportedNotice:reportedVersion}:{}),canSave,state,refreshAt:(reviewedAt+270)*1000}
}
export function openSettings(value:unknown,scope:Scope,version:unknown=preferenceVersion){
 if(version!==preferenceVersion&&version!==reportedVersion&&version!==distributionVersion)throw Error()
 if(typeof value!=='string'||value.length>4096||!/^[A-Za-z0-9_-]+$/.test(value))throw Error()
 const bytes=Buffer.from(value,'base64url')
 const cipher=createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12))
 cipher.setAAD(aad(scope,version))
 cipher.setAuthTag(bytes.subarray(-16))
 const plain=Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()])
 const decoded=JSON.parse(plain.toString())
 const state=validate(decoded)
 const age=Math.floor(Date.now()/1000)-Math.min(decoded.reviewedAt??Number(state.issued),Number(state.issued))
 if(age<0||age>=300)throw Object.assign(Error(),{code:'40001'})
 const pilot=decoded.pilot as PilotProof|undefined
 if(version!==distributionVersion&&(version===reportedVersion)!==!!pilot)throw Error()
 if(pilot&&(!number(pilot.issued)||typeof pilot.review!=='string'||!/^[a-f0-9]{64}$/.test(pilot.review)))throw Error()
 return pilot?{...state,pilot}:state
}
