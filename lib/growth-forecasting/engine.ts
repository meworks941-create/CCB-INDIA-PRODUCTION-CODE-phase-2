import { isoDay } from '../growth/contracts.ts'
import { horizons, policy, type ForecastContext, type Horizon } from './contracts.ts'
import { evaluateHorizon, prepareOrigins, replaySelections, selectModel } from './evaluation.ts'
import { estimateMilestone } from './milestones.ts'
import { project } from './models.ts'
import { growthMomentum, recommendations } from './recommendations.ts'
import { historicalRange, replayErrors } from './uncertainty.ts'
import { prepareHistory } from './validation.ts'

export function prepareForecast(records: unknown, context: ForecastContext, asOf: string) {
  const history = prepareHistory(records, context, asOf)
  const { points, age } = history
  const latest = points.at(-1)
  const origins = prepareOrigins(points)
  const available = horizons.filter(horizon => points.length >= policy.eligibleSnapshots[horizon])
  const momentum = growthMomentum(points)

  function forHorizon(horizon: Horizon) {
    const training = origins.at(-1)
    if (!latest || !training || age === null || !available.includes(horizon)) return null
    const evaluation = evaluateHorizon(points, origins, horizon)
    const selection = selectModel(training, evaluation, points.length - 1)
    const preliminary = selection.preliminary || points.length < policy.eligibleSnapshots[14]
    const replay = replaySelections(origins, evaluation, horizon)
    const count = project(selection.model, horizon)
    const errors = replayErrors(points, replay, horizon)
    const range = historicalRange(count, errors)
    const path = Array.from({ length: horizon }, (_, index) => {
      const lead = index + 1
      const projected = project(selection.model, lead)
      return { date: isoDay(latest.day + lead), projected,
        range: range ? (lead === horizon ? range : historicalRange(projected, replayErrors(points, replay, lead))) : null }
    })
    const change = count - latest.followers
    return {
      path, count, change, percentage: latest.followers > 0 ? 100 * change / latest.followers : null,
      range, rangeErrors: errors.length, selection, preliminary,
      milestone: estimateMilestone(latest.followers, path.map(point => point.projected)),
      actions: recommendations({ change, age, preliminary, momentum: momentum.state }),
    }
  }

  return { ...history, latest, available, momentum, forHorizon }
}
