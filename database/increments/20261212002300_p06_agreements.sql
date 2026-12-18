create function ccb_private.p06_event(k text,source_type text,source_id uuid,rev bigint,actor uuid,org uuid,op uuid) returns void
language sql set search_path='' as $$
 insert into ccb_private.domain_events(kind,schema_version,source_kind,source_ref,source_revision,occurrence_key,actor_account_id,participant_id,organization_id,occurred_at,correlation_id,safe_payload,payload_digest,operation_ref)
 values(k,'1',source_type,source_id,rev,rev::text,ccb_private.current_account_id(),actor,org,statement_timestamp(),op,'{}',ccb_private.command_digest('{}'),op)
$$;

create function ccb_private.p06_negotiation(p_actor uuid,p_app uuid,p_action text,p_rev bigint,p_offer uuid,p_op uuid,p_terms jsonb,p_available boolean,p_confirm boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare a ccb_private.campaign_applications%rowtype;c ccb_private.campaigns%rowtype;coll ccb_private.collaborations%rowtype;
 n ccb_private.collaboration_negotiations%rowtype;o ccb_private.collaboration_offers%rowtype;req ccb_private.campaign_requirement_versions%rowtype;
 line jsonb;amount bigint; total numeric;ac uuid; party uuid; ca uuid; ba uuid; agr uuid;ob uuid;result_id uuid;
 d text; receipt ccb_private.operation_receipts%rowtype; new_state text;app_stage text; event_kind text; old_lifecycle text; happened timestamptz;
begin
 select * into a from ccb_private.campaign_applications where id=p_app;
 select * into c from ccb_private.campaigns where id=a.campaign_id;
 if c.id is null or p_actor is null or p_actor not in (a.creator_participant_id,c.owner_participant_id) then raise insufficient_privilege; end if;
 party:=case when p_actor=a.creator_participant_id then c.owner_participant_id else a.creator_participant_id end;
 ac:=ccb_private.lock_social_pair(p_actor,party,true);
 if p_actor=c.owner_participant_id and not exists(select 1 from ccb_core.organization_memberships where organization_id=p_actor and account_id=ac and role='owner' and status='active') then raise insufficient_privilege; end if;
 if p_op is null or p_rev is null or p_action is null or p_action not in ('propose','accept','decline') then raise exception 'invalid negotiation'; end if;
 select * into c from ccb_private.campaigns where id=c.id for update;
 select * into a from ccb_private.campaign_applications where id=p_app for update;
 d:=ccb_private.command_digest(jsonb_build_array(p_actor,p_app,p_action,p_rev,p_offer,p_terms,p_available,p_confirm));
 select * into receipt from ccb_private.operation_receipts where actor_account_id=ac and operation_id=p_op;
 if found then
  if receipt.command_type<>'negotiation' or receipt.normalized_payload_fingerprint<>d then raise exception 'operation reused'; end if;
  return receipt.result_ref;
 end if;
 if c.status not in ('open','active') or a.state not in ('Accepted','Negotiating','Agreement sent') then raise exception 'workflow unavailable'; end if;
 select * into req from ccb_private.campaign_requirement_versions where (campaign_id,requirements_revision)=(c.id,c.current_requirements_revision);
 select * into coll from ccb_private.collaborations where application_id=p_app for update;
 if coll.id is null then
  if p_action<>'propose' or p_rev<>0 then raise exception 'no current negotiation'; end if;
  insert into ccb_private.collaborations(source_kind,provenance,creator_participant_id,commercial_owner_participant_id,application_id,campaign_id,lifecycle)
  values('platform','accepted-application',a.creator_participant_id,c.owner_participant_id,a.id,c.id,'awaiting-agreement') returning * into coll;
  insert into ccb_private.collaboration_negotiations(collaboration_id,state) values(coll.id,'awaiting-offer') returning * into n;
 else
  select * into n from ccb_private.collaboration_negotiations where collaboration_id=coll.id for update;
  if n.id is null or n.revision<>p_rev or n.state in ('agreed','declined','cancelled') then raise exception 'stale negotiation'; end if;
 end if;
 if p_offer is distinct from n.current_offer_id then raise exception 'offer changed'; end if;
 select * into o from ccb_private.collaboration_offers where id=n.current_offer_id;
 happened:=clock_timestamp();old_lifecycle:=coll.lifecycle;
 if p_action='propose' then
  if o.proposer_participant_id=p_actor and o.expires_at>happened and not exists(select 1 from ccb_private.offer_acceptances where offer_id=o.id and accepting_participant_id=party) then raise exception 'awaiting response'; end if;
  if (p_terms->>'expiresAt')::timestamptz<=happened or p_terms->>'currency' is distinct from 'INR'
  or jsonb_array_length(p_terms->'deliverables') not between 1 and 30 or (p_terms->>'revisionAllowance')::int not between 0 and 20 then raise exception 'invalid terms'; end if;
  if exists(select 1 from ccb_private.campaign_deliverable_requirements r where r.campaign_id=c.id and r.requirements_revision=c.current_requirements_revision
    and (r.quantity_per_creator>(select coalesce(sum((v->>'quantity')::int),0) from jsonb_array_elements(p_terms->'deliverables') v where v->>'format'=r.format)
    or r.due_date is not null and exists(select 1 from jsonb_array_elements(p_terms->'deliverables') v where v->>'format'=r.format and (v->>'dueDate' is null or (v->>'dueDate')::date>r.due_date))))
    or exists(select 1 from ccb_private.campaign_revisions r cross join jsonb_array_elements(p_terms->'deliverables') v
    where r.campaign_id=c.id and r.revision=c.current_revision and (v->>'dueDate')::date not between r.start_date and r.end_date) then raise exception 'offer conflicts with campaign'; end if;
  amount:=(p_terms#>>'{amount,minorUnits}')::bigint;
  if p_terms->>'pricingBasis'='itemized' then
   select sum((v->>'quantity')::numeric*(v#>>'{unitAmount,minorUnits}')::bigint) into total from jsonb_array_elements(p_terms->'itemizedPrices') v;
  elsif p_terms->>'pricingBasis'='package' then total:=(p_terms#>>'{packageAmount,minorUnits}')::bigint;
  else raise exception 'unsupported pricing'; end if;
  if total is distinct from amount or amount<=0 then raise exception 'price discrepancy'; end if;
  insert into ccb_private.collaboration_offers(negotiation_id,version,supersedes_offer_id,proposer_account_id,proposer_participant_id,proposed_at,expires_at,currency,pricing_basis,amount_minor,package_amount_minor,timezone,revision_allowance,usage_terms,content_instructions,campaign_revision,requirements_revision)
  values(n.id,coalesce(o.version,0)+1,o.id,ac,p_actor,happened,(p_terms->>'expiresAt')::timestamptz,'INR',p_terms->>'pricingBasis',amount,(p_terms#>>'{packageAmount,minorUnits}')::bigint,p_terms->>'timezone',(p_terms->>'revisionAllowance')::int,p_terms->>'usageTerms',p_terms->>'contentInstructions',c.current_revision,c.current_requirements_revision) returning * into o;
  insert into ccb_private.offer_deliverable_lines(offer_id,ordinal,format,quantity,requirements,due_date,requires_approval,requires_publication)
  select o.id,(num-1)::int,v->>'format',(v->>'quantity')::int,v->>'requirements',(v->>'dueDate')::date,(v->>'requiresApproval')::boolean,(v->>'requiresPublication')::boolean from jsonb_array_elements(p_terms->'deliverables') with ordinality as t(v,num);
  insert into ccb_private.offer_price_lines(offer_id,format,quantity,unit_amount_minor)
  select o.id,v->>'format',(v->>'quantity')::int,(v#>>'{unitAmount,minorUnits}')::bigint from jsonb_array_elements(p_terms->'itemizedPrices') v;
  result_id:=o.id;new_state:=case when o.version=1 then 'offer-pending' else 'counteroffer-pending' end;app_stage:='Negotiating';event_kind:='proposal-received';
 elsif p_action='accept' then
  if o.id is null or o.expires_at<=happened or o.requirements_revision<>req.requirements_revision then raise exception 'offer unavailable'; end if;
  if p_actor=a.creator_participant_id and (not coalesce(p_available,false) or exists(select 1 from ccb_private.campaign_invitations where application_id=a.id and eligibility->>'status'='confirmation-required') and not coalesce(p_confirm,false)) then raise exception 'creator confirmation required'; end if;
  insert into ccb_private.offer_acceptances(offer_id,accepting_participant_id,accepting_account_id,operation_id,accepted_at,availability_confirmed,requirements_confirmed)
  values(o.id,p_actor,ac,p_op,happened,p_actor=a.creator_participant_id and p_available,p_actor=a.creator_participant_id and p_confirm) on conflict(offer_id,accepting_participant_id) do nothing returning id into result_id;
  if result_id is null then select id into result_id from ccb_private.offer_acceptances where offer_id=o.id and accepting_participant_id=p_actor;return result_id;end if;
  select id into ca from ccb_private.offer_acceptances where offer_id=o.id and accepting_participant_id=a.creator_participant_id;
  select id into ba from ccb_private.offer_acceptances where offer_id=o.id and accepting_participant_id=c.owner_participant_id;
  new_state:='awaiting-confirmation';event_kind:='agreement-action';
  if ca is not null and ba is not null then
   if o.amount_minor>req.maximum_per_creator_minor or (select count(*) from ccb_private.accepted_agreements where campaign_id=c.id)>=req.planned_creator_slots then raise exception 'agreement exceeds campaign limits'; end if;
   -- Installed agreement_guard locks and atomically charges the campaign's contractual balance.
   insert into ccb_private.accepted_agreements(negotiation_id,collaboration_id,offer_id,offer_version,creator_acceptance_id,commercial_acceptance_id,campaign_id,application_id,campaign_revision,requirements_revision,accepted_at,terms_schema_version,evidence_kind)
   values(n.id,coll.id,o.id,o.version,ca,ba,c.id,a.id,o.campaign_revision,o.requirements_revision,happened,'B10.v1','internal-mutual-confirmation') returning id into agr;
   insert into ccb_private.collaboration_deliverables(collaboration_id,agreement_offer_line_id,unit_ordinal,format,title,description,requirements,due_date,mandatory,requires_approval,requires_publication,state)
   select coll.id,l.id,i,l.format,l.format||' '||(i+1),l.requirements,l.requirements,l.due_date,true,l.requires_approval,l.requires_publication,'pending' from ccb_private.offer_deliverable_lines l cross join lateral generate_series(0,l.quantity-1) i where l.offer_id=o.id;
   insert into ccb_private.campaign_payment_obligations(accepted_agreement_id,installment_key,payer_participant_id,creator_participant_id,condition_kind,condition_ref,currency,agreed_minor,terms_version,created_by_account_id,lifecycle)
   values(agr,'full',c.owner_participant_id,a.creator_participant_id,'agreement-accepted',agr,'INR',o.amount_minor,'B10.v1',ac,'unpaid') returning id into ob;
   perform ccb_private.p06_event('obligation-created','obligation',ob,1,p_actor,c.owner_participant_id,p_op);
   new_state:='agreed';event_kind:='agreement-accepted';result_id:=agr;app_stage:='Agreement sent';
  end if;
 else
  if n.current_offer_id is null then raise exception 'no current offer'; end if;
  new_state:='declined';result_id:=n.id;event_kind:='agreement-action';
 end if;
 update ccb_private.collaboration_negotiations set current_offer_id=o.id,state=new_state,revision=revision+1,updated_at=happened where id=n.id;
 update ccb_private.collaborations set revision=revision+1,updated_at=happened,scope_confirmed=scope_confirmed or agr is not null,
 lifecycle=case when agr is not null then 'confirmed' else lifecycle end where id=coll.id;
 insert into ccb_private.collaboration_transitions(collaboration_id,operation_id,actor_account_id,actor_participant_id,action,subject_id,previous_state,next_state,revision)
 values(coll.id,p_op,ac,p_actor,p_action,result_id,n.state,new_state,coll.revision+1);
 if app_stage is not null and a.state<>app_stage then
  update ccb_private.campaign_applications set state=app_stage,revision=revision+1,updated_at=happened where id=a.id;
  insert into ccb_private.application_stage_events(application_id,actor_account_id,actor_participant_id,operation_id,previous_state,next_state,revision,campaign_revision,requirements_revision)
  values(a.id,ac,p_actor,p_op,a.state,app_stage,a.revision+1,c.current_revision,c.current_requirements_revision);
 end if;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,p_op,'negotiation',a.id,d,result_id,n.revision+1);
 perform ccb_private.p06_event(event_kind,case when agr is null then 'negotiation' else 'collaboration' end,coalesce(case when agr is not null then coll.id end,n.id),n.revision+1,p_actor,c.owner_participant_id,p_op);
 return result_id;
end $$;
revoke all on function ccb_private.p06_event(text,text,uuid,bigint,uuid,uuid,uuid),ccb_private.p06_negotiation(uuid,uuid,text,bigint,uuid,uuid,jsonb,boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p06_negotiation(uuid,uuid,text,bigint,uuid,uuid,jsonb,boolean,boolean) to ccb_p02_profile;

