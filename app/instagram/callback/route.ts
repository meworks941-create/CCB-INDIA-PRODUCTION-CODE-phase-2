import {NextRequest,NextResponse} from 'next/server'
import {internalEnabled} from '@/lib/instagram/internal.server'
import {sessionProof} from '@/lib/instagram/session.server'
import {instagramClient} from '@/lib/instagram/transport'
import {oauthConfig} from '@/lib/instagram/provider'
import {bind} from '@/lib/instagram/worker'
import {identityTransaction} from '@/lib/foundation/profile.server'
import {workspaceHref} from '@/lib/foundation/workspace-navigation'

export async function GET(request:NextRequest){
 const fail=()=>new NextResponse('Instagram authorization could not be completed. Return to your workspace and reconnect.',{status:400,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}})
 try{
  if(internalEnabled(process.env))return fail()
  const config=oauthConfig(process.env)
  if(request.nextUrl.origin!==new URL(config.redirect).origin)return fail()
  const params=request.nextUrl.searchParams,code=params.get('code'),state=params.get('state')
  if(!state||!code||!/^\w{64}$/.test(state)||code.length>4096||params.getAll('code').length!==1||params.getAll('state').length!==1)return fail()
  const proof=await sessionProof(state,request.cookies.get('__Host-ccb-ig')?.value??'')
  const owner=await identityTransaction(proof.sub,async db=>(await db.query('select ccb_private.p09_consume($1,$2) owner',[proof.hash,proof.config])).rows[0].owner)
  const identity=await instagramClient().exchange(process.env,code)
  await bind(owner,identity,proof.hash)
  const response=NextResponse.redirect(new URL(workspaceHref(owner),config.redirect),303)
  response.headers.set('Referrer-Policy','no-referrer')
  response.headers.set('Cache-Control','no-store')
  response.cookies.set('__Host-ccb-ig','',{path:'/',secure:true,maxAge:0})
  return response
 }catch{return fail()}
}
