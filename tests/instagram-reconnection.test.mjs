import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import {relayOrigin,signWork,verifyWork} from '../lib/instagram/relay.ts'
import {ProviderError,authorizationURL,oauthBinding,oauthConfig,scopes} from '../lib/instagram/provider.ts'
import {workspaceHref} from '../lib/foundation/workspace-navigation.ts'

const owner='a1206521-be91-4c5f-a7df-686ac629d2ae', attempt='a'.repeat(64), secret='b'.repeat(64)
const env={CCB_INSTAGRAM_CONNECTION_MODE:'oauth',CCB_INSTAGRAM_WORKER_SECRET:secret,INSTAGRAM_APP_ID:'1234',
 INSTAGRAM_REDIRECT_URI:'https://review.example/instagram/callback',CCB_INSTAGRAM_WORKER_ORIGIN:'https://worker.example'}
const connect={op:'connect',owner,attempt,app:env.INSTAGRAM_APP_ID,redirect:env.INSTAGRAM_REDIRECT_URI,code:'one-use-code'}
const code = path => ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
function load(path,imports,env){
 const exports={}
 new Function('require','exports','process',code(path))(name=>{assert.ok(imports[name],name);return imports[name]},exports,{env})
 return exports
}
test('Instagram Login web settings use exactly two analytics scopes and no worker secret',()=>{
 assert.equal(relayOrigin(env),'https://worker.example')
 for(const origin of ['http://worker.example','https://user@worker.example','https://worker.example/path','https://worker.example?redirect=x'])
  assert.throws(()=>relayOrigin({...env,CCB_INSTAGRAM_WORKER_ORIGIN:origin}))
 assert.throws(()=>relayOrigin({...env,CCB_INSTAGRAM_WORKER_SECRET:'short'}))
 assert.throws(()=>oauthConfig(env))
 const url=new URL(authorizationURL(env,attempt))
 assert.equal(url.origin,'https://www.instagram.com')
 assert.deepEqual(url.searchParams.get('scope').split(','),[...scopes])
 assert.equal(url.searchParams.get('redirect_uri'),env.INSTAGRAM_REDIRECT_URI)
 assert.ok(!url.href.includes(secret))
})
test('Only timely signed, narrowly typed Instagram work crosses the server boundary',()=>{
 const now=Date.now(),stamp=String(now)
 const body=JSON.stringify(connect),signature=signWork(body,secret,now)
 assert.deepEqual(verifyWork(body,secret,stamp,signature,now),connect)
 assert.equal(verifyWork(body,secret,stamp,signature,now+60001),null)
 assert.equal(verifyWork(body+' ',secret,stamp,signature,now),null)
 assert.equal(verifyWork(body,'d'.repeat(64),stamp,signature,now),null)
 for(const item of [{...connect,attempt:''},{...connect,owner:'other'},{op:'retire',ref:'../anything'},{op:'query'}]){
  const data=JSON.stringify(item)
  assert.equal(verifyWork(data,secret,stamp,signWork(data,secret,now),now),null)
 }
})
test('OAuth callback checks the session, origin and single-use attempt before binding. Cancellation clears the cookie.',async()=>{
 let used=false,relayed=[],clear=false
 const {GET}=load('app/instagram/callback/route.ts',{
  'next/server':{NextResponse:class extends Response{
   static redirect(url,init){const r=new this(null,init);r.headers.set('Location',url.href);r.cookies={set:(name,value,options)=>{clear=name==='__Host-ccb-ig'&&value===''&&options.maxAge===0}};return r}
  }},
  '@/lib/instagram/internal.server':{internalEnabled:()=>true},
  '@/lib/instagram/session.server':{sessionProof:async(state,nonce)=>{assert.equal(nonce,'owner-cookie');return {sub:'subject',hash:state,config:'binding'}}},
  '@/lib/instagram/transport':{},'@/lib/instagram/provider':{oauthBinding},
  '@/lib/instagram/relay':{relayOrigin,relay:async work=>relayed.push(work)},
  '@/lib/instagram/worker':{},
  '@/lib/foundation/profile.server':{identityTransaction:async(sub,fn)=>fn({query:async()=>{
   assert.equal(sub,'subject');assert.equal(used,false);used=true;return {rows:[{owner}]}
  }})},
  '@/lib/foundation/workspace-navigation':{workspaceHref}
 },env)
 const request=(query,cookie='owner-cookie',base=env.INSTAGRAM_REDIRECT_URI)=>GET({nextUrl:new URL(base+'?state='+attempt+'&'+query),cookies:{get:()=>({value:cookie})}})
 assert.equal((await request('code=one-use-code','bad-cookie')).status,400)
 assert.equal((await request('code=one-use-code','owner-cookie','https://other.example/instagram/callback')).status,400)
 const cancelled=await request('error=access_denied')
 assert.ok(cancelled.headers.get('Location').includes('instagram=cancelled'))
 assert.ok(clear);assert.equal(relayed.length,0)
 used=false
 const response=await request('code=one-use-code')
 assert.equal(response.status,303)
 assert.equal(response.headers.get('Location'),'https://review.example'+workspaceHref(owner))
 assert.deepEqual(relayed,[connect])
 assert.equal((await request('code=one-use-code')).status,400)
 assert.equal(relayed.length,1)
})
test('Persistent worker enforces configured route and binds only server-verified accounts with owner proof',async()=>{
 const config={...env,CCB_INSTAGRAM_WORKER_ORIGIN:undefined}
 const calls=[],identity={id:'test-account'}
 const {POST}=load('app/api/instagram/worker/route.ts',{
  '@/lib/instagram/internal.server':{internalEnabled:()=>true,acquireInternal:async p=>{if(p!==owner)return null;if(config.failure)throw new ProviderError(config.failure);return identity}},
  '@/lib/instagram/relay':{verifyWork},'@/lib/instagram/provider':{ProviderError,oauthConfig:()=>({redirect:env.INSTAGRAM_REDIRECT_URI})},
  '@/lib/instagram/worker':{bind:async(...args)=>calls.push(args)},
  '@/lib/instagram/transport':{instagramClient:()=>({exchange:async()=>identity})},
  '@/lib/instagram/vault':{destroyToken:async ref=>calls.push(ref)}
 },config)
 const send=async work=>{
  const body=JSON.stringify(work),at=Date.now()
  return (await POST(new Request('https://worker.example/api/instagram/worker',{method:'POST',body,
   headers:{'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(body)),'X-CCB-Time':String(at),'X-CCB-Signature':signWork(body,secret,at)}}))).status
 }
 assert.equal(await send({...connect,redirect:'https://other.example/instagram/callback'}),403)
 assert.equal(await send(connect),204)
 const assigned={op:'assigned',owner,attempt,app:'1234',login:'unified'}
 assert.equal(await send(assigned),403)
 config.CCB_INSTAGRAM_CONNECTION_MODE='assigned'
 assert.equal(await send({...assigned,owner:owner.replace(/^a/,'b')}),409)
 for(const [kind,status] of [['expired',422],['permission-denied',424],['rate-limited',429]]){
  config.failure=kind
  assert.equal(await send(assigned),status)
 }
 delete config.failure
 assert.equal(await send(assigned),204)
 assert.equal(await send({op:'retire',ref:attempt}),204)
 config.VERCEL='1'
 assert.equal(await send(assigned),404)
 assert.deepEqual(calls,[[owner,identity,attempt],[owner,identity,attempt],attempt])
})
