import pg from 'pg'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { postgresOptions } from '../lib/foundation/postgres.ts'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const db=new pg.Client(postgresOptions('verification'))
try {
 await db.connect();await db.query('begin')
 assert.equal((await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or advertising_enabled or instagram_publishing_enabled) for update")).rowCount,1)
 if(!(await db.query("select to_regprocedure('ccb_private.p02_access_list(boolean)') as installed")).rows[0].installed)await db.query(await readFile('database/increments/20261212001200_p02_access_review.sql','utf8'))
 if((await db.query("select has_function_privilege('authenticated','ccb_api.save_professional_profile(uuid,text,text,text,bigint)','EXECUTE') as legacy")).rows[0].legacy)await db.query(await readFile('database/increments/20261212001300_p02_domain_evidence.sql','utf8'))
 await db.query('commit');console.log('P02 access contracts installed.')
}finally{await db.end()}
