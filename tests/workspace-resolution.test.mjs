import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import { internalRuntime } from '../lib/finance/access.ts'
import { workspaceContext, withWorkspaceReader } from '../lib/foundation/reader.ts'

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
      if(sql.includes('app_accounts'))return {rows:mapped?[{id:subject}]:[]}
      if(sql.includes('list_my_workspaces'))return {rows:[row]}
      if(sql.includes('get_workspace_access'))return {rows:[{eligible}]}
      if(sql.includes('professional_profiles'))return {rows:[]}
      if(sql.includes('request.jwt.claim.sub'))assert.equal(params[0],subject)
      return {rows:[]}
    },
    release(){events.push('release')}
  }
  const modules={
    'server-only':{},
    './auth.server':{verifiedSubject:async()=>signedIn?{subject}:null},
    '../finance/access':{internalRuntime},
    './workspace-navigation':{authenticatedPage:()=> 'Overview'},
    '../instagram/access':{
      async accessFor(_,id){events.push('entitlements');assert.equal(id,participant);return {eligible:true}},
      permits:access=>access.eligible,
    },
    './reader':{workspaceContext,withWorkspaceReader,workspacePool:()=>({
      async connect(){
        events.push('connect')
        if(failure)throw Object.assign(Error('private detail'),{code:failure})
        return db
      }
    })}
  }
  const out={}
  new Function('require','exports','process','console',outputText)(key=>modules[key],out,
    {env:{CCB_NEW_PROJECT_REF:'xwywyiinrwjelzcwwgyb',VERCEL_ENV:production?'production':'preview'}},
    {error:(...items)=>logs.push(items)})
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
  assert.ok(preview.events.includes('begin isolation level repeatable read read only'))
  assert.ok(preview.events.includes('entitlements'))
  assert.equal(preview.events.filter(s=>s.includes('list_my_workspaces')).length,1)
})

test('Production access policy is distinct from denied membership and database failure',async()=>{
  const prod=setup({production:true})
  assert.deepEqual(await prod.resolve(),{state:'restricted'})
  assert.ok(!prod.events.some(q=>q==='entitlements'||q.includes('professional_profiles')))
  assert.equal((await setup({production:true,mapped:false}).resolve()).state,'denied')
  for(const production of [true,false]){
    for(const failure of ['28P01','ETIMEDOUT','private detail']){
      const fixture=setup({production,failure})
      assert.deepEqual(await fixture.resolve(),{state:'unavailable'})
      const log=JSON.stringify(fixture.logs)
      assert.ok(log.includes('connection'))
      assert.ok(!log.includes('private detail'))
      assert.ok(log.includes(failure==='private detail'?'unavailable':failure))
    }
  }
})
