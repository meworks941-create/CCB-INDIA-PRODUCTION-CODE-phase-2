import {main} from './p15-internal.mjs'
import {exercise} from './p12-exercise.mjs'
import {one} from './p12-internal.mjs'
import assert from 'node:assert/strict'
await main(async db=>{
 await db.query("set local ccb.p15_verify='yes'")
 const sql=(q,...a)=>one(db,q,...a)
 const run=async()=>{
  await sql("select ccb_private.p15_worker('dispatch') result")
  const effects=await sql("select ccb_private.p15_worker('batch',null,null,8) result")
  assert.ok(effects.every(v=>v.ok))
 }
 const current=id=>sql("select count(*)::int result from ccb_private.reminders where source_ref=$1 and state='issued' and ccb_private.p15_matches(id)",id)
 const w=await sql("insert into ccb_private.collaborations(source_kind,provenance,creator_participant_id,commercial_owner_participant_id,application_id,campaign_id,lifecycle,scope_confirmed,completed_at) select 'platform','controlled',a.creator_participant_id,c.owner_participant_id,a.id,a.campaign_id,'confirmed',true,null from ccb_private.campaign_applications a join ccb_private.campaigns c on c.id=a.campaign_id where a.state='Accepted' and not exists(select from ccb_private.collaborations where application_id=a.id) limit 1 returning id result")
 assert.ok(w)
 const d=await sql("insert into ccb_private.collaboration_deliverables(collaboration_id,format,title,description,requirements,due_date,mandatory,requires_approval,requires_publication,state) values($1,'reel','Rollback','Rollback','Rollback',(now() at time zone 'Asia/Kolkata')::date,true,true,false,'pending') returning id result",w)
 assert.equal(await sql("select to_char(anchor at time zone 'Asia/Kolkata','HH24:MI') result from ccb_private.p15_due('deliverable',$1)",d),'23:59')
 const n=await sql("insert into ccb_private.collaboration_negotiations(collaboration_id,state) values($1,'offer-pending') returning id result",w)
 const offer=await sql("insert into ccb_private.collaboration_offers(negotiation_id,version,proposer_account_id,proposer_participant_id,proposed_at,expires_at,currency,pricing_basis,amount_minor,timezone,revision_allowance,content_instructions,campaign_revision,requirements_revision) select $1,1,c.owner_account_id,c.participant_id,now(),now()+interval '1 hour','INR','package',100,'Asia/Kolkata',1,'Rollback',1,1 from ccb_private.collaborations x join ccb_core.creator_accounts c on c.participant_id=x.creator_participant_id where x.id=$2 returning id result",n,w)
 await db.query("update ccb_private.collaboration_negotiations set current_offer_id=$2,revision=revision+1 where id=$1",[n,offer])
 const pay=await sql("insert into ccb_private.campaign_payment_obligations(accepted_agreement_id,installment_key,payer_participant_id,creator_participant_id,due_at,condition_kind,currency,agreed_minor,terms_version,created_by_account_id,lifecycle) select accepted_agreement_id,gen_random_uuid()::text,payer_participant_id,creator_participant_id,now()-interval '1 hour',condition_kind,currency,agreed_minor,terms_version,created_by_account_id,lifecycle from ccb_private.campaign_payment_obligations where lifecycle='unpaid' limit 1 returning id result")
 await run();await run()
 for(const id of [d,n,pay])assert.equal(await current(id),1)
 await db.query("update ccb_private.collaboration_deliverables set state='completed',completed_at=now(),revision=revision+1 where id=$1",[d])
 await db.query("update ccb_private.collaboration_negotiations set state='withdrawn',revision=revision+1 where id=$1",[n])
 for(const id of [d,n])assert.equal(await current(id),0)
 console.log('Deadline zone, negotiation, payment, completion, withdrawal passed')
 await db.query('rollback to rehearsal')
 await exercise(db)
 const sub=await sql("select current_subscription_id result from ccb_private.subscription_entitlement_heads where status='scheduled-cancellation' limit 1")
 assert.ok(sub)
 assert.ok(await sql("select exists(select from ccb_private.p15_due('subscription',$1) where due=anchor-interval '72 hours') result",sub))
 assert.equal(await sql("select count(*)::int result from ccb_private.reminders where source_ref=$1 and state='scheduled' and rule_key='coverage-due'",sub),1)
 console.log('Coverage replacement and 72-hour lead passed')
})

