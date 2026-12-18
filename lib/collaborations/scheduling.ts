import type { AvailabilityDay, AvailabilityResolution, CapacityAssessment, CapacityDimension, CollaborationDeliverable, CollaborationAvailability, C13Actor, DomainResult, ScheduledCommitment, SchedulingConflict, Weekday } from './contracts'

const DAY_MS = 86_400_000
const DAY_NAMES: Weekday[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const MAX_RANGE_DAYS = 366
const dateFormatters = new Map<string, Intl.DateTimeFormat>()
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/i

type EpochInterval = { start: number; end: number; startAt: string; endAt: string }
export type AvailabilitySource = CollaborationAvailability & { availableDays?: readonly string[]; unavailableDates?: readonly string[]; maxConcurrent?: number; status?: 'Available' | 'Limited' | 'Unavailable' }

export function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function addDateDays(value: string, amount: number): string | null {
  if (!isDateOnly(value) || !Number.isInteger(amount)) return null
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + amount))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

export function weekdayForDate(value: string): Weekday | null {
  if (!isDateOnly(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  return DAY_NAMES[(new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7]
}

export function localDateAt(value: string, timezone: string): string | null {
  const epoch = parseInstant(value)
  if (epoch === null) return null
  let formatter = dateFormatters.get(timezone)
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
      if (dateFormatters.size < 64) dateFormatters.set(timezone, formatter)
    } catch { return null }
  }
  const parts = formatter.formatToParts(epoch)
  const part = Object.fromEntries(parts.map(({ type, value: text }) => [type, text]))
  return `${part.year}-${part.month}-${part.day}`
}

export function validTimezone(timezone: string): boolean {
  try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(0); return true } catch { return false }
}

function parseInstant(value: string): number | null {
  if (!ISO_INSTANT.test(value)) return null
  const fields = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/i.exec(value)
  if (!fields || !isDateOnly(fields[1]) || Number(fields[2]) > 23 || Number(fields[3]) > 59 || Number(fields[4] ?? 0) > 59) return null
  if (fields[5].toUpperCase() !== 'Z') {
    const offset = /(\d{2}):(\d{2})$/.exec(fields[5])
    if (!offset || Number(offset[1]) > 23 || Number(offset[2]) > 59) return null
  }
  const epoch = Date.parse(value)
  return Number.isFinite(epoch) ? epoch : null
}

function toIso(epoch: number): string { return new Date(epoch).toISOString() }

function validLocalTime(value: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  return !!match && Number(match[1]) < 24 && Number(match[2]) < 60
}

function weekdayLocalTimeToEpoch(date: string, time: string, timezone: string): number | null {
  if (!isDateOnly(date) || !validLocalTime(time) || !validTimezone(timezone)) return null
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  const target = Date.UTC(year, month - 1, day, hour, minute)
  let candidate = target
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(candidate)
    const fields = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]))
    const represented = Date.UTC(fields.year, fields.month - 1, fields.day, fields.hour, fields.minute)
    const offset = represented - candidate
    const next = target - offset
    if (next === candidate) break
    candidate = next
  }
  const local = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(candidate)
  const fields = Object.fromEntries(local.map(({ type, value }) => [type, value]))
  if (`${fields.year}-${fields.month}-${fields.day}` !== date || `${fields.hour}:${fields.minute}` !== time) return null
  return candidate
}

export function localDateTimeToInstant(date: string, time: string, timezone: string): string | null {
  const epoch = weekdayLocalTimeToEpoch(date, time, timezone)
  return epoch === null ? null : toIso(epoch)
}

export function isValidLocalInterval(interval: { start: string; end: string }): boolean {
  return validLocalTime(interval.start) && validLocalTime(interval.end) && interval.start !== interval.end
}

/** A07 availability boundary. It rejects contradictory exceptions and invalid capacity/time settings before state is persisted. */
export function updateAvailabilitySettings<T extends AvailabilitySource>(input: {
  current: T
  next: T
  actor: C13Actor
  ownerCreatorId: string
}): DomainResult<T> {
  if (input.actor.role !== 'creator' || input.actor.id !== input.ownerCreatorId) return { ok: false, reason: 'owner-mismatch' }
  const next = input.next
  if (next.timezone && !validTimezone(next.timezone)) return { ok: false, reason: 'invalid-timezone' }
  if (next.status !== undefined && !['Available', 'Limited', 'Unavailable'].includes(next.status)) return { ok: false, reason: 'invalid-availability-status' }
  if (next.availableDays && next.availableDays.some((day) => !DAY_NAMES.includes(day as Weekday))) return { ok: false, reason: 'invalid-weekday' }
  const exceptionDates = new Set<string>()
  for (const exception of next.dateExceptions ?? []) {
    if (!isDateOnly(exception.date) || exceptionDates.has(exception.date) || !['available', 'partially-available', 'unavailable'].includes(exception.state)) return { ok: false, reason: 'duplicate-or-invalid-date-exception' }
    exceptionDates.add(exception.date)
    if (exception.intervals?.some((interval) => !isValidLocalInterval(interval))) return { ok: false, reason: 'invalid-exception-interval' }
    if (exception.state === 'partially-available' && !exception.intervals?.length) return { ok: false, reason: 'partial-exception-requires-intervals' }
    if (exception.state === 'unavailable' && exception.intervals?.length) return { ok: false, reason: 'unavailable-exception-cannot-have-available-intervals' }
  }
  const unavailableDates = new Set(next.unavailableDates ?? [])
  for (const date of unavailableDates) {
    if (!isDateOnly(date)) return { ok: false, reason: 'invalid-unavailable-date' }
    const exception = next.dateExceptions?.find((entry) => entry.date === date)
    if (exception && exception.state !== 'unavailable') return { ok: false, reason: 'conflicting-date-exception' }
  }
  for (const [weekday, intervals] of Object.entries(next.weeklyIntervals ?? {})) {
    if (!DAY_NAMES.includes(weekday as Weekday) || intervals?.some((interval) => !isValidLocalInterval(interval))) return { ok: false, reason: 'invalid-weekly-interval' }
  }
  for (const interval of next.unavailableIntervals ?? []) {
    const start = parseInstant(interval.startAt)
    const end = parseInstant(interval.endAt)
    if (start === null || end === null || end <= start) return { ok: false, reason: 'invalid-unavailable-interval' }
  }
  for (const field of ['bufferBeforeMinutes', 'bufferAfterMinutes', 'maxDailyWorkMinutes', 'maxWeeklyWorkMinutes'] as const) {
    const value = next[field]
    if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 1_000_000)) return { ok: false, reason: `invalid-${field}` }
  }
  if (next.maxConcurrent !== undefined && (!Number.isInteger(next.maxConcurrent) || next.maxConcurrent < 0 || next.maxConcurrent > 10_000)) return { ok: false, reason: 'invalid-max-concurrent' }
  return { ok: true, value: { ...next, unavailableDates: [...unavailableDates].sort() } }
}

function normalize(intervals: EpochInterval[]): EpochInterval[] {
  const sorted = intervals.filter(({ start, end }) => Number.isFinite(start) && Number.isFinite(end) && end > start).sort((a, b) => a.start - b.start || a.end - b.end)
  const merged: EpochInterval[] = []
  for (const interval of sorted) {
    const previous = merged[merged.length - 1]
    if (!previous || interval.start > previous.end) merged.push({ ...interval })
    else if (interval.end > previous.end) {
      previous.end = interval.end
      previous.endAt = interval.endAt
    }
  }
  return merged
}

function intersects(a: EpochInterval, b: EpochInterval): boolean { return a.start < b.end && b.start < a.end }

function clip(intervals: EpochInterval[], boundary: EpochInterval): EpochInterval[] {
  return intervals.flatMap((interval) => {
    const start = Math.max(interval.start, boundary.start)
    const end = Math.min(interval.end, boundary.end)
    return end > start ? [{ start, end, startAt: toIso(start), endAt: toIso(end) }] : []
  })
}

function totalMinutes(intervals: EpochInterval[]): number {
  return normalize(intervals).reduce((sum, interval) => sum + (interval.end - interval.start) / 60_000, 0)
}

function subtractIntervals(base: EpochInterval[], blocked: EpochInterval[]): EpochInterval[] {
  const exclusions = normalize(blocked)
  const result: EpochInterval[] = []
  for (const available of normalize(base)) {
    let cursor = available.start
    for (const block of exclusions) {
      if (block.end <= cursor) continue
      if (block.start >= available.end) break
      if (block.start > cursor) result.push({ start: cursor, end: Math.min(block.start, available.end), startAt: toIso(cursor), endAt: toIso(Math.min(block.start, available.end)) })
      cursor = Math.max(cursor, block.end)
      if (cursor >= available.end) break
    }
    if (cursor < available.end) result.push({ start: cursor, end: available.end, startAt: toIso(cursor), endAt: available.endAt })
  }
  return result
}

function localIntervalsForDate(date: string, weekday: Weekday, intervals: readonly { start: string; end: string }[], timezone: string): EpochInterval[] | null {
  const startOfDay = weekdayLocalTimeToEpoch(date, '00:00', timezone)
  const nextDate = addDateDays(date, 1)
  const endOfDay = nextDate ? weekdayLocalTimeToEpoch(nextDate, '00:00', timezone) : null
  if (startOfDay === null || endOfDay === null) return null
  const dayBoundary = { start: startOfDay, end: endOfDay, startAt: toIso(startOfDay), endAt: toIso(endOfDay) }
  const converted: EpochInterval[] = []
  for (const interval of intervals) {
    if (!validLocalTime(interval.start) || !validLocalTime(interval.end) || interval.start === interval.end) return null
    const start = weekdayLocalTimeToEpoch(date, interval.start, timezone)
    let endDate = date
    if (interval.end < interval.start) endDate = addDateDays(date, 1) ?? ''
    const end = endDate ? weekdayLocalTimeToEpoch(endDate, interval.end, timezone) : null
    if (start === null || end === null || end <= start) return null
    converted.push(...clip([{ start, end, startAt: toIso(start), endAt: toIso(end) }], dayBoundary))
  }
  return normalize(converted)
}

function localIntervalsForRuleDate(ruleDate: string, clipDate: string, intervals: readonly { start: string; end: string }[], timezone: string): EpochInterval[] | null {
  const clipStart = weekdayLocalTimeToEpoch(clipDate, '00:00', timezone)
  const nextDate = addDateDays(clipDate, 1)
  const clipEnd = nextDate ? weekdayLocalTimeToEpoch(nextDate, '00:00', timezone) : null
  if (clipStart === null || clipEnd === null) return null
  const boundary = { start: clipStart, end: clipEnd, startAt: toIso(clipStart), endAt: toIso(clipEnd) }
  const converted: EpochInterval[] = []
  for (const interval of intervals) {
    if (!validLocalTime(interval.start) || !validLocalTime(interval.end) || interval.start === interval.end) return null
    const start = weekdayLocalTimeToEpoch(ruleDate, interval.start, timezone)
    const endDate = interval.end < interval.start ? addDateDays(ruleDate, 1) : ruleDate
    const end = endDate ? weekdayLocalTimeToEpoch(endDate, interval.end, timezone) : null
    if (start === null || end === null || end <= start) return null
    converted.push(...clip([{ start, end, startAt: toIso(start), endAt: toIso(end) }], boundary))
  }
  return normalize(converted)
}

function dateOrdinal(value: string): number {
  const [year, month, day] = value.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

function dayPolicy(source: AvailabilitySource, date: string): { state: AvailabilityDay['state']; exact: boolean; intervals: EpochInterval[] | null; reason: string[] } {
  const timezone = source.timezone ?? 'Asia/Kolkata'
  const exception = source.dateExceptions?.find((item) => item.date === date)
  const unavailableDay = source.unavailableDates?.includes(date) ?? false
  if (exception && unavailableDay && exception.state !== 'unavailable') return { state: 'unknown', exact: false, intervals: null, reason: ['conflicting-date-exceptions'] }
  if (exception?.state === 'unavailable' || unavailableDay) return { state: 'unavailable', exact: true, intervals: [], reason: ['date-marked-unavailable'] }

  const weekday = weekdayForDate(date)
  if (!weekday) return { state: 'unknown', exact: false, intervals: null, reason: ['invalid-date'] }
  if (exception) {
    if (exception.state === 'partially-available') {
      if (!exception.intervals?.length) return { state: 'unknown', exact: false, intervals: null, reason: ['partial-exception-missing-intervals'] }
      const intervals = localIntervalsForDate(date, weekday, exception.intervals, timezone)
      return intervals === null ? { state: 'unknown', exact: false, intervals: null, reason: ['invalid-exception-interval'] } : { state: intervals.length ? 'partially-available' : 'unavailable', exact: true, intervals, reason: ['date-specific-availability'] }
    }
    if (exception.state === 'available') {
      if (!exception.intervals) return { state: 'available', exact: false, intervals: null, reason: ['date-specific-day-availability'] }
      const intervals = localIntervalsForDate(date, weekday, exception.intervals, timezone)
      return intervals === null ? { state: 'unknown', exact: false, intervals: null, reason: ['invalid-exception-interval'] } : { state: intervals.length ? 'available' : 'unavailable', exact: true, intervals, reason: ['date-specific-availability'] }
    }
  }
  if (source.status === 'Unavailable') return { state: 'unavailable', exact: true, intervals: [], reason: ['availability-marked-unavailable'] }

  const days = source.availableDays
  if (!days) return { state: 'unknown', exact: false, intervals: null, reason: ['weekly-availability-not-configured'] }
  const priorDate = addDateDays(date, -1)
  const priorWeekday = priorDate ? weekdayForDate(priorDate) : null
  const priorIntervals = priorWeekday ? source.weeklyIntervals?.[priorWeekday] : undefined
  const overnightCarry = priorDate && priorIntervals?.length
    ? localIntervalsForRuleDate(priorDate, date, priorIntervals.filter((item) => validLocalTime(item.start) && validLocalTime(item.end) && item.end < item.start), timezone)
    : []
  if (overnightCarry === null) return { state: 'unknown', exact: false, intervals: null, reason: ['invalid-weekly-interval'] }
  if (!days.includes(weekday)) return overnightCarry.length ? { state: 'partially-available', exact: true, intervals: overnightCarry, reason: ['cross-midnight-availability'] } : { state: 'unavailable', exact: true, intervals: [], reason: ['weekday-not-selected'] }
  if (source.weeklyIntervals && Object.hasOwn(source.weeklyIntervals, weekday)) {
    const intervals = source.weeklyIntervals[weekday] ?? []
    const current = intervals.length ? localIntervalsForDate(date, weekday, intervals, timezone) : []
    if (current === null) return { state: 'unknown', exact: false, intervals: null, reason: ['invalid-weekly-interval'] }
    const normalized = normalize([...current, ...overnightCarry])
    return { state: normalized.length ? (overnightCarry.length ? 'partially-available' : 'available') : 'unavailable', exact: true, intervals: normalized, reason: [intervals.length ? 'weekly-working-hours' : 'no-working-intervals-configured', ...(overnightCarry.length ? ['cross-midnight-availability'] : [])] }
  }
  return overnightCarry.length ? { state: 'partially-available', exact: true, intervals: overnightCarry, reason: ['cross-midnight-availability'] } : { state: 'available', exact: false, intervals: null, reason: ['day-availability-only'] }
}

function commitmentIntervals(commitments: readonly ScheduledCommitment[], source: AvailabilitySource, ownerCreatorId: string): EpochInterval[] {
  const before = Math.max(0, Number(source.bufferBeforeMinutes) || 0) * 60_000
  const after = Math.max(0, Number(source.bufferAfterMinutes) || 0) * 60_000
  return commitments.filter((item) => item.ownerCreatorId === ownerCreatorId && item.state === 'scheduled').flatMap((item) => {
    const start = parseInstant(item.startAt)
    const end = parseInstant(item.endAt)
    if (start === null || end === null || end <= start) return []
    return [{ start: start - before, end: end + after, startAt: toIso(start - before), endAt: toIso(end + after) }]
  })
}

function explicitUnavailability(source: AvailabilitySource, timezone: string): EpochInterval[] {
  return (source.unavailableIntervals ?? []).flatMap((item) => {
    const start = parseInstant(item.startAt)
    const end = parseInstant(item.endAt)
    if (start === null || end === null || end <= start) return []
    return [{ start, end, startAt: toIso(start), endAt: toIso(end) }]
  })
}

function unknownAvailability(reason: string, limitation: string): AvailabilityResolution {
  return { state: 'unknown', days: [], intervals: [], knownAvailableMinutes: null, reasonCodes: [reason], limitations: [limitation] }
}

/** A01. Resolves date-level availability and subtracts the union of known occupied intervals. */
export function resolveAvailability(
  source: AvailabilitySource,
  startDate: string,
  endDateInclusive: string,
  commitments: readonly ScheduledCommitment[] = [],
  ownerCreatorId: string,
): AvailabilityResolution {
  if (!ownerCreatorId.trim()) return unknownAvailability('owner-required', 'Availability must be resolved for a specific creator account.')
  if (!isDateOnly(startDate) || !isDateOnly(endDateInclusive) || startDate > endDateInclusive) return unknownAvailability('invalid-range', 'The requested dates are invalid or reversed.')
  const daysSpan = Math.floor((dateOrdinal(endDateInclusive) - dateOrdinal(startDate)) / DAY_MS)
  if (!Number.isFinite(daysSpan) || Math.abs(daysSpan) + 1 > MAX_RANGE_DAYS) return unknownAvailability('range-too-large', `Availability ranges are limited to ${MAX_RANGE_DAYS} local dates.`)
  const timezone = source.timezone ?? 'Asia/Kolkata'
  if (!validTimezone(timezone)) return unknownAvailability('invalid-timezone', 'The configured timezone is not supported by this browser.')
  const exceptions = source.dateExceptions ?? []
  const exceptionDates = new Set<string>()
  for (const exception of exceptions) {
    if (!isDateOnly(exception.date) || exceptionDates.has(exception.date) || !['available', 'partially-available', 'unavailable'].includes(exception.state)) return unknownAvailability('invalid-date-exception', 'Availability contains an invalid or duplicate date exception.')
    if (exception.intervals?.some((interval) => !isValidLocalInterval(interval))) return unknownAvailability('invalid-date-exception', 'Availability contains an invalid local-time interval.')
    exceptionDates.add(exception.date)
  }
  const ownerCommitments = commitments.filter((item) => item.ownerCreatorId === ownerCreatorId)
  for (const interval of source.unavailableIntervals ?? []) {
    const start = parseInstant(interval.startAt)
    const end = parseInstant(interval.endAt)
    if (start === null || end === null || end <= start) return unknownAvailability('invalid-unavailable-interval', 'Availability contains an invalid unavailable interval.')
  }
  for (const interval of ownerCommitments) {
    const start = parseInstant(interval.startAt)
    const end = parseInstant(interval.endAt)
    if (interval.state === 'scheduled' && (start === null || end === null || end <= start)) return unknownAvailability('invalid-commitment-interval', 'A scheduled commitment has an invalid start or end time.')
  }

  const blocked = [...commitmentIntervals(ownerCommitments, source, ownerCreatorId), ...explicitUnavailability(source, timezone)]
  const days: AvailabilityDay[] = []
  const allIntervals: EpochInterval[] = []
  let exactMinutes = 0
  let everyDayHasExactHours = true
  const reasonCodes = new Set<string>()
  for (let index = 0; index <= Math.abs(daysSpan); index += 1) {
    const date = addDateDays(startDate, index)
    if (!date) return unknownAvailability('invalid-range', 'The requested date range could not be expanded safely.')
    const policy = dayPolicy(source, date)
    policy.reason.forEach((reason) => reasonCodes.add(reason))
    if (policy.intervals === null) everyDayHasExactHours = false
    let intervals: EpochInterval[] = []
    let availableMinutes: number | null = null
    let state = policy.state
    if (policy.intervals !== null) {
      intervals = subtractIntervals(policy.intervals, blocked)
      const before = totalMinutes(policy.intervals)
      const after = totalMinutes(intervals)
      exactMinutes += after
      availableMinutes = after
      if (before === 0 || after === 0) state = 'unavailable'
      else if (after < before) state = 'partially-available'
      else if (policy.state !== 'partially-available') state = 'available'
    } else if (policy.state === 'available') {
      const dayStart = weekdayLocalTimeToEpoch(date, '00:00', timezone)
      const nextDate = addDateDays(date, 1)
      const dayEnd = nextDate ? weekdayLocalTimeToEpoch(nextDate, '00:00', timezone) : null
      const dayBoundary = dayStart !== null && dayEnd !== null ? { start: dayStart, end: dayEnd, startAt: toIso(dayStart), endAt: toIso(dayEnd) } : null
      const scheduledHere = ownerCommitments.some((item) => item.state === 'scheduled' && parseInstant(item.startAt) !== null && parseInstant(item.endAt) !== null && dayBoundary !== null && intersects({ start: parseInstant(item.startAt)!, end: parseInstant(item.endAt)!, startAt: item.startAt, endAt: item.endAt }, dayBoundary))
      const explicitBlockedHere = dayBoundary ? explicitUnavailability(source, timezone).some((interval) => intersects(interval, dayBoundary)) : false
      if (scheduledHere || explicitBlockedHere) {
        state = 'partially-available'
        reasonCodes.add(scheduledHere ? 'day-level-availability-with-scheduled-work' : 'day-level-availability-with-unavailable-time')
      }
    }
    intervals.forEach((interval) => allIntervals.push(interval))
    days.push({ date, state, intervals: intervals.map(({ startAt, endAt }) => ({ startAt, endAt })), availableMinutes, reasonCodes: [...policy.reason] })
  }
  const knownStates = days.map((day) => day.state)
  const state: AvailabilityResolution['state'] = knownStates.includes('unknown')
    ? (knownStates.some((item) => item === 'available' || item === 'partially-available') ? 'partially-available' : 'unknown')
    : knownStates.every((item) => item === 'unavailable') ? 'unavailable'
      : knownStates.some((item) => item === 'unavailable' || item === 'partially-available') ? 'partially-available' : 'available'
  const limitations: string[] = []
  if (!everyDayHasExactHours) limitations.push('One or more dates use day-level availability only; exact working minutes are unavailable.')
  if (source.availableDays === undefined) limitations.push('Weekly availability has not been configured.')
  return { state, days, intervals: allIntervals.map(({ startAt, endAt }) => ({ startAt, endAt })), knownAvailableMinutes: everyDayHasExactHours ? exactMinutes : null, reasonCodes: [...reasonCodes], limitations }
}

function conflict(kind: SchedulingConflict['kind'], ids: string[], collaborations: string[], start?: number, end?: number, severity: SchedulingConflict['severity'] = 'blocking', explanation?: string, limitation?: string): SchedulingConflict {
  const commitmentIds = [...ids].sort()
  const collaborationIds = [...new Set(collaborations)].sort()
  return { id: `${kind}:${collaborationIds.join(':')}:${commitmentIds.join(':')}`, kind, commitmentIds, collaborationIds, ...(start === undefined ? {} : { startAt: toIso(start) }), ...(end === undefined ? {} : { endAt: toIso(end) }), severity, explanation: explanation ?? conflictText(kind), ...(limitation ? { limitation } : {}) }
}

function conflictText(kind: SchedulingConflict['kind']): string {
  const labels: Record<SchedulingConflict['kind'], string> = {
    'commitment-overlap': 'Confirmed scheduled work overlaps another confirmed commitment.',
    'tentative-overlap': 'A tentative commitment overlaps another scheduled commitment.',
    'unavailable-time': 'Scheduled work overlaps a period marked unavailable.',
    'outside-availability': 'Scheduled work falls outside configured working intervals.',
    'after-deadline': 'Scheduled work finishes after the applicable date-only deadline.',
    'dependency-order': 'Scheduled work begins before a required prerequisite is complete.',
    'invalid-interval': 'A scheduled interval has invalid timestamps.',
    'duplicate-commitment': 'A repeated commitment identifier was found.',
  }
  return labels[kind]
}

/** A02. Uses a sweep over sorted buffered intervals; dates without timed hours remain noncommittal. */
export function detectSchedulingConflicts(input: {
  commitments: readonly ScheduledCommitment[]
  availabilityByCreator?: Readonly<Record<string, AvailabilitySource>>
  proposedCommitment?: ScheduledCommitment
  deliverables?: readonly Pick<CollaborationDeliverable,'id'|'collaborationId'|'dependencies'>[]
}): SchedulingConflict[] {
  const all = [...input.commitments, ...(input.proposedCommitment ? [input.proposedCommitment] : [])]
  const conflicts: SchedulingConflict[] = []
  const byId = new Set<string>()
  const usable: Array<{ commitment: ScheduledCommitment; interval: EpochInterval; proposed: boolean }> = []
  for (const commitment of all) {
    const scopedId = `${commitment.ownerCreatorId}\u0000${commitment.id}`
    if (byId.has(scopedId)) {
      conflicts.push(conflict('duplicate-commitment', [commitment.id], [commitment.collaborationId]))
      continue
    }
    byId.add(scopedId)
    if (commitment.state !== 'scheduled') continue
    const start = parseInstant(commitment.startAt)
    const end = parseInstant(commitment.endAt)
    if (start === null || end === null || end <= start) {
      conflicts.push(conflict('invalid-interval', [commitment.id], [commitment.collaborationId]))
      continue
    }
    const availability = input.availabilityByCreator?.[commitment.ownerCreatorId]
    const before = Math.max(0, availability?.bufferBeforeMinutes ?? 0) * 60_000
    const after = Math.max(0, availability?.bufferAfterMinutes ?? 0) * 60_000
    usable.push({ commitment, interval: { start: start - before, end: end + after, startAt: toIso(start - before), endAt: toIso(end + after) }, proposed: commitment.id === input.proposedCommitment?.id })
  }
  usable.sort((a, b) => a.interval.start - b.interval.start || a.interval.end - b.interval.end || a.commitment.id.localeCompare(b.commitment.id))
  const activeByCreator = new Map<string, typeof usable>()
  for (const current of usable) {
    let active = activeByCreator.get(current.commitment.ownerCreatorId) ?? []
    active = active.filter((previous) => previous.interval.end > current.interval.start)
    for (const previous of active) {
      if (!intersects(previous.interval, current.interval)) continue
      const tentative = previous.commitment.certainty === 'tentative' || current.commitment.certainty === 'tentative'
      conflicts.push(conflict(tentative ? 'tentative-overlap' : 'commitment-overlap', [previous.commitment.id, current.commitment.id], [previous.commitment.collaborationId, current.commitment.collaborationId], Math.max(previous.interval.start, current.interval.start), Math.min(previous.interval.end, current.interval.end), tentative || previous.proposed || current.proposed ? 'warning' : 'blocking', tentative ? 'At least one overlapping commitment is tentative.' : undefined))
    }
    active.push(current)
    activeByCreator.set(current.commitment.ownerCreatorId, active)
  }

  for (const item of usable) {
    const commitment = item.commitment
    const source = input.availabilityByCreator?.[commitment.ownerCreatorId]
    if (!source && !commitment.deadlineDate) continue
    const timezone = source?.timezone ?? 'Asia/Kolkata'
    if (commitment.deadlineDate && isDateOnly(commitment.deadlineDate)) {
      const actualEndDate = localDateAt(toIso(parseInstant(commitment.endAt)! - 1), timezone)
      if (actualEndDate && actualEndDate > commitment.deadlineDate) conflicts.push(conflict('after-deadline', [commitment.id], [commitment.collaborationId], item.interval.start, item.interval.end, commitment.certainty === 'tentative' ? 'warning' : 'blocking'))
    }
    if (!source) continue
    const explicitUnavailable = explicitUnavailability(source, timezone)
    for (const interval of explicitUnavailable) if (intersects(item.interval, interval)) {
      conflicts.push(conflict('unavailable-time', [commitment.id], [commitment.collaborationId], Math.max(item.interval.start, interval.start), Math.min(item.interval.end, interval.end), commitment.certainty === 'tentative' ? 'warning' : 'blocking', 'Scheduled work overlaps a period you marked unavailable. Private reasons are not included.'))
    }
    if (source.status === 'Unavailable') conflicts.push(conflict('unavailable-time', [commitment.id], [commitment.collaborationId], item.interval.start, item.interval.end, commitment.certainty === 'tentative' ? 'warning' : 'blocking', 'This creator is marked unavailable for scheduling.'))
    const startDate = localDateAt(commitment.startAt, timezone)
    const endDate = localDateAt(toIso(parseInstant(commitment.endAt)! - 1), timezone)
    if (!startDate || !endDate) continue
    const dayCount = Math.floor((dateOrdinal(endDate) - dateOrdinal(startDate)) / DAY_MS)
    for (let offset = 0; offset <= Math.min(dayCount, MAX_RANGE_DAYS); offset += 1) {
      const date = addDateDays(startDate, offset)
      if (!date) continue
      const exception = source.dateExceptions?.find((entry) => entry.date === date)
      if (exception?.state === 'unavailable' || source.unavailableDates?.includes(date) || source.status === 'Unavailable') {
        conflicts.push(conflict('unavailable-time', [commitment.id], [commitment.collaborationId], item.interval.start, item.interval.end, commitment.certainty === 'tentative' ? 'warning' : 'blocking'))
        continue
      }
      const weekday = weekdayForDate(date)
      const hasTimedAvailability = !!exception?.intervals?.length || (!!weekday && !!source.weeklyIntervals && Object.hasOwn(source.weeklyIntervals, weekday))
      const working = exception?.intervals?.length ? localIntervalsForDate(date, weekday ?? 'Monday', exception.intervals, timezone) : weekday && source.weeklyIntervals?.[weekday] ? localIntervalsForDate(date, weekday, source.weeklyIntervals[weekday]!, timezone) : null
      if (hasTimedAvailability && working) {
        const dayStart = weekdayLocalTimeToEpoch(date, '00:00', timezone)
        const nextDate = addDateDays(date, 1)
        const dayEnd = nextDate ? weekdayLocalTimeToEpoch(nextDate, '00:00', timezone) : null
        if (dayStart !== null && dayEnd !== null) {
          const scheduledPart = clip([item.interval], { start: dayStart, end: dayEnd, startAt: toIso(dayStart), endAt: toIso(dayEnd) })
          const outside = subtractIntervals(scheduledPart, working)
          if (outside.length) conflicts.push(conflict('outside-availability', [commitment.id], [commitment.collaborationId], outside[0].start, outside[outside.length - 1].end, commitment.certainty === 'tentative' ? 'warning' : 'blocking'))
        }
      }
    }
  }

  if (input.deliverables?.length) {
    const deliverableKey = (collaborationId: string, deliverableId: string) => `${collaborationId}\u0000${deliverableId}`
    const commitmentByDeliverable = new Map<string, ScheduledCommitment[]>()
    for (const item of all) if (item.deliverableId) {
      const key = deliverableKey(item.collaborationId, item.deliverableId)
      commitmentByDeliverable.set(key, [...(commitmentByDeliverable.get(key) ?? []), item])
    }
    const byDeliverableId = new Map(input.deliverables.map((item) => [deliverableKey(item.collaborationId, item.id), item]))
    for (const deliverable of input.deliverables) {
      for (const dependency of deliverable.dependencies) {
        const prerequisite = byDeliverableId.get(deliverableKey(deliverable.collaborationId, dependency.deliverableId))
        if (!prerequisite) continue
        const prereqCommitment = (commitmentByDeliverable.get(deliverableKey(prerequisite.collaborationId, prerequisite.id)) ?? []).find((item) => item.state === 'scheduled')
        const childCommitment = (commitmentByDeliverable.get(deliverableKey(deliverable.collaborationId, deliverable.id)) ?? []).find((item) => item.state === 'scheduled')
        if (prereqCommitment && childCommitment) {
          const dependencyEnd = parseInstant(prereqCommitment.endAt)
          const childStart = parseInstant(childCommitment.startAt)
          if (dependencyEnd !== null && childStart !== null && childStart < dependencyEnd) conflicts.push(conflict('dependency-order', [prereqCommitment.id, childCommitment.id], [prerequisite.collaborationId, deliverable.collaborationId], childStart, dependencyEnd))
        }
      }
    }
  }
  const unique = new Map(conflicts.map((item) => [item.id, item]))
  return [...unique.values()].sort((a, b) => a.severity.localeCompare(b.severity) || a.id.localeCompare(b.id))
}

type CapacityRecord = {
  id: string
  workflow?: {
    ownerCreatorId: string
    lifecycle: string
    commitments: ScheduledCommitment[]
    deliverables: Pick<CollaborationDeliverable, 'id'|'state'|'dueDate'|'estimatedEffortMinutes'>[]
  }
}
function isActive(record: CapacityRecord): boolean {
  return !!record.workflow && ['confirmed', 'in-progress'].includes(record.workflow.lifecycle)
}

function minutesInRange(startAt: string, endAt: string, lower: number, upper: number): number {
  const start = parseInstant(startAt)
  const end = parseInstant(endAt)
  if (start === null || end === null || end <= start) return 0
  return Math.max(0, Math.min(end, upper) - Math.max(start, lower)) / 60_000
}

function localMidnight(date: string, timezone: string): number | null { return weekdayLocalTimeToEpoch(date, '00:00', timezone) }

function assessDimension(capacity: number | undefined, confirmed: number, tentative: number, unscheduledEstimate: number, unknown: number): CapacityDimension {
  const work = confirmed + tentative
  if (capacity === undefined || !Number.isFinite(capacity) || capacity < 0) return { capacityMinutes: null, confirmedWorkMinutes: confirmed, tentativeWorkMinutes: tentative, knownWorkMinutes: work, unscheduledEstimateMinutes: unscheduledEstimate, unknownEffortCount: unknown, remainingMinutes: null, overloadMinutes: null, utilizationPercent: null, state: work > 0 || unknown > 0 || unscheduledEstimate > 0 ? 'partially-assessable' : 'unknown' }
  const remaining = Math.max(0, capacity - work)
  const overload = Math.max(0, work - capacity)
  const state: CapacityDimension['state'] = overload > 0 ? 'over-capacity' : unknown > 0 || unscheduledEstimate > 0 ? 'partially-assessable' : work === capacity ? 'at-capacity' : 'within-capacity'
  return { capacityMinutes: capacity, confirmedWorkMinutes: confirmed, tentativeWorkMinutes: tentative, knownWorkMinutes: work, unscheduledEstimateMinutes: unscheduledEstimate, unknownEffortCount: unknown, remainingMinutes: remaining, overloadMinutes: overload, utilizationPercent: capacity === 0 ? null : work / capacity * 100, state }
}

/** A03. Scheduled minutes drive capacity; unscheduled estimates remain separate and are never spread over dates. */
export function assessCapacity(input: {
  collaborations: readonly CapacityRecord[]
  ownerCreatorId: string
  availability: AvailabilitySource & { maxConcurrent?: number; maxDailyWorkMinutes?: number; maxWeeklyWorkMinutes?: number }
  startDate: string
  endDateInclusive: string
  timezone?: string
}): CapacityAssessment {
  const timezone = input.timezone ?? input.availability.timezone ?? 'Asia/Kolkata'
  const dateCount = !isDateOnly(input.startDate) || !isDateOnly(input.endDateInclusive) ? 0 : Math.floor((dateOrdinal(input.endDateInclusive) - dateOrdinal(input.startDate)) / DAY_MS) + 1
  const invalidRange = !input.ownerCreatorId.trim() || !isDateOnly(input.startDate) || !isDateOnly(input.endDateInclusive) || input.startDate > input.endDateInclusive || dateCount > MAX_RANGE_DAYS || !validTimezone(timezone)
  const lower = invalidRange ? null : localMidnight(input.startDate, timezone)
  const nextDate = invalidRange ? null : addDateDays(input.endDateInclusive, 1)
  const upper = nextDate ? localMidnight(nextDate, timezone) : null
  if (lower === null || upper === null || upper <= lower) {
    return { range: { startDate: input.startDate, endDateInclusive: input.endDateInclusive, timezone }, daily: null, dailyByDate: [], weekly: null, weeklyByWeek: [], activeCollaborations: { count: 0, limit: input.availability.maxConcurrent ?? null, excess: null, state: 'unknown' }, overlaps: [], limitations: ['The creator, requested capacity range or timezone is invalid.'] }
  }
  const eligible = input.collaborations.filter((item) => isActive(item) && item.workflow?.ownerCreatorId === input.ownerCreatorId)
  const commitments = eligible.flatMap((item) => (item.workflow?.commitments ?? []).filter((commitment) => commitment.ownerCreatorId === input.ownerCreatorId && commitment.collaborationId === item.id))
  const seenCommitments = new Set<string>()
  const scheduledDeliverableIds = new Set<string>()
  const requestedDays = Array.from({ length: dateCount }, (_, index) => addDateDays(input.startDate, index)).filter((item): item is string => !!item)
  const weekStartFor = (date: string) => {
    const weekday = weekdayForDate(date)
    return weekday ? addDateDays(date, -DAY_NAMES.indexOf(weekday)) : null
  }
  const weekStarts = [...new Set(requestedDays.map(weekStartFor).filter((item): item is string => !!item))].sort()
  const firstWeeklyDate = weekStarts[0] ?? input.startDate
  const lastWeeklyDate = addDateDays(weekStarts[weekStarts.length - 1] ?? input.endDateInclusive, 6) ?? input.endDateInclusive
  const weeklyStart = localMidnight(firstWeeklyDate, timezone) ?? lower
  const weeklyEndDate = addDateDays(lastWeeklyDate, 1)
  const weeklyEnd = weeklyEndDate ? localMidnight(weeklyEndDate, timezone) ?? upper : upper
  const confirmedByDate = new Map<string, number>()
  const tentativeByDate = new Map<string, number>()
  const unknownByDate = new Map<string, number>()
  const weeklyBuckets = new Map(weekStarts.map((weekStartDate) => [weekStartDate, { confirmed: 0, tentative: 0, estimates: 0, unknown: 0 }]))
  const weeklyUnknownByDate = new Map<string, number>()
  const weeklyScheduledKeys = new Set<string>()
  const recordDeliverableKey = (collaborationId: string, deliverableId: string) => `${collaborationId}\u0000${deliverableId}`
  const addToWeek = (date: string, certainty: 'confirmed' | 'tentative', minutes: number) => {
    const weekStartDate = weekStartFor(date)
    const bucket = weekStartDate ? weeklyBuckets.get(weekStartDate) : undefined
    if (!bucket) return
    if (certainty === 'confirmed') bucket.confirmed += minutes
    else bucket.tentative += minutes
  }
  for (const commitment of commitments) {
    const scopedCommitmentId = `${commitment.collaborationId}\u0000${commitment.id}`
    if (seenCommitments.has(scopedCommitmentId)) continue
    seenCommitments.add(scopedCommitmentId)
    if (commitment.state !== 'scheduled') continue
    const start = parseInstant(commitment.startAt)
    const end = parseInstant(commitment.endAt)
    if (start === null || end === null || end <= start || end <= weeklyStart || start >= weeklyEnd) continue
    const startDate = localDateAt(commitment.startAt, timezone)
    const endDate = localDateAt(toIso(end - 1), timezone)
    const startWeek = startDate ? weekStartFor(startDate) : null
    const endWeek = endDate ? weekStartFor(endDate) : null
    const allocation = commitment.allocatedMinutes
    const hasAllocation = allocation !== undefined && Number.isFinite(allocation) && allocation >= 0
    if (commitment.deliverableId && end > weeklyStart && start < weeklyEnd) weeklyScheduledKeys.add(recordDeliverableKey(commitment.collaborationId, commitment.deliverableId))
    if (hasAllocation && startWeek && endWeek && startWeek === endWeek) addToWeek(startDate!, commitment.certainty, allocation)
    else if (hasAllocation && startWeek && endWeek) {
      for (const weekStartDate of weekStarts) {
        const weekStartEpoch = localMidnight(weekStartDate, timezone)
        const weekEndDate = addDateDays(weekStartDate, 7)
        const weekEndEpoch = weekEndDate ? localMidnight(weekEndDate, timezone) : null
        if (weekStartEpoch !== null && weekEndEpoch !== null && start < weekEndEpoch && end > weekStartEpoch) {
          const bucket = weeklyBuckets.get(weekStartDate)!
          bucket.unknown += 1
        }
      }
    } else {
      for (const date of requestedDays) {
        const dayStart = localMidnight(date, timezone)
        const next = addDateDays(date, 1)
        const dayEnd = next ? localMidnight(next, timezone) : null
        if (dayStart === null || dayEnd === null) continue
        const minutes = minutesInRange(commitment.startAt, commitment.endAt, dayStart, dayEnd)
        if (minutes <= 0) continue
        const dailyMap = commitment.certainty === 'confirmed' ? confirmedByDate : tentativeByDate
        dailyMap.set(date, (dailyMap.get(date) ?? 0) + minutes)
        addToWeek(date, commitment.certainty, minutes)
      }
    }
    if (hasAllocation && startDate && endDate) {
      const applicableDays = requestedDays.filter((date) => date >= startDate && date <= endDate)
      if (applicableDays.length === 1 && startDate === endDate) {
        const dailyMap = commitment.certainty === 'confirmed' ? confirmedByDate : tentativeByDate
        dailyMap.set(startDate, (dailyMap.get(startDate) ?? 0) + allocation)
      } else for (const date of applicableDays) unknownByDate.set(date, (unknownByDate.get(date) ?? 0) + 1)
    }
  }
  for (const collaboration of eligible) {
    for (const deliverable of collaboration.workflow?.deliverables ?? []) {
      if (deliverable.state === 'completed' || deliverable.state === 'published' || deliverable.state === 'cancelled') continue
      const scheduledInSelectedWeeks = weeklyScheduledKeys.has(recordDeliverableKey(collaboration.id, deliverable.id))
      const applicableWeeks = deliverable.dueDate
        ? [weekStartFor(deliverable.dueDate)].filter((item): item is string => !!item && weeklyBuckets.has(item))
        : weekStarts
      for (const weekStartDate of applicableWeeks) {
        const bucket = weeklyBuckets.get(weekStartDate)!
        if (!scheduledInSelectedWeeks) {
          if (deliverable.dueDate && deliverable.estimatedEffortMinutes !== undefined && Number.isFinite(deliverable.estimatedEffortMinutes) && deliverable.estimatedEffortMinutes >= 0) bucket.estimates += deliverable.estimatedEffortMinutes
          else bucket.unknown += 1
          const weekEndDate = addDateDays(weekStartDate, 6) ?? weekStartDate
          for (const date of requestedDays) if (date >= weekStartDate && date <= weekEndDate) weeklyUnknownByDate.set(date, (weeklyUnknownByDate.get(date) ?? 0) + 1)
        }
      }
    }
  }
  const conflictCommitments = commitments.filter((item) => item.state === 'scheduled' && (parseInstant(item.endAt) ?? 0) > weeklyStart && (parseInstant(item.startAt) ?? Infinity) < weeklyEnd)
  const overlaps: SchedulingConflict[] = []
  const conflictList = detectSchedulingConflicts({ commitments: conflictCommitments, availabilityByCreator: { [input.ownerCreatorId]: input.availability } })
  for (const item of conflictList) if (item.kind === 'commitment-overlap' || item.kind === 'tentative-overlap') overlaps.push(item)
  const dayCapacity = input.availability.maxDailyWorkMinutes
  const weekCapacity = input.availability.maxWeeklyWorkMinutes
  const activeLimit = input.availability.maxConcurrent
  const activeCount = new Set(eligible.map((item) => item.id)).size
  const activeState: CapacityDimension['state'] = activeLimit === undefined ? 'unknown' : activeCount > activeLimit ? 'over-capacity' : activeCount === activeLimit ? 'at-capacity' : 'within-capacity'
  const hasUnknownData = [...weeklyBuckets.values()].some((item) => item.unknown > 0 || item.estimates > 0) || unknownByDate.size > 0
  const dailyByDate = dayCapacity === undefined ? [] : requestedDays.map((date) => ({ date, assessment: assessDimension(dayCapacity, confirmedByDate.get(date) ?? 0, tentativeByDate.get(date) ?? 0, 0, (unknownByDate.get(date) ?? 0) + (weeklyUnknownByDate.get(date) ?? 0)) }))
  const daily = dailyByDate.length ? dailyByDate.reduce((peak, item) => item.assessment.knownWorkMinutes > peak.knownWorkMinutes ? item.assessment : peak, dailyByDate[0].assessment) : null
  const weeklyByWeek = weekStarts.map((weekStartDate) => {
    const weekEndInclusive = addDateDays(weekStartDate, 6) ?? weekStartDate
    const bucket = weeklyBuckets.get(weekStartDate)!
    return { weekStartDate, weekEndInclusive, assessment: assessDimension(weekCapacity, bucket.confirmed, bucket.tentative, bucket.estimates, bucket.unknown) }
  })
  const weekly = weekCapacity === undefined ? null : weeklyByWeek.reduce((peak, item) => {
    const current = item.assessment
    const previous = peak.assessment
    return (current.overloadMinutes ?? -1) > (previous.overloadMinutes ?? -1) || ((current.overloadMinutes ?? -1) === (previous.overloadMinutes ?? -1) && (current.utilizationPercent ?? -1) > (previous.utilizationPercent ?? -1)) ? item : peak
  }, weeklyByWeek[0])?.assessment ?? null
  const limitations: string[] = []
  if (!daily && !weekly && activeLimit === undefined) limitations.push('No workload capacity dimensions have been configured.')
  if (hasUnknownData) limitations.push('Some open deliverables have unknown or unscheduled effort; those estimates are shown separately from booked minutes.')
  if (!conflictCommitments.length) limitations.push('No timed work is scheduled in this range.')
  if (weekStarts.length > 1 && weekly !== null) limitations.push('Weekly capacity shows the busiest local Monday-to-Sunday week in the selected range.')
  return {
    range: { startDate: input.startDate, endDateInclusive: input.endDateInclusive, timezone },
    daily,
    dailyByDate,
    weekly,
    weeklyByWeek,
    activeCollaborations: { count: activeCount, limit: activeLimit ?? null, excess: activeLimit === undefined ? null : Math.max(0, activeCount - activeLimit), state: activeState },
    overlaps,
    limitations,
  }
}

export function availabilityReasonLabel(code: string): string {
  const labels: Record<string, string> = {
    'date-marked-unavailable': 'This date is marked unavailable.',
    'weekday-not-selected': 'This weekday is not part of your regular availability.',
    'day-availability-only': 'You selected this day, but have not set working hours.',
    'weekly-working-hours': 'Working hours are set for this weekday.',
    'date-specific-availability': 'A date-specific schedule overrides your weekly pattern.',
    'date-specific-day-availability': 'This date is available for planning; working hours are not set.',
    'day-level-availability-with-scheduled-work': 'A commitment is on this date; exact remaining hours are unknown.',
    'day-level-availability-with-unavailable-time': 'A period you marked unavailable overlaps this date; exact remaining hours are unknown.',
    'availability-marked-unavailable': 'You marked this period unavailable.',
    'cross-midnight-availability': 'Working hours continue from the previous day.',
    'no-working-intervals-configured': 'This date is unavailable because no working interval is set.',
    'invalid-date-exception': 'A date exception could not be read; availability remains unknown.',
    'conflicting-date-exceptions': 'Date settings conflict; availability remains unknown until corrected.',
  }
  return labels[code] ?? 'Availability details are incomplete.'
}
