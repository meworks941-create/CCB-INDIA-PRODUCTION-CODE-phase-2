import 'server-only'
import { headers } from 'next/headers'
export async function isolatedFixtures() {
  if (process.env.NODE_ENV === 'production' || process.env.CCB_LOCAL_FIXTURES !== 'isolated') return false
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test((await headers()).get('host') ?? '')
}
