import pg from 'pg'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { postgresOptions } from '../lib/foundation/postgres.ts'

const base = '.tmp/p01-package/'
const dir = 'docs/ccb-engineering/P01-supabase-foundation'
const db = new pg.Client(postgresOptions('verification'))
const scopes = "('ccb_core','ccb_private','ccb_api')"
const sections = {
  columns: "select table_schema,table_name,column_name,udt_name,is_nullable,column_default from information_schema.columns where table_schema in " + scopes,
  relations: "select n.nspname,c.relname,c.relkind,c.relrowsecurity,c.relforcerowsecurity,c.relacl::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in " + scopes,
  constraints: "select n.nspname,c.conrelid::regclass::text,c.conname,c.contype,pg_get_constraintdef(c.oid) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname in " + scopes,
  policies: 'select * from pg_policies where schemaname in ' + scopes,
  indexes: 'select schemaname,tablename,indexname,indexdef from pg_indexes where schemaname in ' + scopes,
  functions: "select n.nspname,p.proname,p.proacl::text,pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in " + scopes,
}
try {
  await db.connect()
  await db.query('set default_transaction_read_only=on')
  const check = await readFile(base + 'verification/02-catalog-security.sql','utf8')
  assert.equal(createHash('sha256').update(check).digest('hex'), (await readFile(base+'SHA256SUMS.txt','utf8')).split('\n').find(x=>x.endsWith('verification/02-catalog-security.sql'))?.split(' ')[0])
  await db.query(check)
  await db.query('begin isolation level repeatable read read only')
  const summary = {}, hash = createHash('sha256')
  for (const [name, sql] of Object.entries(sections)) {
    const rows = (await db.query({text:sql,rowMode:'array'})).rows.map(r=>JSON.stringify(r)).sort()
    hash.update(JSON.stringify([name,rows])); summary[name] = rows.length
  }
  const actual=(await db.query("select schemaname||'.'||tablename as name from pg_tables where schemaname in "+scopes)).rows.map(r=>r.name).sort()
  const expected=[...new Set((await readFile(base+'design/physical-columns.csv','utf8')).split(/\r?\n/).slice(1).map(l=>l.split(',')[0]).filter(Boolean))].sort()
  assert.deepEqual(actual,expected)
  assert.equal(summary.policies,673)
  const constraintTypes=(await db.query("select c.contype as type,count(*)::int as count from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname in "+scopes+" group by c.contype order by c.contype")).rows
  assert.equal(constraintTypes.find(row=>row.type==='p')?.count,actual.length)
  for(const type of ['f','u','c']) assert.ok(constraintTypes.some(row=>row.type===type && row.count>0))
  const roles=(await db.query("select rolname,rolcanlogin,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb from pg_roles where rolname like 'ccb%runtime' order by 1")).rows
  assert.equal(roles.length,7)
  assert.ok(roles.every(({rolname,...flags})=>Object.values(flags).every(f=>f===false)))
  const state=(await db.query('select environment_key,external_payments_enabled,external_delivery_enabled,instagram_publishing_enabled,advertising_enabled from ccb_private.deployment_state where singleton')).rows
  assert.equal(state[0]?.environment_key,'internal_test')
  assert.equal(state.length,1)
  assert.ok(Object.values(state[0]).slice(1).every(v=>v===false))
  const history=(await db.query("select to_regclass('supabase_migrations.schema_migrations') is not null as present")).rows[0].present
    ? (await db.query("select version from supabase_migrations.schema_migrations order by version")).rows.map(r=>r.version) : []
  const report={checkedAt:new Date().toISOString(),project:process.env.CCB_NEW_PROJECT_REF,tables:actual.length,summary,constraintTypes,catalogSha256:hash.digest('hex'),roles,state,cliHistory:history}
  await db.query('rollback')
  await mkdir(dir,{recursive:true}); await writeFile(dir+'/catalog.json',JSON.stringify(report,null,2)+'\n')
  console.log(JSON.stringify(report))
} catch(error) {
  console.error('Catalog verification failed.', /^[A-Z0-9_]+$/.test(error.code)?error.code:'Access or assertion failed.')
  process.exitCode=1
} finally { await db.end() }
