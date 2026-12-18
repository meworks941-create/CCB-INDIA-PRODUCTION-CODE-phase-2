import type { Application, Campaign, CampaignInvitation } from './ccb-data'
import { isApplicationStatus } from './opportunity-applications.ts'
import { isCampaignStatus } from './opportunity-intelligence.ts'
import { demoBrandId, validCampaignOwner } from './campaigns/identity.ts'
import { isCampaignMoney } from './campaigns/money.ts'
import { normalizeCampaignCriteria, normalizeCampaignDeliverables } from './campaigns/requirements.ts'
import { isSupportedCampaignTimezone } from './campaigns/time.ts'

const boundedString = (value: unknown, max = 240): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= max
const boundedText = (value: unknown, max = 5_000): value is string => typeof value === 'string' && value.length <= max
const validStringList = (value: unknown, maxItems = 40): value is string[] => Array.isArray(value)
  && value.length <= maxItems
  && value.every((item) => typeof item === 'string' && item.length <= 120)

const positiveRevision=(value:unknown):value is number=>typeof value==='number' && Number.isSafeInteger(value) && value>0

function safeDate(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value))
}

function restoreInvitation(value: unknown): CampaignInvitation | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const item = value as Record<string, unknown>
  if (item.version !== 1 || !['pending', 'accepted', 'declined', 'withdrawn'].includes(String(item.state))
    || !['eligible', 'confirmation-required'].includes(String(item.eligibility))
    || !safeDate(item.invitedAt) || !safeDate(item.expiresAt) || Date.parse(String(item.expiresAt)) <= Date.parse(String(item.invitedAt))
    || !positiveRevision(item.campaignRevision) || !positiveRevision(item.requirementsRevision)
    || (item.respondedAt !== undefined && !safeDate(item.respondedAt))) return undefined
  if ((item.state === 'pending' && item.respondedAt !== undefined) || (item.state !== 'pending' && item.respondedAt === undefined)) return undefined
  return { version: 1, state: item.state as CampaignInvitation['state'], eligibility: item.eligibility as CampaignInvitation['eligibility'], invitedAt: String(item.invitedAt), expiresAt: String(item.expiresAt), ...(typeof item.respondedAt === 'string' ? { respondedAt: item.respondedAt } : {}), campaignRevision: Number(item.campaignRevision), requirementsRevision: Number(item.requirementsRevision) }
}

export function restoreCampaignRecords(value: unknown): Campaign[] {
  if (!Array.isArray(value)) return []
  const records: Campaign[] = []
  const seen = new Set<string>()
  for (const entry of value.slice(0, 1_000)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const item = entry as Record<string, unknown>
    const opportunityCriteria = item.opportunityCriteria === undefined ? undefined : normalizeCampaignCriteria(item.opportunityCriteria)
    const deliverableRequirements = item.deliverableRequirements === undefined ? undefined : normalizeCampaignDeliverables(item.deliverableRequirements)
    if (!boundedString(item.id) || seen.has(item.id) || !boundedString(item.title) || !boundedString(item.brand)
      || !boundedText(item.category) || !boundedText(item.city) || !isCampaignStatus(item.status)
      || typeof item.budget !== 'number' || !Number.isFinite(item.budget) || item.budget < 0 || item.budget > 100_000_000
      || typeof item.creators !== 'number' || !Number.isInteger(item.creators) || item.creators < 0 || item.creators > 500
      || !boundedText(item.deadline, 40) || !boundedText(item.description)
      || (item.status !== 'Draft' && item.status !== 'Cancelled' && item.status !== 'Archived' && item.creators < 1)
      || !validCampaignOwner(item.brand, item.ownerBrandId)
      || (item.totalBudget !== undefined && !isCampaignMoney(item.totalBudget))
      || (item.maximumPerCreator !== undefined && !isCampaignMoney(item.maximumPerCreator))
      || (item.perDeliverableRate !== undefined && !isCampaignMoney(item.perDeliverableRate))
      || (item.opportunityCriteria !== undefined && opportunityCriteria === null)
      || (item.deliverableRequirements !== undefined && deliverableRequirements === null)) continue

    const record: Campaign = {
      id: item.id.trim(),
      title: item.title.trim(),
      brand: item.brand.trim(),
      ownerBrandId: demoBrandId(item.brand) ?? undefined,
      category: item.category.trim(),
      city: item.city.trim(),
      budget: item.budget,
      creators: item.creators,
      status: item.status,
      deadline: item.deadline,
      description: item.description,
      ...(opportunityCriteria ? { opportunityCriteria } : {}),
      ...(isCampaignMoney(item.totalBudget) ? { totalBudget: item.totalBudget } : {}),
      ...(isCampaignMoney(item.maximumPerCreator) ? { maximumPerCreator: item.maximumPerCreator } : {}),
      ...(isCampaignMoney(item.perDeliverableRate) ? { perDeliverableRate: item.perDeliverableRate } : {}),
      ...(deliverableRequirements ? { deliverableRequirements } : {}),
    }
    if (boundedText(item.objective, 600)) record.objective = item.objective
    if (boundedText(item.targetCountry, 120)) record.targetCountry = item.targetCountry
    if (validStringList(item.targetAgeGroups)) record.targetAgeGroups = item.targetAgeGroups.filter((part) => part.trim())
    if (validStringList(item.requiredLanguages)) record.requiredLanguages = item.requiredLanguages.filter((part) => part.trim())
    if (validStringList(item.requiredFormats)) record.requiredFormats = item.requiredFormats.filter((part) => part.trim())
    if (typeof item.deliverableCount === 'number' && Number.isInteger(item.deliverableCount) && item.deliverableCount > 0 && item.deliverableCount <= 100) record.deliverableCount = item.deliverableCount
    if (boundedText(item.contentGuidelines, 2_000)) record.contentGuidelines = item.contentGuidelines
    if (boundedText(item.startDate, 40)) record.startDate = item.startDate
    if (boundedText(item.endDate, 40)) record.endDate = item.endDate
    if (isSupportedCampaignTimezone(item.timezone)) record.timezone = item.timezone
    if (typeof item.createdAt === 'string' && safeDate(item.createdAt)) record.createdAt = item.createdAt
    if (typeof item.updatedAt === 'string' && safeDate(item.updatedAt)) record.updatedAt = item.updatedAt
    if (Number.isSafeInteger(item.revision) && Number(item.revision) >= 1) record.revision = Number(item.revision)
    if (Number.isSafeInteger(item.requirementsRevision) && Number(item.requirementsRevision) >= 1) record.requirementsRevision = Number(item.requirementsRevision)
    seen.add(record.id)
    records.push(record)
  }
  return records
}

export function restoreApplicationRecords(value: unknown): Application[] {
  if (!Array.isArray(value)) return []
  const records: Application[] = []
  const seenIds = new Set<string>()
  const seenCreatorCampaigns = new Set<string>()
  for (const entry of value.slice(0, 5_000)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const item = entry as Record<string, unknown>
    if (!boundedString(item.id) || seenIds.has(item.id) || !boundedString(item.campaignId)
      || !boundedString(item.campaign) || !boundedString(item.brand) || !boundedString(item.creatorId)
      || !boundedString(item.creator) || typeof item.rate !== 'number' || !Number.isFinite(item.rate)
      || item.rate < 0 || item.rate > 100_000_000 || !isApplicationStatus(item.status)) continue

    const logicalKey = `${item.creatorId.trim()}\u0000${item.campaignId.trim()}`
    if (seenCreatorCampaigns.has(logicalKey)) continue
    const stageHistory = Array.isArray(item.stageHistory)
      ? item.stageHistory.flatMap((stage) => {
        if (!stage || typeof stage !== 'object' || Array.isArray(stage)) return []
        const event = stage as Record<string, unknown>
        return isApplicationStatus(event.status) && safeDate(event.at) && boundedText(event.note, 500)
          ? [{ status: event.status, at: event.at, note: event.note,
            ...(positiveRevision(event.campaignRevision) ? {campaignRevision:event.campaignRevision}:{}),
            ...(positiveRevision(event.requirementsRevision) ? {requirementsRevision:event.requirementsRevision}:{}) }]
          : []
      }).slice(-100)
      : undefined
    const invitation = restoreInvitation(item.invitation)
    const invitationMatchesStatus = invitation && (
      invitation.state === 'pending' && item.status === 'Invited'
      || invitation.state === 'accepted' && ['Accepted', 'Negotiating', 'Agreement sent', 'In progress', 'Submitted', 'Revision requested', 'Approved', 'Published', 'Completed'].includes(String(item.status))
      || (invitation.state === 'declined' || invitation.state === 'withdrawn') && item.status === 'Withdrawn'
    )
    const record: Application = {
      id: item.id.trim(),
      campaignId: item.campaignId.trim(),
      campaign: item.campaign.trim(),
      brand: item.brand.trim(),
      creatorId: item.creatorId.trim(),
      creator: item.creator.trim(),
      rate: item.rate,
      status: item.status,
      ...(positiveRevision(item.submittedRequirementsRevision) ? {submittedRequirementsRevision:item.submittedRequirementsRevision}:{}),
      ...(stageHistory ? { stageHistory } : {}),
      ...(boundedString(item.deliverableContentId, 240) ? { deliverableContentId: item.deliverableContentId.trim() } : {}),
      ...(invitationMatchesStatus && invitation ? { invitation } : {}),
    }
    seenIds.add(record.id)
    seenCreatorCampaigns.add(logicalKey)
    records.push(record)
  }
  return records
}

export function restoreSavedOpportunityIds(value: unknown, campaigns: readonly Campaign[]): string[] {
  if (!Array.isArray(value)) return []
  const validIds = new Set(campaigns.map((campaign) => campaign.id))
  return [...new Set(value.slice(0, 1_000).filter((item): item is string => typeof item === 'string' && item.length <= 240 && validIds.has(item)))].slice(-250)
}

