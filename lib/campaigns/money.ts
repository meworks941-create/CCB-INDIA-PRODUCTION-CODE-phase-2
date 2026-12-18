import type { Campaign, CampaignMoney } from '../ccb-data'

export const demoCampaignCurrencies = ['INR', 'USD', 'EUR', 'GBP', 'AED'] as const
export type CampaignCurrency = typeof demoCampaignCurrencies[number]

export function isCampaignMoney(value: unknown): value is CampaignMoney {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const row = value as Record<string, unknown>
  return typeof row.currency === 'string' && /^[A-Z]{3}$/.test(row.currency)
    && typeof row.minorUnits === 'number' && Number.isSafeInteger(row.minorUnits) && row.minorUnits >= 0
}

/** Parse a decimal major-unit form value without floating-point arithmetic. */
export function parseMoneyMinorUnits(value: unknown): number | null {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(value.trim())) return null
  const [whole, fraction = ''] = value.trim().split('.')
  const minor = Number(whole) * 100 + Number((fraction + '00').slice(0, 2))
  return Number.isSafeInteger(minor) ? minor : null
}

export function totalBudgetMoney(campaign: Pick<Campaign, 'budget' | 'totalBudget'>): CampaignMoney | null {
  if (campaign.totalBudget !== undefined) return isCampaignMoney(campaign.totalBudget) ? campaign.totalBudget : null
  if (typeof campaign.budget !== 'number' || !Number.isFinite(campaign.budget) || campaign.budget < 0) return null
  const minorUnits = Math.round(campaign.budget * 100)
  if (!Number.isSafeInteger(minorUnits) || Math.abs(campaign.budget * 100 - minorUnits) > 1e-7) return null
  return { currency: 'INR', minorUnits }
}

export function majorUnits(money: CampaignMoney): number {
  return money.minorUnits / 100
}

export function formatCampaignMoney(money: CampaignMoney | null, locale = 'en-IN'): string {
  if (!money || !isCampaignMoney(money)) return 'Unavailable'
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: money.currency, maximumFractionDigits: 2 })
      .format(majorUnits(money))
  } catch {
    return `${money.currency} ${(majorUnits(money)).toFixed(2)}`
  }
}

export function formatCampaignBudget(campaign: Pick<Campaign, 'budget' | 'totalBudget'>): string {
  return formatCampaignMoney(totalBudgetMoney(campaign))
}

/** Totals stay partitioned by currency; there is intentionally no implicit FX conversion. */
export function sumMoneyByCurrency(values: readonly CampaignMoney[]): CampaignMoney[] {
  const totals = new Map<string, number>()
  const overflowed = new Set<string>()
  for (const value of values) {
    if (!isCampaignMoney(value)) continue
    if (overflowed.has(value.currency)) continue
    const next = (totals.get(value.currency) ?? 0) + value.minorUnits
    if (Number.isSafeInteger(next)) totals.set(value.currency, next)
    else { totals.delete(value.currency); overflowed.add(value.currency) }
  }
  return [...totals.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([currency, minorUnits]) => ({ currency, minorUnits }))
}

export function campaignBudgetMinorUnits(campaign: Pick<Campaign, 'budget' | 'totalBudget'>): number | null {
  return totalBudgetMoney(campaign)?.minorUnits ?? null
}
