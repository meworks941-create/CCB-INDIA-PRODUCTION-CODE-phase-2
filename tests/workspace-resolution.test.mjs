import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import { internalRuntime } from '../lib/finance/access.ts'
import { transient,reason,workspaceContext, withWorkspaceReader } from '../lib/foundation/reader.ts'

const source = readFileSync('lib/foundation/workspace.server.ts', 'utf8')
const {outputText} = ts.transpileModule(source, {compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
}})
const subject = 'ac01c291-aba8-4496-a4bf-787a60a7a335'
const participant = 'cf6ec42d-2a54-4fab-b0ee-8b5599e4fb9f'
const row = {participant_id:participant,kind:'brand',eligible:true,member_role:'owner',display_name:'Fixture'}
function setup({signedIn=true, mapped=true, eligible=true, production=false, failure=''}={}) {
  const events=[], logs=[]
  const db = {
    async query(sql,params){
      events.push(sql)
      if(sql.includes('app_accounts')){
        assert.match(sql,/list_my_workspaces/)
        return {rows:mapped?[{...row,account_id:subject}]:[]}
      }
      if(sql.includes('get_workspace_access'))return {rows:[{eligible}]}
      if(sql.includes('professional_profiles'))return {rows:[]}
      if(sql.includes('request.jwt.claim.sub'))assert.equal(params[0],subject)
      return {rows:[]}
    },
    release(){events.push('release')}
  }
  const modules={
    'server-only':{},
    './auth.server':{verifiedSubject:async()=>{
      if(failure==='auth')throw Error('Session verification unavailable')
      return signedIn?{subject}:null
    }},
    '../finance/access':{internalRuntime},
    './workspace-navigation':{authenticatedPage:()=> 'Overview'},
    '../instagram/access':{
      async accessFor(_,id){events.push('entitlements');assert.equal(id,participant);return {eligible:true}},
      permits:access=>access.eligible,
    },
    './reader':{transient,reason,workspaceContext,withWorkspaceReader,workspacePool:()=>({
      async connect(){
        events.push('connect')
        if(failure==='first'&&events.length===1)throw Error('Connection terminated due to connection timeout')
        if(failure&&failure!=='first')throw Object.assign(Error('private detail'),{code:failure})
        return db
      }
    })}
  }
  const out={}
  new Function('require','exports','process','console',outputText)(key=>modules[key],out,
    {env:{CCB_NEW_PROJECT_REF:'xwywyiinrwjelzcwwgyb',VERCEL_ENV:production?'production':'preview'}},
    {error:(...items)=>logs.push(items),warn:(...items)=>logs.push(items)})
  return {resolve:out.currentWorkspace,events,logs}
}

test('Workspace session and membership checks precede any entitlement or profile read',async()=>{
  const guest=setup({signedIn:false})
  assert.equal((await guest.resolve()).state,'signed-out')
  assert.deepEqual(guest.events,[])
  for(const options of [{mapped:false},{eligible:false}]){
    const fixture=setup(options)
    assert.equal((await fixture.resolve()).state,'denied')
    assert.ok(!fixture.events.includes('entitlements'))
  }
  assert.equal((await setup().resolve(undefined,'creator')).state,'denied')
  const preview=setup()
  const result=await preview.resolve(undefined,'brand')
  assert.equal(result.state,'ready')
  assert.equal(result.context.current.participant_id,participant)
  assert.equal(result.context.page,'Overview')
  assert.equal('account_id' in result.context.choices[0],false)
  assert.equal(preview.events.filter(q=>q.includes('app_accounts')||q.includes('list_my_workspaces')).length,1)
  assert.ok(preview.events.includes('begin isolation level repeatable read read only; set local role ccb_workspace_runtime'))
  assert.ok(preview.events.includes('entitlements'))
  assert.equal(preview.events.filter(s=>s.includes('list_my_workspaces')).length,1)
})

test('An unreachable auth service can reconnect but never grants access or reads workspace data',async()=>{
 const fixture=setup({failure:'auth'})
 assert.deepEqual(await fixture.resolve(),{state:'unavailable',reconnect:true})
 assert.equal(fixture.events.length,0)
})

test('A lost workspace connection gets a fresh authorized snapshot once, denials never retry',async()=>{
 for(const failure of ['first','42501','ECONNRESET','57014']){
   const fixture=setup({failure})
   const result=await fixture.resolve()
   assert.equal(result.state,failure==='first'?'ready':'unavailable')
   assert.equal(fixture.events.filter(x=>x==='connect').length,['first','ECONNRESET'].includes(failure)?2:1)
   if(failure==='first')assert.match(fixture.logs.flat().join(' '),/stage=connection code=connect-timeout/)
 }
})

test('Production access policy is distinct from denied membership and database failure',async()=>{
  const prod=setup({production:true})
  assert.deepEqual(await prod.resolve(),{state:'restricted'})
  assert.ok(!prod.events.some(q=>q==='entitlements'||q.includes('professional_profiles')))
  assert.equal((await setup({production:true,mapped:false}).resolve()).state,'denied')
  for(const production of [true,false]){
    for(const failure of ['28P01','ETIMEDOUT','private detail']){
      const fixture=setup({production,failure})
      assert.deepEqual(await fixture.resolve(),failure==='ETIMEDOUT'
        ?{state:'unavailable',reconnect:true}:{state:'unavailable'})
      const log=JSON.stringify(fixture.logs)
      assert.ok(log.includes('connection'))
      assert.ok(!log.includes('private detail'))
      assert.ok(log.includes(failure==='private detail'?'unavailable':failure))
    }
  }
})

test('The browser reconnect path is limited to transient workspace reads',async()=>{
  for(const failure of ['42501','57014','28P01','ECONNRESET','ETIMEDOUT']){
    const result=await setup({failure}).resolve()
    assert.equal(result.reconnect===true,['ECONNRESET','ETIMEDOUT'].includes(failure))
  }
  assert.equal((await setup({eligible:false}).resolve()).reconnect,undefined)
})

test('Live updates recheck a pool timeout without opening a channel before a positive membership read',async()=>{
  const route=ts.transpileModule(readFileSync('app/social/live/route.ts','utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText
  for(const [failure,status,attempts] of [['network',200,0],['invalid',401,0],['first',403,2],['timeout',200,2],['denied',403,1],['42501',503,1]]){
    let calls=0
    const logs=[],out={}
    const modules={
      '@supabase/supabase-js':{createClient:()=>assert.fail('private channel opened')},
      '@/lib/foundation/auth.server':{serverAuth:async()=>({auth:{
        getSession:async()=>({data:{session:{access_token:'fixture'}}}),
        getUser:async()=>failure==='network'?{error:{name:'AuthRetryableFetchError'},data:{user:null}}:
          failure==='invalid'?{error:{status:401},data:{user:null}}:{data:{user:{id:subject,email_confirmed_at:'confirmed'}}}
      }})},
      '@/lib/foundation/access':{isUuid:value=>value===participant},
      '@/lib/foundation/reader':{reason,transient,workspacePool:()=>({}),
        withWorkspaceReader:async(_,sub,read)=>{
          assert.equal(sub,subject)
          calls++
          if(failure==='timeout'||(failure==='first'&&calls===1))throw Error('timeout exceeded when trying to connect')
          if(failure==='42501')throw Object.assign(Error('private detail'),{code:failure})
          return read({query:async()=>({rows:[{allowed:false}]})})
        }}
    }
    new Function('require','exports','console',route)(key=>modules[key],out,{warn:s=>logs.push(s),error:s=>logs.push(s)})
    const response=await out.GET(new Request('http://localhost/social/live?participant='+participant))
    assert.equal(response.status,status)
    assert.equal(calls,attempts)
    assert.equal(await response.text(),status===200?'retry: 4000\n\n':'')
    assert.ok(!logs.join('').includes('private detail'))
  }
})
