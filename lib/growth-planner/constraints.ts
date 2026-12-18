import type { ContentItem } from '../ccb-data.ts'
import { assessCapacity, addDateDays, localDateTimeToInstant, resolveAvailability, type AvailabilitySource } from '../collaborations/scheduling.ts'
import type { CollaborationRecord } from '../professional-data.ts'
import type { StudioState } from '../content-studio/storage.ts'
import { studioContentReferences, type ContentReference } from '../portfolio-references.ts'
import type { Calendar } from './schedule.ts'

export function plannerCalendar(input: { account: string; week: string; start: number; availability: AvailabilitySource;
  collaborations: Parameters<typeof assessCapacity>[0]['collaborations'] }): Calendar {
  const { account, week, start, availability, collaborations } = input
  const last = addDateDays(week, 6)
  const empty: Calendar = { account, week, start, days: [], weeklyCapacity: null, weeklyReserved: 0, unknown: true }
  if (!last) return empty
  const timezone = availability.timezone ?? 'Asia/Kolkata'
  const active = collaborations.filter(c => c.workflow?.ownerCreatorId === account
    && ['confirmed', 'in-progress'].includes(c.workflow.lifecycle))
  const seen = new Map<string, NonNullable<CollaborationRecord['workflow']>['commitments'][number]>()
  let conflicting = false
  for (const record of active) for (const item of record.workflow!.commitments) {
    if (item.state !== 'scheduled' || item.ownerCreatorId !== account || item.collaborationId !== record.id) continue
    const key = JSON.stringify([record.id, item.id])
    const previous = seen.get(key)
    if (previous && (previous.startAt !== item.startAt || previous.endAt !== item.endAt || previous.allocatedMinutes !== item.allocatedMinutes ||
      previous.certainty !== item.certainty)) conflicting = true
    else seen.set(key, item)
  }
  if (conflicting) return empty
  const exact = resolveAvailability(availability, week, last, [...seen.values()], account)
  if (!exact.days.length) return empty
  const capacity = assessCapacity({ collaborations: active, availability, startDate: week, endDateInclusive: last, ownerCreatorId: account, timezone })
  const daily = new Map(capacity.dailyByDate.map(d => [d.date, d.assessment]))
  return { account, week, start, weeklyCapacity: capacity.weekly?.capacityMinutes ?? null,
    weeklyReserved: capacity.weekly?.knownWorkMinutes ?? 0, unknown: !!capacity.weekly?.unknownEffortCount,
    days: exact.days.map(d => {
      const stats = daily.get(d.date)
      return { date: d.date, boundary: { start: Date.parse(localDateTimeToInstant(d.date, '00:00', timezone) ?? ''),
        end: Date.parse(localDateTimeToInstant(addDateDays(d.date, 1)!, '00:00', timezone) ?? '') },
        available: d.intervals.map(x => ({ start: Date.parse(x.startAt), end: Date.parse(x.endAt) })),
        capacity: stats?.capacityMinutes ?? null, reserved: stats?.knownWorkMinutes ?? 0,
        unknown: d.state !== 'unavailable' && d.availableMinutes === null || !!stats?.unknownEffortCount,
      }
    }) }
}

export type PlannerContent = { id: string; ownerId: string; title: string; format: string; eligible: boolean }
export function plannerContent(account: string, source: { ownerId: string; items: readonly ContentItem[]; studio: StudioState }): PlannerContent[] {
  if (source.ownerId !== account) return []
  const legacy = source.items.map(item => ({
    id: 'local:' + item.id, ownerId: source.ownerId, title: item.title, format: item.format, eligible: item.status === 'Published',
  }))
  const legacyIds = new Set(source.items.filter(item => item.status === 'Published').map(item => item.id))
  const distinctHistory = source.studio.history.filter(row => !row.source.legacy || !legacyIds.has(row.source.id))
  const published = studioContentReferences(distinctHistory, account).map((item: ContentReference) => ({
    id: item.id, ownerId: item.ownerId, title: item.title, format: item.format, eligible: true,
  }))
  return [...legacy, ...published]
}

export function eligiblePlannerContent(records: readonly PlannerContent[], ownerId: string) {
  const result = new Map<string, PlannerContent>()
  const duplicate = new Set<string>()
  for (const row of records) {
    if (row?.ownerId !== ownerId || typeof row.id !== 'string' || !row.id.trim() || row.id.length > 200 ||
      typeof row.title !== 'string' || !row.title.trim() || typeof row.format !== 'string') continue
    if (result.has(row.id)) duplicate.add(row.id)
    else result.set(row.id, row)
  }
  for (const id of duplicate) result.delete(id)
  return result
}

export function selectPlannerContent(index: ReadonlyMap<string, PlannerContent>, ownerId: string, id: string | null) {
  if (id === null) return { ok: true, id: undefined } as const
  const record = index.get(id)
  return record?.ownerId === ownerId && record.eligible ? { ok: true, id } as const : { ok: false } as const
}
