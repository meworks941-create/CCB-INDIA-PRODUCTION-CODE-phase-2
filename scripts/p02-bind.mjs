import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import pg from 'pg'
import { postgresOptions } from '../lib/foundation/postgres.ts'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const db=new pg.Client(postgresOptions('verification'))
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
const reserved=['creator01','creator02','creator03','creator04','brand01','brand02','brand03','agent01','agent02','agent03'].map(key=>key+'@example.com')
assert.deepEqual(manifest.accounts.map(a=>a.email),reserved)
assert.equal(manifest.project,'https://'+process.env.CCB_NEW_PROJECT_REF+'.supabase.co')
const base='.tmp/p01-package/'
const checksums=await readFile(base+'SHA256SUMS.txt','utf8')
async function sql(name){
 const path='provisioning/'+name, content=await readFile(base+path)
 assert.ok(checksums.split(/\r?\n/).includes(createHash('sha256').update(content).digest('hex')+'  '+path))
 return content.toString()
}
try {
 await db.connect()
 await db.query('begin')
 assert.equal((await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or instagram_publishing_enabled or advertising_enabled) for update")).rowCount,1)
 for(const row of manifest.accounts)assert.equal((await db.query("select 1 from auth.users where id=$1 and email=$2 and raw_app_meta_data->>'ccb_provision_operation'=$3 and email_confirmed_at is not null for share",[row.id,row.email,row.operation])).rowCount,1)
 const bind=await sql('02_BIND_TEN_DEMO_ACCOUNTS.sql')
 await db.query(bind.slice(bind.indexOf('begin;')+6,bind.lastIndexOf('commit;')))
 const verify=await sql('03_VERIFY_TEN_DEMO_ACCOUNTS.sql')
 await db.query('savepoint verification')
 await db.query(verify.slice(verify.indexOf('begin;')+6,verify.lastIndexOf('rollback;')))
 await db.query('rollback to verification')
 await db.query('commit')
 console.log('Verified and committed ten independent bindings. Verification fixture changes rolled back.')
} catch(e){await db.query('rollback').catch(()=>{});console.error('Binding stopped',e.code??'guard',String(e.message).replace(/[\r\n]/g,' ').slice(0,150));process.exitCode=1}finally{await db.end()}
