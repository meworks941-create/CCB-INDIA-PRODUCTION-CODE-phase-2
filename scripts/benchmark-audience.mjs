import os from 'node:os'
import {performance} from 'node:perf_hooks'
import {analyzeAudience} from '../lib/audience/engine.ts'
import {audienceInsights} from '../lib/audience/insights.ts'
import {audienceDemoAsOf,audienceScenarioNames,makeAudienceScenario,scenarioTargets} from '../lib/audience/scenarios.ts'
console.log(process.version,os.platform(),os.arch(),os.cpus()[0].model)
// Each creator cycles through the 12 synthetic scenarios with its own account id.
const fixture = i => {
  const name = audienceScenarioNames[i % audienceScenarioNames.length], p = makeAudienceScenario(name), account = 'bench-' + i
  return {targets: scenarioTargets[name] ?? ['AE'], profile: {...p, account, datasets: p.datasets.map(d => ({...d, account}))}}
}
for (const count of [1, 100, 1000]) {
  const samples = Array.from({length: count}, (_, i) => fixture(i))
  const datasets = samples.reduce((n, s) => n + s.profile.datasets.length, 0)
  const categories = samples.reduce((n, s) => n + s.profile.datasets.reduce((m, d) => m + d.categories.length, 0), 0)
  const batch = () => { let checksum = 0; for (const s of samples) {
    const a = analyzeAudience(s.profile, {asOf: audienceDemoAsOf})
    checksum += a.cells.length + audienceInsights(a, {targets: s.targets}).length
  } return checksum }
  batch()
  const times = [], heap = process.memoryUsage().heapUsed
  for (let i = 0; i < 5; i++) { const t = performance.now(); batch(); times.push(performance.now() - t) }
  times.sort((a, b) => a - b)
  console.log(JSON.stringify({creators: count, datasets, categories, medianMs: +times[2].toFixed(2), minMs: +times[0].toFixed(2), maxMs: +times[4].toFixed(2),
    perCreatorMs: +(times[2] / count).toFixed(3), heapDeltaMiB: +((process.memoryUsage().heapUsed - heap) / 1048576).toFixed(2)}))
}
