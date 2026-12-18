import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { cache } from 'react'
import { publicAuthConfig } from './config'

export async function serverAuth(writable = false) {
  // Establish the request boundary before reading deployment-only settings.
  const jar = await cookies()
  const { url, key } = publicAuthConfig(process.env)
  return createServerClient(url, key, {
    cookieOptions: { sameSite: 'lax', path: '/', secure: process.env.NODE_ENV === 'production', httpOnly: true },
    cookies: { getAll: () => jar.getAll(), setAll(values) {
      if (writable) for (const { name, value, options } of values) jar.set(name, value, options)
    } }
  })
}
export const verifiedSubject = cache(async () => {
  const client = await serverAuth()
  const { data, error } = await client.auth.getUser()
  if (error || !data.user?.email_confirmed_at || data.user.is_anonymous) return null
  return { subject: data.user.id, email: data.user.email ?? '' }
})
