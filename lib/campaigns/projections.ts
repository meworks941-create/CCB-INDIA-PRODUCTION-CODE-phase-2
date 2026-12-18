import type { Campaign, CampaignStatus } from '../ccb-data'
import { isCampaignMoney } from './money.ts'
import { normalizeCampaignCriteria } from './requirements.ts'
import { isCampaignDateOnly } from './time.ts'
import { campaignReadiness } from './validation.ts'

/** Allowlisted Creator view. Brand planning limits, ownership metadata and unknown fields never cross this boundary. */
export type CreatorOpportunityProjection = {
  id: string
  title: string
  brand: string
  category: string
  city: string
  status: 'Open'
  deadline: string
  description: string
  objective?: string
  targetCountry?: string
  targetAgeGroups?: string[]
  requiredLanguages?: string[]
  requiredFormats?: string[]
  deliverableRequirements?: Campaign['deliverableRequirements']
  deliverableCount?: number
  contentGuidelines?: string
  startDate?: string
  endDate?: string
  timezone?: string
  plannedCreatorSlots?: number
  compensation?: NonNullable<Campaign['opportunityCriteria']>['compensation']
  requirementsRevision: number
}

export function projectCreatorOpportunity(campaign: Campaign, today: string): CreatorOpportunityProjection | null {
  if (campaign.status !== 'Open' || !isCampaignDateOnly(today) || !isCampaignDateOnly(campaign.deadline) || campaign.deadline < today
    || !campaign.id.trim() || !campaign.title.trim() || !campaign.brand.trim()) return null
  // Legacy campaign seeds predate B07 revisions and remain controlled demo fixtures.
  // Every revision-managed opportunity must still satisfy the current publication gate.
  if (campaign.revision !== undefined && !campaignReadiness(campaign, today).ready) return null
  const criteria = normalizeCampaignCriteria(campaign.opportunityCriteria)
  if (criteria === null) return null
  return {
    id: campaign.id,
    title: campaign.title,
    brand: campaign.brand,
    category: campaign.category,
    city: campaign.city,
    status: 'Open',
    deadline: campaign.deadline,
    description: campaign.description,
    ...(campaign.objective ? { objective: campaign.objective } : {}),
    ...(campaign.targetCountry ? { targetCountry: campaign.targetCountry } : {}),
    ...(campaign.targetAgeGroups?.length ? { targetAgeGroups: [...campaign.targetAgeGroups] } : {}),
    ...(campaign.requiredLanguages?.length ? { requiredLanguages: [...campaign.requiredLanguages] } : {}),
    ...(campaign.requiredFormats?.length ? { requiredFormats: [...campaign.requiredFormats] } : {}),
    ...(campaign.deliverableRequirements?.length ? { deliverableRequirements: campaign.deliverableRequirements.map((item) => ({ ...item })) } : {}),
    ...(campaign.deliverableCount ? { deliverableCount: campaign.deliverableCount } : {}),
    ...(campaign.contentGuidelines ? { contentGuidelines: campaign.contentGuidelines } : {}),
    ...(campaign.startDate ? { startDate: campaign.startDate } : {}),
    ...(campaign.endDate ? { endDate: campaign.endDate } : {}),
    ...(campaign.timezone ? { timezone: campaign.timezone } : {}),
    ...(campaign.creators > 0 ? { plannedCreatorSlots: campaign.creators } : {}),
    ...(criteria.compensation ? { compensation: criteria.compensation } : {}),
    requirementsRevision: campaign.requirementsRevision ?? 1,
  }
}

export function eligibleCreatorOpportunities(campaigns: readonly Campaign[], today: string): CreatorOpportunityProjection[] {
  const seen = new Set<string>()
  const result: CreatorOpportunityProjection[] = []
  for (const campaign of campaigns) {
    if (seen.has(campaign.id)) continue
    const row = projectCreatorOpportunity(campaign, today)
    if (!row) continue
    seen.add(campaign.id)
    result.push(row)
  }
  return result
}

export function campaignStatusIsTerminal(status: CampaignStatus): boolean {
  return status === 'Completed' || status === 'Cancelled' || status === 'Archived'
}

export function creatorProjectionHasPrivateBudget(value: CreatorOpportunityProjection | null): boolean {
  if (!value) return false
  return Object.keys(value).some((key) => ['ownerBrandId', 'totalBudget', 'maximumPerCreator', 'perDeliverableRate', 'internalNotes'].includes(key))
}

export function projectionContainsOnlySupportedMoney(value: CreatorOpportunityProjection | null): boolean {
  return !value?.compensation || (value.compensation.minimum === undefined || Number.isFinite(value.compensation.minimum))
    && (value.compensation.maximum === undefined || Number.isFinite(value.compensation.maximum))
    && typeof value.compensation.currency === 'string' && /^[A-Z]{3}$/.test(value.compensation.currency)
    && isCampaignMoney({ currency: value.compensation.currency, minorUnits: 0 })
}
