import {createHmac, timingSafeEqual} from 'node:crypto'

// Server-to-server only. The worker retains the vault key, provider credentials
// and database worker password. No endpoint accepts an arbitrary URL or SQL.
export type WorkerRequest =
 | {op:'connect';owner:string;attempt:string;code:string;app:string;redirect:string}
 | {op:'assigned';owner:string;attempt:string;app:string;login:string}
 | {op:'retire';ref:string}

type Env = Readonly<Record<string,string|undefined>>
const hex=/^[a-f0-9]{64}$/
export function relayOrigin(env:Env){
 if(!env.CCB_INSTAGRAM_WORKER_ORIGIN)return null
 const url=new URL(env.CCB_INSTAGRAM_WORKER_ORIGIN)
 if(url.protocol!=='https:'||url.origin!==env.CCB_INSTAGRAM_WORKER_ORIGIN||!hex.test(env.CCB_INSTAGRAM_WORKER_SECRET??''))
  throw Error('Invalid Instagram worker configuration')
 return url.origin
}
export function signWork(body:string,secret:string,at:number){
 if(!hex.test(secret))throw Error('Worker authentication unavailable')
 return createHmac('sha256',Buffer.from(secret,'hex')).update('ccb-ig-v1\n'+at+'\n'+body).digest('hex')
}
export function verifyWork(body:string,secret:string,stamp:string,signature:string,now:number):WorkerRequest|null{
 if(!hex.test(secret)||!hex.test(signature)||!/^\d{13}$/.test(stamp)||Math.abs(now-Number(stamp))>60000||Buffer.byteLength(body)>10000)return null
 if(!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(signWork(body,secret,Number(stamp)),'hex')))return null
 try{
  const data=JSON.parse(body)
  if(data.op==='retire')return typeof data.ref==='string'&&hex.test(data.ref)?data:null
  if(typeof data.owner!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(data.owner)||
     typeof data.attempt!=='string'||!hex.test(data.attempt)||typeof data.app!=='string'||!/^\d+$/.test(data.app))return null
  if(data.op==='assigned'&&['unified','instagram'].includes(data.login))return data
  if(data.op==='connect'&&typeof data.code==='string'&&data.code.length>0&&data.code.length<=4096&&typeof data.redirect==='string')return data
 }catch{}
 return null
}

// Only carry coarse, actionable failure classes back to the authenticated UI.
export class WorkerFailure extends Error {
 readonly status:number
 constructor(status:number){super('Instagram worker declined request');this.status=status}
}

export async function relay(work:WorkerRequest){
 const origin=relayOrigin(process.env)
 if(!origin)throw Error('Instagram worker unavailable')
 const body=JSON.stringify(work),at=Date.now()
 const response=await fetch(origin+'/api/instagram/worker',{method:'POST',body,cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json','X-CCB-Time':String(at),'X-CCB-Signature':signWork(body,process.env.CCB_INSTAGRAM_WORKER_SECRET!,at)},
  signal:AbortSignal.timeout(35000)})
 if(response.status!==204)throw new WorkerFailure(response.status)
}
