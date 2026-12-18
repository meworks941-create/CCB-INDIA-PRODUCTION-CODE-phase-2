import { WorkspaceEntry } from '@/components/ccb/workspace-entry'
import { VerifiedWorkspace } from '@/components/ccb/verified-workspace'
import { isolatedFixtures } from '@/lib/foundation/fixture.server'
import { redirect } from 'next/navigation'

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  if (await isolatedFixtures()) return <WorkspaceEntry/>
  const params = await searchParams
  if (params['sign-in']) redirect('/login')
  const single = (value: string|string[]|undefined) => Array.isArray(value) ? 'invalid' : value
  return <VerifiedWorkspace participant={single(params.participant)} kind={single(params.workspace)} view={single(params.page ?? params.view)} status={single(params.profile)}/>
}
