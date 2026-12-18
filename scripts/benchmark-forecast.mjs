import os from 'node:os'
import { performance } from 'node:perf_hooks'
import { exampleHistory } from '../lib/growth-forecasting/adapters.ts'
import { prepareForecast } from '../lib/growth-forecasting/engine.ts'

const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]
const run = (data) => {
  const prepared = prepareForecast(data.records, data.context, data.asOf)
  return prepared.available.map(horizon => prepared.forHorizon(horizon))
}
const ms = (n) => Number(n.toFixed(3))
console.log(JSON.stringify({ node: process.version, platform: os.platform(), architecture: os.arch(), cpu: os.cpus()[0].model }))
for (const size of [1, 100, 1000]) {
  const inputs = Array.from({ length: size }, (_, index) => exampleHistory('volatile', 'forecast-benchmark-' + index))
  const warm = inputs.map(run)
  const evaluation = [], cachedReads = []
  let checksum = 0
  for (let repeat = 0; repeat < 3; repeat++) {
    const before = performance.now()
    const results = inputs.map(run)
    evaluation.push(performance.now() - before)
    const start = performance.now()
    for (const account of results) for (const forecast of account) checksum += forecast.count + forecast.path.length
    cachedReads.push(performance.now() - start)
  }
  console.log(JSON.stringify({
    creators: size, snapshotsPerCreator: inputs[0].records.length, candidates: warm[0][0].selection.scores.length,
    validationOriginsPerHorizon: warm[0].map(result => result.selection.originCount),
    replayErrorsPerHorizon: warm[0].map(result => result.rangeErrors),
    medianComputeMs: ms(median(evaluation)), medianCachedReadMs: ms(median(cachedReads)), checksum: ms(checksum),
  }))
}
