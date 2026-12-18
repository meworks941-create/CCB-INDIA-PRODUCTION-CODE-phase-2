import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { publicAuthConfig } from './lib/foundation/config'

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({request})
  if (request.cookies.getAll().some(({name}) => name.startsWith('sb-'))) {
    const {url, key} = publicAuthConfig(process.env)
    const auth = createServerClient(url, key, {
      cookieOptions: { path: '/', sameSite: 'lax', httpOnly: true, secure: process.env.NODE_ENV === 'production' },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values, headers) {
          for (const {name,value} of values) request.cookies.set(name,value)
          response = NextResponse.next({request})
          for (const {name,value,options} of values) response.cookies.set(name,value,options)
          for (const [name,value] of Object.entries(headers)) response.headers.set(name,value)
        }
      }
    })
    await auth.auth.getClaims()
  }
  response.headers.set('Cache-Control','private, no-store')
  return response
}
export const config = { matcher: ['/', '/login', '/brand-access', '/agent-access', '/account-recovery', '/social/live'] }
