import {readFile,writeFile} from 'node:fs/promises'
import {fixture,asOf} from '../tests/p09-fixture.mjs'
import {prepare} from '../lib/instagram/prepare.ts'
import {profile} from '../lib/instagram/disclosure.ts'
import {analyzeGrowth} from '../lib/growth/engine.ts'
import {analyzeAudience} from '../lib/audience/engine.ts'
import {analyzeEngagement} from '../lib/engagement/engine.ts'
import {analyzeContent,prepareContent} from '../lib/content-intelligence/engine.ts'
import {analyzePublishing,preparePublishing} from '../lib/publishing-intelligence/engine.ts'
import {prepareQualityInputs} from '../lib/audience-quality/engine.ts'
import {prepareForecast} from '../lib/growth-forecasting/engine.ts'
import {buildComparison} from '../lib/creator-comparison/model.ts'
import {prepareEvaluation,evaluateCreator} from '../lib/creator-evaluation/model.ts'
const raw=fixture(),x=prepare(raw),dir='docs/ccb-engineering/P09-instagram-sync'
const directory=new Map(Array.from({length:200},(_,i)=>[String(i),profile({id:String(i),name:'fixture',followers:String(100+i),observed:asOf},asOf)]))
const options={period:30,basis:'lifetime',objective:'views',definition:'reach',asOf}
const tasks={
 prepare:()=>prepare(raw),C01:()=>analyzeGrowth(x.growth.records,x.growth.context,asOf,30),
 C02:()=>analyzeAudience(x.audience,{asOf}),C03:()=>analyzeEngagement(x.engagement,options),
 C04:()=>analyzeContent(prepareContent(x.content,asOf),options),C05:()=>analyzePublishing(preparePublishing(x.publishing,asOf),options),
 C06_inputs:()=>prepareQualityInputs(x.quality,asOf,30),C07:()=>prepareForecast(x.growth.records,x.growth.context,asOf).forHorizon(7),
 B04:()=>buildComparison(directory,['1','2','3'],asOf),B05:()=>evaluateCreator(prepareEvaluation('tenant',directory,asOf),'1','tenant',asOf)
}
const summary=list=>{
 const a=[...list].sort((x,y)=>x-y)
 const q=p=>Number(a[Math.ceil(a.length*p)-1].toFixed(3))
 return {n:a.length,median:q(.5),p95:q(.95)}
}
const timings={}
for(const [name,run] of Object.entries(tasks)){
 const measure=()=>{const t=performance.now();if(!run())throw Error(name);return performance.now()-t}
 const firstMs=measure()
 for(let i=0;i<5;i++)measure()
 timings[name]={firstMs,...summary(Array.from({length:50},measure))}
}
const sessions=JSON.parse(await readFile(dir+'/browser.json','utf8'))
const all=sessions.flatMap(s=>s.verified)
const browser={}
for(const page of ['Overview','Growth Analytics','Recommended Creators','Creator Comparison','Creator Evaluation']){
 const rows=all.filter(r=>r.page===page)
 if(rows.length)browser[page]={toMarkerMs:summary(rows.map(r=>r.elapsed)),responseStartMs:summary(rows.map(r=>r.ttfb))}
}
const results={units:'ms',runtime:process.version,controlled:{media:raw.media.length,balances:raw.balances.length,profiles:directory.size,bytes:Buffer.byteLength(JSON.stringify(raw)),warmups:5,timings},authenticatedLoopback:browser}
await writeFile(dir+'/timing.json',JSON.stringify(results,null,2)+'\n')
console.log(JSON.stringify(results))

