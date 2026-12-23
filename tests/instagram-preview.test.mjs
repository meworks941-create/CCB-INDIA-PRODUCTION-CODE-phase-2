import {reason,transient} from "../lib/foundation/reader.ts"
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import * as assigned from '../lib/instagram/assigned.ts'
import {relayOrigin} from '../lib/instagram/relay.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import pg from 'pg'
import {previewIssue,createReference,resolveAssignment,assignedReference} from '../lib/instagram/assigned.ts'
import {processPage,bind} from '../lib/instagram/worker.ts'
import {UnifiedInstagram} from '../lib/instagram/unified.ts'

const hook=registerHooks({resolve(id,ctx,next){return next(id,id==='server-only'?{...ctx,conditions:[...ctx.conditions,'react-server']}:ctx)}})
const {requestSync,syncMessages}=await import('../lib/instagram/internal.server.ts')
hook.deregister()
const ref='xwywyiinrwjelzcwwgyb',owner='fixture-creator'
const env={VERCEL:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'internal-preview',CCB_NEW_PROJECT_REF:ref,
 CCB_ENVIRONMENT:'internal_test',CCB_INSTAGRAM_WORKER_PASSWORD:'controlled',INSTAGRAM_APP_ID:'102',INSTAGRAM_APP_SECRET:'fixture',
 INSTAGRAM_TEST_01_ACCOUNT_ID:'43',INSTAGRAM_TEST_01_ACCESS_TOKEN:'fixture-only'}
const credential={id:'43',token:'fixture-only',app:'102',businessId:'31',kind:'PROFESSIONAL',handle:'fixture',expiresAt:Date.now()+3600000}
const task={account:'43',app:'102',job:'job',route:'unified-login',ref:createReference(owner,credential)}
test('Assigned Preview excludes production, other branches, OAuth, mixed relay settings and missing credentials',async()=>{
 assert.equal(previewIssue(env),null)
 for(const override of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'untrusted'},{CCB_ENVIRONMENT:''},{CCB_NEW_PROJECT_REF:'other'},
  {CCB_INSTAGRAM_CONNECTION_MODE:'oauth'},{INSTAGRAM_LOGIN_MODE:'instagram'},{CCB_INSTAGRAM_WORKER_SECRET:'relay'},
  {CCB_INSTAGRAM_WORKER_ORIGIN:'https://example.org'},{INSTAGRAM_APP_SECRET:''},{CCB_INSTAGRAM_WORKER_PASSWORD:''}]){
  assert.ok(previewIssue({...env,...override}))
 }
 await assert.rejects(processPage({env,query:()=>assert.fail('global claim attempted')}),/Scoped Preview job/)
})
test('Assigned references bind one Creator, app, business, token and account across invocations',async()=>{
 const resolve=(patch={},settings={},who=owner,businessId='31')=>resolveAssignment({...task,...patch},{...env,...settings},async()=>who,async()=>({businessId}),owner)
 assert.equal(await resolve(),credential.token)
 assert.ok(assignedReference(task.ref))
 assert.notEqual(task.ref,createReference(owner,credential))
 for(const args of [[{app:'99'}],[{account:'48'}],[{route:'instagram-login'}],[{ref:'a'.repeat(64)}],
  [{ref:task.ref.slice(0,-1)+(task.ref.endsWith('f')?'0':'f')}],[{},{INSTAGRAM_TEST_01_ACCESS_TOKEN:'changed'}],
  [{},{INSTAGRAM_TEST_02_ACCOUNT_ID:'43'}],[{},{INSTAGRAM_TEST_03_ACCESS_TOKEN:credential.token}],[{}, {},'peer'],[{}, {},owner,'33']])
  await assert.rejects(resolve(...args))
})
test('Preview binds only with fresh authorization, commits a scoped profile page and queues refresh without rebinding',async t=>{
 const previous=process.env
 process.env={...env,NEXT_PUBLIC_SUPABASE_URL:'https://'+ref+'.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',
  CCB_WORKSPACE_DATABASE_URL:'postgresql://ccb_p01_reader:reader@db.'+ref+'.supabase.co/postgres'}
 t.after(()=>{process.env=previous})
 let binding,writes=[],continuations=[],binds=0
 t.mock.method(pg.Client.prototype,'connect',async function(){
  assert.equal(this.user,'ccb_p09_worker')
  assert.equal(this.password,env.CCB_INSTAGRAM_WORKER_PASSWORD)
 })
 t.mock.method(pg.Client.prototype,'end',async()=>{})
 t.mock.method(pg.Client.prototype,'query',async(sql,params)=>{
  let result
  if(sql.includes('unnest'))result=params[1]===owner?'ccb-demo-creator01':null
  else if(sql.includes('p09_slot'))result=owner
  else if(sql.includes('p09_bind')){
   binds++
   assert.equal(params[0],owner)
   assert.equal(params[7],'nonce')
   binding=params[5]
   assert.ok(assignedReference(binding))
   result={job:'job'}
  }else if(sql.includes('p09_claim')){
   assert.match(sql,/ccb.instagram_job/)
   assert.deepEqual(params,['job'])
   result={...task,ref:binding,expiresAt:new Date(credential.expiresAt),days:60,cursor:{phase:'profile',anchor:Math.floor(Date.now()/1000)}}
  }else if(sql.includes('p09_commit'))writes.push(params[3])
  else assert.fail('unexpected query')
  return {rows:[{result}]}
 })
 t.mock.method(UnifiedInstagram.prototype,'verify',async()=>({app:'102',businessId:'31',expiresAt:credential.expiresAt}))
 t.mock.method(UnifiedInstagram.prototype,'identity',async()=>({id:'43',handle:'fixture',kind:'PROFESSIONAL',followers:8,mediaCount:2}))
 t.mock.method(UnifiedInstagram.prototype,'profileIndicators',async()=>({follows_count:1}))
 await assert.rejects(bind(owner,credential,null))
 assert.match(await requestSync('peer',()=>assert.fail(),()=>assert.fail()),/No eligible/)
 assert.equal(await requestSync(owner,async()=> 'nonce',s=>continuations.push(s)),syncMessages.running)
 assert.equal(await requestSync(owner,async()=>null,s=>continuations.push(s),undefined,undefined,async()=> 'job'),syncMessages.running)
 assert.equal(binds,1)
 assert.equal(writes.length,2)
 assert.equal(writes[0].account[0].value,8)
 assert.deepEqual(continuations[0],{owner,job:'job',account:'43'})
 assert.ok(!JSON.stringify({writes,continuations}).includes(credential.token))
})

test('The actual Preview page and connect action agree on worker readiness and require a Creator session',async()=>{
 const settings={...env}
 let kind='creator',connected=false,queued=0,subject='owner'
 const results=[]
 const db={query:async sql=>{
  if(sql.includes('p10_read'))return {rows:[{data:{state:'disconnected'},state:connected?'connected':'disconnected'}]}
  if(sql.includes('p09_consume'))return {rows:[{owner}]}
  if(sql.includes('p09_queue')){queued++;return {rows:[{job:'job'}]}}
  if(sql.includes('p09_disconnect'))return {rows:[{ref:task.ref}]}
  assert.match(sql,/set_config|p09_start/)
 }}
 const modules={
  'node:crypto':await import('node:crypto'),
  '@/lib/instagram/assigned':assigned,
  '@/lib/instagram/relay':{relayOrigin},
  '@/lib/instagram/access':{accessFor:async()=>({kind}),permits:()=>true},
  '@/lib/foundation/auth.server':{verifiedSubject:async()=>subject?{subject}:null},
  '@/lib/foundation/reader':{reason,transient,workspacePool:()=>({}),withWorkspaceReader:(_,sub,run)=>run(db)},
  '@/lib/foundation/social-input':{requiredId:p=>p},
  '@/lib/foundation/profile.server':{identityTransaction:(sub,run)=>run(db)},
  '@/lib/instagram/vault':{digest:()=> 'digest'},
  '@/lib/instagram/internal.server':{internalEnabled:assigned.internalEnabled,configuredFor:async p=>p===owner,
   requestSync:async(p,authorize,schedule,log,attempt,queue)=>{
    const nonce=await authorize('102')
    results.push(nonce??await queue())
    return syncMessages.running
   }}
 }
 const actions={}
 const source=ts.transpileModule(readFileSync('app/instagram/actions.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 new Function('require','exports','process',source)(key=>modules[key]??{},actions,{env:settings})
 const read=async()=> (await actions.instagramPage(owner,'Overview')).value
 delete settings.CCB_INSTAGRAM_WORKER_PASSWORD
 assert.equal((await read()).configured,false)
 assert.match((await read()).setup,/worker/)
 assert.match((await actions.syncInstagram(owner)).value,/settings/)
 assert.deepEqual(results,[])
 settings.CCB_INSTAGRAM_WORKER_PASSWORD=env.CCB_INSTAGRAM_WORKER_PASSWORD
 assert.equal((await read()).configured,true)
 assert.equal((await actions.syncInstagram(owner)).value,syncMessages.running)
 assert.match(results[0],/^[a-f0-9]{64}$/)
 connected=true
 await actions.syncInstagram(owner)
 assert.equal(results[1],'job')
 await actions.syncInstagram(owner,true)
 assert.notEqual(results[2],results[0])
 assert.match(results[2],/^[a-f0-9]{64}$/)
 assert.equal(queued,1)
 assert.deepEqual(await actions.changeInstagram(owner,'link','disconnect'),{ok:true,value:null})
 kind='brand'
 assert.equal((await actions.syncInstagram(owner)).ok,false)
 kind='creator';subject=null
 assert.equal((await actions.syncInstagram(owner)).ok,false)
 assert.equal(results.length,3)
})

test('Concurrent page reads defer and coalesce assigned checkpoint lookups without leaking resume IDs',async()=>{
 const callbacks=[],jobs=[],lookups=[]
 const modules={
  'next/server':{after:fn=>callbacks.push(fn)},
  '@/lib/instagram/assigned':assigned,
  '@/lib/instagram/relay':{relayOrigin},
  '@/lib/instagram/access':{accessFor:async()=>({kind:'creator'}),permits:()=>true},
  '@/lib/instagram/measurements':{scopeFacts:()=>[]},
  '@/lib/foundation/auth.server':{verifiedSubject:async()=>({subject:'fixture'})},
  '@/lib/foundation/reader':{reason,transient,workspacePool:()=>({}),withWorkspaceReader:(_,sub,run)=>run({
   query:async()=>({rows:[{data:{state:'connected',import:{resume:'job'},media:[]}}]})
  })},
  '@/lib/foundation/social-input':{requiredId:id=>id},
  '@/lib/instagram/worker':{continueJob:async job=>jobs.push(job)},
  '@/lib/instagram/internal.server':{internalEnabled:assigned.internalEnabled,slotFor:async p=>{lookups.push(p);return '01'}}
 }
 const actions={}
 const source=ts.transpileModule(readFileSync('app/instagram/actions.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 new Function('require','exports','process',source)(key=>modules[key]??{},actions,{env})
 const pages=await Promise.all([owner,owner,'another'].map(p=>actions.instagramPage(p,'Overview')))
 for(const page of pages)assert.deepEqual(page.value.data.import,{})
 assert.equal(lookups.length,0)
 assert.equal(callbacks.length,3)
 await Promise.all(callbacks.map(fn=>fn()))
 assert.deepEqual(lookups,[owner,'another'])
 assert.deepEqual(jobs.map(j=>j.owner),lookups)
 await actions.instagramPage(owner,'Overview')
 await callbacks.at(-1)()
 assert.equal(jobs.length,3)
 await actions.instagramPage(owner,'Notifications')
 assert.equal(callbacks.length,4)
})
