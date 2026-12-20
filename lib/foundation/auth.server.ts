import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { createHash } from 'node:crypto'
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
// This opaque identifier only detects a changed account in another tab.
// It grants no access and does not change when Supabase rotates a token.
export function workspaceBinding(subject:string,participant:string){
  return createHash('sha256').update(subject+'|'+participant).digest('hex')
}

const session = cache(async () => {
  const client = await serverAuth()
  for(let attempt=0;attempt<2;attempt++){
    try {
      const { data, error } = await client.auth.getUser()
      if(!error){
        if(!data.user?.email_confirmed_at || data.user.is_anonymous)return null
        return {subject:data.user.id,email:data.user.email??''}
      }
      if(error.name==='AuthSessionMissingError'||[400,401,403].includes(error.status??0))return null
      if(error.status===429)break
    }catch{
      // A transport error is not evidence that an authenticated session ended.
    }
    if(!attempt)await new Promise(resolve=>setTimeout(resolve,180))
  }
  return 'unavailable' as const
})
export async function verifiedSubject(requireAnswer=false){
  const result=await session()
  if(result!=='unavailable')return result
  if(requireAnswer)throw Error('Session verification unavailable')
  return null
}
