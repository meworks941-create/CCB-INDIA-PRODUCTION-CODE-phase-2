import type { Application, Campaign } from '../ccb-data'
import type { CreatorShortlist } from '../creator-shortlists/model'
import { campaignOwnerMatches } from './identity.ts'
import { totalBudgetMoney, sumMoneyByCurrency, type CampaignCurrency } from './money.ts'
import { plannedDeliverableTotals } from './requirements.ts'

export type CampaignSummaryMetric = { value: number | null; availability: 'available' | 'unavailable' }
export type CampaignManagementSummary = {
  campaignCount: number
  statusCounts: Record<Campaign['status'], number>
  publishedOpportunities: number
  applicationCount: CampaignSummaryMetric
  uniqueApplicants: CampaignSummaryMetric
  campaignShortlistMemberships: number
  campaignShortlistCreators: number
  generalSavedCreators: number
  plannedDeliverables: CampaignSummaryMetric
  specifiedBudgets: { availability: 'available' | 'unavailable'; totals: { currency: string; minorUnits: number }[] }
}

const emptyStatuses = (): Record<Campaign['status'], number> => ({ Draft: 0, Open: 0, Active: 0, Completed: 0, Cancelled: 0, Archived: 0 })

export function summarizeCampaigns(input: {
  brand: string
  campaigns: readonly Campaign[] | null
  applications: readonly Application[] | null
  shortlists?: readonly CreatorShortlist[] | null
  generalSavedCreatorIds?: readonly string[] | null
}): CampaignManagementSummary {
  const campaigns = input.campaigns?.filter((campaign) => campaignOwnerMatches(campaign, input.brand)) ?? []
  const unique = new Map<string, Campaign>()
  const conflicting = new Set<string>()
  for (const campaign of campaigns) {
    const prior = unique.get(campaign.id)
    if (prior && JSON.stringify(prior) !== JSON.stringify(campaign)) conflicting.add(campaign.id)
    else unique.set(campaign.id, campaign)
  }
  for (const id of conflicting) unique.delete(id)
  const owned = [...unique.values()]
  const statusCounts = emptyStatuses()
  for (const campaign of owned) statusCounts[campaign.status] += 1
  const campaignIds = new Set(owned.map((campaign) => campaign.id))
  const campaignById = new Map(owned.map((campaign) => [campaign.id, campaign]))
  const validApplications = input.applications === null ? null : input.applications.filter((application) => {
    const campaign = campaignById.get(application.campaignId)
    return campaign && application.brand === campaign.brand && application.id.trim() && application.creatorId.trim()
  })
  const appIds = validApplications ? new Set<string>() : null
  const applicants = validApplications ? new Set<string>() : null
  if (validApplications && appIds && applicants) {
    for (const application of validApplications) {
      if (!campaignIds.has(application.campaignId) || appIds.has(application.id)) continue
      appIds.add(application.id)
      applicants.add(`${application.campaignId}\u0000${application.creatorId}`)
    }
  }
  const shortlistRows = input.shortlists?.filter((list) => list.brandId === input.brand && list.campaignId && campaignIds.has(list.campaignId)) ?? []
  const listIds = new Set<string>()
  const shortlistCreators = new Set<string>()
  let membershipCount = 0
  for (const list of shortlistRows) {
    if (listIds.has(list.id)) continue
    listIds.add(list.id)
    const campaignId = list.campaignId!
    const seen = new Set<string>()
    for (const id of list.creatorIds) {
      if (typeof id !== 'string' || !id.trim() || seen.has(id)) continue
      seen.add(id)
      membershipCount += 1
      shortlistCreators.add(`${campaignId}\u0000${id}`)
    }
  }
  const budgetValues = owned.flatMap((campaign) => {
    const value = totalBudgetMoney(campaign)
    return value ? [value] : []
  })
  const deliverableTotals = owned.map((campaign) => plannedDeliverableTotals(campaign).total)
  const allPlanned = deliverableTotals.length > 0 && deliverableTotals.every((value) => value !== null)
  const currencies = sumMoneyByCurrency(budgetValues)
  return {
    campaignCount: owned.length,
    statusCounts,
    publishedOpportunities: statusCounts.Open,
    applicationCount: { value: validApplications === null ? null : appIds!.size, availability: validApplications === null ? 'unavailable' : 'available' },
    uniqueApplicants: { value: validApplications === null ? null : applicants!.size, availability: validApplications === null ? 'unavailable' : 'available' },
    campaignShortlistMemberships: membershipCount,
    campaignShortlistCreators: shortlistCreators.size,
    generalSavedCreators: new Set((input.generalSavedCreatorIds ?? []).filter((id) => typeof id === 'string' && id.trim())).size,
    plannedDeliverables: { value: allPlanned ? deliverableTotals.reduce((sum, value) => sum + (value ?? 0), 0) : null,
      availability: allPlanned ? 'available' : 'unavailable' },
    specifiedBudgets: { availability: input.campaigns === null ? 'unavailable' : 'available', totals: currencies },
  }
}

export function budgetSummaryByCurrency(summary: CampaignManagementSummary): Map<CampaignCurrency | string, number> {
  return new Map(summary.specifiedBudgets.totals.map((total) => [total.currency, total.minorUnits]))
}
