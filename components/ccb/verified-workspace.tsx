import { redirect } from 'next/navigation'
import { currentWorkspace } from '@/lib/foundation/workspace.server'
import { AccountAuthLayout } from './account-entry'
import { signOut } from '@/app/login/actions'
import { Button } from '@/components/ui/button'

import { IdentityWorkspace } from './identity-workspace'
import {operationStatus} from '@/app/notifications/actions'
import {adminQueue} from '@/app/finance/actions'
import { casesPage } from '@/app/commercial/actions'

export async function VerifiedWorkspace({participant, kind,view,status}:{participant?:string;kind?:string;view?:string;status?:string}) {
  const result = await currentWorkspace(participant,kind,view)
  if (result.state === 'signed-out') redirect('/login')
  if (result.state==='ready')return <IdentityWorkspace key={result.context.current.participant_id} context={result.context} status={status}/>
  if (result.state==='denied' && (await casesPage(null,null)).ok)redirect('/demo-admin/moderation')
  if(result.state==='denied'&&(await adminQueue()).ok)redirect('/demo-admin/finance')
  if(result.state==='denied'&&await operationStatus())redirect('/demo-admin/operations')
  const [title, description] = {
    restricted: ['Internal workspace access is restricted', 'Your account has access to this workspace. Open the protected Preview link from your team and sign in there.'],
    unavailable: ['Workspace temporarily unavailable', 'You are signed in. We could not load your workspace. Please try again.'],
    denied: ['Workspace access unavailable', 'This account has no eligible membership for the requested workspace. Check that you chose the right account type.'],
  }[result.state]
  return <AccountAuthLayout role="Account" title={title} description={description}>
    {result.state === 'unavailable' && <a href="">Try again</a>}
    {result.state === 'denied' && <a href="/brand-verification">Brand access requests</a>}
    <form action={signOut}><Button type="submit">Sign out</Button></form>
  </AccountAuthLayout>
}
