import { SafePortfolio } from '@/components/ccb/safe-portfolio'
import { currentWorkspace } from '@/lib/foundation/workspace.server'
import { viewPortfolio } from '@/app/social/portfolio-actions'
import { isMediaKit } from '@/lib/portfolio-projection'
import { isUuid } from '@/lib/foundation/access'
import { notFound } from 'next/navigation'
import { isolatedFixtures } from '@/lib/foundation/fixture.server'
import type { Metadata } from 'next'
import { PublicCreatorPortfolio } from '@/components/ccb/public-creator-portfolio'

export const metadata: Metadata = {
  title: 'Creator Media Kit | CCB India',
  description: 'A shareable creator media kit with basic public statistics.',
  robots: { index: false, follow: false },
}

export default async function PublicMediaKitRoute({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params
  if (await isolatedFixtures()) return <PublicCreatorPortfolio handle={handle} mode="media-kit" />
  if (!isUuid(handle)) notFound()
  const result=await currentWorkspace()
  if (result.state!=='ready') notFound()
  const projection=await viewPortfolio(result.context.current.participant_id,handle,{kit:true})
  if(!projection)notFound()
  return <main className="page-wrap"><SafePortfolio value={projection} kit={isMediaKit(projection)?projection:undefined}/></main>
}
