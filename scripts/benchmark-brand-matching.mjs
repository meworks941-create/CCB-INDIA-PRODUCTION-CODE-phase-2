import assert from 'node:assert/strict'
import {cpus} from 'node:os'
import {marketplaceCreators,verifiedCreatorProfile} from '../lib/ccb-data.ts'
import {discoveryRows} from '../lib/discovery/projection.ts'
import {buildIndex} from '../lib/discovery/search.ts'
import {candidates,engagementCohort} from '../lib/brand-matching/features.ts'
import {normalizeBrief} from '../lib/brand-matching/brief.ts'
import {qualify,factors,summarize,rank,assess,explain,policy,classify} from '../lib/brand-matching/scoring.ts'
console.log(process.version,process.platform,process.arch,cpus()[0].model)
const day='2026-12-09'
for(const n of [100,1000,10000]){
  const samples=Array.from({length:n},(_,i)=>({...marketplaceCreators[i%24],id:'b'+i,handle:'@b'+i}))
  samples.push(samples[0],{...samples[1],id:'invalid',handle:'invalid'})
  const phases=new Map()
  const brief=normalizeBrief([{key:'followers',mode:'required',input:'9000, 150000'},{key:'category',mode:'preferred',input:'Finance'},{key:'percentile',mode:'preferred',input:'cohort'},{key:'reel',mode:'preferred',input:'6000'}])
  for(let run=0;run<12;run++){
    function time(label,fn){const start=performance.now(),v=fn();if(run>=3){if(!phases.has(label))phases.set(label,[]);phases.get(label).push(performance.now()-start)}return v}
    const directory=time('retrieve',()=>discoveryRows('Benchmark',samples,null,verifiedCreatorProfile,day))
    // Synthetic post-disclosure features for benchmark only; never supplied to the application.
    for(const [i,r] of directory.entries()){if(i%4)r.values.engagement=(i%80)/10;if(i%3)r.values.reelViews=4000+i%12000}
    const rows=time('index+features',()=>candidates(buildIndex(directory),null,day))
    assert.equal(rows.length,n)
    const cohort=time('cohort',()=>engagementCohort(rows))
    const checks=time('gates',()=>rows.map(c=>qualify(c,brief.filter(r=>r.mode==='required'),cohort)))
    const preferences=brief.filter(r=>r.mode==='preferred')
    const values=time('factors',()=>rows.map((c,i)=>checks[i].some(g=>g.status==='FAIL')?[]:factors(c,preferences,cohort)))
    const result=time('score+classify',()=>rows.map((c,i)=>{const score=summarize(values[i]);return {id:c.row.id,score,checks:checks[i],items:values[i],group:classify(checks[i],score.coverage,policy.threshold)}}))
    const ranked=time('rank',()=>rank(result))
    time('explain8',()=>ranked.slice(0,8).map(m=>explain(m)))
    const edit=normalizeBrief([{key:'category',mode:'preferred',input:'Travel'},...brief.filter(r=>r.key!=='category')])
    time('warmEdit',()=>rank(assess(rows,edit,cohort,day)))
  }
  console.log(n,Object.fromEntries([...phases].map(([k,v])=>[k,+v.sort((a,b)=>a-b)[4].toFixed(3)])))
}
