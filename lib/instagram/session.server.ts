import 'server-only'
import {serverAuth,verifiedSubject} from '@/lib/foundation/auth.server'
import {digest} from './vault'
import {oauthBinding} from './provider'

export async function sessionProof(state:string,nonce:string){
 const actor=await verifiedSubject()
 if(!actor||!state||!nonce)throw Error('Invalid session')
 const {data}=await (await serverAuth()).auth.getClaims()
 const sid=data?.claims.session_id
 if(!sid||data?.claims.sub!==actor.subject)throw Error('Invalid session')
 const config=oauthBinding(process.env)
 return {sub:actor.subject,hash:digest(JSON.stringify([sid,actor.subject,state,nonce])),config:digest(config.app+'|'+config.redirect)}
}
