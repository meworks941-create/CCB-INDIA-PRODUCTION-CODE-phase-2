'use client'

import type { ReactNode } from 'react'
import { displayPortfolio } from '@/lib/connections/projection'
import type { PortfolioProjection } from '@/lib/portfolio-projection'
import { SafePortfolio } from './safe-portfolio'

export function PublishedCreatorProfile({ portfolio, reputation, actions }: {
  portfolio: PortfolioProjection; reputation: ReactNode; actions?: ReactNode
}) {
  return <div aria-label="Brand-facing professional profile">
    <SafePortfolio value={displayPortfolio(portfolio)} />
    {reputation}
    {actions}
  </div>
}
