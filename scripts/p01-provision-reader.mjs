import pg from 'pg'
import { randomBytes, pbkdf2Sync, createHash, createHmac } from 'node:crypto'
import { readFile, open } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { postgresOptions } from '../lib/foundation/postgres.ts'

// Run once on the pinned internal target. Reuse and check an existing configured login without resetting it.
const runtime = process.env.CCB_WORKSPACE_DATABASE_URL
const db = new pg.Client(postgresOptions('verification'))
let workspace
try {
  await db.connect()
  await db.query('begin')
  await db.query("select pg_advisory_xact_lock(hashtext('ccb-p01-reader-provision'))")
  const state = await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or instagram_publishing_enabled or advertising_enabled)")
  assert.equal(state.rowCount,1)
  const role = await db.query("select rolcanlogin and not(rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolinherit or rolbypassrls) as safe from pg_roles where rolname='ccb_p01_reader'")
  if (!role.rowCount) {
    const secret = runtime ? postgresOptions('workspace').password : randomBytes(36).toString('base64url')
    const salt = randomBytes(16)
    const salted = pbkdf2Sync(secret,salt,4096,32,'sha256')
    const hmac = s => createHmac('sha256',salted).update(s).digest()
    const stored = createHash('sha256').update(hmac('Client Key')).digest('base64')
    const verifier = 'SCRAM-SHA-256$4096:'+salt.toString('base64')+'$'+stored+':'+hmac('Server Key').toString('base64')
    await db.query("create role ccb_p01_reader login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls connection limit 8 password '"+verifier+"'")
    await db.query('grant ccb_workspace_runtime to ccb_p01_reader')
    if (!runtime) {
      const uri = new URL(process.env.DATABASE_URL)
      uri.username = uri.hostname.endsWith('.pooler.supabase.com') ? 'ccb_p01_reader.' + process.env.CCB_NEW_PROJECT_REF : 'ccb_p01_reader'
      uri.password = secret; uri.search = ''
      // Append only if the local slot remains empty. Retain all unrelated bytes and permit retry after a failed COMMIT.
      const file = await readFile('.env.local','utf8')
      assert.ok(!/^CCB_WORKSPACE_DATABASE_URL=.+[^\r\n]$/m.test(file))
      const handle = await open('.env.local','r+')
      try {
        assert.ok(/^CCB_WORKSPACE_DATABASE_URL=\r?$/m.test(file))
        const content = Buffer.from(file.replace(/^CCB_WORKSPACE_DATABASE_URL=(?=\r?$)/m,()=> 'CCB_WORKSPACE_DATABASE_URL='+uri.href))
        await handle.writeFile(content); await handle.sync()
      } finally { await handle.close() }
      process.env.CCB_WORKSPACE_DATABASE_URL = uri.href
    }
  } else { assert.ok(role.rows[0].safe && runtime) }
  const grants = (await db.query("select r.rolname,m.admin_option from pg_auth_members m join pg_roles r on r.oid=m.roleid where m.member='ccb_p01_reader'::regrole")).rows
  assert.deepEqual(grants,[{rolname:'ccb_workspace_runtime',admin_option:false}])
  await db.query('commit')
  workspace = new pg.Client(postgresOptions('workspace')); await workspace.connect()
  await workspace.query('begin read only'); await workspace.query('set local role ccb_workspace_runtime')
  assert.equal((await workspace.query('select current_user')).rows[0].current_user,'ccb_workspace_runtime')
  await workspace.query('rollback')
  console.log('Restricted reader login and single capability verified.')
} catch(error) {
  await db.query('rollback').catch(()=>{})
  console.error('Reader setup failed.', /^[A-Z0-9_]+$/.test(error.code)?error.code:'Guard or connectivity failure.')
  process.exitCode=1
} finally { await workspace?.end(); await db.end() }
