import { cpus } from 'node:os'
import assert from 'node:assert/strict'
import { marketplaceCreators, verifiedCreatorProfile } from '../lib/ccb-data.ts'
import { discoveryRows } from '../lib/discovery/projection.ts'
import { buildComparison, comparisonDirectory } from '../lib/creator-comparison/model.ts'
import { comparisonExample, exampleDate as asOf } from '../lib/creator-comparison/example.ts'

console.log(process.version,process.platform,process.arch,cpus()[0].model)
const example=comparisonExample()
const median=timings=>timings.sort((a,b)=>a-b)[Math.floor(timings.length/2)]
for (const size of [100,1000,10000]) {
  const samples=Array.from({length:size},(_,i)=>({...marketplaceCreators[i%24],id:'s'+i,handle:'@s'+i}))
  const cold=[],warm=[[],[],[]]
  for(let trial=0;trial<14;trial++){
    const before=performance.now()
    const directory=comparisonDirectory(discoveryRows('Benchmark Brand',samples,null,verifiedCreatorProfile,asOf),verifiedCreatorProfile.id,null)
    for(const [id,p] of example) directory.set(id,p)
    const built=performance.now()
    if(trial>=3) cold.push(built-before)
    for(const k of [2,3,4]) {
      const ids=[...example.keys(),'s'+(size-1)].slice(0,k)
      const start=performance.now()
      let rows
      for(let i=0;i<100;i++) rows=buildComparison(directory,ids,asOf,ids[1])
      const elapsed=(performance.now()-start)/100
      assert.equal(rows.profiles.length,k)
      assert.ok(rows.rows.some(row=>row.key==='engagementPerReach'))
      if(trial>=3) warm[k-2].push(elapsed)
    }
  }
  console.log(size,[cold,...warm].map(rows=>median(rows).toFixed(4)).join(' '))
}
