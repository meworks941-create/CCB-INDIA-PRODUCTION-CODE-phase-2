-- P12–14. Internal checkout reservations only. No external credentials or dispatch.
do $$begin
 if not exists(select from ccb_private.deployment_state where singleton and environment_key='internal_test'
  and demo_access_enabled and not(external_payments_enabled or external_delivery_enabled or instagram_publishing_enabled or advertising_enabled))
 then raise exception 'internal scope required';end if;
end$$;

insert into ccb_private.provider_merchant_scopes(provider,environment,merchant_ref,status) values('cashfree','internal_test','ccb-controlled-v1','controlled');
insert into ccb_private.service_principals(service_key,environment_key,status,permission_profile) values('ccb-controlled-finance','internal_test','active','finance-evidence');
-- The installer registers E07 policy digests and the six E08 offer versions from reviewed code.
create index p14_payer_history on ccb_private.campaign_payment_obligations(payer_participant_id,created_at desc,id desc);
create index p14_creator_history on ccb_private.campaign_payment_obligations(creator_participant_id,created_at desc,id desc);
create index p14_refund_queue on ccb_private.refund_requests(state,created_at desc);
create index p14_request_lookup on ccb_private.campaign_payment_requests(obligation_id,state);
create index p13_charge_history on ccb_private.subscription_payment_links(subscription_id,payment_id);
create index p14_admin_collections on ccb_private.verified_collections(merchant_scope_id,recorded_at desc);
create index p13_history on ccb_private.subscriptions(participant_id,created_at desc);
create index p14_dispute_owner on ccb_private.financial_disputes(claimant_participant_id,opened_at desc);
create index p14_checkout_state on ccb_private.subscription_checkout_attempts(subscription_id,requested_at desc);

create function ccb_private.p12_merchant() returns uuid language sql stable security definer set search_path='' as $$
 select m.id from ccb_private.provider_merchant_scopes m,ccb_private.deployment_state d
 where d.singleton and d.environment_key='internal_test' and d.demo_access_enabled and not d.external_payments_enabled
 and m.provider='cashfree' and m.environment=d.environment_key and m.merchant_ref='ccb-controlled-v1' and m.credential_ref is null
 and m.status='controlled' and m.revoked_at is null
$$;
create function ccb_private.p12_owner(p uuid) returns boolean language sql stable security definer set search_path='' as $$
 select ccb_private.can_enter_workspace(p) and ccb_private.is_current_member(p)
 and (exists(select from ccb_core.creator_accounts where participant_id=p and owner_account_id=ccb_private.current_account_id())
 or exists(select from ccb_core.organization_memberships where organization_id=p and account_id=ccb_private.current_account_id() and status='active' and role='owner' and revoked_at is null))
$$;

create function ccb_private.p12_scope(p uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare h ccb_private.subscription_entitlement_heads%rowtype; k text; s text:='unknown'; f record; tm timestamptz:=statement_timestamp();
begin
 if not coalesce(ccb_private.is_current_member(p) and ccb_private.can_enter_workspace(p),false) then raise insufficient_privilege;end if;
 select kind::text into strict k from ccb_core.participants where id=p;
 select * into h from ccb_private.subscription_entitlement_heads where participant_id=p and purpose='workspace' and policy_version='e07.1-internal';
 if found and ccb_private.p12_merchant() is not null then
  if h.status in ('suspended','revoked','unknown') then s:=h.status;
  elsif h.status='free' and h.effective_plan_id=k||'-free' and h.current_subscription_id is null then s:='free';
  elsif h.current_subscription_id is not null then
   select c.start_at,c.end_at,x.closed_at into f from ccb_private.subscriptions x
    join ccb_private.subscription_purchase_terms t on t.subscription_id=x.id and t.plan_id=k||'-pro' and t.participant_kind::text=k
    join ccb_private.subscription_funded_cycles c on c.subscription_id=x.id
    join ccb_private.collection_applications a on a.funded_cycle_ref=c.id and a.collection_id=c.funding_collection_id and a.application_state='applied'
    join ccb_private.verified_collections v on v.id=a.collection_id and v.merchant_scope_id=x.provider_merchant_scope_id and v.amount_minor=t.amount_minor and v.currency=t.currency
    where x.id=h.current_subscription_id and x.participant_id=p and x.provider_merchant_scope_id=ccb_private.p12_merchant()
    and c.start_at<=tm and c.end_at>tm and not exists(select from ccb_private.subscription_coverage_adjustments z where z.cycle_id=c.id and z.effective_at<=tm)
    order by c.start_at desc limit 1;
   if found and h.effective_plan_id=k||'-pro' and h.status in ('active','scheduled-cancellation') then
    s:=case when f.closed_at is null then 'active' else 'scheduled-cancellation' end;
    h.valid_from:=f.start_at; h.valid_until:=f.end_at;
   elsif h.status in ('pending','expired') then s:=h.status;
   elsif h.valid_until<=tm then s:='expired';
   elsif h.valid_from>tm then s:='pending';end if;
  end if;
 end if;
 return jsonb_build_object('kind',k,'owner',p,'manage',ccb_private.p12_owner(p),'internal',ccb_private.workspace_test_access(p) and ccb_private.p12_merchant() is not null,
  'status',s,'plan',case when s='unknown' then null when s in ('active','scheduled-cancellation') then k||'-pro' else k||'-free' end,
  'start',h.valid_from,'end',h.valid_until,'revision',h.revision,'now',tm,'policy',h.policy_version);
end $$;

create function ccb_private.p14_read(p uuid,before_id uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m uuid:=ccb_private.p12_merchant(); cutoff timestamptz:='infinity';result jsonb;
begin
 if not coalesce(ccb_private.p12_owner(p),false) or m is null then raise insufficient_privilege;end if;
 if before_id is not null then
 select created_at into strict cutoff from ccb_private.campaign_payment_obligations where id=before_id and p in(payer_participant_id,creator_participant_id);
 end if;
 select jsonb_build_object('scope',ccb_private.p12_scope(p),
 'offers',array(select to_jsonb(t) from (select o.id,o.interval_unit as interval,o.amount_minor::text as amount,o.terms_version as terms,o.version,o.plan_id as plan
  from ccb_private.subscription_offer_versions o join ccb_private.subscription_offer_availability a on a.offer_version_id=o.id
  join ccb_core.participants u on u.kind=o.participant_kind and u.id=p where o.environment='internal_test' and o.approval_state='fixture'
  and a.available and a.effective_from<=now() and (a.effective_until is null or a.effective_until>now()) order by amount_minor limit 8)t),
 'subscriptions',array(select to_jsonb(t) from (select s.id,s.revision,s.checkout_state as checkout,s.mandate_state as mandate,s.commitment_state as commitment,s.created_at as created,s.closed_at as closed,
  a.amount_minor::text as amount,a.plan_id as plan,a.interval_unit as interval,a.terms_version as terms,
  (select count(*) from ccb_private.subscription_funded_cycles f where f.subscription_id=s.id) as cycles,
  (select coalesce(case when l.reason_code is not null then 'Reconciliation required' end,l.qualification_state)
   from ccb_private.subscription_payment_links l join ccb_private.payment_attempts q on q.id=l.payment_id
   where l.subscription_id=s.id order by q.first_seen_at desc,q.id desc limit 1) as payment
  from ccb_private.subscriptions s join ccb_private.subscription_purchase_terms a on a.subscription_id=s.id
  where s.participant_id=p and s.provider_merchant_scope_id=m order by s.created_at desc limit 25)t),
 'obligations',array(select to_jsonb(t) from (select o.id,o.accepted_agreement_id as agreement,o.created_at as created,o.agreed_minor::text as agreed,
  o.terms_version as version,o.lifecycle as state,o.revision,o.payer_participant_id=p as payer,
  case when o.payer_participant_id=p then ft.payer_total_minor::text end as due,ft.creator_allocation_minor::text as allocation,
  h.recognized_creator_minor::text as recognized,h.reversed_creator_minor::text as reversed,h.settled_minor::text as settled,
  h.unresolved_recovery_minor::text as recovery, h.applied_collection_id is not null as funded,
  case when p=o.payer_participant_id then h.applied_collection_id end as collection,
  case when p=o.payer_participant_id then (r.eligible_minor-r.reserved_minor-r.verified_refunded_minor)::text end as refundable,
  (select x.state from ccb_private.campaign_payment_requests x where x.obligation_id=o.id order by requested_at desc limit 1) as request,
  (select d.status from ccb_private.financial_disputes d where d.obligation_id=o.id and d.claimant_participant_id=p order by opened_at desc limit 1) as dispute
  from ccb_private.campaign_payment_obligations o left join ccb_private.campaign_financial_terms ft on ft.obligation_id=o.id
  left join ccb_private.campaign_allocation_heads h on h.obligation_id=o.id left join ccb_private.payment_refund_heads r on r.collection_id=h.applied_collection_id
  where p in(o.creator_participant_id,o.payer_participant_id) and (o.created_at,o.id)<(cutoff,coalesce(before_id,p))
  order by o.created_at desc,o.id desc limit 21)t),
 'history',array(select to_jsonb(t) from (select source_kind as kind,safe_status as status,amount_minor::text as amount,occurred_at as created from ccb_private.financial_history_items
  where participant_id=p and visibility_kind='owner' order by occurred_at desc limit 40)t),
 'refunds',array(select to_jsonb(t) from (select id,revision,created_at as created,state,requested_minor::text as amount,reason_code as reason from ccb_private.refund_requests where requester_participant_id=p order by created_at desc limit 30)t),
 'totals',array(select jsonb_build_object('purpose',purpose,'collected',gross_collected_minor::text,'refunded',gross_refunded_minor::text,'recognized',creator_recognized_minor::text,
 'commission',commission_allocated_minor::text,'settled',settled_minor::text,'recovery',unresolved_minor::text) from ccb_private.financial_party_summaries where participant_id=p and merchant_scope_id=m and currency='INR'))
 into result;
 return result;
end $$;

create function ccb_private.p14_event(k text,src uuid,op uuid,actor uuid,svc uuid) returns void language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare evt uuid;
begin
 insert into domain_events(kind,schema_version,source_kind,source_ref,source_revision,occurrence_key,actor_account_id,service_id,occurred_at,correlation_id,safe_payload,payload_digest,operation_ref)
 values('finance.'||k,'1','financial-operation',src,1,op::text,actor,svc,now(),op,'{}',command_digest('{}'),op) returning id into evt;
 insert into event_outbox(event_id,consumer_key,available_at,state) values(evt,'internal-finance',now(),'pending');
end $$;

create function ccb_private.p13_intent(k text,op uuid,ref text,fp text) returns uuid language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare result uuid;
begin
 insert into provider_operations(merchant_scope_id,kind,operation_receipt_id,merchant_operation_ref,request_fingerprint,api_version,state)
 values(p12_merchant(),k,op,ref,fp,case when k='refund' then '2026-01-01' else '2025-01-01' end,'reserved') returning id into result;
 insert into background_jobs(job_type,work_ref,work_version,dedupe_key,payload_version,safe_payload,available_at,state,max_attempts)
 values('controlled-finance',result,1,result::text,'1','{}',now(),'pending',4);
 return result;
end$$;

create function ccb_private.p13_command(p uuid,cmd text,target uuid,rev bigint,v jsonb,op uuid) returns uuid language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare ac uuid; m uuid:=p12_merchant(); o subscription_offer_versions%rowtype; a subscriptions%rowtype; x campaign_payment_obligations%rowtype;
 f campaign_financial_terms%rowtype; h payment_refund_heads%rowtype; memo operation_receipts%rowtype;
 fp text; result uuid:=gen_random_uuid(); ref text:='ccb-'||result::text; intent uuid; amount bigint; reason text:=v->>'reason'; req uuid;
begin
 ac:=lock_actor(p,false);
 if m is null or not coalesce(p12_owner(p),false) or op is null or target is null or rev is null or rev<0 or v is null or octet_length(v::text)>1024 then raise insufficient_privilege;end if;
 fp:=command_digest(jsonb_build_array(p,cmd,target,rev,v));
 select * into memo from operation_receipts where actor_account_id=ac and operation_id=op;
 if found then
  if memo.normalized_payload_fingerprint<>fp or memo.command_type<>'p13-'||cmd then raise exception 'operation conflict';end if;
  return memo.result_ref;
 end if;
 if cmd='subscribe' then
  if not coalesce(workspace_test_access(p),false) or (p12_scope(p)->>'status') not in ('free','expired') then raise insufficient_privilege;end if;
  select t.* into strict o from subscription_offer_versions t join subscription_offer_availability b on b.offer_version_id=t.id
   join ccb_core.participants u on u.id=p and u.kind=t.participant_kind
   where t.id=target and t.version=rev and t.approval_state='fixture' and t.environment='internal_test' and t.plan_id=u.kind::text||'-pro'
   and t.terms_version=v->>'terms' and v->>'accepted'='true' and b.available and b.effective_from<=now() and (b.effective_until is null or b.effective_until>now()) for share of b;
  insert into subscriptions(id,participant_id,purpose,offer_version_id,provider_merchant_scope_id,merchant_subscription_ref,checkout_state,mandate_state,commitment_state,anchor_rule_version,created_by_account_id)
  values(result,p,'workspace',target,m,ref,'pending','unconfirmed','reserved','utc-anniversary-v1',ac);
  insert into subscription_purchase_terms values(result,o.offer_key,o.version,o.participant_kind,o.plan_id,o.currency,o.amount_minor,o.interval_unit,o.interval_count,o.provider_plan_mapping_ref,o.terms_version,'e07.1-internal',command_digest(to_jsonb(o)),now(),ac,op::text);
  intent:=p13_intent('subscription',op,ref,fp);
  insert into subscription_checkout_attempts(subscription_id,command_receipt_id,requested_by_account_id,requested_at,expires_at,state,provider_operation_ref,attempt_number)
   values(result,op,ac,now(),now()+interval '30 minutes','reserved',intent,1);
  update subscription_entitlement_heads set current_subscription_id=result,status='pending',effective_plan_id=o.participant_kind::text||'-free',valid_from=null,valid_until=null,updated_at=now(),revision=revision+1 where participant_id=p and purpose='workspace';
 elsif cmd in ('abandon','cancel') then
  select * into strict a from subscriptions where id=target and participant_id=p and provider_merchant_scope_id=m and revision=rev and closed_at is null for update;
  result:=target;
  if cmd='abandon' then
   if a.commitment_state<>'reserved' then raise exception 'reconcile first';end if;
   update provider_operations set state='abandoned',revision=revision+1 where merchant_scope_id=m and merchant_operation_ref=a.merchant_subscription_ref and state='reserved' returning id into strict intent;
   update background_jobs set state='cancelled',completed_at=now() where work_ref=intent and job_type='controlled-finance' and state='pending';
   if not found then raise exception 'reconcile first';end if;
   update subscription_checkout_attempts set state='abandoned',completed_at=now(),revision=revision+1 where subscription_id=target;
   update subscriptions set closed_at=now(),checkout_state='abandoned',commitment_state='closed',revision=revision+1 where id=target;
   update subscription_entitlement_heads set status='free',current_subscription_id=null,revision=revision+1,updated_at=now() where participant_id=p and current_subscription_id=target and status='pending';
  else
   if a.commitment_state<>'authorized' then raise exception 'confirmation required';end if;
   perform p13_intent('cancel',op,'cancel-'||target::text,fp);
   update subscriptions set commitment_state='cancellation-requested',revision=revision+1 where id=target;
  end if;
 elsif cmd in ('order','dispute') then
  select * into strict x from campaign_payment_obligations where id=target and p in(payer_participant_id,creator_participant_id) and revision=rev for update;
  if cmd='order' then
   if p<>x.payer_participant_id or x.lifecycle<>'unpaid' or not coalesce(workspace_test_access(p),false) or exists(select from campaign_payment_requests where obligation_id=target and state not in ('failed','abandoned'))
   or exists(select from collection_applications where campaign_obligation_id=target and application_state='applied') then raise insufficient_privilege;end if;
   select * into strict f from campaign_financial_terms where obligation_id=target and policy_version='e09-fixture-1' and policy_key='internal-controlled' and basis_minor=x.agreed_minor and currency=x.currency;
   insert into campaign_payment_requests(obligation_id,operation_receipt_id,requested_by_account_id,state,requested_at) values(target,op,ac,'reserved',now()) returning id into req;
   intent:=p13_intent('campaign',op,ref,fp);
   insert into payment_orders(id,merchant_scope_id,purpose,merchant_order_ref,payer_participant_id,initiating_account_id,expected_amount_minor,currency,operation_id,state)
    values(result,m,'campaign',ref,p,ac,f.payer_total_minor,f.currency,intent,'reserved');
   insert into campaign_checkout_links(order_id,request_id,generation) values(result,req,1);
  else
   if reason is null or reason not in ('amount','missing-payment','settlement','other') or exists(select from financial_disputes where obligation_id=target and claimant_participant_id=p and resolved_at is null) then raise exception 'invalid dispute';end if;
   insert into financial_disputes(id,obligation_id,claimant_participant_id,reason_code,status,opened_at) values(result,target,p,reason,'open',now());
   insert into financial_dispute_actions(dispute_id,actor_ref,action,previous_state,resulting_state,occurred_at) values(result,ac,'open','none','open',now());
  end if;
 elsif cmd='refund' then
  amount:=(v->>'paise')::bigint;
  select r.* into strict h from payment_refund_heads r join collection_applications c on c.collection_id=r.collection_id
   join campaign_payment_obligations z on z.id=c.campaign_obligation_id join verified_collections b on b.id=c.collection_id
   where r.collection_id=target and z.payer_participant_id=p and c.application_state='applied' and b.merchant_scope_id=m for update of r;
  if amount is null or amount<=0 or amount>h.eligible_minor-h.reserved_minor-h.verified_refunded_minor or reason is null or reason not in ('duplicate','service','other') then raise exception 'invalid refund';end if;
  insert into refund_requests(id,collection_id,requested_minor,currency,policy_version,requester_account_id,requester_participant_id,reason_code,state,operation_receipt_id)
   values(result,target,amount,'INR','e10-controlled',ac,p,reason,'requested',op);
 elsif cmd='withdraw' then
  update refund_requests set state='cancelled',revision=revision+1,updated_at=now() where id=target and requester_participant_id=p and state='requested' and revision=rev returning id into strict result;
 else raise insufficient_privilege;end if;
 insert into operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,op,'p13-'||cmd,target,fp,result,rev+1);
 perform p14_event(cmd,result,op,ac,null);
 return result;
end$$;

create function ccb_private.p14_admin() returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare rights text[]; m uuid:=p12_merchant();
begin
 select array_agg(permission_key) into rights from admin_permission_grants where permission_key like 'finance.%' and id=current_admin_permission(permission_key);
 if rights is null or m is null then raise insufficient_privilege;end if;
 return jsonb_build_object('rights',rights,
 'transactions',case when 'finance.inspect'=any(rights) then array(select jsonb_build_object('id',v.id,'created',v.recorded_at,'state',v.attribution_state,'reason',a.payment_kind,'amount',v.amount_minor::text)
 from verified_collections v join payment_attempts a on a.id=v.attempt_id where v.merchant_scope_id=m order by v.recorded_at desc limit 50) else '{}'::jsonb[] end,
 'refunds',case when rights&&array['finance.inspect','finance.refund.propose','finance.refund.approve','finance.refund.execute'] then
 array(select jsonb_build_object('id',q.id,'revision',q.revision,'reason',q.reason_code,'state',q.state,'amount',q.requested_minor::text,'created',q.created_at)
 from refund_requests q join verified_collections c on c.id=q.collection_id where c.merchant_scope_id=m order by q.created_at desc limit 50) else '{}'::jsonb[] end,
 'cases',case when rights&&array['finance.inspect','finance.reconcile'] then array(select jsonb_build_object('id',id,'revision',revision,'reason',code,'state',state,
 'amount',observed_minor::text,'expected',expected_minor::text,'created',opened_at) from financial_reconciliation_cases where merchant_scope_id=m order by opened_at desc limit 50) else '{}'::jsonb[] end,
 'disputes',case when rights&&array['finance.inspect','finance.reconcile'] then array(select jsonb_build_object('id',id,'revision',revision,'state',status,'reason',reason_code,'created',opened_at)
 from financial_disputes where obligation_id is not null order by opened_at desc limit 50) else '{}'::jsonb[] end,
 'settlements',case when 'finance.settlements'=any(rights) then array(select jsonb_build_object('id',id,'amount',amount_minor::text,'state',state,'created',recorded_at)
 from settlement_observations where merchant_scope_id=m order by recorded_at desc limit 50) else '{}'::jsonb[] end,
 'audit',case when 'finance.audit'=any(rights) then array(select jsonb_build_object('id',id,'state',outcome,'reason',action,'created',occurred_at)
 from financial_audit_events order by occurred_at desc limit 50) else '{}'::jsonb[] end,
 'summary',case when 'finance.summary'=any(rights) then (select jsonb_build_object('collected',sum(gross_collected_minor)::text,'refunded',sum(gross_refunded_minor)::text)
 from financial_period_summaries where merchant_scope_id=m and owner_ref is null and period_kind='month' and bucket_start=date_trunc('month',now() at time zone 'UTC')::date) end);
end $$;

create function ccb_private.p14_decide(cmd text,target uuid,rev bigint,reason text,op uuid) returns uuid language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare perm text; gid uuid; actor uuid; ac uuid:=current_account_id(); m uuid:=p12_merchant(); fp text; memo operation_receipts%rowtype;
 r refund_requests%rowtype; c financial_reconciliation_cases%rowtype; d financial_disputes%rowtype; outcome text; intent uuid;
begin
 perm:=case when cmd in ('review','request-evidence','review-dispute','resolve') then 'finance.reconcile'
 when cmd in ('approve','reject') then 'finance.refund.approve' when cmd='propose' then 'finance.refund.propose' when cmd='execute' then 'finance.refund.execute' end;
 if m is null or reason is null or reason not in ('validated','mismatch','additional-evidence','policy') or op is null or rev is null or target is null then raise insufficient_privilege;end if;
 perform 1 from ccb_core.app_accounts where id=ac and status='active' for update;
 gid:=current_admin_permission(perm);
 select admin_id into strict actor from admin_permission_grants where id=gid and revoked_at is null for share;
 fp:=command_digest(jsonb_build_array(cmd,target,rev,reason));
 select * into memo from operation_receipts where actor_account_id=ac and operation_id=op;
 if found then
  if memo.normalized_payload_fingerprint<>fp or memo.command_type<>'p14-admin' then raise exception 'operation conflict';end if;
  return memo.result_ref;
 end if;
 if cmd='review-dispute' then
  select * into strict d from financial_disputes where id=target and revision=rev and status='open' and obligation_id is not null for update;
  outcome:='investigating';
  insert into financial_dispute_actions(dispute_id,actor_ref,action,previous_state,resulting_state,occurred_at) values(target,actor,cmd,d.status,outcome,now());
  update financial_disputes set status=outcome,revision=revision+1 where id=target;
 elsif perm='finance.reconcile' then
  select * into strict c from financial_reconciliation_cases where id=target and merchant_scope_id=m and revision=rev and resolved_at is null for update;
  if cmd='resolve' then
   if not exists(select from financial_case_actions a join provider_evidence e on e.id=a.evidence_ref and e.merchant_scope_id=m
    join finance_journal_transactions j on j.id=a.corrective_ref and j.merchant_scope_id=m where a.case_id=c.id and a.service_id is not null and
    e.verification_outcome='matched' and j.posting_state='posted' and j.source_ref=c.typed_source_ref) then raise exception 'corrective evidence required';end if;
   outcome:='resolved';
  else outcome:=case cmd when 'review' then 'investigating' else 'awaiting-evidence' end;end if;
  insert into financial_case_actions(case_id,actor_admin_id,permission_grant_id,action,old_state,new_state,previous_revision,next_revision,justification_code,occurred_at)
  values(target,actor,gid,cmd,c.state,outcome,rev,rev+1,reason,now());
  update financial_reconciliation_cases set state=outcome,revision=revision+1,updated_at=now(),resolved_at=case when cmd='resolve' then now() end where id=target;
 else
  select q.* into strict r from refund_requests q join verified_collections v on v.id=q.collection_id and v.merchant_scope_id=m
   where q.id=target and q.revision=rev for update of q;
  if cmd='propose' and r.state='requested' then outcome:='proposed';
  elsif cmd in ('approve','reject') and r.state='proposed' and not exists(select from refund_decisions where refund_id=target and actor_admin_id=actor and action='propose')
  then outcome:=case cmd when 'approve' then 'reserved' else 'rejected' end;
  elsif cmd='execute' and r.state='reserved' and exists(select from refund_reservations where refund_id=target and state='reserved')
  then outcome:='execution-pending';
  else raise exception 'invalid decision';end if;
  insert into refund_decisions(refund_id,actor_admin_id,permission_grant_id,action,reason_code,previous_state,resulting_state,previous_revision,next_revision,operation_receipt_id,decided_at)
  values(target,actor,gid,cmd,reason,r.state,outcome,rev,rev+1,op,now());
  if cmd='approve' then
   insert into refund_reservations(refund_id,collection_id,amount_minor,reserved_at,state) values(target,r.collection_id,r.requested_minor,now(),'reserved');
  elsif cmd='execute' then
   intent:=p13_intent('refund',op,'refund-'||target::text,fp);
   insert into provider_refund_intents(refund_id,merchant_scope_id,merchant_refund_ref,operation_id,expected_amount_minor,currency,state)
   values(target,m,'refund-'||target::text,intent,r.requested_minor,'INR','pending');
  end if;
  update refund_requests set state=outcome,revision=revision+1,updated_at=now() where id=target;
 end if;
 insert into operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,op,'p14-admin',target,fp,target,rev+1);
 insert into financial_audit_events(actor_account_id,actor_admin_id,grant_ref,operation_ref,source_ref,action,outcome,previous_revision,resulting_revision,safe_details,occurred_at)
 values(ac,actor,gid,op,target,cmd,outcome,rev,rev+1,jsonb_build_object('reason',reason),now());
 perform p14_event(cmd,target,op,ac,null);
 return target;
end $$;

-- No application role can call posting helpers. The worker consumes only independently verified, normalized internal evidence.
create function ccb_private.p14_service() returns uuid language sql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
 select id from service_principals where service_key='ccb-controlled-finance' and environment_key='internal_test' and status='active' and revoked_at is null and p12_merchant() is not null
$$;
create function ccb_private.p14_claim(operation uuid) returns bigint language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare svc uuid:=p14_service(); j background_jobs%rowtype;
begin
 if svc is null then raise insufficient_privilege;end if;
 perform 1 from provider_operations where id=operation and merchant_scope_id=p12_merchant() and state in ('reserved','uncertain') for update;
 if not found then return null;end if;
 update background_jobs set attempts=attempts+1,generation=generation+1,worker_id=svc,state='claimed',lease_until=clock_timestamp()+interval '90 seconds'
 where job_type='controlled-finance' and work_ref=operation and attempts<max_attempts and available_at<=clock_timestamp()
 and (state in ('pending','retry-scheduled') or state='claimed' and lease_until<=clock_timestamp()) returning * into j;
 if not found then return null;end if;
 insert into job_attempts(job_id,generation,attempt_number,worker_id,claimed_at) values(j.id,j.generation,j.attempts,svc,now());
 insert into provider_operation_attempts(operation_id,attempt_no,started_at) values(operation,j.attempts,now());
 return j.generation;
end $$;
create function ccb_private.p14_finish(operation uuid,gen bigint,answer text) returns void language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare svc uuid:=p14_service(); j background_jobs%rowtype; x provider_operations%rowtype;
begin
 if svc is null or answer not in ('uncertain','confirmed','failed') then raise insufficient_privilege;end if;
 select * into strict x from provider_operations where id=operation and merchant_scope_id=p12_merchant() and state in ('reserved','uncertain') for update;
 select * into strict j from background_jobs where job_type='controlled-finance' and work_ref=operation and worker_id=svc and generation=gen and state='claimed' and lease_until>clock_timestamp() for update;
 update background_jobs set state=case when answer='uncertain' and attempts<max_attempts then 'retry-scheduled' when answer='confirmed' then 'succeeded' else 'terminal-failure' end,
  available_at=now()+interval '1 minute',worker_id=null,lease_until=null,updated_at=now() where id=j.id;
 update job_attempts set ended_at=now(),outcome=answer where job_id=j.id and generation=gen;
 update provider_operation_attempts set ended_at=now(),outcome=answer where operation_id=operation and attempt_no=j.attempts;
 update provider_operations set state=answer,revision=revision+1,attempted_at=now(),next_check_at=case when answer='uncertain' then now()+interval '1 minute' end where id=operation;
 if x.kind='subscription' then
  update subscription_checkout_attempts set state=answer,revision=revision+1 where provider_operation_ref=operation;
  update subscriptions set checkout_state=answer,revision=revision+1,closed_at=case when answer='failed' then now() end,
   commitment_state=case when answer='failed' then 'closed' else answer end where merchant_subscription_ref=x.merchant_operation_ref and provider_merchant_scope_id=x.merchant_scope_id and mandate_state='unconfirmed' and closed_at is null;
  if answer='failed' then update subscription_entitlement_heads set current_subscription_id=null,status='free',revision=revision+1
   where status='pending' and current_subscription_id in(select subscription_id from subscription_checkout_attempts where provider_operation_ref=operation);end if;
 elsif x.kind='campaign' then
  update payment_orders set state=answer,revision=revision+1 where operation_id=operation and state in ('reserved','uncertain');
  update campaign_payment_requests set state=answer,revision=revision+1 where operation_receipt_id=x.operation_receipt_id and state in ('reserved','uncertain');
 end if;
 if answer='uncertain' then perform p14_case(operation,'uncertain-operation',null,null);end if;
end $$;

create function ccb_private.p14_case(src uuid,why text,expected bigint,observed bigint) returns uuid language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare result uuid; m uuid:=p12_merchant();
begin
 insert into financial_reconciliation_cases(merchant_scope_id,discrepancy_key,source_kind,typed_source_ref,code,expected_minor,observed_minor,currency,state,severity,opened_at)
 values(m,src::text||':'||why,'controlled-evidence',src,why,expected,observed,'INR','open','review',now()) on conflict do nothing returning id into result;
 if result is not null then perform p14_event('discrepancy',result,result,null,p14_service());end if;
 return result;
end$$;

create function ccb_private.p14_post(src uuid,k text,total bigint,creator uuid,share bigint,fee bigint,recovery bigint,original uuid default null)
returns uuid language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare m uuid:=p12_merchant(); j uuid:=gen_random_uuid(); e uuid; leg record; idx int:=0; la uuid;
begin
 if k not in ('campaign','subscription','unallocated','refund') or total<=0 or share<0 or fee<0 or recovery<0 or recovery>share
 or (k in ('campaign','refund') and share+fee<>total) then raise exception 'invalid posting';end if;
 insert into financial_effect_receipts(merchant_scope_id,effect_kind,canonical_source_ref,fingerprint,journal_transaction_id)
 values(m,k,src,command_digest(jsonb_build_array(src,k,total,creator,share,fee,recovery)),j) returning id into e;
 insert into finance_journal_transactions(id,merchant_scope_id,currency,effect_receipt_id,source_kind,source_ref,policy_version,service_id,posting_state,reversal_of_id)
 values(j,m,'INR',e,k,src,'internal-v1',p14_service(),'posted',original);
 for leg in select * from (values
  ('provider-clearing',null::uuid,case when k='refund' then -total else total end,'asset'),
  ('creator-payable',creator,case when k='refund' then share-recovery else -share end,'liability'),
  ('unresolved-creator-recovery',creator,recovery,'asset'),
  ('platform-commission',null::uuid,case when k='refund' then fee else -fee end,'liability'),
  ('subscription-deferred',null::uuid,case when k='subscription' then -total else 0 end,'liability'),
  ('unallocated',null::uuid,case when k='unallocated' then -total else 0 end,'liability')) z(code,owner_id,amount,cls) where amount<>0 loop
  insert into finance_ledger_accounts(merchant_scope_id,currency,account_code,owner_participant_id,account_class) values(m,'INR',leg.code,leg.owner_id,leg.cls) on conflict do nothing;
  select id into strict la from finance_ledger_accounts where merchant_scope_id=m and currency='INR' and account_code=leg.code and owner_participant_id is not distinct from leg.owner_id;
  idx:=idx+1;
  insert into finance_journal_entries(transaction_id,merchant_scope_id,line_no,ledger_account_id,signed_minor,currency,owner_participant_id)
  values(j,m,idx,la,leg.amount,'INR',leg.owner_id);
 end loop;
 perform p14_event(k,src,e,null,p14_service());
 return j;
end$$;

create function ccb_private.p14_summary(p uuid,k text,src uuid,gross bigint,refund bigint,share bigint,fee bigint,recovery bigint) returns void
language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
begin
 if p is null then
  insert into financial_period_summaries as b(merchant_scope_id,currency,purpose,period_kind,bucket_start,gross_collected_minor,gross_refunded_minor,commission_minor)
  values(p12_merchant(),'INR',k,'month',date_trunc('month',now() at time zone 'UTC')::date,gross,refund,fee)
  on conflict(merchant_scope_id,currency,purpose,period_kind,bucket_start,owner_ref) do update set
   gross_collected_minor=b.gross_collected_minor+gross,gross_refunded_minor=b.gross_refunded_minor+refund,commission_minor=b.commission_minor+fee,revision=b.revision+1,updated_at=now();
  return;
 end if;
 insert into financial_party_summaries as a(participant_id,merchant_scope_id,currency,purpose,gross_collected_minor,gross_refunded_minor,creator_recognized_minor,commission_allocated_minor,unresolved_minor)
 values(p,p12_merchant(),'INR',k,gross,refund,share,fee,recovery)
 on conflict(participant_id,merchant_scope_id,currency,purpose) do update set
 gross_collected_minor=a.gross_collected_minor+gross,gross_refunded_minor=a.gross_refunded_minor+refund,creator_recognized_minor=a.creator_recognized_minor+share,
 commission_allocated_minor=a.commission_allocated_minor+fee,unresolved_minor=a.unresolved_minor+recovery,revision=a.revision+1,updated_at=now();
 insert into financial_history_items(participant_id,visibility_kind,source_kind,source_ref,occurred_at,safe_status,amount_minor,currency)
 values(p,'owner',k,src,now(),case when refund>0 or share<0 then 'verified refund' when k='earnings' then 'allocated' else 'verified collection' end,
 case when k='earnings' then abs(share) else gross+refund end,'INR');
end$$;

create function ccb_private.p14_reverse(e uuid,v jsonb) returns text language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare m uuid:=p12_merchant(); r refund_requests%rowtype; i provider_refund_intents%rowtype; h payment_refund_heads%rowtype; a campaign_allocation_heads%rowtype;
 o campaign_payment_obligations%rowtype; amount bigint:=(v->>'amount')::bigint; fee bigint; share bigint; recovery bigint; prior uuid; j uuid; src uuid; ref text:=v->>'payment';
begin
 select * into strict i from provider_refund_intents where merchant_scope_id=m and merchant_refund_ref=v->>'reference' for update;
 select * into strict r from refund_requests where id=i.refund_id for update;
 select * into strict a from campaign_allocation_heads where applied_collection_id=r.collection_id for update;
 select * into strict o from campaign_payment_obligations where id=a.obligation_id;
 select * into strict h from payment_refund_heads where collection_id=r.collection_id for update;
 insert into refund_observations(intent_id,collection_id,evidence_id,provider_refund_ref,provider_state,observed_minor,currency,recorded_at)
 values(i.id,r.collection_id,e,ref,v->>'status',amount,'INR',now());
 if amount<>r.requested_minor or v->>'collection' is distinct from r.collection_id::text or v->>'owner' is distinct from o.payer_participant_id::text or v->>'beneficiary' is distinct from o.creator_participant_id::text then
  perform p14_case(e,'refund-mismatch',r.requested_minor,amount);return 'review';end if;
 if exists(select from verified_refunds where merchant_scope_id=m and provider_refund_identity=ref and request_id=r.id) then return 'duplicate';end if;
 if r.state<>'execution-pending' or v->>'status'<>'success' or exists(select from verified_refunds where merchant_scope_id=m and provider_refund_identity=ref) then
  perform p14_case(e,'refund-review',r.requested_minor,amount);return 'review';end if;
 update refund_reservations set state='consumed',consumed_at=now() where refund_id=r.id and state='reserved' and amount_minor=amount;
 if not found then raise exception 'reservation required';end if;
 insert into verified_refunds(collection_id,request_id,merchant_scope_id,provider_refund_identity,verified_evidence_id,amount_minor,currency)
 values(r.collection_id,r.id,m,ref,e,amount,'INR') returning id into src;
 -- E10 cumulative rounding, with the exact residual assigned to the Creator.
 fee:=floor((h.verified_refunded_minor::numeric+amount)*a.allocated_commission_minor/h.eligible_minor)-floor(h.verified_refunded_minor::numeric*a.allocated_commission_minor/h.eligible_minor);
 share:=amount-fee;
 recovery:=greatest(0,share-greatest(0,a.recognized_creator_minor-a.settled_minor-a.reversed_creator_minor));
 select id into strict prior from finance_journal_transactions where source_ref=r.collection_id and source_kind='campaign' and merchant_scope_id=m;
 j:=p14_post(src,'refund',amount,o.creator_participant_id,share,fee,recovery,prior);
 insert into financial_adjustments(collection_id,verified_refund_id,adjustment_kind,policy_version,creator_reversal_minor,commission_reversal_minor,unallocated_reversal_minor,recovery_minor,journal_transaction_id)
 values(r.collection_id,src,'refund',r.policy_version,share,fee,0,recovery,j);
 update campaign_allocation_heads set reversed_creator_minor=reversed_creator_minor+share,reversed_commission_minor=reversed_commission_minor+fee,unresolved_recovery_minor=unresolved_recovery_minor+recovery,revision=revision+1 where obligation_id=o.id;
 update refund_requests set state='verified',updated_at=now(),revision=revision+1 where id=r.id;
 update provider_refund_intents set state='verified',provider_refund_ref=ref,revision=revision+1 where id=i.id;
 perform p14_summary(o.payer_participant_id,'campaign',src,0,amount,0,-fee,0);
 perform p14_summary(o.creator_participant_id,'earnings',src,0,0,-share,0,recovery);
 perform p14_summary(null,'campaign',src,0,amount,0,-fee,0);
 if recovery>0 then perform p14_case(src,'unresolved-recovery',recovery,0);end if;
 return 'refunded';
end $$;

create unique index p14_delivery_identity on ccb_private.provider_evidence(merchant_scope_id,provider_event_ref) where evidence_kind='fictional' and signature_outcome='valid';
create function ccb_private.p14_evidence(v jsonb,digest text) returns text language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare m uuid:=p12_merchant(); k text:=v->>'kind'; ref text:=v->>'reference'; pay text:=v->>'payment'; state_ text:=v->>'status'; amt bigint:=(v->>'amount')::bigint;
 event_ref text:=v->>'event'; e uuid; a subscriptions%rowtype; terms subscription_purchase_terms%rowtype; z payment_orders%rowtype;
 x campaign_payment_obligations%rowtype; f campaign_financial_terms%rowtype; tm timestamptz; start_ timestamptz; end_ timestamptz; ix int; span int; expected bigint;
 owner_ uuid; why text; att payment_attempts%rowtype; col uuid; cyc uuid; previous subscription_entitlement_heads%rowtype; next_status text;
begin
 if m is null or p14_service() is null or v->>'merchant' is distinct from 'ccb-controlled-v1' or v->>'environment' is distinct from 'internal_test'
 or event_ref is null or ref is null or k is null or state_ is null or k not in ('mandate','subscription','campaign','refund','settlement','split') then raise insufficient_privilege;end if;
 insert into provider_evidence(merchant_scope_id,evidence_kind,endpoint_or_webhook_type,api_version,provider_event_ref,raw_digest,signature_outcome,verification_outcome,received_at,normalized_at)
 values(m,'fictional',k,'2025-01-01',event_ref,digest,'valid',case when v->>'verified'='true' then 'fixture' else 'unconfirmed' end,now(),now())
 on conflict do nothing returning id into e;
 if e is null then
  if exists(select from provider_evidence where merchant_scope_id=m and raw_digest=digest and provider_event_ref=event_ref) then return 'duplicate';end if;
  perform p14_case(m,'delivery-conflict-'||digest,null,null);return 'review';
 end if;
 if v->>'verified' is distinct from 'true' or v->>'currency' is distinct from 'INR' or k in ('settlement','split') then
  perform p14_case(e,case when k in ('settlement','split') then k||'-discrepancy' when v->>'currency'<>'INR' then 'currency' else 'missing-or-conflicting-evidence' end,null,null);
  return 'review';
 end if;
 if k='refund' then return p14_reverse(e,v);end if;
 if k in ('mandate','subscription') then
  select * into a from subscriptions where merchant_subscription_ref=ref and provider_merchant_scope_id=m for update;
  if not found then perform p14_case(e,'unmatched-subscription',null,amt);return 'review';end if;
  owner_:=a.participant_id;
  select * into strict terms from subscription_purchase_terms where subscription_id=a.id;
  expected:=terms.amount_minor;
  if v->>'owner' is distinct from owner_::text or v->>'offer' is distinct from terms.offer_key or v->>'version' is distinct from terms.offer_version::text or
   v->>'provider' is null or (a.provider_subscription_ref is not null and v->>'provider'<>a.provider_subscription_ref) then
   perform p14_case(e,'subscription-binding',expected,amt);return 'review';end if;
  select * into strict previous from subscription_entitlement_heads where participant_id=owner_ and purpose='workspace' for update;
  if k='mandate' then
   tm:=(v->>'anchor')::timestamptz;
   if a.closed_at is not null or a.id is distinct from previous.current_subscription_id or state_ not in ('authorized','cancelled')
   or (state_='authorized' and (tm is null or a.anchor_at is not null and tm<>a.anchor_at or a.commitment_state='cancellation-requested'))
   then perform p14_case(e,'mandate-conflict',null,null);return 'review';end if;
   insert into subscription_mandate_observations(subscription_id,provider_evidence_id,observed_state,normalized_state,retrieved_at,schedule_anchor_at,verification_outcome)
   values(a.id,e,state_,state_,now(),tm,'matched');
   update subscriptions set provider_subscription_ref=v->>'provider',mandate_state=state_,commitment_state=state_,checkout_state='complete',
    closed_at=case when state_='cancelled' then now() end,anchor_at=coalesce(anchor_at,tm),revision=revision+1 where id=a.id;
   update subscription_checkout_attempts set state='complete',completed_at=now(),revision=revision+1 where subscription_id=a.id;
   if state_='cancelled' then
    update subscription_entitlement_heads set status=case when status='active' then 'scheduled-cancellation' else 'expired' end,revision=revision+1,updated_at=now()
     where current_subscription_id=a.id and status in ('active','pending');
   end if;
   perform p14_event('mandate',a.id,e,null,p14_service());
   return state_;
  end if;
  ix:=(v->>'cycle')::int;
  if a.mandate_state<>'authorized' or a.closed_at is not null or a.anchor_at is null or a.id is distinct from previous.current_subscription_id or previous.status in ('suspended','revoked','unknown')
   or ix is null or ix not between 0 and 2399 or v->>'purpose' is distinct from 'charge' then why:='ineligible-cycle';
  else
   span:=terms.interval_count*case when terms.interval_unit='year' then 12 else 1 end;
   start_:=((a.anchor_at at time zone 'UTC')+make_interval(months=>ix*span)) at time zone 'UTC';
   end_:=((a.anchor_at at time zone 'UTC')+make_interval(months=>(ix+1)*span)) at time zone 'UTC';
   if (v->>'scheduled')::timestamptz is distinct from start_ or exists(select from subscription_funded_cycles where subscription_id=a.id and cycle_index=ix)
    then why:='conflicting-cycle';end if;
  end if;
 else
  select * into z from payment_orders where merchant_scope_id=m and merchant_order_ref=ref and purpose='campaign' for update;
  if not found then perform p14_case(e,'unmatched-order',null,amt);return 'review';end if;
  select b.* into strict x from campaign_payment_obligations b join campaign_payment_requests r on r.obligation_id=b.id
   join campaign_checkout_links l on l.request_id=r.id where l.order_id=z.id for update of b;
  select * into strict f from campaign_financial_terms where obligation_id=x.id;
  owner_:=x.payer_participant_id; expected:=f.payer_total_minor;
  if v->>'owner' is distinct from owner_::text or v->>'beneficiary' is distinct from x.creator_participant_id::text or v->>'purpose' is distinct from 'campaign'
   or z.expected_amount_minor<>expected or z.payer_participant_id<>owner_ or v->>'obligation' is distinct from x.id::text
   then why:='campaign-binding';
  elsif exists(select from collection_applications where campaign_obligation_id=x.id and application_state='applied') then why:='excess-collection';end if;
 end if;
 if amt is null or amt<=0 or pay is null or state_ not in ('success','failed','pending') then perform p14_case(e,'invalid-payment',expected,amt);return 'review';end if;
 if amt<>expected then why:='amount-mismatch';end if;
 insert into payment_attempts(merchant_scope_id,provider_payment_ref,order_id,payment_kind,normalized_state,amount_minor,currency,first_seen_at,evidence_id)
 values(m,pay,z.id,k,state_,amt,'INR',now(),e) on conflict do nothing;
 select * into strict att from payment_attempts where merchant_scope_id=m and provider_payment_ref=pay for update;
 insert into payment_attempt_observations(attempt_id,evidence_id,normalized_state,amount_minor,currency) values(att.id,e,state_,amt,'INR');
 if att.order_id is distinct from z.id or att.amount_minor<>amt or att.payment_kind<>k or exists(select from subscription_payment_links where payment_id=att.id and
 (subscription_id<>a.id or expected_cycle_index is distinct from ix or purpose is distinct from v->>'purpose')) then perform p14_case(e,'payment-conflict',expected,amt);return 'review';end if;
 if exists(select from verified_collections where attempt_id=att.id) then
  if state_<>'success' then perform p14_case(e,'conflicting-state',expected,amt);return 'review';end if;
  return 'duplicate';
 end if;
 if k='subscription' then
  insert into subscription_payment_links(payment_id,subscription_id,purpose,merchant_payment_ref,scheduled_at,expected_cycle_index,qualification_state,reason_code)
  values(att.id,a.id,case when v->>'purpose' in ('authorization','charge') then v->>'purpose' else 'unknown' end,pay,start_,ix,coalesce(why,case when state_='success' then 'qualified' else state_ end),why)
  on conflict(payment_id) do update set qualification_state=excluded.qualification_state,reason_code=excluded.reason_code where subscription_payment_links.qualification_state<>'qualified';
 end if;
 if state_<>'success' then return state_;end if;
 update payment_attempts set normalized_state='success',revision=revision+1 where id=att.id and normalized_state<>'success';
 insert into verified_collections(attempt_id,merchant_scope_id,amount_minor,currency,verified_evidence_id,attribution_state)
 values(att.id,m,amt,'INR',e,case when why is null then 'applied' else 'unallocated' end) returning id into col;
 if why is not null then
  perform p14_post(col,'unallocated',amt,null,0,0,0);
  perform p14_summary(null,'unallocated',col,amt,0,0,0,0);
  perform p14_case(col,why,expected,amt); return 'unallocated';
 end if;
 if k='subscription' then
  insert into subscription_funded_cycles(subscription_id,cycle_index,funding_collection_id,purchase_terms_ref,start_at,end_at,allocation_evidence_id,allocated_at)
  values(a.id,ix,col,a.id,start_,end_,e,now()) returning id into cyc;
  update subscriptions set next_cycle_index=greatest(next_cycle_index,ix+1),revision=revision+1 where id=a.id;
  if previous.valid_until is null or end_>previous.valid_until then
   update subscription_entitlement_heads set status='active',valid_from=start_,valid_until=end_,effective_plan_id=terms.plan_id,coverage_revision=coverage_revision+1,revision=revision+1,updated_at=now()
    where current_subscription_id=a.id;
   insert into subscription_transitions(participant_id,subscription_id,prior_revision,resulting_revision,previous_status,next_status,source_evidence_ref,reason_code,policy_version,actor_ref,occurred_at)
    values(owner_,a.id,previous.revision,previous.revision+1,previous.status,'active',e,'funded',previous.policy_version,p14_service(),now());
  end if;
 else
  insert into campaign_allocation_heads(obligation_id,applied_collection_id,recognized_creator_minor,allocated_commission_minor)
   values(x.id,col,f.creator_allocation_minor,f.commission_minor);
  insert into payment_refund_heads(collection_id,eligible_minor) values(col,amt);
  update payment_orders set state='collected',revision=revision+1 where id=z.id;
  update campaign_payment_requests set state='funded',revision=revision+1 where id=(select request_id from campaign_checkout_links where order_id=z.id);
  perform p14_summary(x.creator_participant_id,'earnings',col,0,0,f.creator_allocation_minor,0,0);
 end if;
 insert into collection_applications(collection_id,purpose,campaign_obligation_id,funded_cycle_ref,application_state,allocated_at,evidence_id)
 values(col,k,x.id,cyc,'applied',now(),e);
 perform p14_post(col,k,amt,x.creator_participant_id,coalesce(f.creator_allocation_minor,0),coalesce(f.commission_minor,0),0);
 perform p14_summary(owner_,k,col,amt,0,0,coalesce(f.commission_minor,0),0);
 perform p14_summary(null,k,col,amt,0,0,coalesce(f.commission_minor,0),0);
 return 'applied';
end $$;

-- The installed general finance runtime has broader table rights. Isolate this worker.
create role ccb_p14_controlled nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema ccb_private to ccb_p14_controlled;
grant ccb_p14_controlled to current_user with inherit false, set true;
-- Explicit capability allowlist. The financial runtime is a non-login worker role.
do $$declare f record;
begin
 for f in select oid::regprocedure as fn,proname from pg_proc where pronamespace='ccb_private'::regnamespace and proname ~ '^p1[234]_' loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile,ccb_finance_runtime',f.fn);
  if f.proname in ('p12_scope','p14_read','p14_admin') then execute format('grant execute on function %s to ccb_workspace_runtime',f.fn);end if;
  if f.proname in ('p13_command','p14_decide','p12_scope') then execute format('grant execute on function %s to ccb_p02_profile',f.fn);end if;
  if f.proname in ('p14_claim','p14_finish','p14_evidence') then execute format('grant execute on function %s to ccb_p14_controlled',f.fn);end if;
 end loop;
end$$;

