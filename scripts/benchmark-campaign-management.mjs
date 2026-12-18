import { performance } from 'node:perf_hooks'
import { demoBrandId } from '../lib/campaigns/identity.ts'
import { eligibleCreatorOpportunities } from '../lib/campaigns/projections.ts'
import { summarizeCampaigns } from '../lib/campaigns/summary.ts'

const owner = 'FinEdge India'
const ownerId = demoBrandId(owner)
const today = '2026-12-09'

for (const size of [100, 1_000, 10_000]) {
  const campaigns = Array.from({ length: size }, (_, index) => ({
    id: `benchmark:${index}`, title: `Campaign ${index}`, brand: owner, ownerBrandId: ownerId,
    category: 'Finance', city: 'Hyderabad', budget: 10_000, totalBudget: { currency: 'INR', minorUnits: 1_000_000 },
    creators: 2, status: 'Open', deadline: '2026-12-31', startDate: '2027-01-02', endDate: '2027-01-31',
    timezone: 'Asia/Kolkata', description: 'Benchmark-only fixture', objective: 'Awareness',
    requiredFormats: ['Reel'], deliverableCount: 2,
    deliverableRequirements: [{ id: `deliverable:${index}`, format: 'reel', quantityPerCreator: 2 }],
  }))
  const applications = campaigns.map((campaign, index) => ({ id: `application:${index}`, campaignId: campaign.id,
    campaign: campaign.title, brand: owner, creatorId: `creator:${index}`, creator: `Creator ${index}`,
    rate: 2_000, status: 'Under review', stageHistory: [] }))
  const start = performance.now()
  const summary = summarizeCampaigns({ brand: owner, campaigns, applications })
  const summariesMs = performance.now() - start
  const projectionStart = performance.now()
  const projections = eligibleCreatorOpportunities(campaigns, today)
  const projectionsMs = performance.now() - projectionStart
  console.log(JSON.stringify({ rows: size, campaignSummaryMs: Number(summariesMs.toFixed(2)),
    listingProjectionMs: Number(projectionsMs.toFixed(2)), visibleListings: projections.length,
    applications: summary.applicationCount.value, plannedDeliverables: summary.plannedDeliverables.value }))
}
