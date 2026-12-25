import 'server-only'
import { verifiedSubject } from './auth.server'
import { internalRuntime } from '../finance/access'
import {accessFor,permits} from '../instagram/access'
import { authenticatedPage } from './workspace-navigation'
import { transient,reason,workspacePool, workspaceContext, withWorkspaceReader } from './reader'

export async function currentWorkspace(participant?: string, kind?: string, requestedPage?:string) {
  let stage = 'session'
  try {
    const actor = await verifiedSubject(true)
    if (!actor) return { state: 'signed-out' } as const
    const read=()=>withWorkspaceReader(workspacePool(), actor.subject, async db => {
      stage = 'membership'
      const context=await workspaceContext(db,participant,kind)
      if (!context) return {state:'denied'} as const
      // A valid membership does not authorize the internal entitlement policy
      // on Production. Keep accessFor's independent server-action guard intact.
      if (!internalRuntime(process.env)) return {state:'restricted'} as const
      stage = 'entitlements'
      const access=await accessFor(db,context.current.participant_id)
      const page=authenticatedPage(context.current.kind,requestedPage)
      const permittedPage = permits(access,page) ? page : 'Subscription'
      stage = 'profile'
      const profile=(await db.query('select display_name,description,location,category,professional_url,revision::text from ccb_private.professional_profiles where participant_id=$1',[context.current.participant_id])).rows[0]
      stage = 'transaction'
      return {state:'ready',context:{current:context.current,choices:context.choices,profile:profile??null,page:permittedPage,access:context.access}} as const
    })
    stage='connection'
    try{return await read()}catch(error){
      // A fresh read-only transaction rechecks membership and scope. Never
      // retry a rejected permission, a statement cancellation or any writer.
      const code=reason(error)
      if(!transient.includes(code))throw error
      console.warn('[CCB] Workspace read interrupted stage='+stage+' code='+code+' retry=1')
      stage='connection'
      return await read()
    }
  } catch (error) {
    // Never log SQL, connection strings, claims, participant IDs or raw errors.
    const code=reason(error)
    if(code==='auth-unreachable'||transient.includes(code)){
      console.warn('[CCB] Workspace verification interrupted stage='+stage+' code='+code)
      return {state:'unavailable',reconnect:true} as const
    }
    console.error('[CCB] Workspace resolution failed stage='+stage+' code='+code)
    return {state:'unavailable'} as const
  }
}
