'use server'
import {agenciesVisible} from '@/lib/release-scope'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { isKind } from '@/lib/foundation/access'
import { serverAuth } from '@/lib/foundation/auth.server'

export async function signIn(form: FormData) {
  const email = form.get('email'), password = form.get('password'), kind = form.get('kind')
  if (!isKind(kind)||(!agenciesVisible&&kind==='agent')) redirect('/login')
  const login = kind === 'creator' ? '/login' : '/' + kind + '-access'
  let ok = false
  let unavailable = false
  if (typeof email === 'string' && email.length <= 320 && typeof password === 'string' && password.length > 0 && password.length <= 4096) {
    try {
      const auth = await serverAuth(true)
      const { data, error } = await auth.auth.signInWithPassword({email:email.trim(),password})
      ok = !error && !!data.session
      unavailable = !!error && (!error.status || error.status >= 500 || error.status === 429 || error.status === 401 && error.code !== 'invalid_credentials')
    } catch { redirect(login + '?error=unavailable') }
  }
  redirect(ok ? '/?workspace=' + kind : login + (unavailable ? '?error=unavailable' : '?error=credentials'))
}

export async function signOut() {
  const auth = await serverAuth(true)
  const {error} = await auth.auth.signOut({scope:'local'})
  const jar = await cookies()
  // Always terminate this browser session, including expired refresh tokens.
  const name = 'sb-' + process.env.CCB_NEW_PROJECT_REF + '-auth-token'
  for (const cookie of jar.getAll()) if (cookie.name === name || cookie.name.startsWith(name + '.')) jar.delete(cookie.name)
  redirect(error ? '/login?error=signed-out-locally' : '/login')
}
export async function recoverPassword(form: FormData) {
  const hash = form.get('token_hash'), password = form.get('password')
  let updated = false
  if (typeof hash === 'string' && /^[a-f0-9]{32,128}$/i.test(hash) && typeof password === 'string' && password.length >= 12 && password.length <= 4096) {
    const auth = await serverAuth(true)
    const proof = await auth.auth.verifyOtp({type:'recovery',token_hash:hash})
    if (proof.data.user && !proof.error) {
      updated = !(await auth.auth.updateUser({password})).error
      await auth.auth.signOut({scope:'global'})
    }
  }
  redirect(updated ? '/login' : '/account-recovery?error=invalid')
}
