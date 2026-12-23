import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import ts from 'typescript'

const source=readFileSync('components/ccb/use-social-refresh.ts','utf8')
const moduleCode=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
function fixture(){
 const document=new EventTarget(),window=new EventTarget(),sources=[],timers=new Map()
 let now=1000,id=0
 const later=(fn,ms)=>{timers.set(++id,{fn,time:now+ms});return id}
 function advance(ms){
  const end=now+ms
  for(let n=0;n<100;n++){
   const next=Array.from(timers).sort((a,b)=>a[1].time-b[1].time)[0]
   if(!next||next[1].time>end){now=end;return}
   timers.delete(next[0]);now=next[1].time;next[1].fn()
  }
  throw Error('unbounded polling')
 }
 class Stream extends EventTarget{
  constructor(url){super();this.url=url;sources.push(this)}
  close(){this.closed=true}
 }
 const out={}
 new Function('exports','require','EventSource','window','document','setTimeout','clearTimeout','Date',moduleCode+';exports.create=coordinator')(
  out,()=>({}),Stream,window,document,later,id=>timers.delete(id),{now:()=>now})
 const read=(workspace,interval=25000)=>{
  const state={interval,count:0,pending:{current:false},refresh(){state.count++},connected(){}}
  state.stop=workspace.subscribe(state)
  return state
 }
 function hide(hidden){document.hidden=hidden;document.dispatchEvent(new Event('visibilitychange'))}
 return {window,advance,hide,read,timers,sources,create:out.create,renew:out.directoryRenewalDelay}
}
test('Renew ahead of the notification burst without extending the lifetime or spinning on a short grant',()=>{
 const {renew}=fixture()
 assert.equal(renew(28000,2000),21000)
 assert.equal(renew(22000,8000),12000)
 assert.equal(renew(16000,14000),2000)
 assert.equal(renew(5000,1000),null)
 assert.equal(renew(2000,28000),null)
 assert.equal(renew(-1,30001),null)
})
test('One stream and wake timer serve the workspace without a second analytics poll',async()=>{
 const f=fixture(),w=f.create('a')
 const bell=f.read(w,29000),analytics=f.read(w,0),settings=f.read(w,0)
 assert.equal(f.sources.length,1)
 const stream=f.sources[0]
 stream.dispatchEvent(new Event('ready'))
 assert.equal(f.timers.size,1)
 f.advance(60000)
 assert.equal(bell.count,2)
 assert.equal(analytics.count+settings.count,0)
 stream.dispatchEvent(new Event('error'))
 stream.dispatchEvent(new Event('ready'))
 f.advance(200)
 assert.equal(analytics.count,0)
 stream.dispatchEvent(new Event('invalidate'))
 stream.dispatchEvent(new Event('invalidate'))
 f.advance(200)
 assert.deepEqual([analytics.count,settings.count,bell.count],[1,1,3])
 for(const sub of [analytics,bell,settings])sub.stop()
 await Promise.resolve()
 assert.ok(stream.closed)
 assert.equal(f.timers.size,0)
})
test('No overlap on slow reads, no hidden polls, and one fresh read after tab restoration',async()=>{
 const f=fixture(),w=f.create('a'),list=f.read(w)
 list.pending.current=true
 f.advance(70000)
 assert.equal(list.count,0)
 f.hide(true)
 list.pending.current=false
 f.advance(600000)
 assert.ok(f.sources[0].closed)
 assert.equal(list.count,0)
 f.hide(false)
 f.window.dispatchEvent(new Event('online'))
 f.sources[0].dispatchEvent(new Event('invalidate'))
 f.advance(200)
 assert.equal(list.count,1)
 assert.equal(f.sources.length,2)
 list.stop()
 await Promise.resolve()
 f.hide(true);f.hide(false)
 assert.equal(f.sources.length,2)
})
test('Revocation is immediate and cannot invalidate a different workspace',async()=>{
 const f=fixture(),a=f.read(f.create('a')),b=f.read(f.create('b'))
 const revoked=[]
 f.window.addEventListener('ccb:permissions-changed',e=>revoked.push(e.detail))
 f.sources[0].dispatchEvent(new Event('denied'))
 assert.deepEqual(revoked,['a'])
 assert.equal(a.count,1)
 assert.equal(b.count,0)
 assert.ok(f.sources[0].closed)
 a.stop();b.stop()
 await Promise.resolve()
 assert.equal(f.timers.size,0)
})
