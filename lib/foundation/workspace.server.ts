import 'server-only'
import { verifiedSubject } from './auth.server'
import {accessFor,permits} from '../instagram/access'
import { authenticatedPage } from './workspace-navigation'
import { workspacePool, workspaceContext, withWorkspaceReader } from './reader'

export async function currentWorkspace(participant?: string, kind?: string, requestedPage?:string) {
  const actor = await verifiedSubject()
  if (!actor) return { state: 'signed-out' } as const
  try {
    const context = await withWorkspaceReader(workspacePool(), actor.subject, async db => {
      const context=await workspaceContext(db,participant,kind)
      if(!context)return null
      const profile=(await db.query('select display_name,description,location,category,professional_url,revision::text from ccb_private.professional_profiles where participant_id=$1',[context.current.participant_id])).rows[0]
      const page=authenticatedPage(context.current.kind,requestedPage)
      const access=await accessFor(db,context.current.participant_id)
      return {...context,profile:profile??null,page:permits(access,page)?page:'Subscription'}
    })
    return context ? {state: 'ready',context:{current:context.current,choices:context.choices,profile:context.profile,page:context.page,access:context.access}} as const : {state: 'denied'} as const
  } catch { return {state:'unavailable'} as const }
}
