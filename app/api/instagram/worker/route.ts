import {internalEnabled,acquireInternal} from '@/lib/instagram/internal.server'
import {verifyWork} from '@/lib/instagram/relay'
import {oauthConfig,ProviderError} from '@/lib/instagram/provider'
import {bind,workerQuery} from '@/lib/instagram/worker'
import {instagramClient} from '@/lib/instagram/transport'
import {destroyToken} from '@/lib/instagram/vault'

export const runtime='nodejs'
const reply=(status:number)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})

// This endpoint only runs on the existing private, persistent Node worker.
// A successful bind additionally consumes a single-use, owner-scoped DB attempt.
export async function POST(request:Request){
 const env=process.env
 if(env.VERCEL||!internalEnabled(env)||env.CCB_INSTAGRAM_WORKER_ORIGIN||!env.CCB_INSTAGRAM_WORKER_SECRET)return reply(404)
 const length=Number(request.headers.get('content-length'))
 if(!Number.isSafeInteger(length)||length<1||length>10000||request.headers.get('content-type')!=='application/json')return reply(400)
 try{
  const work=verifyWork(await request.text(),env.CCB_INSTAGRAM_WORKER_SECRET,request.headers.get('x-ccb-time')??'',request.headers.get('x-ccb-signature')??'',Date.now())
  if(!work)return reply(403)
  if(work.op==='retire'){await destroyToken(work.ref);return reply(204)}
  if(work.app!==env.INSTAGRAM_APP_ID)return reply(403)
  if(work.op==='connect'){
   if(env.CCB_INSTAGRAM_CONNECTION_MODE!=='oauth'||oauthConfig(env).redirect!==work.redirect)return reply(403)
   const identity=await instagramClient().exchange(env,work.code)
   await bind(work.owner,identity,work.attempt)
  }else{
   if(!['assigned',undefined].includes(env.CCB_INSTAGRAM_CONNECTION_MODE)||work.login!==(env.INSTAGRAM_LOGIN_MODE??'unified'))return reply(403)
   const identity=await acquireInternal(work.owner,env,workerQuery,instagramClient())
   if(!identity)return reply(409)
   await bind(work.owner,identity,work.attempt)
  }
  return reply(204)
 }catch(error){
  if(error instanceof ProviderError){
   if(error.kind==='expired'||error.kind==='invalid')return reply(422)
   if(error.kind==='permission-denied')return reply(424)
   if(error.kind==='rate-limited')return reply(429)
  }
  return reply(502)
 }
}
