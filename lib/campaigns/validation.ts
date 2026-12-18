import type { Campaign, CampaignDeliverableFormat } from '../ccb-data'
import { demoBrandId, validCampaignOwner } from './identity.ts'
import { isCampaignMoney, totalBudgetMoney } from './money.ts'
import { normalizeCampaignCriteria, normalizeCampaignDeliverables, plannedDeliverableTotals } from './requirements.ts'
import { validateCampaignDates } from './time.ts'

export const campaignCategories = ['Finance', 'Lifestyle', 'Technology', 'Food', 'Fitness', 'Education', 'Fashion', 'Travel'] as const
export const campaignObjectives = ['Awareness', 'Engagement', 'Content production', 'Reach and qualified visits', 'Lead generation'] as const
export const campaignFormatLabels: Readonly<Record<CampaignDeliverableFormat, string>> = {
  reel: 'Reel', 'feed-post': 'Feed post', story: 'Story', carousel: 'Carousel', custom: 'Other agreed format',
}

export type CampaignValidationIssue = { field: string; kind: 'field' | 'cross-field'; code: string; message: string }
export type CampaignValidationMode = 'draft' | 'publish'

function issue(field: string, code: string, message: string, kind: CampaignValidationIssue['kind'] = 'field'): CampaignValidationIssue {
  return { field, code, message, kind }
}

function overlaps(left: readonly string[] = [], right: readonly string[] = []): boolean {
  const values = new Set(left.map((value) => value.toLocaleLowerCase('en-IN')))
  return right.some((value) => values.has(value.toLocaleLowerCase('en-IN')))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

/** Keep actionable cross-field errors visible even when the shared runtime parser rejects the whole criteria object. */
function rawCriteriaIssues(value: unknown): CampaignValidationIssue[] {
  if (!isRecord(value)) return []
  const result: CampaignValidationIssue[] = []
  for (const key of ['categories', 'skills', 'formats', 'languages'] as const) {
    const attribute = value[key]
    if (!isRecord(attribute) || !Array.isArray(attribute.required) || !Array.isArray(attribute.preferred)
      || !attribute.required.every((item) => typeof item === 'string') || !attribute.preferred.every((item) => typeof item === 'string')) continue
    if (overlaps(attribute.required as string[], attribute.preferred as string[])) {
      result.push(issue(`opportunityCriteria.${key}`, 'contradictory-priority', 'A creator attribute cannot be both mandatory and preferred.', 'cross-field'))
    }
  }
  const performance = value.performance
  const followers = isRecord(performance) ? performance.followers : undefined
  if (isRecord(followers) && typeof followers.minimum === 'number' && typeof followers.maximum === 'number'
    && followers.minimum > followers.maximum) {
    result.push(issue('opportunityCriteria.performance.followers', 'reversed-follower-range', 'The minimum follower count cannot exceed the maximum.', 'cross-field'))
  }
  const audience = value.audience
  if (isRecord(audience)) for (const dimension of ['country', 'city', 'age'] as const) {
    const target = audience[dimension]
    if (!isRecord(target)) continue
    const share = target.minimumShare
    if (target.mode === 'required' && share === undefined
      || share !== undefined && typeof share === 'number' && (!(share > 0) || share > 1)) {
      result.push(issue(`opportunityCriteria.audience.${dimension}`, 'invalid-audience-share', 'Audience share must be greater than 0% and at most 100%; required audience criteria need a share.', 'cross-field'))
    }
  }
  return result
}

export function validateCampaign(campaign: Campaign, options: { mode: CampaignValidationMode; today: string }): CampaignValidationIssue[] {
  const issues = validateCampaignFields(campaign, options)
  if (!validCampaignOwner(campaign.brand, campaign.ownerBrandId)) issues.push(issue('brand', 'invalid-owner', 'Choose an available Brand workspace.'))
  return issues
}

/** Identity and resource ownership are checked by the calling workspace adapter. */
export function validateCampaignFields(campaign: Campaign, options: { mode: CampaignValidationMode; today: string }): CampaignValidationIssue[] {
  const issues: CampaignValidationIssue[] = []
  const publish = options.mode === 'publish'
  if (typeof campaign.id !== 'string' || !/^[\w:-]{1,160}$/.test(campaign.id)) issues.push(issue('id', 'invalid-id', 'Campaign identity is invalid.'))
  if (!campaign.title.trim() || campaign.title.length > 90 || (publish && campaign.title.trim().length < 3)) {
    issues.push(issue('title', 'invalid-title', publish ? 'Add a campaign name of at least three characters.' : 'Add a campaign name before saving this draft.'))
  }
  if (campaign.description.length > 600 || (publish && !campaign.description.trim())) issues.push(issue('description', 'invalid-description', 'Add a clear creator-facing campaign description (up to 600 characters).'))
  if (publish && !campaignCategories.includes(campaign.category as typeof campaignCategories[number])) issues.push(issue('category', 'unsupported-category', 'Choose a supported campaign category.'))
  if (publish && !campaignObjectives.includes(campaign.objective as typeof campaignObjectives[number])) issues.push(issue('objective', 'unsupported-objective', 'Choose a supported campaign objective.'))
  if (campaign.city.length > 120 || (publish && !campaign.city.trim() && !campaign.targetCountry?.trim())) issues.push(issue('city', 'missing-target', 'Specify a target city or country.'))
  if (!Number.isSafeInteger(campaign.creators) || campaign.creators < 0 || campaign.creators > 500 || (publish && campaign.creators < 1)) {
    issues.push(issue('creators', 'invalid-planned-slots', 'Planned creator slots must be a whole number from 1 to 500 before publication.'))
  }

  const budget = totalBudgetMoney(campaign)
  if (!budget) issues.push(issue('budget', 'invalid-total-budget', 'Enter a valid non-negative campaign budget with up to two decimal places.'))
  else if (publish && budget.minorUnits <= 0) issues.push(issue('budget', 'unpaid-not-supported', 'A positive campaign budget is required for publication.'))
  else if (publish && budget.currency !== 'INR') issues.push(issue('budget', 'currency-not-supported', 'The current Creator marketplace application flow supports INR only. This draft cannot be published in another currency.'))
  for (const [field, money] of [['maximumPerCreator', campaign.maximumPerCreator], ['perDeliverableRate', campaign.perDeliverableRate]] as const) {
    if (money !== undefined && (!isCampaignMoney(money) || money.minorUnits <= 0)) issues.push(issue(field, 'invalid-budget-limit', 'Use a positive amount and an explicit supported currency.'))
    else if (money && budget && money.currency !== budget.currency) issues.push(issue(field, 'currency-mismatch', 'Budget limits must use the same currency as the campaign total.'))
  }
  if (campaign.maximumPerCreator && campaign.creators === 1 && budget && campaign.maximumPerCreator.minorUnits > budget.minorUnits) {
    issues.push(issue('maximumPerCreator', 'cap-exceeds-total', 'The per-creator maximum cannot exceed the total when one creator slot is planned.', 'cross-field'))
  }

  const criteria = normalizeCampaignCriteria(campaign.opportunityCriteria)
  if (criteria === null) {
    issues.push(issue('opportunityCriteria', 'invalid-criteria', 'Review the creator, audience and measurement requirements.'))
    issues.push(...rawCriteriaIssues(campaign.opportunityCriteria))
  }
  if (criteria) {
    for (const key of ['categories', 'skills', 'formats', 'languages'] as const) {
      const value = criteria[key]
      if (value && overlaps(value.required, value.preferred)) issues.push(issue(`opportunityCriteria.${key}`, 'contradictory-priority', 'A creator attribute cannot be both mandatory and preferred.', 'cross-field'))
    }
    const follower = criteria.performance?.followers
    if (follower && follower.maximum !== undefined && follower.minimum > follower.maximum) {
      issues.push(issue('opportunityCriteria.performance.followers', 'reversed-follower-range', 'The minimum follower count cannot exceed the maximum.', 'cross-field'))
    }
    for (const [dimension, target] of Object.entries(criteria.audience ?? {})) {
      if (!target) continue
      if (target.mode === 'required' && (!(target.minimumShare > 0) || target.minimumShare > 1)) {
        issues.push(issue(`opportunityCriteria.audience.${dimension}`, 'invalid-audience-share', 'A mandatory audience share must be greater than 0% and at most 100%.', 'cross-field'))
      }
      if (target.mode === 'preferred' && target.minimumShare !== undefined && (!(target.minimumShare > 0) || target.minimumShare > 1)) {
        issues.push(issue(`opportunityCriteria.audience.${dimension}`, 'invalid-audience-share', 'A preferred audience share must be greater than 0% and at most 100%.', 'cross-field'))
      }
    }
  }

  const deliverables = normalizeCampaignDeliverables(campaign.deliverableRequirements ?? [])
  if (campaign.deliverableRequirements !== undefined && deliverables === null) issues.push(issue('deliverableRequirements', 'invalid-deliverables', 'Use supported formats and positive whole-number quantities.'))
  if (publish && !deliverables?.length) issues.push(issue('deliverableRequirements', 'missing-deliverables', 'Add at least one supported deliverable format and quantity.'))
  if (deliverables) {
    const formats = deliverables.map((item) => campaignFormatLabels[item.format])
    if (campaign.requiredFormats?.length && campaign.requiredFormats.some((format) => !formats.includes(format))) {
      issues.push(issue('requiredFormats', 'format-mismatch', 'Creator-facing format requirements must match the deliverable plan.', 'cross-field'))
    }
    const dueDates = deliverables.flatMap((item) => item.dueDate ? [item.dueDate] : [])
    for (const validation of validateCampaignDates({ deadline: campaign.deadline, startDate: campaign.startDate, endDate: campaign.endDate,
      timezone: campaign.timezone, dueDates, requireComplete: publish, today: options.today })) {
      issues.push(issue(validation.field, 'invalid-timeline', validation.message, validation.field === 'deadline' || validation.field === 'endDate' ? 'cross-field' : 'field'))
    }
    const totals = plannedDeliverableTotals({ ...campaign, deliverableRequirements: deliverables })
    if (totals.byFormat.some((row) => !Number.isSafeInteger(row.plannedTotal ?? 0))) issues.push(issue('deliverableRequirements', 'total-overflow', 'The planned deliverable total is too large.', 'cross-field'))
  } else {
    for (const validation of validateCampaignDates({ deadline: campaign.deadline, startDate: campaign.startDate, endDate: campaign.endDate,
      timezone: campaign.timezone, requireComplete: publish, today: options.today })) {
      issues.push(issue(validation.field, 'invalid-timeline', validation.message, validation.field === 'deadline' || validation.field === 'endDate' ? 'cross-field' : 'field'))
    }
  }
  if (publish && (!Array.isArray(campaign.requiredFormats) || !campaign.requiredFormats.length)) {
    issues.push(issue('requiredFormats', 'missing-public-format', 'List at least one creator-facing deliverable format.'))
  }
  return issues
}

export function campaignReadiness(campaign: Campaign, today: string): { ready: boolean; issues: CampaignValidationIssue[] } {
  const issues = validateCampaign(campaign, { mode: 'publish', today })
  return { ready: issues.length === 0, issues }
}

export function supportedCampaignOwner(brandName: string): boolean {
  return demoBrandId(brandName) !== null
}
