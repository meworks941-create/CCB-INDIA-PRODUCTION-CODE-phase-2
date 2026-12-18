import os from 'node:os'
import {performance} from 'node:perf_hooks'
import {analyzeGrowth} from '../lib/growth/engine.ts'
import {growthInsights} from '../lib/growth/insights.ts'
import {makeScenario,demoEnd} from '../lib/growth/scenarios.ts'
console.log(process.version,os.platform(),os.arch(),os.cpus()[0].model)
for(const count of [1,100,1000]) {
  const samples=Array.from({length:count},(_,i)=>makeScenario('Accelerating growth','fixture-'+i))
  const batch=()=>{let checksum=0;for(const s of samples){
    const r=analyzeGrowth(s.records,s.context,demoEnd,60)
    checksum+=r.data.current.net+growthInsights(r).length
  }return checksum}
  batch()
  const times=[],heap=process.memoryUsage().heapUsed
  for(let i=0;i<5;i++){const t=performance.now();batch();times.push(performance.now()-t)}
  console.log(JSON.stringify({creators:count,rowsPerAccount:samples[0].records.length,medianMs:+times.sort((a,b)=>a-b)[2].toFixed(2),
    heapDeltaMiB:+((process.memoryUsage().heapUsed-heap)/1048576).toFixed(2)}))
}

