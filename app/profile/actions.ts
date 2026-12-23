'use server'
import { redirect } from 'next/navigation'
import { verifiedSubject } from '@/lib/foundation/auth.server'
import { isUuid } from '@/lib/foundation/access'
import { profileInput } from '@/lib/foundation/profile-input'
import { writeProfile } from '@/lib/foundation/profile.server'

export async function updateProfile(_:string,form:FormData) {
  const identity=await verifiedSubject(true).catch(()=>undefined)
  if(identity===undefined)return 'Could not verify your session. Try again.'
  if(!identity)redirect('/login')
  const participant=form.get('participant')
  if(!isUuid(participant))return 'Refresh the workspace and check your profile.'
  let input
  try {input=profileInput(form)}
  catch {return 'Check the display name and use an HTTPS link without query parameters or a fragment.'}
  try {await writeProfile(identity.subject,participant,input)}
  catch {return 'Could not confirm this change. Reload the latest profile before retrying.'}
  redirect('/?participant='+participant+'&page=Settings&profile=saved')
}
