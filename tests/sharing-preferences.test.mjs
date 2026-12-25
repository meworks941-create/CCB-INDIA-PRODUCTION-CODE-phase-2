import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import ts from 'typescript'
import * as disclosure from '../lib/portfolio-disclosure.ts'
import * as controls from '../lib/portfolio-sharing-controls.ts'

const require=createRequire(import.meta.url)
let settings
const modules={
 '@/lib/release-scope':await import('../lib/release-scope.ts'),
 '@/lib/foundation/display-date':await import('../lib/foundation/display-date.ts'),
 react:{...require('react'),useState:value=>[value===undefined?settings:value,()=>{}]},
 './use-social-refresh':{useSocialRefresh:()=>({version:0})},
 './internal-sharing':{},'@/app/social/analytics-preferences':{},
 '@/lib/portfolio-disclosure':disclosure,
 '@/lib/portfolio-sharing-controls':controls,
 '@/components/ui/button':{Button:'button'},
 './visual-insights.css':{}
}
for(const name of ['insight-dialog','sharing-preferences']){
 const source=readFileSync('components/ccb/'+name+'.tsx','utf8')
 const code=ts.transpileModule(source,{compilerOptions:{
  target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX
 }}).outputText
 const exports={}
 new Function('require','exports',code)(id=>modules[id]??require(id),exports)
 modules['./'+name]=exports
}
const {SharingPreferences}=modules['./sharing-preferences']
test('Manage Analytics shows two switches and one save with no recipient or individual permissions',()=>{
 for(const performance of [false,true])for(const audience of [false,true]){
  settings={proposed:{performance,audience},effective:{performance:false,audience:false},authorized:{performance:false,audience:false},canSave:true}
  const html=renderToStaticMarkup(createElement(SharingPreferences,{workspace:'controlled'}))
  assert.equal(html.match(/role="switch"/g)?.length,2)
  assert.doesNotMatch(html,/dialog|<select|type="hidden"|review each|approval|recipient/i)
  assert.equal(html.match(/<button /g)?.length,3)
  assert.equal(html.match(/Save Preferences/g)?.length,1)
  assert.match(html,/eligible internal Brands.*without a connection/)
  assert.equal(html.includes('Brands and Agencies'),modules['@/lib/release-scope'].agenciesVisible)
  assert.doesNotMatch(html,/type="checkbox"|Withdraw all|Other preferences|Clear category|Select all|Choose individual/)
  assert.doesNotMatch(html,/Partial|data-mixed|aria-checked="mixed"/)
  const expected=[performance,audience]
  assert.deepEqual(Array.from(html.matchAll(/aria-checked="(true|false)"/g),m=>m[1]==='true'),expected)
  assert.doesNotMatch(html,/name="metrics"/)
 }
})
test('Legacy Performance can be saved without toggling and rendering alone never grants engagement',()=>{
 settings={proposed:{performance:true,audience:false},effective:{performance:false,audience:false},authorized:{performance:false,audience:false},canSave:true}
 const legacy=renderToStaticMarkup(createElement(SharingPreferences,{workspace:'controlled'}))
 assert.match(legacy,/total engagement, engagement rate/)
 assert.doesNotMatch(legacy,/disabled|value="interactions"/)
 assert.doesNotMatch(legacy,/value="engagementPerReach"/)
 assert.match(legacy,/Saved · private/)
 assert.equal(controls.previewGrants(new Set(controls.primarySharing[0].ids),()=>true).has('interactions'),false)
})
test('Each group can be enabled or disabled without replacing a partial preference or the eight independent permissions',()=>{
 for(const group of controls.primarySharing){
  const peer=controls.primarySharing.find(item=>item!==group)
  for(let mask=1;mask<2**peer.ids.length-1;mask++){
   const untouched=[...controls.otherSharing.ids,...peer.ids.filter((_,i)=>mask&(1<<i))]
   const initial=[group.ids[0],...untouched]
   for(const value of [true,false]){
    const edits=controls.editSharing(new Map(),initial,group.ids,value)
    const saved=disclosure.metricIds.filter(id=>edits.get(id)??initial.includes(id))
    assert.deepEqual(saved.sort(),[...untouched,...(value?group.ids:[])].sort())
   }
  }
 }
})
