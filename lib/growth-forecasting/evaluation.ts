import { policy, type FollowerPoint, type Horizon, type PreparedModel } from './contracts.ts'
import { changesFor, prepareModels, project } from './models.ts'

export function score(errors: readonly number[], scales?: readonly number[]) {
  if (!errors.length) return null
  const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
  return {
    mae: mean(errors.map(Math.abs)),
    rmse: Math.sqrt(mean(errors.map(error => error ** 2))),
    bias: mean(errors),
    mase: scales?.length === errors.length && scales.every(scale => scale > 0)
      ? mean(errors.map((error, index) => Math.abs(error) / scales[index])) : null,
  }
}

export function prepareOrigins(points: FollowerPoint[]) {
  return points.map((_, origin) => {
    if (origin + 1 < policy.training) return null
    const history = points.slice(0, origin + 1)
    const changes = changesFor(history)
    const scale = changes.reduce((sum, change) => sum + Math.abs(change), 0) / changes.length
    return { models: prepareModels(history), scale }
  })
}

type Origin = NonNullable<ReturnType<typeof prepareOrigins>[number]>
type ValidationRow = { origin: number; target: number; errors: number[]; scale: number }

export function evaluateHorizon(points: FollowerPoint[], origins: ReturnType<typeof prepareOrigins>, horizon: Horizon) {
  return origins.flatMap((training, origin): ValidationRow[] => {
    const target = origin + horizon
    if (!training || target >= points.length) return []
    return [{
      origin, target, scale: training.scale,
      errors: training.models.map(model => points[target].followers - project(model, horizon)),
    }]
  })
}

export function selectModel(training: Origin, rows: ValidationRow[], asOfIndex: number) {
  const completed = rows.filter(row => row.target <= asOfIndex)
  const preliminary = completed.length < policy.selectionOrigins
  const scales = completed.map(row => row.scale)
  const scores = training.models.map((model, index) => ({
    id: model.id,
    metrics: score(completed.map(row => row.errors[index]), scales),
  }))
  let selected = 0
  if (!preliminary) {
    const baseline = scores[0].metrics!.mae
    const candidates = scores.map(({ metrics }, index) => ({ mae: metrics!.mae, index }))
      .filter(candidate => candidate.index > 0 && candidate.mae < baseline && candidate.mae <= baseline * (1 - policy.naiveImprovement))
    if (candidates.length) {
      const best = Math.min(...candidates.map(candidate => candidate.mae))
      selected = candidates.find(candidate => candidate.mae <= best * (1 + policy.simplerWithin))!.index
    }
  }
  return { model: training.models[selected], preliminary, scores, originCount: completed.length }
}

/** Replay actual horizon-specific choices as of each eligible historical origin. */
export function replaySelections(origins: ReturnType<typeof prepareOrigins>, rows: ValidationRow[], horizon: Horizon) {
  return origins.flatMap((training, origin): { origin: number; model: PreparedModel }[] => {
    if (!training || origin + 1 < policy.eligibleSnapshots[horizon] || origin + 1 === origins.length) return []
    return [{ origin, model: selectModel(training, rows, origin).model }]
  })
}
