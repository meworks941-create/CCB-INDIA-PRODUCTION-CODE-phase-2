import assert from 'node:assert/strict'
import test from 'node:test'
import { spawnSync } from 'node:child_process'
import { publicAuthConfig, webConfigurationIssues } from '../lib/foundation/config.ts'
import { internalRuntime } from '../lib/finance/access.ts'

const ref = 'xwywyiinrwjelzcwwgyb'
const dsn = role => 'postgresql://' + role + '.' + ref + ':example@aws-0-test.pooler.supabase.com:5432/postgres'
const settings = {
  CCB_NEW_PROJECT_REF: ref,
  NEXT_PUBLIC_SUPABASE_URL: 'https://' + ref + '.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example',
  CCB_WORKSPACE_DATABASE_URL: dsn('ccb_p01_reader'),
  CCB_PROFILE_DATABASE_URL: dsn('ccb_p02_profile'),
}
const production = { VERCEL:'1', VERCEL_ENV:'production', ...settings }

test('Vercel build reports missing web settings together without credentials', () => {
  const env = { VERCEL:'1', VERCEL_ENV:'production' }
  assert.deepEqual(webConfigurationIssues(env), Object.keys(settings))
  const result = spawnSync(process.execPath, ['scripts/check-vercel-env.mjs'], {
    env:{...env, PATH:process.env.PATH, CCB_PROFILE_DATABASE_URL:'', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'private-example'}, encoding:'utf8',
  })
  assert.equal(result.status, 1)
  for (const key of Object.keys(settings)) assert.ok(result.stderr.includes(key))
  assert.ok(!result.stderr.includes('private-example'))
})

test('Vercel web checks enforce the authorized project, pooler and login roles', () => {
  for (const name of Object.keys(settings))
    assert.ok(webConfigurationIssues({...production,[name]:undefined}).includes(name))
  assert.throws(() => publicAuthConfig({...production,CCB_OLD_PROJECT_REF:ref}))
  const other = 'a'.repeat(20)
  assert.throws(() => publicAuthConfig({...production,CCB_NEW_PROJECT_REF:other,NEXT_PUBLIC_SUPABASE_URL:'https://'+other+'.supabase.co'}))
  assert.throws(() => publicAuthConfig({...production,CCB_NEW_PROJECT_REF:ref+'\n'}))
  for (const invalid of [dsn('postgres'),dsn('ccb_p01_reader'),dsn('ccb_p02_profile').replace('5432','6543')])
    assert.deepEqual(webConfigurationIssues({...production,CCB_PROFILE_DATABASE_URL:invalid}),['CCB_PROFILE_DATABASE_URL'])
})

test('Production and Preview share web settings while keeping internal access isolated', () => {
  const preview = {...production,VERCEL_ENV:'preview'}
  assert.deepEqual(webConfigurationIssues(production),[])
  assert.deepEqual(webConfigurationIssues(preview),[])
  assert.equal(internalRuntime({...production,CCB_ENVIRONMENT:'internal_test'}),false)
  assert.equal(internalRuntime(preview),true)
  assert.ok(webConfigurationIssues({...production, VERCEL_ENV:undefined}).length)
})
