import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import assert from 'node:assert/strict'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {validatePublication} from '../lib/foundation/portfolio-model.ts'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const {accounts}=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
const db=new pg.Client(postgresOptions('profile')), reader=new pg.Client(postgresOptions('workspace'))
try {
 await Promise.all([db.connect(),reader.connect()])
 const claim="select set_config('request.jwt.claim.sub',$1,true)"
 await reader.query('begin read only')
 await reader.query('set local role ccb_workspace_runtime')
 await reader.query(claim,[accounts[3].id])
 const result=(await reader.query('select ccb_private.p03_portfolio_draft($1) draft',[inventory[3].id])).rows[0].draft
 await reader.query('rollback')
 console.log({valid:validatePublication(result),hasHeadline:!!result.headline,controlHeadline:result.headline==='P03 controlled internal publication',published:result.published,revision:result.revision,sections:result.details.sections})
 await db.query('begin');await db.query(claim,[accounts[3].id])
 await db.query("select ccb_private.p03_update_portfolio($1,$2,'{}','publish')",[inventory[3].id,result.revision])
 console.log('Rollback publication command succeeded.')
} catch(e){console.error(e.code??'error',String(e.message).split('\n')[0]);process.exitCode=1}
finally{await db.query('rollback').catch(()=>{});await db.end();await reader.end()}
