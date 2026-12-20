import 'server-only'
import { verifiedSubject } from './auth.server'
import { internalRuntime } from '../finance/access'
import {accessFor,permits} from '../instagram/access'
import { authenticatedPage } from './workspace-navigation'
import { workspacePool, workspaceContext, withWorkspaceReader } from './reader'

export async function currentWorkspace(participant?: string, kind?: string, requestedPage?:string) {
  let stage = 'session'
  try {
    const actor = await verifiedSubject(true)
    if (!actor) return { state: 'signed-out' } as const
    stage = 'connection'
    return await withWorkspaceReader(workspacePool(), actor.subject, async db => {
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
  } catch (error) {
    // Never log SQL, connection strings, claims, participant IDs or raw errors.
    const code = error instanceof Error && 'code' in error ? error.code : undefined
    const known = ['28P01','28000','42501','53300','57014','08006','ENOTFOUND','ECONNREFUSED','ECONNRESET','ETIMEDOUT','UNABLE_TO_VERIFY_LEAF_SIGNATURE','SELF_SIGNED_CERT_IN_CHAIN']
    console.error('[CCB] Workspace resolution failed', {stage, code: typeof code === 'string' && known.includes(code) ? code : 'unavailable'})
    return {state:'unavailable'} as const
  }
}
