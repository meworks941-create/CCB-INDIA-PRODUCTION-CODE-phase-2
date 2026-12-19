import {NextRequest,NextResponse} from 'next/server'
import {internalEnabled} from '@/lib/instagram/internal.server'
import {sessionProof} from '@/lib/instagram/session.server'
import {instagramClient} from '@/lib/instagram/transport'
import {oauthBinding} from '@/lib/instagram/provider'
import {relay,relayOrigin} from '@/lib/instagram/relay'
import {bind} from '@/lib/instagram/worker'
import {identityTransaction} from '@/lib/foundation/profile.server'
import {workspaceHref} from '@/lib/foundation/workspace-navigation'

export async function GET(request:NextRequest){
 const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}
 const fail=()=>new NextResponse('Unable to verify Instagram authorization. Return to your workspace and try again.',{status:400,headers})
 try{
  if(!internalEnabled(process.env)||process.env.CCB_INSTAGRAM_CONNECTION_MODE!=='oauth')return fail()
  const config=oauthBinding(process.env)
  if(request.nextUrl.origin!==new URL(config.redirect).origin)return fail()
  const params=request.nextUrl.searchParams,code=params.get('code'),state=params.get('state')
  if(!state||!/^[a-f0-9]{64}$/.test(state)||params.getAll('state').length!==1)return fail()
  const proof=await sessionProof(state,request.cookies.get('__Host-ccb-ig')?.value??'')
  const owner=await identityTransaction(proof.sub,async db=>(await db.query('select ccb_private.p09_consume($1,$2) owner',[proof.hash,proof.config])).rows[0].owner)
  const back=(result?:'failed'|'cancelled')=>{
   const url=new URL(workspaceHref(owner),config.redirect)
   if(result)url.searchParams.set('instagram',result)
   const response=NextResponse.redirect(url,{status:303,headers})
   response.cookies.set('__Host-ccb-ig','',{path:'/',secure:true,httpOnly:true,sameSite:'lax',maxAge:0})
   return response
  }
  if(params.get('error')==='access_denied')return back('cancelled')
  if(params.has('error')||!code||code.length>4096||params.getAll('code').length!==1)return back('failed')
  try{
   if(relayOrigin(process.env)){
    await relay({op:'connect',owner,code,attempt:proof.hash,app:config.app,redirect:config.redirect})
   }else{
    if(process.env.VERCEL)return back('failed')
    const identity=await instagramClient().exchange(process.env,code)
    await bind(owner,identity,proof.hash)
   }
   return back()
  }catch{return back('failed')}
 }catch{return fail()}
}
