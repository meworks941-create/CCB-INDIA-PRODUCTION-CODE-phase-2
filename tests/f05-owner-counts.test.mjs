import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import * as jsx from 'react/jsx-runtime'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {collect} from '../lib/instagram/collect.ts'
import {prepare} from '../lib/instagram/prepare.ts'
import * as signals from '../lib/instagram/signals.ts'
import * as overview from '../lib/instagram/overview.ts'
import {fixture} from './p09-fixture.mjs'

test('Optional percentages use their own lifetime request without a count window or inferred totals',async()=>{
 const requests=[]
 const api={calls:0,graph:async(_,path,params)=>{
  requests.push(params)
  return {data:[{name:params.metric,period:'lifetime',total_value:{breakdowns:[{dimension_keys:['country'],
   results:[{dimension_values:['IN'],value:params.metric.endsWith('_percentage')?34.5:42}]}]}}]}
 }}
 const page=await collect(api,'fixture','1',{phase:'audience',offset:2,anchor:1800000000},7,30)
 assert.equal(requests[0].timeframe,'last_30_days')
 assert.equal(requests[1].metric,'follower_demographics_percentage')
 assert.equal('timeframe' in requests[1],false)
 assert.equal(page.facts[0].value,34.5)
 assert.deepEqual(page.audience[0].rows,[{label:'IN',value:42}])
 assert.equal(page.audience[0].populationTotal,undefined)
})

test('Private audience breakdowns render measured counts without optional percentage facts',()=>{
 const data=fixture(0)
 data.audience[0].dimension='age'
 data.audience[0].categories=[{label:'18-24',value:4},{label:'25-34',value:6}]
 let prepared=prepare(data)
 const modules={
  react:React,'react/jsx-runtime':jsx,
  '@/lib/instagram/overview':overview,'@/lib/instagram/signals':signals,
  './instagram-context':{useInstagram:()=>prepared},
  './live-overview':{Bars:({rows})=>JSON.stringify(rows)}
 }
 const source=ts.transpileModule(readFileSync('components/ccb/instagram-signals.tsx','utf8'),{compilerOptions:{
  target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX
 }}).outputText
 const out={}
 new Function('require','exports',source)(key=>modules[key]??{},out)
 const render=page=>renderToStaticMarkup(React.createElement(out.InstagramSignals,{data,page}))
 assert.match(render('Audience Intelligence'),/Share of reported follower counts.*25–34.*60/)
 assert.match(render('Potential Market Finder'),/18–24/)
 assert.equal(render('Content Studio'),'')
 data.audience=fixture(0).audience
 prepared=prepare(data)
 assert.match(render('Audience Intelligence'),/value="country" selected=""[\s\S]*India/)
 data.audience=[]
 prepared=prepare(data)
 assert.equal(render('Audience Intelligence'),'')
})

test('Ambiguous optional audience details cannot corrupt, reweight or cancel a separate count observation',async()=>{
 for(const issue of ['duplicate','paging','wrong-dimension','malformed','out-of-range','wrong-period','clean']){
  const api={calls:0,graph:async(_,path,{metric})=>{
   const details=metric.endsWith('_percentage')
   const group={dimension_keys:['city'],results:[{dimension_values:['Place A'],value:details?0:4},{dimension_values:['Place B'],value:details?86.55:30}]}
   const item={name:metric,period:'lifetime',total_value:{breakdowns:[group]}}
   if(details){
    if(issue==='duplicate')group.results[1].dimension_values=[' place a ']
    if(issue==='paging')item.paging={next:'private'}
    if(issue==='wrong-dimension')group.dimension_keys=['country']
    if(issue==='malformed')group.results={}
    if(issue==='out-of-range')group.results[1].value=101
    if(issue==='wrong-period')item.period='day'
   }
   return {data:[item]}
  }}
  const page=await collect(api,'fixture','1',{phase:'audience',offset:3,anchor:1800000000},7,30)
  assert.deepEqual(page.facts.map(f=>f.value),issue==='clean'?[0,86.55]:[])
  assert.deepEqual(page.audience[0].rows.map(c=>c.value),[4,30])
  assert.equal(page.next.offset,4)
 }
})
