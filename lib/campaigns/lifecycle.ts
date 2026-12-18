import type { Application, Campaign, CampaignStatus } from '../ccb-data'
import { campaignOwnerMatches, demoBrandId } from './identity.ts'
import { campaignMaterialFingerprint, campaignRequirementFingerprint } from './requirements.ts'
import { campaignReadiness, validateCampaign } from './validation.ts'

export type CampaignTransition = { from: CampaignStatus; to: CampaignStatus; actor: 'owner-brand'; note: string }
export type CampaignMutationReason = 'invalid-owner' | 'unknown-campaign' | 'duplicate-id' | 'invalid-draft' | 'not-editable'
  | 'dependencies-exist' | 'invalid-transition' | 'not-ready' | 'recruitment-active' | 'campaign-not-ended'

export type CampaignMutationResult =
  | { ok: true; campaigns: Campaign[]; campaign: Campaign; changed: boolean; transition?: CampaignTransition }
  | { ok: false; campaigns: Campaign[]; reason: CampaignMutationReason; issues?: ReturnType<typeof validateCampaign> }

const transitions: Readonly<Partial<Record<CampaignStatus, readonly CampaignStatus[]>>> = {
  Draft: ['Open', 'Cancelled'],
  Open: ['Active', 'Cancelled'],
  Active: ['Completed', 'Cancelled'],
  Completed: ['Archived'],
  Cancelled: ['Archived'],
  Archived: [],
}

const terminalApplicationStatuses = new Set(['Rejected', 'Withdrawn', 'Completed'])

export function allowedCampaignTransitions(status: CampaignStatus): readonly CampaignStatus[] {
  return transitions[status] ?? []
}

export function campaignTransitionAllowed(from: CampaignStatus, to: CampaignStatus): boolean {
  return allowedCampaignTransitions(from).includes(to)
}

export function createCampaignDraft(input: Omit<Campaign, 'ownerBrandId' | 'status' | 'revision' | 'requirementsRevision' | 'createdAt' | 'updatedAt'> & {
  id: string; brand: string; now: string; ownerBrandId?: string
}): Campaign | null {
  const ownerBrandId = demoBrandId(input.brand)
  if (!ownerBrandId || (input.ownerBrandId !== undefined && input.ownerBrandId !== ownerBrandId)
    || !input.id.trim() || !Number.isFinite(Date.parse(input.now))) return null
  const { now, ...campaignFields } = input
  const campaign: Campaign = {
    ...campaignFields,
    ownerBrandId,
    status: 'Draft',
    revision: 1,
    requirementsRevision: 1,
    createdAt: now,
    updatedAt: now,
  }
  return campaign
}

function hasApplicationDependency(campaignId: string, applications: readonly Application[], collaborationApplicationIds: ReadonlySet<string>): boolean {
  const related = applications.filter((application) => application.campaignId === campaignId)
  return related.some((application) => !terminalApplicationStatuses.has(application.status))
    || related.some((application) => collaborationApplicationIds.has(application.id))
}

export function saveCampaignDraft(input: {
  campaigns: readonly Campaign[]
  campaign: Campaign
  requesterBrand: string
  today: string
  now: string
  applications?: readonly Application[]
  collaborationApplicationIds?: ReadonlySet<string>
}): CampaignMutationResult {
  const { campaigns, campaign, requesterBrand, today, now } = input
  const existingRows = campaigns.filter((row) => row.id === campaign.id)
  if (existingRows.length > 1) return { ok: false, campaigns: [...campaigns], reason: 'duplicate-id' }
  const existing = existingRows[0]
  if (!demoBrandId(requesterBrand) || !campaignOwnerMatches(campaign, requesterBrand)) return { ok: false, campaigns: [...campaigns], reason: 'invalid-owner' }
  if (existing && !campaignOwnerMatches(existing, requesterBrand)) return { ok: false, campaigns: [...campaigns], reason: 'invalid-owner' }
  if (!Number.isFinite(Date.parse(now))) return { ok: false, campaigns: [...campaigns], reason: 'invalid-draft' }

  if (!existing) {
    if (campaign.status !== 'Draft' || campaign.brand !== requesterBrand) return { ok: false, campaigns: [...campaigns], reason: 'invalid-draft' }
    const issues = validateCampaign(campaign, { mode: 'draft', today })
    if (issues.length) return { ok: false, campaigns: [...campaigns], reason: 'invalid-draft', issues }
    const created: Campaign = {
      ...campaign,
      ownerBrandId: demoBrandId(requesterBrand)!,
      createdAt: now,
      updatedAt: now,
      revision: 1,
      requirementsRevision: 1,
    }
    return { ok: true, campaigns: [created, ...campaigns], campaign: created, changed: true }
  }

  if (existing.status !== 'Draft' && existing.status !== 'Open') return { ok: false, campaigns: [...campaigns], reason: 'not-editable' }
  if (campaign.status !== existing.status || campaign.brand !== existing.brand || campaign.ownerBrandId !== existing.ownerBrandId) {
    return { ok: false, campaigns: [...campaigns], reason: 'invalid-owner' }
  }
  if (existing.status === 'Open' && hasApplicationDependency(existing.id, input.applications ?? [], input.collaborationApplicationIds ?? new Set())
    && campaignMaterialFingerprint(existing) !== campaignMaterialFingerprint(campaign)) {
    return { ok: false, campaigns: [...campaigns], reason: 'dependencies-exist' }
  }
  const issues = validateCampaign(campaign, { mode: existing.status === 'Open' ? 'publish' : 'draft', today })
  if (issues.length) return { ok: false, campaigns: [...campaigns], reason: 'invalid-draft', issues }
  const changed = JSON.stringify(existing) !== JSON.stringify(campaign)
  if (!changed) return { ok: true, campaigns: [...campaigns], campaign: existing, changed: false }
  const requirementsChanged = campaignRequirementFingerprint(existing) !== campaignRequirementFingerprint(campaign)
  const updated: Campaign = {
    ...campaign,
    id: existing.id,
    brand: existing.brand,
    ownerBrandId: existing.ownerBrandId ?? demoBrandId(existing.brand) ?? undefined,
    status: existing.status,
    createdAt: existing.createdAt,
    updatedAt: now,
    revision: (existing.revision ?? 1) + 1,
    requirementsRevision: (existing.requirementsRevision ?? 1) + (requirementsChanged ? 1 : 0),
  }
  const next = campaigns.map((row) => row.id === existing.id ? updated : row)
  return { ok: true, campaigns: next, campaign: updated, changed: true }
}

export function transitionCampaign(input: {
  campaigns: readonly Campaign[]
  campaignId: string
  requesterBrand: string
  nextStatus: CampaignStatus
  today: string
  now: string
  applications?: readonly Application[]
  collaborationApplicationIds?: ReadonlySet<string>
}): CampaignMutationResult {
  const { campaigns, campaignId, requesterBrand, nextStatus, today, now } = input
  const rows = campaigns.filter((row) => row.id === campaignId)
  if (!demoBrandId(requesterBrand)) return { ok: false, campaigns: [...campaigns], reason: 'invalid-owner' }
  if (rows.length > 1) return { ok: false, campaigns: [...campaigns], reason: 'duplicate-id' }
  const current = rows[0]
  if (!current) return { ok: false, campaigns: [...campaigns], reason: 'unknown-campaign' }
  if (!campaignOwnerMatches(current, requesterBrand)) return { ok: false, campaigns: [...campaigns], reason: 'invalid-owner' }
  if (!Number.isFinite(Date.parse(now))) return { ok: false, campaigns: [...campaigns], reason: 'invalid-transition' }
  if (current.status === nextStatus) return { ok: true, campaigns: [...campaigns], campaign: current, changed: false }
  if (!campaignTransitionAllowed(current.status, nextStatus)) return { ok: false, campaigns: [...campaigns], reason: 'invalid-transition' }

  if (nextStatus === 'Open') {
    const readiness = campaignReadiness(current, today)
    if (!readiness.ready) return { ok: false, campaigns: [...campaigns], reason: 'not-ready', issues: readiness.issues }
  }
  if (nextStatus === 'Completed') {
    if (!current.endDate || current.endDate > today) return { ok: false, campaigns: [...campaigns], reason: 'campaign-not-ended' }
    if (hasApplicationDependency(current.id, input.applications ?? [], input.collaborationApplicationIds ?? new Set())) {
      return { ok: false, campaigns: [...campaigns], reason: 'dependencies-exist' }
    }
  }
  if (nextStatus === 'Cancelled' && hasApplicationDependency(current.id, input.applications ?? [], input.collaborationApplicationIds ?? new Set())) {
    return { ok: false, campaigns: [...campaigns], reason: 'dependencies-exist' }
  }
  if (nextStatus === 'Archived' && hasApplicationDependency(current.id, input.applications ?? [], input.collaborationApplicationIds ?? new Set())) {
    return { ok: false, campaigns: [...campaigns], reason: 'dependencies-exist' }
  }

  const revision = (current.revision ?? 1) + 1
  const updated: Campaign = { ...current, status: nextStatus, updatedAt: now, revision,
    statusHistory: [...(current.statusHistory ?? []), {at:now,to:nextStatus,revision}].slice(-100) }
  return {
    ok: true,
    campaigns: campaigns.map((row) => row.id === current.id ? updated : row),
    campaign: updated,
    changed: true,
    transition: { from: current.status, to: nextStatus, actor: 'owner-brand', note: transitionNote(current.status, nextStatus) },
  }
}

function transitionNote(from: CampaignStatus, to: CampaignStatus): string {
  if (from === 'Draft' && to === 'Open') return 'Published after campaign readiness validation.'
  if (from === 'Open' && to === 'Active') return 'Applications closed; campaign remains active.'
  if (to === 'Cancelled') return 'Campaign cancelled without deleting applications or collaboration history.'
  if (to === 'Archived') return 'Campaign archived; source records retained.'
  if (to === 'Completed') return 'Campaign marked complete after its end date and dependent work completed.'
  return `${from} to ${to}`
}

export function campaignIsEditable(campaign: Campaign, requesterBrand: string, applications: readonly Application[], collaborationApplicationIds: ReadonlySet<string> = new Set()): boolean {
  if (!campaignOwnerMatches(campaign, requesterBrand) || !['Draft', 'Open'].includes(campaign.status)) return false
  // The editor can allow presentation-only updates on a published opportunity;
  // saveCampaignDraft independently rejects material changes with active dependencies.
  void applications
  void collaborationApplicationIds
  return true
}

export function publishOpportunityCount(campaigns: readonly Campaign[], campaignId: string): number {
  return campaigns.filter((campaign) => campaign.id === campaignId && campaign.status === 'Open').length
}
