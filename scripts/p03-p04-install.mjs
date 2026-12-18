import pg from 'pg'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {postgresOptions} from '../lib/foundation/postgres.ts'

assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const db=new pg.Client(postgresOptions('verification'))
const steps=[
 ['20261212001400_p03_p04_network.sql',"to_regprocedure('ccb_private.p03_network(uuid,text,text,text,uuid)') is not null"],
 ['20261212001500_p03_portfolio.sql',"to_regprocedure('ccb_private.p03_portfolio_draft(uuid)') is not null"],
 ['20261212001600_p04_realtime.sql',"to_regprocedure('ccb_private.p04_emit_change()') is not null"],
 ['20261212001700_p03_p04_current_authority.sql',"not has_function_privilege('authenticated','ccb_api.send_message(uuid,uuid,text,uuid)','execute')"],
 ['20261212001800_p03_preview_parity.sql',"position('audience:=' in pg_get_functiondef('ccb_private.p03_portfolio_projection(uuid,uuid,text)'::regprocedure))>0"],
 ['20261212001900_p03_consent_enum.sql',"position($guard$'brand'::ccb_core.participant_kind$guard$ in pg_get_functiondef('ccb_private.p03_update_portfolio(uuid,bigint,jsonb,text)'::regprocedure))>0"],
]
try {
 await db.connect()
 for(const [file,exists] of steps){
  await db.query('begin')
  await db.query("select pg_advisory_xact_lock(hashtext('ccb-p03-p04-install'))")
  const state=await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or advertising_enabled or instagram_publishing_enabled)")
  assert.equal(state.rowCount,1)
  if(!(await db.query('select '+exists+' as ready')).rows[0].ready)await db.query(await readFile('database/increments/'+file,'utf8'))
  await db.query('commit')
  console.log(file+' verified')
 }
} catch(e) {await db.query('rollback').catch(()=>{});console.error('P03–P04 setup stopped',e.code??'guard',e.position??'');process.exitCode=1}
finally {await db.end()}
