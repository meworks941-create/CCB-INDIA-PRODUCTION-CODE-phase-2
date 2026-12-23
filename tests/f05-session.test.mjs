import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import {workspaceContext} from '../lib/foundation/reader.ts'
const require=createRequire(import.meta.url)
const id='10000000-0000-4000-8000-000000000001'
function isolated(file,mocks){
 const code=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const out={}
 new Function('require','exports',code)(name=>mocks[name]??require(name),out)
 return out
}
function auth(getUser){
 return isolated('lib/foundation/auth.server.ts',{
  'server-only':{},'next/headers':{cookies:async()=>({})},react:{cache:fn=>fn},
  '@supabase/ssr':{createServerClient:()=>({auth:{getUser}})},'./config':{publicAuthConfig:()=>({})}
 })
}
test('Session verification retries transport failure and retains the verified identity on recovery',async()=>{
 let reads=0
 const a=auth(async()=>{
  if(++reads===1)throw Error()
  return {data:{user:{id,email_confirmed_at:'confirmed'}}}
 })
 assert.equal((await a.verifiedSubject(true)).subject,id)
 assert.equal(reads,2)
 assert.notEqual(a.workspaceBinding(id,id),a.workspaceBinding('another',id))
})
test('An unavailable auth service is distinct from a missing or expired session',async()=>{
 const failure=auth(async()=>({error:{status:503}}))
 await assert.rejects(failure.verifiedSubject(true),/unavailable/)
 for(const error of [{status:401},{name:'AuthSessionMissingError'}]){
  assert.equal(await auth(async()=>({error})).verifiedSubject(true),null)
 }
})

test('A refreshed cookie reaches both the current server request and the next page without exposing it to scripts',async()=>{
 const jar=new Map([['sb-fixture-auth-token','before']])
 const request={cookies:{getAll:()=>Array.from(jar,([name,value])=>({name,value})),set:(k,v)=>jar.set(k,v)}}
 const proxy=isolated('proxy.ts',{
  './lib/foundation/config':{publicAuthConfig:()=>({url:'unused',key:'unused'}),webConfigurationIssues:()=>[]},
  'next/server':{NextResponse:{next:({request})=>{
   const writes=[]
   return {forwarded:request.cookies.getAll(),cookies:{set:(...args)=>writes.push(args)},writes,headers:new Headers()}
  }}},
  '@supabase/ssr':{createServerClient:(_url,_key,opts)=>({auth:{getClaims:async()=>{
   assert.equal(opts.cookies.getAll()[0].value,'before')
   opts.cookies.setAll([{name:'sb-fixture-auth-token',value:'rotated',options:opts.cookieOptions}],{'cache-control':'no-store'})
  }}})}
 })
 const response=await proxy.proxy(request)
 assert.equal(response.forwarded[0].value,'rotated')
 assert.equal(response.writes[0][1],'rotated')
 assert.equal(response.writes[0][2].httpOnly,true)
 assert.equal(response.writes[0][2].path,'/')
 assert.equal(response.headers.get('cache-control'),'private, no-store')
})

test('A participant outside the first 50 choices still requires an exact authorized lookup',async()=>{
 const choices=Array.from({length:50},(_,n)=>({participant_id:'other-'+n,kind:'creator',eligible:true}))
 const selected={participant_id:id,kind:'creator',eligible:true}
 const db={query:async (sql,args)=>{
  if(sql.includes('get_workspace_access'))return {rows:[{eligible:true}]}
  if(args[0]===50)return {rows:choices.map(c=>({...c,account_id:id}))}
  assert.deepEqual(args,[id,'creator'])
  return {rows:[selected]}
 }}
 assert.equal((await workspaceContext(db,id,'creator')).current,selected)
})
test('A known membership without an access summary is an incomplete read. Explicit false is denied',async()=>{
 let result=[],reads=0
 const db={query:async sql=>{
  if(sql.includes('list_my_workspaces')){reads++;return {rows:[{account_id:id,participant_id:id,eligible:true,kind:'creator'}]}}
  return {rows:result}
 }}
 await assert.rejects(workspaceContext(db,id,'creator'),/Missing workspace/)
 assert.equal(reads,1)
 result=[{eligible:false}]
 assert.equal(await workspaceContext(db,id,'creator'),null)
 result=[{eligible:true}]
 assert.equal((await workspaceContext(db,id,'creator')).current.participant_id,id)
 assert.equal(await workspaceContext(db,id,'agent'),null)
})
function endpoint(state,attempts=[],preview=false){
 const api=isolated('app/social/inbox/route.ts',{
  '@/lib/foundation/auth.server':{verifiedSubject:async()=>state==='expired'?null:{subject:id},workspaceBinding:()=>state==='changed'?'other':'same'},
  '@/lib/foundation/access':require('../lib/foundation/access.ts'),
  '@/lib/foundation/reader':{...require('../lib/foundation/reader.ts'),workspacePool:()=>({}),withWorkspaceReader:async(_,sub,fn)=>fn({query:async sql=>{
   if(sql.includes('get_workspace_access')){
    assert.match(sql,/case when eligible then ccb_private.p12_scope/)
    attempts.push(state)
    if(state==='timeout'||state==='recover'&&attempts.length===1)throw Error('Query read timeout')
   }
   if(state==='offline')throw Error('sensitive')
   return {rows:sql.includes('get_workspace_access')?[{eligible:state!=='denied'}]:[{data:{total:0,rows:Array(8).fill({}),preferences:{network:true}}}]}
  }})},
  '@/lib/finance/access':{internalRuntime:()=>true},'@/lib/instagram/access':{checkedAccess:()=>({}),permits:()=>state!=='feature'},
  '@/lib/notifications/canonical':{destinations:[],filterValid:()=>true}
 })
 return api.POST(new Request('https://localhost/social/inbox',{method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({workspace:id,binding:'same',unread:false,offset:0,category:'',preview})}))
}
test('Background refresh distinguishes offline, account replacement, expired session, feature restriction and revocation',async()=>{
 for(const [state,code] of Object.entries({ok:200,offline:503,expired:401,denied:403,changed:409,feature:403})){
  const response=await endpoint(state)
  assert.equal(response.status,code)
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  const body=await response.json()
  if(code===200)assert.equal(body.inbox.total,0)
  else assert.deepEqual(body,{state:state==='offline'?'unavailable':state})
 }
})
test('Preview inbox retries one transient read and never replays a refusal',async()=>{
 for(const [state,expected,reads] of [['timeout',503,2],['recover',200,2],['denied',403,1],['feature',403,1],['expired',401,0]]){
  const calls=[]
  assert.equal((await endpoint(state,calls)).status,expected)
  assert.equal(calls.length,reads)
 }
})
test('The header receives only its bounded preview, the full inbox keeps its page',async()=>{
 const small=(await (await endpoint('ok',[],true)).json()).inbox
 const full=(await (await endpoint('ok')).json()).inbox
 assert.equal(small.rows.length,4)
 assert.deepEqual(small.preferences,{})
 assert.equal(full.rows.length,8)
 assert.ok(full.preferences.network)
})
