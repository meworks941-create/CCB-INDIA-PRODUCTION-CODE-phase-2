import { quantile } from '../growth/statistics.ts'
import { policy, type ErrorRange, type FollowerPoint, type PreparedModel } from './contracts.ts'
import { project } from './models.ts'

export function historicalRange(point: number, errors: number[]): ErrorRange | null {
  if (errors.length < policy.rangeErrors) return null
  return [Math.max(0, point + quantile(errors, 0.1)!), Math.max(0, point + quantile(errors, 0.9)!)]
}

export function replayErrors(points: FollowerPoint[], selections: { origin: number; model: PreparedModel }[], lead: number) {
  return selections.flatMap(({ origin, model }) => {
    const actual = points[origin + lead]
    return actual ? [actual.followers - project(model, lead)] : []
  })
}
