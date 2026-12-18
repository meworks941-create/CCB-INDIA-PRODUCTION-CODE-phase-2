'use server'
import { redirect } from 'next/navigation'
import { verifiedSubject } from '@/lib/foundation/auth.server'
import { isUuid } from '@/lib/foundation/access'
import { profileInput } from '@/lib/foundation/profile-input'
import { writeProfile } from '@/lib/foundation/profile.server'

export async function updateProfile(form:FormData) {
  const identity=await verifiedSubject()
  if(!identity)redirect('/login')
  const participant=form.get('participant')
  if(!isUuid(participant))redirect('/?profile=invalid')
  let status='saved'
  try {await writeProfile(identity.subject,participant,profileInput(form))}
  catch {status='failed'}
  redirect('/?participant='+participant+'&page=Settings&profile='+status)
}
