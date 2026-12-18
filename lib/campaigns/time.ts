export function isCampaignDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function isSupportedCampaignTimezone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 80) return false
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true } catch { return false }
}

export function localCampaignDate(instant: string, timezone: string): string | null {
  const date = new Date(instant)
  if (!Number.isFinite(date.getTime()) || !isSupportedCampaignTimezone(timezone)) return null
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  const result = `${value.year}-${value.month}-${value.day}`
  return isCampaignDateOnly(result) ? result : null
}

/** Date-only values remain calendar dates in the campaign's named timezone. */
export function validateCampaignDates(input: {
  deadline?: string
  startDate?: string
  endDate?: string
  timezone?: string
  dueDates?: readonly string[]
  requireComplete?: boolean
  today?: string
}): { field: string; message: string }[] {
  const issues: { field: string; message: string }[] = []
  const required = input.requireComplete === true
  if (input.timezone && !isSupportedCampaignTimezone(input.timezone)) issues.push({ field: 'timezone', message: 'Choose a supported time zone.' })
  if (!input.timezone && required) issues.push({ field: 'timezone', message: 'Choose a campaign time zone.' })
  for (const [field, value] of [['deadline', input.deadline], ['startDate', input.startDate], ['endDate', input.endDate]] as const) {
    if (value === undefined || value === '') {
      if (required) issues.push({ field, message: 'Add this campaign date before publishing.' })
      continue
    }
    if (!isCampaignDateOnly(value)) issues.push({ field, message: 'Enter a real calendar date.' })
  }
  if (input.deadline && input.startDate && isCampaignDateOnly(input.deadline) && isCampaignDateOnly(input.startDate) && input.deadline > input.startDate) {
    issues.push({ field: 'deadline', message: 'The application deadline must be on or before the campaign start date.' })
  }
  if (input.startDate && input.endDate && isCampaignDateOnly(input.startDate) && isCampaignDateOnly(input.endDate) && input.endDate < input.startDate) {
    issues.push({ field: 'endDate', message: 'The campaign end date cannot be before its start date.' })
  }
  if (required && input.deadline && input.today && isCampaignDateOnly(input.deadline) && isCampaignDateOnly(input.today) && input.deadline < input.today) {
    issues.push({ field: 'deadline', message: 'The application deadline has passed. Choose a future or current date.' })
  }
  for (const dueDate of input.dueDates ?? []) {
    if (!isCampaignDateOnly(dueDate)) issues.push({ field: 'deliverableDueDate', message: 'Each deliverable deadline must be a real calendar date.' })
    else if (input.startDate && input.endDate && isCampaignDateOnly(input.startDate) && isCampaignDateOnly(input.endDate)
      && (dueDate < input.startDate || dueDate > input.endDate)) {
      issues.push({ field: 'deliverableDueDate', message: 'Deliverable deadlines must fall within the campaign dates.' })
    }
  }
  return issues
}
