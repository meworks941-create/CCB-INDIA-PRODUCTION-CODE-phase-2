import os from 'node:os'
import {performance} from 'node:perf_hooks'
import {analyzePublishing,preparePublishing} from '../lib/publishing-intelligence/engine.ts'
import {publishingInsights} from '../lib/publishing-intelligence/insights.ts'
import {makePublishingScenario,publishingDemoAsOf,publishingScenarioNames} from '../lib/publishing-intelligence/scenarios.ts'
console.log(process.version,os.platform(),os.arch(),os.cpus()[0].model)
// Each creator cycles through the 14 scenarios with its own account. One run = one Publishing page render: prepare (validation),
// analyze (30 days, first-7-days basis, views) including activity, slots, holdout, frequency and the weekly plan, then insights.
const fixture = i => {
  const p = makePublishingScenario(publishingScenarioNames[i % publishingScenarioNames.length]), account = 'bench-' + i
  return {...p, account, activity: p.activity.map(r => ({...r, account})),
    content: {...p.content, account, metadata: p.content.metadata.map(r => ({...r, account})), observations: p.content.observations.map(r => ({...r, account}))}}
}
for (const count of [1, 100, 1000]) {
  const samples = Array.from({length: count}, (_, i) => fixture(i))
  const activity = samples.reduce((n, s) => n + s.activity.length, 0), media = samples.reduce((n, s) => n + s.content.metadata.length, 0), snapshots = samples.reduce((n, s) => n + s.content.observations.length, 0)
  let candidates = 0
  const batch = () => { let checksum = 0; candidates = 0; for (const s of samples) {
    const a = analyzePublishing(preparePublishing(s, publishingDemoAsOf), {period: 30, basis: 168, objective: 'views'})
    candidates += a.plan.candidates; checksum += a.plan.posts.length + publishingInsights(a).length
  } return checksum }
  batch()
  const times = [], heap = process.memoryUsage().heapUsed
  for (let i = 0; i < 5; i++) { const t = performance.now(); batch(); times.push(performance.now() - t) }
  times.sort((a, b) => a - b)
  console.log(JSON.stringify({creators: count, activityObservations: activity, mediaRecords: media, mediaSnapshots: snapshots, planCandidates: candidates,
    medianMs: +times[2].toFixed(2), minMs: +times[0].toFixed(2), maxMs: +times[4].toFixed(2), perCreatorMs: +(times[2] / count).toFixed(3), heapDeltaMiB: +((process.memoryUsage().heapUsed - heap) / 1048576).toFixed(2)}))
}
