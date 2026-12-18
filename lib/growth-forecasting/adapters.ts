import { dayNumber, isoDay, type Observation } from '../growth/contracts.ts'
import { demoEnd, makeScenario, type Scenario } from '../growth/scenarios.ts'
import type { ForecastContext } from './contracts.ts'

export function accountHistory(account: string, records: readonly Observation[], asOf: string) {
  const context: ForecastContext = { account, zone: 'Asia/Kolkata', source: 'account-snapshot', provenance: 'measured' }
  return { context, records, asOf }
}

export const forecastExamples = [
  { value: 'linear', label: 'Steady growth' },
  { value: 'stable', label: 'Stable follower count' },
  { value: 'declining', label: 'Declining growth' },
  { value: 'accelerating', label: 'Accelerating growth' },
  { value: 'slowing', label: 'Slowing growth' },
  { value: 'spike', label: 'One big growth day' },
  { value: 'loss', label: 'Recent follower loss' },
  { value: 'volatile', label: 'Variable growth' },
  { value: 'short', label: 'Short follower history' },
  { value: 'gap', label: 'Gaps in follower history' },
  { value: 'stale', label: 'Older follower history' },
  { value: 'milestone', label: 'Near a milestone' },
] as const

export type ForecastExample = typeof forecastExamples[number]['value']
const reused: Partial<Record<ForecastExample, Scenario>> = {
  linear: 'Steady growth', stable: 'Stable count', declining: 'Decline',
  accelerating: 'Accelerating growth', slowing: 'Slowing growth', spike: 'Concentrated growth',
}

export function exampleHistory(example: ForecastExample, account = 'example-forecast-' + example) {
  const scenario = reused[example]
  if (scenario) {
    const source = makeScenario(scenario, account)
    const context: ForecastContext = { ...source.context, provenance: 'simulated' }
    return { context, asOf: demoEnd, records: source.records.filter(row => row.metric === 'followers' && row.start > isoDay(dayNumber(demoEnd) - 60)) }
  }

  const context: ForecastContext = { account, zone: 'UTC', source: 'forecast-example', provenance: 'simulated' }
  const end = dayNumber(demoEnd)
  const records: Observation[] = []
  let value = example === 'milestone' ? 1620 : 2000
  for (let index = 0; index < 60; index++) {
    if (index) {
      if (example === 'loss') value += index === 49 ? -150 : index > 49 ? -4 : 3
      else if (example === 'volatile') value += [15, -12, 5, -9, 4, 20, -6][index % 7]
      else value += 6
    }
    if ((example === 'short' && index < 52) || (example === 'gap' && index === 32) || (example === 'stale' && index > 47)) continue
    const date = isoDay(end - 59 + index)
    records.push({ ...context, metric: 'followers', unit: 'followers', aggregation: 'snapshot', scope: 'account',
      version: 1, start: date, end: date, observedAt: date + 'T00:00:00Z', availability: 'available', value })
  }
  return { context, records, asOf: demoEnd }
}
