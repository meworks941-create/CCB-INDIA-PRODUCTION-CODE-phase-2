import pg from 'pg'
import { randomBytes, pbkdf2Sync, createHash, createHmac } from 'node:crypto'
import { readFile, open } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { postgresOptions } from '../lib/foundation/postgres.ts'

// Run once on the pinned internal target. Reuse and check an existing configured login without resetting it.
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const runtime = process.env.CCB_PROFILE_DATABASE_URL
const db = new pg.Client(postgresOptions('verification'))
let workspace
try {
  await db.connect()
  await db.query('begin')
  await db.query("select pg_advisory_xact_lock(hashtext('ccb-p02-profile-provision'))")
  const state = await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or instagram_publishing_enabled or advertising_enabled)")
  assert.equal(state.rowCount,1)
  const role = await db.query("select rolcanlogin and not(rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolinherit or rolbypassrls) as safe from pg_roles where rolname='ccb_p02_profile'")
  if (!role.rowCount) {
    const secret = runtime ? postgresOptions('profile').password : randomBytes(36).toString('base64url')
    const salt = randomBytes(16)
    const salted = pbkdf2Sync(secret,salt,4096,32,'sha256')
    const hmac = s => createHmac('sha256',salted).update(s).digest()
    const stored = createHash('sha256').update(hmac('Client Key')).digest('base64')
    const verifier = 'SCRAM-SHA-256$4096:'+salt.toString('base64')+'$'+stored+':'+hmac('Server Key').toString('base64')
    await db.query("create role ccb_p02_profile login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls connection limit 8 password '"+verifier+"'")
    await db.query(await readFile('database/increments/20261212001100_p02_professional_profile.sql','utf8'))
    if (!runtime) {
      const uri = new URL(process.env.DATABASE_URL)
      uri.username = uri.hostname.endsWith('.pooler.supabase.com') ? 'ccb_p02_profile.' + process.env.CCB_NEW_PROJECT_REF : 'ccb_p02_profile'
      uri.password = secret; uri.search = ''
      // Append only if the local slot remains empty. Retain all unrelated bytes and permit retry after a failed COMMIT.
      const file = await readFile('.env.local','utf8')
      assert.ok(!/^CCB_PROFILE_DATABASE_URL=.+[^\r\n]$/m.test(file))
      const handle = await open('.env.local','r+')
      try {
        assert.ok(/^CCB_PROFILE_DATABASE_URL=\r?$/m.test(file))
        const content = Buffer.from(file.replace(/^CCB_PROFILE_DATABASE_URL=(?=\r?$)/m,()=> 'CCB_PROFILE_DATABASE_URL='+uri.href))
        await handle.writeFile(content); await handle.sync()
      } finally { await handle.close() }
      process.env.CCB_PROFILE_DATABASE_URL = uri.href
    }
  } else { assert.ok(role.rows[0].safe && runtime) }
  const grants = (await db.query("select r.rolname,m.admin_option from pg_auth_members m join pg_roles r on r.oid=m.roleid where m.member='ccb_p02_profile'::regrole")).rows
  assert.deepEqual(grants,[])
  await db.query('commit')
  workspace = new pg.Client(postgresOptions('profile')); await workspace.connect()
  assert.equal((await workspace.query("select has_function_privilege(current_user,'ccb_private.edit_owned_profile(uuid,bigint,text,text,text,text,text)','EXECUTE') as allowed")).rows[0].allowed,true)
  console.log('Scoped profile writer verified.')
} catch(error) {
  await db.query('rollback').catch(()=>{})
  console.error('Reader setup failed.', /^[A-Z0-9_]+$/.test(error.code)?error.code:'Guard or connectivity failure.')
  process.exitCode=1
} finally { await workspace?.end(); await db.end() }
