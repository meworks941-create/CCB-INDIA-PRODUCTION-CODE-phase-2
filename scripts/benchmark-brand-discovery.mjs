import { cpus } from 'node:os'
import assert from 'node:assert/strict'
import { marketplaceCreators,verifiedCreatorProfile } from '../lib/ccb-data.ts'
import { discoveryRows } from '../lib/discovery/projection.ts'
import { buildIndex,orderHits,retrieve } from '../lib/discovery/search.ts'
console.log(process.platform,process.arch,process.version,cpus()[0].model)
for (const size of [100,1000,10000]) {
  const samples=Array.from({length:size},(_,i)=>({...marketplaceCreators[i%24],id:'s'+i,handle:'@sample'+i}))
  const times=[[],[],[]]
  let matched
  for (let run=0;run<10;run++) {
    const start=performance.now()
    const index=buildIndex(discoveryRows('Brand',samples,null,verifiedCreatorProfile,'2026-12-09'))
    const indexed=performance.now()
    const {hits}=retrieve(index,'fin',{choices:{language:['Telugu']}})
    const searched=performance.now()
    const ordered=orderHits(hits,'followers')
    const sorted=performance.now()
    matched=ordered.length
    assert.equal(matched,Math.ceil(size/8))
    if(run>=3) [indexed-start,searched-indexed,sorted-searched].forEach((v,i)=>times[i].push(v))
  }
  console.log(size,matched,...times.map(t=>t.sort((a,b)=>a-b)[3].toFixed(3)))
}
