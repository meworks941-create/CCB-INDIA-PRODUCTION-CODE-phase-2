import { isolatedFixtures } from '@/lib/foundation/fixture.server'
import { notFound, redirect } from 'next/navigation'

export default async function LocalTrustPage() {
  if (!await isolatedFixtures()) notFound()
  redirect('/demo-admin')
}
