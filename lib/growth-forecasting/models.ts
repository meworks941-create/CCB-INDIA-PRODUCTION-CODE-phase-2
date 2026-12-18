import { quantile, senSlope } from '../growth/statistics.ts'
import type { FollowerPoint, PreparedModel } from './contracts.ts'

export const changesFor = (points: readonly FollowerPoint[]) =>
  points.slice(1).map((point, index) => point.followers - points[index].followers)

export const smoothChange = (previous: number, change: number, alpha: number) =>
  alpha * change + (1 - alpha) * previous

/** Candidates are ordered by preference when selection errors tie. */
export function prepareModels(points: FollowerPoint[]): PreparedModel[] {
  const latest = points[points.length - 1].followers
  const changes = changesFor(points)
  const robustSlope = senSlope(points) ?? 0
  const smoothed = (alpha: number) => changes.slice(1).reduce(
    (previous, change) => smoothChange(previous, change, alpha), changes[0] ?? 0,
  )
  return [
    { id: 'naive', latest, trend: 0 },
    { id: 'drift', latest, trend: (latest - points[0].followers) / Math.max(1, points.length - 1) },
    { id: 'median', latest, trend: quantile(changes, 0.5) ?? 0 },
    { id: 'ewma-02', latest, trend: smoothed(0.2) },
    { id: 'ewma-05', latest, trend: smoothed(0.5) },
    { id: 'theil-sen', latest, trend: robustSlope },
    { id: 'damped', latest, trend: robustSlope, damping: 0.9 },
  ]
}

export function project(model: PreparedModel, days: number): number {
  const phi = model.damping
  const weight = phi === undefined || phi === 1 ? days : phi * (1 - phi ** days) / (1 - phi)
  return Math.max(0, model.latest + model.trend * weight)
}
