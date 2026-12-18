import { isolatedFixtures } from '@/lib/foundation/fixture.server'
import { notFound } from 'next/navigation'
import { DemoAdminWorkspace } from '../../components/trust-access/demo-admin-workspace'

export default async function DemoAdminPage() {
  if (!await isolatedFixtures()) notFound()
  return <DemoAdminWorkspace />
}

