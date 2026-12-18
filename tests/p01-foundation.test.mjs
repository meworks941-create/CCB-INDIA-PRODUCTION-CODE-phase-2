import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { adminKey, publicAuthConfig, databaseConfig } from '../lib/foundation/config.ts'
import { classifyDatabaseFailure, pageSize, validateCommand, chooseWorkspace } from '../lib/foundation/access.ts'

const hook=registerHooks({resolve(id,context,next) {
  return next(id,id==='server-only'?{...context,conditions:[...context.conditions,'react-server']}:context)
}})
const { readInstagramSettings,verifyInternalInstagramSlot,instagramScopes,canRefreshInstagramToken }=await import('../lib/foundation/instagram.server.ts')
hook.deregister()
const ref='abcdefghijklmnopqrst'
const env={CCB_NEW_PROJECT_REF:ref,NEXT_PUBLIC_SUPABASE_URL:'https://'+ref+'.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_example',SUPABASE_SECRET_KEY:'sb_secret_example',
  DATABASE_URL:'postgresql://postgres.'+ref+':test%25@aws-0-test.pooler.supabase.com:5432/postgres',CCB_WORKSPACE_DATABASE_URL:'postgresql://ccb_p01_reader.'+ref+':test@aws-0-test.pooler.supabase.com:5432/postgres'}

test('P01 project pin must match Auth and pooler independently; admin key remains separate',()=>{
  assert.deepEqual(Object.keys(publicAuthConfig(env)).sort(),['key','url'])
  assert.equal(adminKey(env),env.SUPABASE_SECRET_KEY)
  assert.equal(databaseConfig(env,'verification').password,'test%')
  for (const changes of [{CCB_NEW_PROJECT_REF:''},{CCB_OLD_PROJECT_REF:ref},{NEXT_PUBLIC_SUPABASE_URL:env.NEXT_PUBLIC_SUPABASE_URL+'.invalid'},{NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:env.SUPABASE_SECRET_KEY}])
    assert.throws(()=>publicAuthConfig({...env,...changes}))
  assert.throws(()=>adminKey({...env,SUPABASE_SECRET_KEY:env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}))
})
test('P01 reader refuses owner, alternate hosts, project, transaction port and database',()=>{
  assert.ok(databaseConfig(env,'workspace').ssl.rejectUnauthorized)
  for (const uri of [env.DATABASE_URL,...[['5432','6543'],[ref,'wrong'],['/postgres','/other'],['pooler.supabase.com','pooler.supabase.com.invalid']].map(([a,b])=>env.CCB_WORKSPACE_DATABASE_URL.replace(a,b))])
    assert.throws(()=>databaseConfig({...env,CCB_WORKSPACE_DATABASE_URL:uri},'workspace'))
  assert.throws(()=>databaseConfig({...env,CCB_WORKSPACE_DATABASE_URL:''},'workspace'))
})
test('P01 authorization selection, bounded reads, idempotency and expected revisions',()=>{
  const id='00000000-0000-4000-8000-000000000001'
  const ws={participant_id:id,kind:'creator',eligible:true}
  assert.equal(chooseWorkspace([ws],id,'creator'),ws)
  assert.equal(chooseWorkspace([ws],id,'agent'),undefined)
  assert.equal(chooseWorkspace([{...ws,eligible:false}],id),undefined)
  for(const size of [0,51,1.5,NaN]) assert.throws(()=>pageSize(size))
  assert.equal(pageSize(50),50)
  const command={accountId:id,participantId:id,operationId:id,expectedRevision:1,payloadDigest:'a'.repeat(64)}
  validateCommand(command,1)
  assert.throws(()=>validateCommand(command,2))
  assert.equal(classifyDatabaseFailure('40P01'),'retry_idempotent')
  assert.equal(classifyDatabaseFailure('42501'),'denied')
})
const base={INSTAGRAM_APP_ID:'1234',INSTAGRAM_API_VERSION:'v27.0',INSTAGRAM_REDIRECT_URI:'https://example.org/api/instagram/callback'}
const slot=n=>({['INSTAGRAM_TEST_0'+n+'_ACCOUNT_ID']:''+(100+n),['INSTAGRAM_TEST_0'+n+'_ACCESS_TOKEN']:'synthetic-'+n})
for(let n=0;n<=4;n++)test('Instagram bootstrap accepts '+n+' optional slots',()=>{
  const env=Object.assign({},...Array.from({length:n},(_,i)=>slot(4-i)))
  const summary=readInstagramSettings(env)
  assert.equal(summary.accounts.size,n)
  for(const [index,row] of summary.accounts)assert.deepEqual(row,{accountId:''+(100+Number(index)),creatorHandle:'ccb-demo-creator'+index})
  assert.ok(!JSON.stringify([...summary.accounts]).includes('synthetic-'))
})
test('Instagram configuration rejects partial, duplicated IDs or credentials, unexpected version and unsafe redirect',()=>{
  for(const other of [{INSTAGRAM_TEST_02_ACCOUNT_ID:'101'},{...slot(2),INSTAGRAM_TEST_02_ACCOUNT_ID:'101'},{...slot(2),INSTAGRAM_TEST_02_ACCESS_TOKEN:'synthetic-1'},
    {INSTAGRAM_API_VERSION:'latest'},{INSTAGRAM_REDIRECT_URI:'http://example.org/callback'},{INSTAGRAM_REDIRECT_URI:'https://user@example.org/callback'}])
    assert.throws(()=>readInstagramSettings({...base,...slot(1),...other}))
})
test('An explicit canonical creator and current authenticated Meta evidence precede the atomic claim',async()=>{
  const env={...base,...slot(2)}, verified={accountId:'102',appId:'1234',expiresAt:Date.now()+100000,scopes:instagramScopes}
  let writes=0
  const ports={resolveCreatorByPublicId:async id=>id==='ccb-demo-creator02'?'canonical-2':null,inspectAuthorizedToken:async()=>verified,claimVerifiedAccount:async input=>{assert.equal(input.creatorId,'canonical-2');writes++}}
  assert.equal(await verifyInternalInstagramSlot(env,'01',ports),false)
  for(const changes of [{appId:'wrong'},{accountId:'101'},{scopes:[instagramScopes[0]]},{scopes:[...instagramScopes,'ads_read']},{expiresAt:NaN},{expiresAt:0}])
    await assert.rejects(verifyInternalInstagramSlot(env,'02',{...ports,inspectAuthorizedToken:async()=>({...verified,...changes})}))
  await assert.rejects(verifyInternalInstagramSlot(env,'02',{...ports,resolveCreatorByPublicId:async()=>null}))
  assert.equal(writes,0)
  assert.equal(await verifyInternalInstagramSlot(env,'02',ports),true)
  assert.equal(writes,1)
  await assert.rejects(verifyInternalInstagramSlot(env,'02',{...ports,claimVerifiedAccount:async()=>{throw Error('synthetic-secret')}}),e=>!e.message.includes('synthetic-secret'))
})
test('Instagram refresh requires a valid long-lived credential at least 24 hours old',()=>{
  assert.ok(!canRefreshInstagramToken(0,90000000,86399999))
  assert.ok(canRefreshInstagramToken(0,90000000,86400000))
  assert.ok(!canRefreshInstagramToken(0,90000000,90000000))
})
