import {redirect} from 'next/navigation'
import {agenciesVisible} from '@/lib/release-scope'
import AgentAccessFixture from '@/components/ccb/agent-access-fixture'
import { isolatedFixtures } from '@/lib/foundation/fixture.server'
import { ParticipantLogin } from '@/components/ccb/participant-login'

export default async function Access({searchParams}:{searchParams:Promise<{error?:string}>}) {
  if (!agenciesVisible) redirect('/login')
  if (await isolatedFixtures()) return <AgentAccessFixture/>
  return <ParticipantLogin kind="agent" error={(await searchParams).error}/>
}
