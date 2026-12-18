import os from 'node:os'
import {performance} from 'node:perf_hooks'
import {analyzeEngagement} from '../lib/engagement/engine.ts'
import {engagementInsights} from '../lib/engagement/insights.ts'
import {personalPercentile} from '../lib/engagement/media.ts'
import {engagementDemoAsOf,engagementScenarioNames,makeEngagementScenario} from '../lib/engagement/scenarios.ts'
console.log(process.version,os.platform(),os.arch(),os.cpus()[0].model)
// Each creator cycles through the 11 synthetic scenarios with its own account id. One run = full analysis,
// insights and one personal percentile lookup, matching a single Engagement page render.
const fixture = i => {
  const p = makeEngagementScenario(engagementScenarioNames[i % engagementScenarioNames.length]), account = 'bench-' + i
  return {...p, account, accountObservations: p.accountObservations.map(r => ({...r, account})), media: p.media.map(r => ({...r, account}))}
}
for (const count of [1, 100, 1000]) {
  const samples = Array.from({length: count}, (_, i) => fixture(i))
  const accountRows = samples.reduce((n, s) => n + s.accountObservations.length, 0), mediaRows = samples.reduce((n, s) => n + s.media.length, 0)
  const batch = () => { let checksum = 0; for (const s of samples) {
    const a = analyzeEngagement(s, {asOf: engagementDemoAsOf, period: 30, definition: 'reach', basis: 'lifetime'})
    const last = a.current?.eligible.at(-1)
    checksum += engagementInsights(a).length + (last ? personalPercentile(a.pool, last.id, a.scope).baseline : 0)
  } return checksum }
  batch()
  const times = [], heap = process.memoryUsage().heapUsed
  for (let i = 0; i < 5; i++) { const t = performance.now(); batch(); times.push(performance.now() - t) }
  times.sort((a, b) => a - b)
  console.log(JSON.stringify({creators: count, accountRows, mediaRows, medianMs: +times[2].toFixed(2), minMs: +times[0].toFixed(2), maxMs: +times[4].toFixed(2),
    perCreatorMs: +(times[2] / count).toFixed(3), heapDeltaMiB: +((process.memoryUsage().heapUsed - heap) / 1048576).toFixed(2)}))
}
