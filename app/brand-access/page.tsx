import { ApplicantAccess } from '@/components/trust-access/applicant'
import { isolatedFixtures } from '@/lib/foundation/fixture.server'
import { ParticipantLogin } from '@/components/ccb/participant-login'

export default async function Access({searchParams}:{searchParams:Promise<{error?:string}>}) {
  if (await isolatedFixtures()) return <ApplicantAccess/>
  return <ParticipantLogin kind="brand" error={(await searchParams).error}/>
}
