import pg from 'pg'
import {readFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {postgresOptions} from '../lib/foundation/postgres.ts'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const {accounts}=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const id=inventory[3].id
const owner=new pg.Client(postgresOptions('verification')), a=new pg.Client(postgresOptions('profile')), b=new pg.Client(postgresOptions('profile'))
try{
 await Promise.all([owner.connect(),a.connect(),b.connect()])
 assert.equal((await owner.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or instagram_publishing_enabled or advertising_enabled)")).rowCount,1)
 const snapshot=(await owner.query('select revision,display_name,description,location,category,professional_url from ccb_private.professional_profiles where participant_id=$1',[id])).rows[0]
 for(const db of [a,b]){
  await db.query('begin')
  await db.query("select set_config('request.jwt.claim.sub',$1,true)",[accounts[3].id])
 }
 const args=[id,snapshot.revision,snapshot.display_name,snapshot.description,snapshot.location,snapshot.category,snapshot.professional_url]
 const sql='select ccb_private.edit_owned_profile($1,$2,$3,$4,$5,$6,$7)'
 await a.query(sql,args)
 const loser=assert.rejects(b.query(sql,args),{code:'P0001'})
 await a.query('commit');await loser;await b.query('rollback')
 const after=(await owner.query('select revision,display_name,description,location,category,professional_url from ccb_private.professional_profiles where participant_id=$1',[id])).rows[0]
 assert.equal(Number(after.revision),Number(snapshot.revision)+1)
 assert.deepEqual({...after,revision:snapshot.revision},snapshot)
 console.log('Two concurrent writers submitted the same revision. One committed and one was rejected. All editable fields preserved.')
} finally {await Promise.all([a.end(),b.end(),owner.end()])}
