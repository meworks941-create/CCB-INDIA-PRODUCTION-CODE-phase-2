-- The installer compiles p15_catalog from the E11 policy literal before execution.
do $$begin
 if ccb_private.p12_merchant() is null or exists(select from ccb_private.deployment_state where external_delivery_enabled or advertising_enabled or instagram_publishing_enabled)
 then raise insufficient_privilege;end if;
end$$;
insert into ccb_private.service_principals(service_key,environment_key,status,permission_profile) values('p15-internal','internal_test','active','event-worker');
create function ccb_private.p15_service() returns uuid language sql stable security definer set search_path='' as $$
 select id from ccb_private.service_principals where service_key='p15-internal' and environment_key='internal_test' and status='active' and revoked_at is null
 and permission_profile='event-worker' and ccb_private.p12_merchant() is not null and exists(select from ccb_private.deployment_state where singleton and not(external_delivery_enabled or advertising_enabled or instagram_publishing_enabled))
$$;
create function ccb_private.p15_catalog(k text) returns jsonb language sql immutable set search_path='' as $$
 select $catalog$__E11_POLICY__$catalog$::jsonb->k
$$;
create index p15_group on ccb_private.notifications(scope_id,group_key,latest_at desc) where group_key is not null;
create index p15_backlog on ccb_private.background_jobs(updated_at desc,id) where state<>'succeeded';
create index p15_attempt_end on ccb_private.job_attempts(ended_at) where ended_at is not null;
create index p15_sync_end on ccb_private.instagram_sync_runs(finished_at) where finished_at is not null;
create index p15_review_due on ccb_private.collaboration_reviews(release_eligible_at,id) where published_at is null;
create index p15_reminder_lookup on ccb_private.reminders(source_kind,source_ref,rule_key,source_revision);
create function ccb_private.p15_emit(k text,src text,r uuid,rev bigint,p uuid,op uuid,actor uuid default null,cause uuid default null) returns void language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
begin
 if r is null or op is null or p15_catalog(k) is null then raise exception 'missing notification source';end if;
 insert into domain_events(kind,schema_version,source_kind,source_ref,source_revision,occurrence_key,actor_account_id,service_id,participant_id,occurred_at,correlation_id,causation_event_id,safe_payload,payload_digest,operation_ref)
 values(k,'e11.1',src,r,rev,op::text,actor,case when actor is null then p15_service() end,p,clock_timestamp(),op,cause,'{}',command_digest('{}'),op)
 on conflict(kind,source_kind,source_ref,occurrence_key) do nothing;
end$$;

-- Bridge effects already recorded by finance. No financial operation is performed by a notification.
create function ccb_private.p15_finance() returns trigger language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare o campaign_payment_obligations%rowtype; r uuid; k text; q refund_requests%rowtype; x uuid:=new.source_ref;
begin
 if new.kind in ('finance.campaign','finance.order','finance.settlement','finance.split-confirmed') then
  select b.* into o from campaign_payment_obligations b where b.id=case new.kind
   when 'finance.campaign' then (select campaign_obligation_id from collection_applications where collection_id=x)
   when 'finance.order' then (select a.obligation_id from campaign_checkout_links l join campaign_payment_requests a on a.id=l.request_id where l.order_id=x)
   when 'finance.settlement' then (select i.obligation_id from settlement_allocations a join split_instructions i on i.id=a.split_instruction_id where a.settlement_observation_id=x)
   else (select obligation_id from split_instructions where id=x) end;
  if o.id is not null then
   if new.kind='finance.campaign' then perform p15_emit('payment-collected','obligation',o.id,o.revision,o.payer_participant_id,new.correlation_id,new.actor_account_id,new.id);end if;
   k:=case new.kind when 'finance.campaign' then 'creator-earnings-recognized' when 'finance.order' then 'payment-requested' when 'finance.settlement' then 'settlement-completed' else 'split-confirmed' end;
   perform p15_emit(k,'obligation',o.id,o.revision,case when k='payment-requested' then o.payer_participant_id else o.creator_participant_id end,new.correlation_id,new.actor_account_id,new.id);
  end if;
 elsif new.kind in ('finance.refund','finance.approve','finance.reject') then
  select * into q from refund_requests where id=x;
  if not found then select * into q from refund_requests where id=(select request_id from verified_refunds where id=x);end if;
  if q.id is not null then
   k:=case new.kind when 'finance.approve' then 'refund-approved' when 'finance.reject' then 'refund-rejected' when 'finance.refund' then case when q.id=x then 'refund-requested' else 'refund-completed' end end;
   perform p15_emit(k,'refund',q.id,q.revision,q.requester_participant_id,new.correlation_id,new.actor_account_id,new.id);
  end if;
 elsif new.kind='finance.discrepancy' then perform p15_emit('finance-case','finance-case',x,1,null,new.correlation_id,null,new.id);
 elsif new.kind='finance.mandate' then
  perform p15_emit('billing-cancelled','subscription',id,revision,participant_id,new.correlation_id,null,new.id) from subscriptions where id=x and mandate_state='cancelled';
 elsif new.kind='finance.subscription' then
  perform p15_emit(case when f.cycle_index=0 then 'billing-activated' else 'billing-renewed' end,'subscription',s.id,s.revision,s.participant_id,new.correlation_id,null,new.id)
   from subscription_funded_cycles f join subscriptions s on s.id=f.subscription_id where f.funding_collection_id=x;
 end if;
 return new;
end$$;
create trigger p15_finance after insert on ccb_private.domain_events for each row when (new.kind like 'finance.%') execute function ccb_private.p15_finance();
create function ccb_private.p15_changes() returns trigger language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
begin
 case tg_table_name
 when 'access_request_decisions' then
  perform p15_emit(case when new.previous_status is null then 'access-requested' else 'access-updated' end,'access-request',new.request_id,new.revision,r.organization_id,new.operation_id,new.actor_account_id)
   from organization_access_requests r where r.id=new.request_id;
 when 'moderation_restrictions' then
  perform p15_emit('restriction-updated','restriction',new.id,case when new.reversed_at is null then 1 else 2 end,new.subject_participant_id,coalesce(new.reversed_by_command_id,new.issuing_command_id),current_account_id());
 when 'subscription_payment_links' then
  if new.qualification_state not in ('qualified','pending') then
   perform p15_emit(case when new.qualification_state='failed' then 'billing-failed' else 'billing-reconciliation' end,'subscription',s.id,s.revision,s.participant_id,new.payment_id)
   from subscriptions s where s.id=new.subscription_id;
  end if;
 when 'payment_attempt_observations' then
  if new.normalized_state='failed' then
   perform p15_emit('payment-failed','obligation',b.id,b.revision,b.payer_participant_id,new.evidence_id) from payment_attempts a join campaign_checkout_links l on a.order_id=l.order_id
   join campaign_payment_requests q on q.id=l.request_id join campaign_payment_obligations b on b.id=q.obligation_id where a.id=new.attempt_id;
  end if;
 when 'refund_observations' then
  if new.provider_state='failed' then
   perform p15_emit('refund-failed','refund',q.id,q.revision,q.requester_participant_id,new.evidence_id) from provider_refund_intents i join refund_requests q on q.id=i.refund_id where i.id=new.intent_id;
  end if;
 when 'settlement_observations' then
  if new.state<>'verified' then
   perform p15_emit('settlement-updated','obligation',i.obligation_id,i.revision,b.creator_participant_id,new.evidence_id)
   from settlement_allocations l join split_instructions i on i.id=l.split_instruction_id join creator_vendor_bindings b on b.id=i.vendor_binding_id where l.settlement_observation_id=new.id;
  end if;
 when 'verified_collections' then
  if new.attribution_state='unallocated' then
   perform p15_emit('payment-reconciliation','obligation',b.id,b.revision,b.payer_participant_id,new.id) from payment_attempts a join campaign_checkout_links l on a.order_id=l.order_id
   join campaign_payment_requests q on q.id=l.request_id join campaign_payment_obligations b on b.id=q.obligation_id where a.id=new.attempt_id;
  end if;
 end case;
 return new;
end$$;
do $$declare t text;begin
 foreach t in array array['access_request_decisions','moderation_restrictions','subscription_payment_links','payment_attempt_observations','refund_observations','settlement_observations','verified_collections'] loop
 execute format('create trigger p15_changes after insert %s on ccb_private.%I for each row execute function ccb_private.p15_changes()',case when t in ('moderation_restrictions','subscription_payment_links') then 'or update' else '' end,t);
 end loop;
end$$;

create function ccb_private.p15_targets(e ccb_private.domain_events) returns table(k text,src text,r uuid,p uuid,only_account uuid,permission text)
language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare w collaborations%rowtype; left_ uuid; right_ uuid;
begin
 k:=e.kind;src:=e.source_kind;r:=e.source_ref;
 if src='case' then
  if k='case-audit' then return;end if;
  src:='moderation-case';
  if k in ('report-submitted','information-received') then
   permission:='moderation.review';k:='moderation-case';return next;permission:=null;
  end if;
  k:=case when e.kind='report-submitted' then 'report-received' else 'report-updated' end;
  select reporter_participant_id,reporter_account_id into p,only_account from moderation_cases where id=r;
 elsif p15_catalog(k) is null then return;
 elsif k='access-requested' then permission:='access.review';
 elsif k='finance-case' then permission:='finance.reconcile';
 elsif src='relationship' or src='conversation' then
  select t.left_participant_id,t.right_participant_id into left_,right_ from participant_relationships t where t.id=case when src='relationship' then r else (select relationship_id from conversations where id=r) end
   and ((k='connection-request' and t.state='pending' and t.revision=e.source_revision) or (k<>'connection-request' and t.state='accepted'))
   and no_pair_block(t.left_participant_id,t.right_participant_id) and social_allowed(t.left_participant_id) and social_allowed(t.right_participant_id);
  p:=case e.participant_id when left_ then right_ when right_ then left_ end;
 elsif src='application' then
  select case when k='application-received' then c.owner_participant_id else a.creator_participant_id end into p
  from campaign_applications a join campaigns c on c.id=a.campaign_id where a.id=r and no_pair_block(a.creator_participant_id,c.owner_participant_id);
 elsif src='campaign' then
  for p in select distinct creator_participant_id from collaborations where campaign_id=r and source_kind='platform' and no_pair_block(creator_participant_id,commercial_owner_participant_id) loop return next;end loop;return;
 elsif src in ('collaboration','negotiation','deliverable') then
  select * into w from collaborations where id=case src when 'collaboration' then r when 'negotiation' then (select collaboration_id from collaboration_negotiations where id=r) else (select collaboration_id from collaboration_deliverables where id=r) end and source_kind='platform';
  if w.id is null or not no_pair_block(w.creator_participant_id,w.commercial_owner_participant_id) then return;end if;
  if k in ('agreement-accepted','collaboration-completed') then p:=w.creator_participant_id;return next;p:=w.commercial_owner_participant_id;
  elsif k in ('deliverable-submitted','publication-recorded') then p:=w.commercial_owner_participant_id;
  elsif k in ('revision-requested','content-approved') then p:=w.creator_participant_id;
  elsif k in ('negotiation-due','deliverable-due') then p:=e.participant_id;
  else p:=case when e.participant_id=w.creator_participant_id then w.commercial_owner_participant_id else w.creator_participant_id end;end if;
 elsif src='review' then select subject_participant_id into p from collaboration_reviews where id=r and published_at is not null;
 elsif k='obligation-created' then select creator_participant_id into p from campaign_payment_obligations where id=r;
 elsif k='access-updated' then select organization_id,applicant_account_id into p,only_account from organization_access_requests where id=r;
 else p:=e.participant_id;
 end if;
 if p is not null or permission is not null then return next;end if;
end$$;
create function ccb_private.p15_scope(ac uuid,p uuid,adm text) returns uuid language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare sid uuid; g bigint:=1;
begin
 if adm is not null then
  select max(rownum) into g from (select row_number() over(order by q.granted_at,q.id) rownum from admin_permission_grants q join admin_principals a on a.id=q.admin_id where a.account_id=ac and q.permission_key=adm) t;
 elsif not exists(select from ccb_core.creator_accounts where participant_id=p and owner_account_id=ac) then
  select revision into g from ccb_core.organization_memberships where organization_id=p and account_id=ac and status='active' and revoked_at is null;
 end if;
 if g is null then return null;end if;
 insert into notification_scopes(account_id,participant_id,admin_scope_key,scope_generation) values(ac,p,adm,g) on conflict do nothing;
 select id into sid from notification_scopes where account_id=ac and participant_id is not distinct from p and admin_scope_key is not distinct from adm and scope_generation=g and retired_at is null;
 if sid is not null then insert into notification_scope_heads(scope_id,last_changed_at) values(sid,now()) on conflict do nothing;end if;
 return sid;
end$$;

create function ccb_private.p15_notify(e ccb_private.domain_events) returns int language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare t record; ac uuid; sid uuid; a uuid; cfg jsonb; receipt uuid; nid uuid; seq bigint; group_ text; tm timestamptz:=clock_timestamp(); expire timestamptz; reason text; n int:=0;
begin
 for t in select * from p15_targets(e) order by p,k loop
  cfg:=p15_catalog(t.k);
  if cfg is null then continue;end if;
  expire:=e.occurred_at+make_interval(days=>(cfg->>'days')::int);
  if cfg->>'resource'='reminder' then select least(expire,expires_at) into expire from reminders where id=e.operation_ref and state='issued';end if;
  for ac in
   select id from ccb_core.app_accounts x where x.status='active' and x.auth_user_id is not null and (t.only_account is null or t.only_account=x.id)
    and (exists(select from ccb_core.creator_accounts ca where ca.participant_id=t.p and ca.owner_account_id=x.id)
     or exists(select from ccb_core.organization_memberships m where m.organization_id=t.p and m.account_id=x.id and m.status='active' and m.revoked_at is null
      and m.created_at<=e.occurred_at and (cfg->>'category' not in ('billing','payments') or m.role='owner'))
     or exists(select from admin_principals u join admin_permission_grants g on g.admin_id=u.id where u.account_id=x.id and u.status='active' and u.revoked_at is null and g.permission_key=t.permission and g.revoked_at is null and g.granted_at<=e.occurred_at and (g.expires_at is null or g.expires_at>tm)))
    order by x.id
  loop
   sid:=p15_scope(ac,t.p,t.permission);
   if sid is null then continue;end if;
   select next_sequence into strict seq from notification_scope_heads where scope_id=sid for update;
   reason:=case when expire is null or expire<=tm then 'expired' when exists(select from notification_preferences where scope_id=sid and category_key=cfg->>'category' and not enabled) then 'disabled' else 'delivered' end;
   if exists(select from event_consumer_receipts where event_id=e.id and consumer_key='in-app-notifications' and recipient_scope_id=sid and effect_kind=t.k) then continue;end if;
   if reason<>'delivered' then
    insert into event_consumer_receipts(event_id,consumer_key,recipient_scope_id,effect_kind,policy_version,event_digest,outcome)
    values(e.id,'in-app-notifications',sid,t.k,'e11.1',e.payload_digest,reason);
    continue;
   end if;
   nid:=null;group_:=null;
   if t.k='message-received' then
    group_:=t.r::text||':'||floor(extract(epoch from e.occurred_at)/(60*(cfg->>'groupMinutes')::int))::text;
    select id into nid from notifications where scope_id=sid and group_key=group_ and kind=t.k and expires_at>tm
     and abs(extract(epoch from latest_at-e.occurred_at))<60*(cfg->>'groupMinutes')::int
     order by latest_at desc limit 1 for update;
   end if;
   if nid is null then
    insert into notifications(scope_id,kind,category,priority,policy_version,template_version,first_event_id,latest_event_id,source_kind,source_ref,destination_key,safe_parameters,first_created_at,latest_at,sort_sequence,expires_at,group_key,visibility_state)
    values(sid,t.k,cfg->>'category',cfg->>'priority','e11.1','1',e.id,e.id,t.src,t.r,case when t.src='refund' then 'Campaign Payments' else cfg->>'destination' end,'{}',e.occurred_at,e.occurred_at,seq,expire,group_,'visible') returning id into nid;
   else
    update notifications set event_count=event_count+1,latest_event_id=case when latest_at<=e.occurred_at then e.id else latest_event_id end,latest_at=greatest(latest_at,e.occurred_at),expires_at=greatest(expires_at,expire),
     sort_sequence=seq,read_at=null,revision=revision+1 where id=nid;
   end if;
   insert into event_consumer_receipts(event_id,consumer_key,recipient_scope_id,effect_kind,policy_version,event_digest,outcome,notification_id)
   values(e.id,'in-app-notifications',sid,t.k,'e11.1',e.payload_digest,reason,nid);
   update notification_scope_heads set next_sequence=seq+1,content_revision=content_revision+1,last_changed_at=tm,unread_projection=null where scope_id=sid;
   perform p15_wake(ac);
   n:=n+1;
  end loop;
 end loop;
 return n;
end$$;
create function ccb_private.p15_wake(ac uuid) returns void language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare uid uuid;
begin
 select auth_user_id into uid from ccb_core.app_accounts where id=ac and status='active';
 if uid is not null then perform realtime.send('{}'::jsonb,'invalidate','ccb-network:'||uid::text,true);end if;
exception when others then null; -- the bounded fallback re-reads committed state
end$$;

-- E11 UTC instants. Date-only deliverables use the original agreement zone.
create function ccb_private.p15_due(src text,r uuid) returns table(rule text,audience uuid,rev bigint,anchor timestamptz,due timestamptz,expiry timestamptz)
language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
begin
 case src
 when 'deliverable' then
  rule:='deliverable-due';
  select c.creator_participant_id,d.revision,d.due_date::timestamp at time zone coalesce(o.timezone,'Asia/Kolkata') into audience,rev,anchor
  from collaboration_deliverables d join collaborations c on c.id=d.collaboration_id
  left join offer_deliverable_lines l on l.id=d.agreement_offer_line_id left join collaboration_offers o on o.id=l.offer_id
  where d.id=r and d.completed_at is null and d.state in ('pending','in-progress','changes-requested') and c.lifecycle not in ('cancelled','completed') and c.source_kind='platform';
  due:=anchor-interval '24 hours';expiry:=anchor+interval '24 hours';
 when 'negotiation' then
  rule:='negotiation-due';
  select case when c.creator_participant_id=o.proposer_participant_id then c.commercial_owner_participant_id else c.creator_participant_id end,n.revision,o.expires_at
   into audience,rev,anchor from collaboration_negotiations n join collaboration_offers o on n.current_offer_id=o.id join collaborations c on n.collaboration_id=c.id
   where n.id=r and n.state in ('offer-pending','counteroffer-pending','awaiting-confirmation') and c.lifecycle not in ('completed','cancelled');
  due:=anchor-interval '12 hours';expiry:=anchor;
 when 'obligation' then
  rule:='payment-due';
  select payer_participant_id,revision,due_at into audience,rev,anchor from campaign_payment_obligations where id=r and lifecycle='unpaid' and not exists(select from collection_applications where campaign_obligation_id=r and application_state='applied');
  due:=anchor;expiry:=anchor+interval '12 days';
 when 'subscription' then
  rule:='coverage-due';
  select participant_id,revision,valid_until into audience,rev,anchor from subscription_entitlement_heads where current_subscription_id=r and status in ('active','scheduled-cancellation')
  and exists(select from subscription_funded_cycles f where f.subscription_id=r and f.end_at=valid_until and not exists(select from subscription_coverage_adjustments ca where ca.cycle_id=f.id and ca.effective_at<=statement_timestamp()));
  due:=anchor-interval '72 hours';expiry:=anchor;
 when 'growth-action' then
  rule:='planning-due';
  select w.owner_id,g.revision,g.scheduled_start into audience,rev,anchor from growth_plan_actions g join weekly_growth_plans w on w.id=g.plan_id join instagram_accounts i on i.id=w.account_id and i.creator_participant_id=w.owner_id
   where g.id=r and g.status='planned' and i.state='connected' and w.status not in ('cancelled','archived') and g.completed_at is null;
  due:=anchor-interval '24 hours';expiry:=anchor+interval '24 hours';
 else return;
 end case;
 if anchor is not null and audience is not null then return next;end if;
end$$;
create function ccb_private.p15_schedule(src text,r uuid) returns void language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare d record; rem uuid; j uuid;
begin
 select * into d from p15_due(src,r);
 update reminders set state='cancelled',canceled_at=now(),updated_at=now() where source_kind=src and source_ref=r and state in ('scheduled','issued') and (source_revision is distinct from d.rev or d.anchor is distinct from anchor_at);
 if d.anchor is null or d.expiry<=now() then return;end if;
 insert into reminders(rule_key,rule_version,source_kind,source_ref,source_revision,audience_ref,anchor_at,due_at,expires_at,state,generation,occurrence_key)
 values(d.rule,'e11.1',src,r,d.rev,d.audience,d.anchor,d.due,d.expiry,'scheduled',d.rev,extract(epoch from d.anchor)::text) on conflict do nothing returning id into rem;
 if rem is null then return;end if;
 if src='subscription' then
  insert into background_jobs(job_type,work_ref,work_version,dedupe_key,payload_version,safe_payload,available_at,state,max_attempts)
  values('process-event',rem,d.rev,'expiry:'||rem::text,'coverage-end-1','{}',d.anchor,'scheduled',4);
 end if;
 insert into background_jobs(job_type,work_ref,work_version,dedupe_key,payload_version,safe_payload,available_at,state,max_attempts)
 values('evaluate-reminder',rem,d.rev,rem::text,'e11.1','{}',d.due,'scheduled',4) returning id into j;
 update reminders set job_id=j where id=rem;
end$$;
create function ccb_private.p15_timer() returns trigger language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
begin
 case tg_table_name
 when 'subscription_entitlement_heads' then
  if tg_op='UPDATE' and old.current_subscription_id is not null and old.current_subscription_id is distinct from new.current_subscription_id then perform p15_schedule('subscription',old.current_subscription_id);end if;
  if new.current_subscription_id is not null then perform p15_schedule('subscription',new.current_subscription_id);end if;
 when 'collection_applications' then if new.campaign_obligation_id is not null then perform p15_schedule('obligation',new.campaign_obligation_id);end if;
 when 'collaboration_reviews' then
  if new.published_at is null then
   insert into background_jobs(job_type,work_ref,work_version,dedupe_key,payload_version,safe_payload,available_at,state,max_attempts)
   values('process-event',new.id,new.revision,'review:'||new.id::text,'review-timeout-1','{}',new.release_eligible_at,'scheduled',5) on conflict do nothing;
  end if;
 else perform p15_schedule(tg_argv[0],new.id);
 end case;
 return new;
end$$;
create trigger p15_deliverable after insert or update on ccb_private.collaboration_deliverables for each row execute function ccb_private.p15_timer('deliverable');
create trigger p15_negotiation after insert or update on ccb_private.collaboration_negotiations for each row execute function ccb_private.p15_timer('negotiation');
create trigger p15_obligation after insert or update on ccb_private.campaign_payment_obligations for each row execute function ccb_private.p15_timer('obligation');
create trigger p15_growth after insert or update on ccb_private.growth_plan_actions for each row execute function ccb_private.p15_timer('growth-action');
create trigger p15_coverage after insert or update on ccb_private.subscription_entitlement_heads for each row execute function ccb_private.p15_timer();
create trigger p15_funding after insert on ccb_private.collection_applications for each row execute function ccb_private.p15_timer();
create trigger p15_review after insert on ccb_private.collaboration_reviews for each row execute function ccb_private.p15_timer();
insert into ccb_private.background_jobs(job_type,work_ref,work_version,dedupe_key,payload_version,safe_payload,available_at,state,max_attempts)
 select 'process-event',id,revision,'review:'||id::text,'review-timeout-1','{}',release_eligible_at,'scheduled',5 from ccb_private.collaboration_reviews where published_at is null on conflict do nothing;
select ccb_private.p15_schedule('deliverable',id) from ccb_private.collaboration_deliverables where completed_at is null;
select ccb_private.p15_schedule('negotiation',id) from ccb_private.collaboration_negotiations where state in ('offer-pending','counteroffer-pending','awaiting-confirmation');
select ccb_private.p15_schedule('obligation',id) from ccb_private.campaign_payment_obligations where due_at is not null;
select ccb_private.p15_schedule('growth-action',id) from ccb_private.growth_plan_actions where status='planned';
select ccb_private.p15_schedule('subscription',current_subscription_id) from ccb_private.subscription_entitlement_heads where current_subscription_id is not null;

create function ccb_private.p15_matches(rem uuid) returns boolean language sql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
 select exists(select from reminders q cross join lateral p15_due(q.source_kind,q.source_ref) d where q.id=rem and q.state in ('scheduled','issued') and q.rule_key=d.rule and q.source_revision=d.rev and q.anchor_at=d.anchor and q.audience_ref=d.audience and d.due<=statement_timestamp() and d.expiry>statement_timestamp())
$$;
create function ccb_private.p15_timeout(r uuid) returns void language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare w collaborations%rowtype; q collaboration_reviews%rowtype;
begin
 select * into w from collaborations where id=(select collaboration_id from collaboration_reviews where id=r) and source_kind='platform' and lifecycle='completed' and completed_at+interval '14 days'<=statement_timestamp() for update;
 if not found then return;end if;
 update collaboration_reviews b set published_at=statement_timestamp(),revision=b.revision+1 where b.id=r and b.published_at is null and b.release_policy_version='E04-provisional-14d' and b.release_eligible_at<=statement_timestamp()
  and b.author_participant_id in(w.creator_participant_id,w.commercial_owner_participant_id) and b.subject_participant_id in(w.creator_participant_id,w.commercial_owner_participant_id)
  and exists(select from domain_events where id=b.completion_event_id and source_ref=w.id and kind='collaboration-completed' and source_kind='collaboration')
  and not exists(select from moderation_restrictions where review_id=b.id and reversed_at is null and effective_at<=statement_timestamp()) returning * into q;
 if found then perform p15_emit('review-published','review',r,q.revision,q.subject_participant_id,r,null,q.completion_event_id);end if;
end$$;

-- Same predicate for list, count, navigation and mutation.
create function ccb_private.p15_visible(n ccb_private.notifications,sid uuid) returns boolean language sql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
 select n.scope_id=sid and (notification_is_visible(n.id,sid) or (n.kind='campaign-updated' and n.source_kind='collaboration' and n.visibility_state='visible' and n.expires_at>statement_timestamp() and owns_notification_scope(sid) and not exists(select from notification_preferences where scope_id=sid and category_key=n.category and not enabled)))
 and exists(select from notification_scopes s join domain_events e on e.id=n.latest_event_id cross join lateral p15_targets(e) t
  where s.id=sid and t.p=s.participant_id and t.k=n.kind and (t.only_account is null or t.only_account=s.account_id)
  and (n.kind not like '%-due' or p15_matches(e.operation_ref))
  and (n.category not in ('billing','payments') or p12_owner(s.participant_id))
  and (n.category not in ('campaign','intelligence','network') or workspace_test_access(s.participant_id)))
$$;
create function ccb_private.p15_current(p uuid) returns uuid language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare ac uuid:=current_account_id();sid uuid;
begin
 if not coalesce(can_enter_workspace(p) and is_current_member(p),false) then raise insufficient_privilege;end if;
 select s.id into sid from notification_scopes s where s.account_id=ac and s.participant_id=p and s.retired_at is null and
 (exists(select from ccb_core.creator_accounts where participant_id=p and owner_account_id=ac)
 or exists(select from ccb_core.organization_memberships where organization_id=p and account_id=ac and status='active' and revoked_at is null and revision=s.scope_generation))
 order by scope_generation desc limit 1;
 return sid;
end$$;
create function ccb_private.p15_inbox(p uuid,cat text,unread boolean,skip_count int,excluded text[] default '{}') returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare sid uuid:=p15_current(p);result jsonb;
begin
 if skip_count is null or skip_count not between 0 and 10000 or cat is null or length(cat)>32 or cardinality(excluded)>64 then raise insufficient_privilege;end if;
 with eligible as materialized (select id,kind,category,latest_at,sort_sequence,event_count,read_at from notifications n
  where n.scope_id=sid and n.visibility_state='visible' and n.expires_at>statement_timestamp() and not(n.destination_key=any(excluded)) and p15_visible(n,sid)),
 filtered as (select * from eligible where (cat='' or category=cat) and (not unread or read_at is null))
 select jsonb_build_object('count',(select count(*) from eligible where read_at is null),'total',(select count(*) from filtered),
 'watermark',coalesce((select next_sequence-1 from notification_scope_heads where scope_id=sid),0)::text,
 'rows',array(select jsonb_build_object('id',id,'kind',kind,'count',event_count,'created',latest_at,'read',read_at is not null,'seq',sort_sequence::text) from filtered order by sort_sequence desc limit 10 offset skip_count),
 'preferences',coalesce((select jsonb_object_agg(category_key,jsonb_build_object('value',enabled,'rev',revision::text)) from notification_preferences where scope_id=sid),'{}')) into result;
 return result;
end$$;
create function ccb_private.p15_update(p uuid,cmd text,item uuid,watermark bigint,cat text,enabled boolean,excluded text[]) returns text language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare sid uuid:=p15_current(p);ac uuid;dest text;head bigint;
begin
 ac:=lock_actor(p,false);
 if cmd='preference' then
  sid:=p15_scope(ac,p,null);
  perform ccb_api.set_notification_preference(sid,cat,enabled,watermark);
 else
  select next_sequence into strict head from notification_scope_heads where scope_id=sid for update;
  if watermark is null or watermark<0 or watermark>=head or cmd not in ('read','unread','all','open') or cmd is null then raise insufficient_privilege;end if;
  if cmd='all' then
   update notifications n set read_at=now(),read_through_sequence=sort_sequence,revision=revision+1 where scope_id=sid and sort_sequence<=watermark and read_at is null and not(destination_key=any(excluded)) and p15_visible(n,sid);
  else
   update notifications n set read_at=case when cmd<>'unread' then now() end,read_through_sequence=case when cmd<>'unread' then sort_sequence end,revision=revision+1
    where id=item and scope_id=sid and sort_sequence=watermark and not(destination_key=any(excluded)) and p15_visible(n,sid) returning destination_key into strict dest;
  end if;
  update notification_scope_heads set content_revision=content_revision+1,last_changed_at=now(),unread_projection=null where scope_id=sid;
 end if;
 perform p15_wake(ac);
 return case when cmd='open' then dest end;
end$$;

create function ccb_private.p15_retention() returns jsonb language sql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
 select jsonb_build_object('dryRun',true,'limit',100,
 'expiredNotifications',(select count(*) from (select 1 from notifications where expires_at<=now() order by expires_at limit 100)a),
 'expiredCache',(select count(*) from (select 1 from analytics_feature_cache where expires_at<=now() order by expires_at limit 100)a),
 'providerObservationsOutsideWindow',(select count(*) from (select 1 from account_observations where collected_at<now()-interval '60 days' order by collected_at limit 100)a),
 'mediaOutsideWindow',(select count(*) from (select 1 from media_observation_sets where collected_at<now()-interval '60 days' order by collected_at limit 100)a),
 'endedAttempts',(select count(*) from (select 1 from job_attempts where ended_at is not null order by ended_at limit 100)a),
 'finishedSyncRuns',(select count(*) from (select 1 from instagram_sync_runs where finished_at is not null order by finished_at limit 100)a))
$$;
create function ccb_private.p15_worker(cmd text,job uuid default null,gen bigint default null,lim int default 12) returns jsonb language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare svc uuid:=p15_service();j background_jobs%rowtype;e domain_events%rowtype;rem reminders%rowtype;retry timestamptz;err text;result jsonb;effects int:=0;cnt int;
begin
 if svc is null or lim is null or lim not between 1 and 32 then raise insufficient_privilege;end if;
 if cmd='batch' then
  if lim>8 then raise insufficient_privilege;end if;
  select coalesce(jsonb_agg(p15_worker('process',id_,g_,1)),'[]') into result from (
   select z.job_id as id_,z.generation as g_ from claim_jobs(svc,array['process-event','evaluate-reminder'],lim,60) z
  ) b;
  return result;
 elsif cmd='dispatch' then
  cnt:=recover_expired_jobs(lim);
  -- Scheduled maintenance uses the installed process-event dispatcher and fenced claim contract.
  insert into background_jobs(job_type,work_ref,work_version,dedupe_key,payload_version,safe_payload,available_at,state,max_attempts)
  select 'process-event',svc,1,x||':'||date_trunc('hour',now() at time zone 'UTC')::text,x,'{}',now(),'pending',3 from unnest(array['cleanup','financial-reconciliation']) x on conflict do nothing;
  return jsonb_build_object('recovered',cnt,'queued',dispatch_event_outbox(lim));
 elsif cmd='claim' then
  select coalesce(jsonb_agg(jsonb_build_object('job',job_id,'gen',generation::text)),'[]') into result from claim_jobs(svc,array['process-event','evaluate-reminder'],lim,60);
  return result;
 elsif cmd='retention' then return p15_retention();
 end if;
 if gen is null then raise insufficient_privilege;end if;
 perform assert_live_job_claim(job,svc,gen);
 select * into strict j from background_jobs where id=job and job_type in ('process-event','evaluate-reminder');
 if cmd='beat' then
  update background_jobs set lease_until=clock_timestamp()+interval '60 seconds' where id=job and lease_until>clock_timestamp() and lease_until<clock_timestamp()+interval '30 seconds' and updated_at>clock_timestamp()-interval '4 minutes';
  return to_jsonb(found);
 elsif cmd='retry' then err:='transient';
 elsif cmd='process' then
  begin
   if j.job_type='evaluate-reminder' then
    select * into strict rem from reminders where id=j.work_ref and generation=j.work_version and job_id=job for update;
    if rem.state='scheduled' then
     if p15_matches(rem.id) then
      update reminders set state='issued',updated_at=now() where id=rem.id;
      perform p15_emit(rem.rule_key,rem.source_kind,rem.source_ref,rem.source_revision,rem.audience_ref,rem.id);
     else
      update reminders set state='cancelled',updated_at=now(),canceled_at=now() where id=rem.id;
     end if;
    end if;
   elsif j.payload_version='coverage-end-1' then
    select * into strict rem from reminders where id=j.work_ref;
    if exists(select from subscription_entitlement_heads h where h.current_subscription_id=rem.source_ref and h.revision=rem.source_revision and h.status in ('active','scheduled-cancellation') and h.valid_until=rem.anchor_at and h.valid_until<=statement_timestamp() for share) then
     perform p15_emit('billing-ended','subscription',rem.source_ref,rem.source_revision,rem.audience_ref,rem.id);
    end if;
   elsif j.payload_version='review-timeout-1' then perform p15_timeout(j.work_ref);
   elsif j.payload_version='cleanup' then result:=p15_retention();
   elsif j.payload_version='financial-reconciliation' then
    select jsonb_build_object('unresolved',(select count(*) from (select 1 from financial_reconciliation_cases where merchant_scope_id=p12_merchant() and resolved_at is null limit 100)a),
     'uncertain',(select count(*) from (select 1 from provider_operations where merchant_scope_id=p12_merchant() and state='uncertain' limit 100)b)) into result;
    update event_outbox set state='observed',dispatched_at=now() where id in (select id from event_outbox where consumer_key='internal-finance' and state='pending' and available_at<=now() order by available_at limit 100 for update skip locked);
   else
    select d.* into strict e from domain_events d join event_outbox o on o.event_id=d.id and o.enqueued_job_id=job and o.consumer_key='in-app-notifications' where d.id=j.work_ref;
    effects:=p15_notify(e);
   end if;
  exception when serialization_failure or deadlock_detected or lock_not_available then err:='transient';
   when others then err:='invalid-source';if current_setting('ccb.p15_verify',true)='yes' and session_user='postgres' then raise;end if;
  end;
 else raise insufficient_privilege;end if;
 if err='transient' then retry:=clock_timestamp()+make_interval(secs=>least(900,power(2,j.attempts)::int));end if;
 if not finish_job(job,svc,gen,err is null,err,retry) then raise exception 'lost lease' using errcode='40001';end if;
 return jsonb_build_object('ok',err is null,'failure',err,'effects',effects,'report',result);
end$$;

create function ccb_private.p15_admin_notices(perm text) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare g uuid:=current_admin_permission(perm);
begin
 if perm is null or perm not in ('finance.reconcile','access.review','moderation.review') or g is null then raise insufficient_privilege;end if;
 return (select coalesce(jsonb_agg(t),'[]') from (select n.kind,n.latest_at as created from notifications n join notification_scopes s on s.id=n.scope_id
 join admin_permission_grants a on a.id=g and a.granted_at<=n.first_created_at
 where s.account_id=current_account_id() and s.admin_scope_key=perm and s.retired_at is null and n.expires_at>statement_timestamp() and n.visibility_state='visible'
 and ((perm='finance.reconcile' and exists(select from financial_reconciliation_cases where id=n.source_ref and resolved_at is null and merchant_scope_id=p12_merchant()))
 or (perm='moderation.review' and exists(select from moderation_cases where id=n.source_ref and status not in ('resolved','dismissed')))
 or (perm='access.review' and exists(select from organization_access_requests where id=n.source_ref and status in ('pending','under-review'))))
 order by n.sort_sequence desc limit 10)t);
end$$;
create function ccb_private.p15_ops() returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
begin
 if current_admin_permission('events.inspect') is null or p15_service() is null then raise insufficient_privilege;end if;
 return jsonb_build_object('operate',current_admin_permission('events.replay') is not null,
 'health',array(select jsonb_build_object('state',state,'count',count(*),'oldest',min(available_at)) from background_jobs where state not in ('succeeded','cancelled') group by state),
 'retention',p15_retention(),
 'jobs',array(select jsonb_build_object('id',id,'type',case when payload_version in ('cleanup','financial-reconciliation','review-timeout-1') then payload_version else job_type end,
 'state',state,'due',available_at,'lease',lease_until,'attempts',attempts,'generation',generation::text,
 'failure',case when last_failure_code in ('invalid-source','transient','lease-expired','rate-limited','permission-denied') then last_failure_code when last_failure_code is not null then 'restricted' end,
 'eligible',job_type in ('process-event','evaluate-reminder') and payload_version in ('ccb-db-1','e11.1') and max_attempts<20)
 from background_jobs order by (state not in ('succeeded','cancelled')) desc,updated_at desc,id limit 50),
 'audit',array(select jsonb_build_object('action',outcome,'at',occurred_at,'reason',justification_code) from job_operator_actions order by occurred_at desc limit 30));
end$$;
create function ccb_private.p15_operate(job uuid,gen bigint,expected text,action text,reason text,op uuid) returns void language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare g uuid:=current_admin_permission('events.replay');a uuid;j background_jobs%rowtype;
begin
 if p15_service() is null or g is null or current_admin_permission('events.inspect') is null or reason is null or reason not in ('temporary-failure','source-corrected','superseded') or op is null then raise insufficient_privilege;end if;
 select admin_id into strict a from admin_permission_grants where id=g and revoked_at is null for share;
 select * into strict j from background_jobs where id=job and state=expected and generation=gen and job_type in ('process-event','evaluate-reminder') and payload_version in ('ccb-db-1','e11.1') for update;
 if action='replay' and j.state in ('terminal-failure','failed') and j.max_attempts<20 then
  update background_jobs set state='retry-scheduled',generation=gen+1,available_at=now(),updated_at=now(),completed_at=null,max_attempts=max_attempts+1 where id=job;
 elsif action='cancel' and j.state in ('scheduled','pending','retry-scheduled') and j.job_type='evaluate-reminder' and not p15_matches(j.work_ref) and exists(select from reminders where id=j.work_ref and (state='cancelled' or expires_at<=now())) then
  update background_jobs set state='cancelled',generation=gen+1,updated_at=now(),completed_at=now() where id=job;
 else raise insufficient_privilege;end if;
 insert into job_operator_actions(job_id,prior_generation,actor_admin_id,permission_grant_id,operation_id,justification_code,safe_reason,occurred_at,outcome,new_generation)
 values(job,gen,a,g,op,reason,reason,now(),action,gen+1);
end$$;
create index p15_provider_expiry on ccb_private.account_observations(collected_at);
create index p15_media_expiry on ccb_private.media_observation_sets(collected_at);
-- Keep the original P09 erasure and manual disconnection paths. Automatic age-only deletion needs policy approval.
do $patch$
declare src text:=pg_get_functiondef('ccb_private.p09_commit(uuid,bigint,uuid,jsonb)'::regprocedure); revised text;
begin
 revised:=replace(src,$before$if page->>'family'='profile' then$before$,$after$if false and page->>'family'='profile' then$after$);
 if revised=src then raise exception 'unexpected profile commit';end if;
 src:=revised;
 revised:=replace(src,$before$available_at=now()+make_interval(secs=>(case when failure='rate-limited' then 120 else 5 end)*power(2,attempts))$before$,
 $after$available_at=clock_timestamp()+make_interval(secs=>greatest(coalesce((page->>'retryAfter')::bigint,0),(case when failure='rate-limited' then 120 else 5 end)*power(2,attempts)))$after$);
 if revised=src then raise exception 'unexpected retry contract';end if;
 execute revised;
end$patch$;
create function ccb_private.p15_progress() returns trigger language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
begin
 perform p15_wake(c.owner_account_id) from instagram_connections x join instagram_accounts i on i.id=x.instagram_account_id join ccb_core.creator_accounts c on c.participant_id=i.creator_participant_id where x.id=new.work_ref and x.generation=new.work_version and x.revoked_at is null;
 return new;
end$$;
create trigger p15_progress after update of state on ccb_private.background_jobs for each row when(new.job_type='p09-sync' and new.state in ('succeeded','terminal-failure','cancelled','retry-scheduled')) execute function ccb_private.p15_progress();
-- Direct legacy browser RPCs cannot check the new destination gates. Keep them available to the definer only.
do $$declare f record;begin
 for f in select oid::regprocedure as fn from pg_proc where pronamespace='ccb_api'::regnamespace and proname in ('set_notification_preference','mark_notifications_read','list_notifications','count_unread_notifications') loop
 execute format('revoke execute on function %s from public,anon,authenticated',f.fn);
 end loop;
end$$;
grant usage on schema ccb_private to ccb_p15_worker;
do $$declare f record;
begin
 for f in select oid::regprocedure as fn,proname from pg_proc where pronamespace='ccb_private'::regnamespace and proname like 'p15\_%' escape '\' loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile,ccb_event_runtime,ccb_p15_worker',f.fn);
  if f.proname in ('p15_inbox','p15_ops','p15_admin_notices') then execute format('grant execute on function %s to ccb_workspace_runtime',f.fn);end if;
  if f.proname in ('p15_update','p15_operate') then execute format('grant execute on function %s to ccb_p02_profile',f.fn);end if;
  if f.proname='p15_worker' then execute format('grant execute on function %s to ccb_p15_worker',f.fn);end if;
 end loop;
end$$;

