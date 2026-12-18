import { ParticipantLogin } from '@/components/ccb/participant-login'
export default async function Login({searchParams}:{searchParams:Promise<{error?:string}>}) {
  return <ParticipantLogin kind="creator" error={(await searchParams).error}/>
}
