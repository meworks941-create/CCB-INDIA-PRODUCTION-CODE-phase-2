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
const modules={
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
test('Sharing renders only two switches, two information buttons and one save action, preserving the existing granular payload',()=>{
 for(const initial of [[],['reach'],['audienceCities'],['reach','audienceCities','followers','completedCollaborations'],disclosure.metricIds]){
  const html=renderToStaticMarkup(createElement(SharingPreferences,{workspace:'controlled',revision:2,initial,busy:false,status:''}))
  assert.equal(html.match(/role="switch"/g)?.length,2)
  assert.equal(html.match(/aria-haspopup="dialog"/g)?.length,2)
  assert.equal(html.match(/<button /g)?.length,5)
  assert.equal(html.match(/Save preferences/g)?.length,1)
  assert.doesNotMatch(html,/type="checkbox"|Withdraw all|Other preferences|Clear category|Select all|Choose individual/)
  assert.doesNotMatch(html,/Partial|data-mixed|aria-checked="mixed"/)
  const expected=controls.primarySharing.map(group=>group.ids.some(id=>initial.includes(id)))
  assert.deepEqual(Array.from(html.matchAll(/aria-checked="(true|false)"/g),m=>m[1]==='true'),expected)
  assert.deepEqual(Array.from(html.matchAll(/<small[^>]*>(On|Off)<\/small>/g),m=>m[1]),expected.map(value=>value?'On':'Off'))
  const submitted=Array.from(html.matchAll(/name="metrics" value="([^"]+)"/g),m=>m[1])
  assert.deepEqual(submitted.sort(),[...initial].sort())
 }
})
test('Existing six-measurement preferences distinguish active Performance from consent to engagement',()=>{
 const render=initial=>renderToStaticMarkup(createElement(SharingPreferences,{workspace:'controlled',revision:2,initial,busy:false,status:''}))
 const legacy=render(controls.primarySharing[0].ids)
 assert.match(legacy,/Engagement rate is off/)
 assert.match(legacy,/6 selected/)
 assert.doesNotMatch(legacy,/value="engagementPerReach"/)
 const explicit=render([...controls.primarySharing[0].ids,...controls.engagementKeys])
 assert.match(explicit,/Includes total engagement and engagement rate/)
 assert.match(explicit,/8 selected/)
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
