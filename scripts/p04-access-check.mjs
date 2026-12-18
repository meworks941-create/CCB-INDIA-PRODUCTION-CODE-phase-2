import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'

assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const {accounts}=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const creator=inventory[0],brand=inventory[4],peerBrand=inventory[5]
const db=new pg.Client(postgresOptions('verification'))
const checks=[]
try{
 await db.connect();await db.query('begin')
 assert.equal((await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or advertising_enabled or instagram_publishing_enabled)")).rowCount,1)
 const row=(await db.query('select r.id,c.id as conversation from ccb_private.participant_relationships r join ccb_private.conversations c on c.relationship_id=r.id where r.left_participant_id=least($1::uuid,$2::uuid) and r.right_participant_id=greatest($1::uuid,$2::uuid) and r.state=\'accepted\'',[creator.id,brand.id])).rows[0]
 assert.ok(row)
 await db.query("select set_config('request.jwt.claim.sub',$1,true)",[accounts[4].id])
 const history=()=>db.query('select * from ccb_api.list_messages($1,$2,null,20)',[brand.id,row.conversation])
 assert.ok((await history()).rowCount)
 async function denied(){
  assert.equal((await history()).rowCount,0)
  await db.query('savepoint denied')
  await assert.rejects(db.query('select ccb_api.send_message($1,$2,$3,$4)',[brand.id,row.id,'Must not persist',randomUUID()]),{code:'42501'})
  await db.query('rollback to denied')
 }
 await db.query('savepoint expiry')
 await db.query("update ccb_private.internal_test_grants set granted_at=now()-interval '31 days',expires_at=now()-interval '1 day' where account_id=$1 and participant_id=$2 and permission_key='workspace.eligibility'",[brand.account,brand.id])
 await denied()
 await db.query('rollback to expiry')
 checks.push('Expired workspace grant denies fresh history and send with the same Auth subject')
 await db.query("insert into ccb_core.organization_memberships(organization_id,account_id,role) values($1,$2,'owner')",[brand.id,peerBrand.account])
 await db.query("update ccb_core.organization_memberships set status='revoked',revoked_at=now(),revision=revision+1 where organization_id=$1 and account_id=$2",[brand.id,brand.account])
 await denied()
 checks.push('Revoked organization membership denies fresh history and send without changing the Auth subject')
 await db.query('rollback')
 await writeFile('docs/ccb-engineering/P04-messaging-realtime/current-access-results.json',JSON.stringify({checks},null,2)+'\n')
 console.log(checks)
} catch(e){console.error('Current access check failed',e.code??'assertion');process.exitCode=1}
finally{await db.end()}
