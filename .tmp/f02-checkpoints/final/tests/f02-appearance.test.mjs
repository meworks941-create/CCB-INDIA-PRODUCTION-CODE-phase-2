import assert from 'node:assert/strict'
import test from 'node:test'
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
import {appearanceBoot,effectiveTheme,preference,modes} from '../lib/foundation/appearance.ts'
import {authenticatedPages} from '../lib/foundation/workspace-navigation.ts'

test('First paint and runtime agree with explicit override, system, invalid preference and unavailable storage',()=>{
 for(const value of [...modes,'HIGH',null,undefined])for(const dark of [true,false]){
  let result
  const root={dataset:{},classList:{toggle:(key,on)=>{assert.equal(key,'dark');result=on}}}
  runInNewContext(appearanceBoot,{document:{documentElement:root},localStorage:{getItem(){if(value===undefined)throw Error();return value}},matchMedia:()=>({matches:dark})})
  assert.equal(root.dataset.appearance,preference(value))
  assert.equal(result,effectiveTheme(value,dark)==='dark')
  assert.equal(result,value==='light'?false:value==='dark'?true:dark)
 }
})
test('Commercial navigation retains every Brand page and only the additional Agent directory',()=>{
 const brand=authenticatedPages('brand'),agent=authenticatedPages('agent')
 assert.deepEqual(brand.filter(p=>!agent.includes(p)),[])
 assert.deepEqual(agent.filter(p=>!brand.includes(p)),['Discover Brands'])
})
test('Studio dark and light text, actions and focus contrasts',()=>{
 const css=readFileSync('app/studio.css','utf8')
 const luminance=hex=>hex.slice(1).match(/../g).reduce((sum,pair,i)=>{
  const x=parseInt(pair,16)/255
  return sum+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
 },0)
 const colors={}
 for(const selector of [':root','html.dark']){
  const block=css.split(selector+'{')[1]?.split('}')[0]??css.split(selector+' {')[1].split('}')[0]
  for(const [,name,value] of block.matchAll(/--([a-z-]+):(#\w+)/g))colors[name]=value.length===4?'#'+[...value.slice(1)].map(x=>x+x).join(''):value
  for(const [fg,bg,min] of [['foreground','card',4.5],['muted-foreground','background',4.5],['primary','accent',4.5],['primary-foreground','action',4.5],['lead-text','lead',4.5],['ring','card',3],['input','card',3]]){
   const [a,b]=[luminance(colors[fg]),luminance(colors[bg])].sort((x,y)=>x-y)
   assert.ok((b+.05)/(a+.05)>=min,selector+' '+fg+' '+bg)
  }
 }
})
