import { definitions, isoDay, type Context, type Metric, type Observation } from './contracts.ts'

export const scenarioNames = ['Steady growth', 'Accelerating growth', 'Slowing growth', 'Decline', 'Recovery', 'Stable count', 'Concentrated growth', 'Irregular observations', 'Missing data', 'Short history'] as const
export type Scenario = typeof scenarioNames[number]
export const demoEnd = '2026-12-06'

export function makeScenario(scenario: Scenario, account = 'synthetic-creator') {
  const context: Context = {account, zone: 'UTC', source: 'deterministic-example', provenance: 'simulated'}
  const start = Date.parse(demoEnd)/86400000-60
  const records: Observation[] = []
  function add(metric: Metric, a: number, b: number, value: number) {
    const [unit, aggregation] = definitions[metric]
    records.push({...context, metric, start: isoDay(a), end: isoDay(b), observedAt: isoDay(b)+'T00:00:00Z',
      unit, aggregation, scope: 'account', version: 1, availability: 'available', value})
  }
  let total = 2000
  for (let i = 0; i <= 60; i++) {
    const day = start+i
    const changes: Record<Scenario,number> = {'Steady growth': 4, 'Accelerating growth': i, 'Slowing growth': 61-i,
      Decline: -3, Recovery: i <= 30 ? -2 : 4, 'Stable count': 0, 'Concentrated growth': i === 57 ? 200 : 1,
      'Irregular observations': 2, 'Missing data': 3, 'Short history': 1}
    const change = changes[scenario]
    if (i) total += change
    if (scenario === 'Irregular observations' && i%3 || scenario === 'Missing data' && i >= 52 && i <= 57 || scenario === 'Short history' && i < 59) continue
    add('followers',day,day,total)
    if (i) {
      add('follows',day-1,day,Math.max(change,0)+2)
      add('unfollows',day-1,day,Math.max(-change,0)+2)
    }
  }
  // Independent fictional period aggregates, never sums of daily unique reach.
  for (const days of [7,14,30,60]) {
    add('periodReach',start+60-days,start+60,1000+days*50)
    add('visits',start+60-days,start+60,days*20)
  }
  return {context,records}
}

