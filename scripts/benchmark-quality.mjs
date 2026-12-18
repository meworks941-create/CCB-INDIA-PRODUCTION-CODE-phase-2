import os from 'node:os'
import {performance} from 'node:perf_hooks'
import {evaluateQuality,prepareQualityInputs} from '../lib/audience-quality/engine.ts'
import {makeQualityScenario,qualityDemoAsOf,qualityScenarioNames} from '../lib/audience-quality/scenarios.ts'
console.log(process.version,os.platform(),os.arch(),os.cpus()[0].model)
// Each creator cycles through the 12 scenarios (each already on its own account; suffixes keep accounts distinct).
// prepare = prerequisite C01 growth, C02 audience, C03 engagement and C04 content engines; evaluate = incremental quality layer.
const fixture = i => {
  const p = makeQualityScenario(qualityScenarioNames[i % qualityScenarioNames.length]), account = p.account + '-' + i, re = r => ({...r, account})
  return {...p, account, growth: p.growth && {context: {...p.growth.context, account}, records: p.growth.records.map(re)}, audience: p.audience && {...p.audience, account, datasets: p.audience.datasets.map(re)},
    engagement: p.engagement && {...p.engagement, account, accountObservations: p.engagement.accountObservations.map(re), media: p.engagement.media.map(re)},
    content: p.content && {...p.content, account, metadata: p.content.metadata.map(re), observations: p.content.observations.map(re)}}
}
const median = t => [...t].sort((a, b) => a - b)[2]
for (const count of [1, 100, 1000]) {
  const samples = Array.from({length: count}, (_, i) => fixture(i))
  const obs = samples.reduce((n, s) => n + (s.growth?.records.length ?? 0) + (s.audience?.datasets.length ?? 0) + (s.engagement ? s.engagement.accountObservations.length + s.engagement.media.length : 0) + (s.content ? s.content.metadata.length + s.content.observations.length : 0), 0)
  let inputs = [], indicators = 0
  const prepare = () => { inputs = samples.map(s => prepareQualityInputs(s, qualityDemoAsOf, 30)) }
  const evaluate = () => { indicators = 0; for (const x of inputs) indicators += evaluateQuality(x).indicators.length }
  prepare(); evaluate()
  const tp = [], te = []
  for (let i = 0; i < 5; i++) { let t = performance.now(); prepare(); tp.push(performance.now() - t); t = performance.now(); evaluate(); te.push(performance.now() - t) }
  console.log(JSON.stringify({creators: count, inputObservations: obs, indicators, prepareMedianMs: +median(tp).toFixed(2), evaluateMedianMs: +median(te).toFixed(2),
    endToEndMs: +(median(tp) + median(te)).toFixed(2), evaluatePerCreatorMs: +(median(te) / count).toFixed(3)}))
}
