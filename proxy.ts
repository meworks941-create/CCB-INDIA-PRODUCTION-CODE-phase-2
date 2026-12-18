import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { publicAuthConfig, webConfigurationIssues } from './lib/foundation/config'

export async function proxy(request: NextRequest) {
  if (process.env.VERCEL === '1' || process.env.VERCEL_ENV) {
    const issues = webConfigurationIssues(process.env)
    if (issues.length) {
      console.error('[CCB] Missing or invalid runtime settings: ' + issues.join(', '))
      return new NextResponse('Account access is temporarily unavailable. Please try again later.', {
        status: 503, headers: { 'Cache-Control': 'private, no-store', 'Content-Type': 'text/plain; charset=utf-8' },
      })
    }
  }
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
export const config = { matcher: ['/', '/login', '/register', '/brand-access', '/agent-access', '/account-recovery',
  '/brand-verification', '/social/:path*', '/demo-admin/:path*', '/media-kit/:handle', '/portfolio/:handle', '/instagram/callback'] }
