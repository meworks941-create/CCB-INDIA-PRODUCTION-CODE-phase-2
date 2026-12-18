import { dayNumber, normalize, retention } from '../growth/contracts.ts'
import type { FollowerPoint, ForecastContext } from './contracts.ts'

const timestamp = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/

/** Accept a follower-only C01 batch. Unavailable dates break the series. */
export function prepareHistory(records: unknown, context: ForecastContext, asOf: string) {
  const cutoff = dayNumber(asOf)
  const normalized = normalize(records, context, cutoff)
  if (!Array.isArray(records) || normalized.state !== 'available' ||
      !['measured', 'simulated'].includes(context?.provenance) ||
      records.some(row => row.metric !== 'followers' || typeof row.observedAt !== 'string' ||
        !timestamp.test(row.observedAt) || !Number.isFinite(dayNumber(row.observedAt.slice(0, 10))))) {
    return { status: 'invalid' as const, points: [], age: null }
  }
  const rows: FollowerPoint[] = []
  for (const [key, followers] of normalized.records) {
    const [, dayText] = key.split('|')
    const day = Number(dayText)
    if (day > cutoff - retention && followers !== null) rows.push({ day, followers })
  }
  rows.sort((a, b) => a.day - b.day)
  let start = rows.length - 1
  while (start > 0 && rows[start].day - rows[start - 1].day === 1) start--
  return {
    status: 'ready' as const,
    points: rows.slice(Math.max(0, start)),
    age: rows.length ? cutoff - rows[rows.length - 1].day : null,
  }
}
