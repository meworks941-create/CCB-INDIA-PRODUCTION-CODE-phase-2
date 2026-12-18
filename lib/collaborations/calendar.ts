import type { CollaborationRecord } from '../professional-data'
import { addDateDays, isDateOnly, localDateAt } from './scheduling.ts'
import type { AvailabilitySource } from './scheduling'

export type CollaborationCalendarEntry = {
  id: string
  date: string
  title: string
  type: 'start' | 'end' | 'deadline' | 'scheduled-work' | 'tentative-work' | 'unavailable'
  status: 'confirmed' | 'tentative' | 'unavailable' | 'deadline' | 'completed' | 'cancelled'
  collaborationId?: string
  deliverableId?: string
  startAt?: string
  endAt?: string
}

/** Calendar entries are derived from authoritative C13 records and are never persisted as duplicate state. */
export function collaborationCalendarEntries(input: {
  collaborations: readonly CollaborationRecord[]
  availability: AvailabilitySource
  ownerCreatorId: string
  startDate: string
  endDateInclusive: string
}): CollaborationCalendarEntry[] {
  if (!isDateOnly(input.startDate) || !isDateOnly(input.endDateInclusive) || input.startDate > input.endDateInclusive) return []
  const timezone = input.availability.timezone ?? 'Asia/Kolkata'
  const entries: CollaborationCalendarEntry[] = []
  const ids = new Set<string>()
  const add = (entry: CollaborationCalendarEntry) => {
    if (!ids.has(entry.id)) { ids.add(entry.id); entries.push(entry) }
  }
  for (const collaboration of input.collaborations) {
    const workflow = collaboration.workflow
    if (!workflow || workflow.ownerCreatorId !== input.ownerCreatorId) continue
    if (workflow.scopeConfirmed && workflow.lifecycle !== 'cancelled' && isDateOnly(collaboration.startDate) && collaboration.startDate >= input.startDate && collaboration.startDate <= input.endDateInclusive) add({ id: `c13:${collaboration.id}:start`, date: collaboration.startDate, title: `${collaboration.title} starts`, type: 'start', status: 'confirmed', collaborationId: collaboration.id })
    if (workflow.scopeConfirmed && workflow.lifecycle !== 'cancelled' && isDateOnly(collaboration.endDate) && collaboration.endDate >= input.startDate && collaboration.endDate <= input.endDateInclusive) add({ id: `c13:${collaboration.id}:end`, date: collaboration.endDate, title: `${collaboration.title} ends`, type: 'end', status: 'deadline', collaborationId: collaboration.id })
    for (const deliverable of workflow.scopeConfirmed ? workflow.deliverables : []) {
      if (deliverable.dueDate && deliverable.dueDate >= input.startDate && deliverable.dueDate <= input.endDateInclusive) add({ id: `c13:${collaboration.id}:deadline:${deliverable.id}`, date: deliverable.dueDate, title: `${deliverable.title} deadline`, type: 'deadline', status: deliverable.state === 'completed' || deliverable.state === 'approved' || deliverable.state === 'published' ? 'completed' : deliverable.state === 'cancelled' ? 'cancelled' : 'deadline', collaborationId: collaboration.id, deliverableId: deliverable.id })
    }
    if (workflow.lifecycle === 'cancelled' || workflow.lifecycle === 'completed') continue
    for (const commitment of workflow.commitments) {
      if (commitment.state !== 'scheduled') continue
      const start = localDateAt(commitment.startAt, timezone)
      const endEpoch = Date.parse(commitment.endAt)
      const end = Number.isFinite(endEpoch) && endEpoch > Date.parse(commitment.startAt) ? localDateAt(new Date(endEpoch - 1).toISOString(), timezone) : null
      if (!start || !end || end < input.startDate || start > input.endDateInclusive) continue
      const clippedStart = start < input.startDate ? input.startDate : start
      const clippedEnd = end > input.endDateInclusive ? input.endDateInclusive : end
      let cursor: string | null = clippedStart
      let guard = 0
      while (cursor && cursor <= clippedEnd && guard < 367) {
        const index = cursor === start ? '' : `:${cursor}`
        add({ id: `c13:${collaboration.id}:commitment:${commitment.id}${index}`, date: cursor, title: `${collaboration.title} · ${deliverableLabel(collaboration, commitment.deliverableId)}`, type: commitment.certainty === 'confirmed' ? 'scheduled-work' : 'tentative-work', status: commitment.certainty, collaborationId: collaboration.id, deliverableId: commitment.deliverableId, startAt: commitment.startAt, endAt: commitment.endAt })
        cursor = addDateDays(cursor, 1)
        guard += 1
      }
    }
  }
  const unavailableDates = new Set([...(input.availability.unavailableDates ?? []), ...(input.availability.dateExceptions ?? []).filter((item) => item.state === 'unavailable').map((item) => item.date)])
  for (const date of unavailableDates) if (date >= input.startDate && date <= input.endDateInclusive) add({ id: `c13:unavailable:${date}`, date, title: 'Unavailable', type: 'unavailable', status: 'unavailable' })
  for (const item of input.availability.unavailableIntervals ?? []) {
    const start = localDateAt(item.startAt, timezone)
    const endEpoch = Date.parse(item.endAt)
    const end = Number.isFinite(endEpoch) && endEpoch > Date.parse(item.startAt) ? localDateAt(new Date(endEpoch - 1).toISOString(), timezone) : null
    if (!start || !end || end < input.startDate || start > input.endDateInclusive) continue
    const clippedStart = start < input.startDate ? input.startDate : start
    const clippedEnd = end > input.endDateInclusive ? input.endDateInclusive : end
    let cursor: string | null = clippedStart
    let guard = 0
    while (cursor && cursor <= clippedEnd && guard < 367) {
      add({ id: `c13:unavailable-interval:${item.startAt}:${cursor}`, date: cursor, title: 'Unavailable', type: 'unavailable', status: 'unavailable', startAt: item.startAt, endAt: item.endAt })
      cursor = addDateDays(cursor, 1)
      guard += 1
    }
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
}

function deliverableLabel(record: CollaborationRecord, id?: string): string {
  return record.workflow?.deliverables.find((item) => item.id === id)?.title ?? 'scheduled work'
}
