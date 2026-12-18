import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import pg from 'pg'
import { postgresOptions } from '../lib/foundation/postgres.ts'

assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const steps=[
  ['20261212002000_p05_campaigns.sql','ccb_private.p05_write_campaign(uuid,uuid,bigint,uuid,text,jsonb)'],
  ['20261212002100_p05_opportunities.sql','ccb_private.p05_opportunity_command(uuid,uuid,text,bigint,bigint,bigint,uuid)'],
  ['20261212002200_p05_application_review.sql','ccb_private.p05_decide(uuid,uuid,bigint,text,jsonb,boolean,uuid)'],
  ['20261212002300_p06_agreements.sql','ccb_private.p06_negotiation(uuid,uuid,text,bigint,uuid,uuid,jsonb,boolean,boolean)'],
  ['20261212002400_p06_agreement_reads.sql','ccb_private.p06_agreements(uuid,uuid)'],
  ['20261212002500_p07_execution.sql','ccb_private.p07_execute(uuid,uuid,bigint,uuid,text,uuid,uuid,text,text,text)'],
  ['20261212002600_p07_execution_reads.sql','ccb_private.p07_execution_page(uuid,uuid)'],
  ['20261212002700_p08_reviews.sql','ccb_private.p08_review(uuid,uuid,smallint,text,uuid)'],
  ['20261213002800_p08_case_management.sql','ccb_private.p08_case_action(uuid,uuid,bigint,uuid,text,text,text,uuid)'],
  ['20261213002900_p05_invitations.sql','ccb_private.p05_invitation(uuid,uuid,uuid,bigint,bigint,text,uuid)'],
  ['20261213003000_p05_shortlists.sql','ccb_private.p05_list_command(uuid,uuid,bigint,text,text,uuid,uuid[],uuid)'],
  ['20261213003100_p05_planning.sql','ccb_private.p05_plan_inputs(uuid,uuid)'],
  ['20261213003200_p08_history.sql','ccb_private.p08_case_detail(uuid,uuid)'],
  ['20261213003300_p07_calendar.sql','ccb_private.p07_calendar(uuid)'],
  ['20261213003400_p05_overview.sql','ccb_private.p05_overview(uuid)'],
  ['20261213003500_p07_integrity.sql','ccb_private.p07_cancel(uuid,uuid,bigint,uuid)'],
  ['20261213003600_p06_terminal_work.sql','ccb_private.p08_feedback_page(uuid,uuid)'],
  ['20261213003700_p07_private_plans.sql','ccb_private.p07_private_intervals(uuid)'],
]
const db=new pg.Client(postgresOptions('verification'))
let phase='connection'
try {
  await db.connect()
  for(const [file,signature] of steps){
    phase=file
    await db.query('begin')
    await db.query("select pg_advisory_xact_lock(hashtext('ccb-p05-p08-install'))")
    assert.equal((await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or advertising_enabled or instagram_publishing_enabled)")).rowCount,1)
    const {rows}=await db.query('select to_regprocedure($1) is not null as installed',[signature])
    if(!rows[0].installed) await db.query(await readFile('database/increments/'+file,'utf8'))
    await db.query('commit')
    console.log(file,rows[0].installed?'already installed':'installed')
  }
} catch(e) {await db.query('rollback').catch(()=>{});console.error(phase,e.code??'guard',e.position??'');process.exitCode=1}
finally {await db.end()}

