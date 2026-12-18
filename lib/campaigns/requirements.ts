import type { Campaign, CampaignDeliverableRequirement, CampaignDeliverableFormat } from '../ccb-data'
import { normalizeOpportunityCriteria, type OpportunityCriteria } from '../opportunity-contracts.ts'
import { isCampaignDateOnly } from './time.ts'
import { totalBudgetMoney } from './money.ts'

const formatSet = new Set<CampaignDeliverableFormat>(['reel', 'feed-post', 'story', 'carousel', 'custom'])

function normalizedNames(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > 40 || !value.every((item) => typeof item === 'string' && item.trim().length > 0 && item.length <= 160)) return null
  const unique = new Map<string, string>()
  for (const raw of value as string[]) {
    const label = raw.normalize('NFC').trim().replace(/\s+/g, ' ')
    const key = label.toLocaleLowerCase('en-IN')
    if (!unique.has(key)) unique.set(key, label)
  }
  return [...unique.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, label]) => label)
}

/** Canonical B03 requirement values: duplicate and order-only edits become equivalent. */
export function normalizeCampaignCriteria(value: unknown): OpportunityCriteria | null {
  if (value === undefined) return {}
  const parsed = normalizeOpportunityCriteria(value)
  if (parsed === null) return null
  const result: OpportunityCriteria = {}
  for (const key of ['categories', 'skills', 'formats', 'languages'] as const) {
    const source = parsed[key]
    if (!source) continue
    const required = source.required === undefined ? undefined : normalizedNames(source.required)
    const preferred = source.preferred === undefined ? undefined : normalizedNames(source.preferred)
    if (required === null || preferred === null) return null
    result[key] = {
      ...(required ? { required } : {}),
      ...(preferred ? { preferred } : {}),
      ...(source.requiredMode ? { requiredMode: source.requiredMode } : {}),
    }
  }
  if (parsed.location) {
    result.location = {}
    for (const mode of ['required', 'preferred'] as const) {
      const source = parsed.location[mode]
      if (!source) continue
      const cities = source.cities === undefined ? undefined : normalizedNames(source.cities)
      const states = source.states === undefined ? undefined : normalizedNames(source.states)
      const countries = source.countries === undefined ? undefined : normalizedNames(source.countries)
      if (cities === null || states === null || countries === null) return null
      result.location[mode] = {
        ...(cities ? { cities } : {}), ...(states ? { states } : {}), ...(countries ? { countries } : {}),
        ...(source.workMode ? { workMode: source.workMode } : {}),
      }
    }
  }
  if (parsed.audience) {
    result.audience = {}
    for (const dimension of ['country', 'city', 'age'] as const) {
      const source = parsed.audience[dimension]
      if (!source) continue
      const targets = normalizedNames(source.targets)
      if (!targets?.length) return null
      result.audience[dimension] = source.mode === 'required'
        ? { mode: 'required', targets, minimumShare: source.minimumShare }
        : { mode: 'preferred', targets, ...(source.minimumShare === undefined ? {} : { minimumShare: source.minimumShare }) }
    }
  }
  if (parsed.performance) result.performance = parsed.performance
  if (parsed.compensation) result.compensation = { ...parsed.compensation, currency: parsed.compensation.currency.toUpperCase() }
  return result
}

export function normalizeCampaignDeliverables(value: unknown): CampaignDeliverableRequirement[] | null {
  if (!Array.isArray(value) || value.length > 12) return null
  const rows: CampaignDeliverableRequirement[] = []
  const seenIds = new Set<string>()
  const seenFormats = new Set<CampaignDeliverableFormat>()
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null
    const item = entry as Record<string, unknown>
    if (typeof item.id !== 'string' || !/^[\w:-]{1,120}$/.test(item.id) || seenIds.has(item.id)
      || !formatSet.has(item.format as CampaignDeliverableFormat) || seenFormats.has(item.format as CampaignDeliverableFormat)
      || typeof item.quantityPerCreator !== 'number' || !Number.isSafeInteger(item.quantityPerCreator)
      || item.quantityPerCreator < 1 || item.quantityPerCreator > 100) return null
    if (item.dueDate !== undefined && item.dueDate !== '' && !isCampaignDateOnly(item.dueDate)) return null
    if (item.description !== undefined && (typeof item.description !== 'string' || item.description.length > 800)) return null
    seenIds.add(item.id)
    seenFormats.add(item.format as CampaignDeliverableFormat)
    rows.push({
      id: item.id,
      format: item.format as CampaignDeliverableFormat,
      quantityPerCreator: item.quantityPerCreator,
      ...(typeof item.dueDate === 'string' && item.dueDate ? { dueDate: item.dueDate } : {}),
      ...(typeof item.description === 'string' && item.description.trim() ? { description: item.description.trim() } : {}),
    })
  }
  return rows.sort((a, b) => a.format.localeCompare(b.format) || a.id.localeCompare(b.id))
}

export function plannedDeliverableTotals(campaign: Pick<Campaign, 'creators' | 'deliverableRequirements' | 'deliverableCount' | 'requiredFormats'>) {
  const slots = campaign.creators > 0 ? campaign.creators : null
  if (campaign.deliverableRequirements) {
    const byFormat = campaign.deliverableRequirements.map((item) => ({
      format: item.format,
      perCreator: item.quantityPerCreator,
      plannedTotal: slots === null ? null : item.quantityPerCreator * slots,
    }))
    const total = slots === null ? null : byFormat.reduce((sum, item) => sum + (item.plannedTotal ?? 0), 0)
    return { creatorSlots: slots, byFormat, total }
  }
  if (!campaign.deliverableCount || !campaign.requiredFormats?.length) return { creatorSlots: slots, byFormat: [], total: null }
  const byFormat = campaign.requiredFormats.map((format) => ({ format, perCreator: campaign.deliverableCount!, plannedTotal: slots === null ? null : campaign.deliverableCount! * slots }))
  return { creatorSlots: slots, byFormat, total: slots === null ? null : byFormat.reduce((sum, item) => sum + (item.plannedTotal ?? 0), 0) }
}

export function campaignRequirementFingerprint(campaign: Pick<Campaign,
  'category' | 'city' | 'objective' | 'targetCountry' | 'targetAgeGroups' | 'requiredLanguages' | 'requiredFormats'
  | 'deliverableCount' | 'deliverableRequirements' | 'opportunityCriteria' | 'deadline' | 'startDate' | 'endDate' | 'timezone'>): string {
  const criteria = normalizeCampaignCriteria(campaign.opportunityCriteria)
  const deliverables = normalizeCampaignDeliverables(campaign.deliverableRequirements ?? [])
  const canonicalCriteria = (value: unknown): unknown => {
    if (typeof value === 'string') return value.trim().normalize('NFC').toLocaleLowerCase('en-IN')
    if (Array.isArray(value)) return value.map(canonicalCriteria).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b)).map(([key, nested]) => [key, canonicalCriteria(nested)]))
    return value
  }
  return JSON.stringify({
    category: campaign.category.trim().normalize('NFC').toLocaleLowerCase('en-IN'),
    city: campaign.city.trim().normalize('NFC').toLocaleLowerCase('en-IN'),
    objective: campaign.objective?.trim().normalize('NFC').toLocaleLowerCase('en-IN') ?? '',
    targetCountry: campaign.targetCountry?.trim().normalize('NFC').toLocaleLowerCase('en-IN') ?? '',
    targetAgeGroups: normalizedNames(campaign.targetAgeGroups ?? []) ?? [],
    requiredLanguages: normalizedNames(campaign.requiredLanguages ?? []) ?? [],
    requiredFormats: normalizedNames(campaign.requiredFormats ?? []) ?? [],
    deliverableCount: campaign.deliverableCount ?? null,
    deliverables,
    criteria: canonicalCriteria(criteria),
    deadline: campaign.deadline,
    startDate: campaign.startDate ?? '',
    endDate: campaign.endDate ?? '',
    timezone: campaign.timezone ?? 'Asia/Kolkata',
  })
}

/** Material contract for deciding whether an open campaign can change while applications depend on it. */
export function campaignMaterialFingerprint(campaign: Campaign): string {
  return JSON.stringify({
    requirements: campaignRequirementFingerprint(campaign),
    creators: campaign.creators,
    totalBudget: totalBudgetMoney(campaign),
    maximumPerCreator: campaign.maximumPerCreator ?? null,
    perDeliverableRate: campaign.perDeliverableRate ?? null,
    description: campaign.description,
    contentGuidelines: campaign.contentGuidelines ?? '',
  })
}

export function campaignHasRequirements(campaign: Campaign): boolean {
  const criteria = normalizeCampaignCriteria(campaign.opportunityCriteria)
  return Boolean(criteria && Object.keys(criteria).length)
}
