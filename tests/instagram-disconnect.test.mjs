import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import ts from 'typescript'

// Exercise the first render before the remounted Overview gets a server reply.
// Only the connection components participate. An analytics render would be stale.
const require=createRequire(import.meta.url)
const modules={}
for(const name of ['brand','instagram-entry','instagram-disconnect','instagram-context','instagram-workspace']){
 const source=readFileSync('components/ccb/'+name+'.tsx','utf8')
 const js=ts.transpileModule(source,{compilerOptions:{
  target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX
 }}).outputText
 const exports={}
 const resolve=id=>['react','react/jsx-runtime','lucide-react','next/dynamic'].includes(id)?require(id):modules[id]??{}
 new Function('require','exports',js)(resolve,exports)
 modules['./'+name]=exports
}
const {InstagramHandoff}=modules['./instagram-context']
const {InstagramWorkspace}=modules['./instagram-workspace']
function render(receipt){
 return renderToStaticMarkup(createElement(InstagramHandoff.Provider,{value:{receipt}},
  createElement(InstagramWorkspace,{workspace:'owner',page:'Overview',onNavigate:()=>{}})))
}
const success={configured:true,setup:'',oauth:false,warning:null}
test('Post-disconnect Overview renders Connect and one success notification immediately',()=>{
 const html=render(success)
 assert.match(html,/>Connect Instagram</)
 assert.equal(html.match(/Instagram disconnected/g)?.length,1)
 assert.doesNotMatch(html,/Retry|Checking Instagram connection|Disconnect Instagram/)
})
test('Revocation with cleanup pending keeps the warning without suggesting a failed disconnect',()=>{
 const html=render({...success,warning:'Secure credential cleanup is pending.'})
 assert.match(html,/Secure credential cleanup is pending/)
 assert.match(html,/>Connect Instagram</)
 assert.doesNotMatch(html,/Retry|Instagram disconnected/)
})
test('A new Overview without a disconnect receipt waits for the authenticated server read',()=>{
 const html=render(null)
 assert.match(html,/Checking Instagram connection/)
 assert.doesNotMatch(html,/Retry|Instagram disconnected|Connect Instagram/)
})
