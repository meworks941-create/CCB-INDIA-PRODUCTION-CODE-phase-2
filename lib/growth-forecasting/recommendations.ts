import { distribution } from '../growth/statistics.ts'
import type { FollowerPoint } from './contracts.ts'
import { changesFor } from './models.ts'

export function growthMomentum(points: FollowerPoint[]) {
  if (points.length < 15) return { state: 'insufficient' as const, recent: null, previous: null }
  const changes = changesFor(points.slice(-15))
  const before = distribution(changes.slice(0, 7))
  const now = distribution(changes.slice(7))
  const recent = now.median!, previous = before.median!
  const tolerance = Math.max(1 / 7, now.mad ?? 0, before.mad ?? 0)
  const delta = recent - previous
  const state = delta > tolerance ? 'improving' : recent < 0 ? 'declining' : delta < -tolerance ? 'slowing' : 'stable'
  return { state, recent, previous } as const
}

export function recommendations(input: {
  change: number; age: number; preliminary: boolean; momentum: ReturnType<typeof growthMomentum>['state']
}) {
  const actions = []
  if (input.age > 0) actions.push({ id: 'freshness', title: 'Refresh your follower history', body: 'Check for a newer follower count before relying on these dates.' })
  if (input.change < 0 || input.momentum === 'declining' || input.momentum === 'slowing')
    actions.push({ id: 'review', title: 'Review the days growth eased', body: 'Compare stronger and weaker days with your publishing activity to identify an idea to test.' })
  if (input.preliminary) actions.push({ id: 'early', title: 'Check back as more history comes in', body: 'Use this early estimate as a planning reference and revisit it after more daily counts are recorded.' })
  if (input.change > 0 && input.momentum !== 'declining')
    actions.push({ id: 'checkpoint', title: 'Plan a progress check', body: 'Compare your actual follower count with the estimate at the end of this period and adjust your plan.' })
  return actions.slice(0, 3)
}
