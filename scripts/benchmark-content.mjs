import os from 'node:os'
import {performance} from 'node:perf_hooks'
import {analyzeContent,prepareContent} from '../lib/content-intelligence/engine.ts'
import {contentInsights} from '../lib/content-intelligence/insights.ts'
import {frontier} from '../lib/content-intelligence/attention.ts'
import {benchmark,rank} from '../lib/content-intelligence/performance.ts'
import {categories,successPatterns,tags} from '../lib/content-intelligence/patterns.ts'
import {contentDemoAsOf,contentScenarioNames,makeContentScenario} from '../lib/content-intelligence/scenarios.ts'
console.log(process.version,os.platform(),os.arch(),os.cpus()[0].model)
// Each creator cycles through the 13 scenarios with its own account. One run = one Content page render: prepare, analyze
// (30 days, 7-day basis), rank, one benchmark, Pareto on reach × watch-time ratio, categories, tags, patterns and insights.
const fixture = i => {
  const p = makeContentScenario(contentScenarioNames[i % contentScenarioNames.length]), account = 'bench-' + i
  return {...p, account, metadata: p.metadata.map(r => ({...r, account})), observations: p.observations.map(r => ({...r, account}))}
}
for (const count of [1, 100, 1000]) {
  const samples = Array.from({length: count}, (_, i) => fixture(i))
  const media = samples.reduce((n, s) => n + s.metadata.length, 0), snapshots = samples.reduce((n, s) => n + s.observations.length, 0)
  let paretoItems = 0, patternGroups = 0
  const batch = () => { let checksum = 0; paretoItems = 0; patternGroups = 0; for (const s of samples) {
    const a = analyzeContent(prepareContent(s, contentDemoAsOf), {period: 30, basis: 168})
    const r = rank(a.cohort, 'views').ranked, reels = a.cohort.filter(i => i.format === 'reel')
    const f = frontier(reels, ['reach', 'watchRatio']), p = successPatterns(a.cohort, 'shares')
    paretoItems += reels.length; patternGroups += p.candidates
    checksum += r.length + f.frontier.length + p.patterns.length + categories(a.cohort, 'shares').length + tags(a.cohort, 'shares').groups.length +
      (r[0] ? benchmark(a.pool, r[0], 'views').n : 0) + contentInsights(a, 'shares').length
  } return checksum }
  batch()
  const times = [], heap = process.memoryUsage().heapUsed
  for (let i = 0; i < 5; i++) { const t = performance.now(); batch(); times.push(performance.now() - t) }
  times.sort((a, b) => a - b)
  console.log(JSON.stringify({creators: count, mediaRecords: media, snapshotObservations: snapshots, paretoItemsPerRun: paretoItems, patternCandidatesPerRun: patternGroups,
    medianMs: +times[2].toFixed(2), minMs: +times[0].toFixed(2), maxMs: +times[4].toFixed(2), perCreatorMs: +(times[2] / count).toFixed(3), heapDeltaMiB: +((process.memoryUsage().heapUsed - heap) / 1048576).toFixed(2)}))
}
