-- Preserve closed commercial history while allowing operational closeout.
-- Reviewer queues carry metadata only. Read the conversation through audited case detail.
create or replace function ccb_private.p05_write_campaign(p_actor uuid,p_id uuid,p_expected bigint,p_op uuid,p_command text,p_fields jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare
 account uuid; prior ccb_private.campaigns%rowtype; old jsonb; prev_stage text; next_stage text;
 req bigint; rev bigint; digest text; receipt ccb_private.operation_receipts%rowtype;
 req_changed boolean; money_changed boolean; has_dependents boolean; fields jsonb:=p_fields;
 req_keys text[]:=array['category','city','objective','deadline','startDate','endDate','timezone','targetCountry','targetAgeGroups','requiredLanguages','requiredFormats','deliverableRequirements','opportunityCriteria'];
begin
 account:=ccb_private.lock_actor(p_actor,true);
 if not exists(select 1 from ccb_core.organization_memberships where organization_id=p_actor and account_id=account and role='owner' and status='active')
 then raise insufficient_privilege; end if;
 if p_command is null or p_command not in ('save','publish','active','completed','cancelled','archived') or p_id is null or p_op is null
 or p_expected is null or p_expected<0 or p_fields is null or jsonb_typeof(p_fields)<>'object' or octet_length(p_fields::text)>32768 then raise exception 'invalid campaign command'; end if;
 digest:=ccb_private.command_digest(jsonb_build_array(p_actor,p_id,p_expected,p_command,p_fields));
 select * into receipt from ccb_private.operation_receipts where actor_account_id=account and operation_id=p_op;
 if found then
  if receipt.command_type<>'campaign' or receipt.normalized_payload_fingerprint<>digest then raise exception 'operation reused'; end if;
  return receipt.result_revision;
 end if;
 select * into prior from ccb_private.campaigns where id=p_id for update;
 if found then
  if prior.owner_participant_id<>p_actor then raise insufficient_privilege; end if;
  if prior.current_revision<>p_expected then raise exception 'stale revision'; end if;
  old:=ccb_private.p05_campaign_record(p_id);
 elsif p_expected<>0 or p_command not in ('save','publish') then raise exception 'missing campaign'; end if;
 prev_stage:=coalesce(prior.status,'draft');
 next_stage:=case p_command when 'save' then prev_stage when 'publish' then 'open' else p_command end;
 if p_command='save' and prev_stage not in ('draft','open') or
    p_command='publish' and prev_stage<>'draft' or
    p_command='active' and prev_stage<>'open' or
    p_command='completed' and prev_stage<>'active' or
    p_command='cancelled' and prev_stage not in ('draft','open','active') or
    p_command='archived' and prev_stage not in ('completed','cancelled') then raise exception 'transition unavailable'; end if;
 if p_command not in ('save','publish') then fields:=old; end if;
 if next_stage='open' and fields->>'validationMode' is distinct from 'publish' then raise exception 'publish validation required'; end if;
 if fields#>>'{totalBudget,currency}' is distinct from 'INR' or nullif(btrim(fields->>'title'),'') is null
 or length(fields->>'title')>90 or (fields->>'creators')::integer not between 0 and 500 then raise exception 'invalid campaign fields'; end if;
 if next_stage='open' and (coalesce((fields#>>'{totalBudget,minorUnits}')::bigint,0)<=0 or coalesce((fields->>'creators')::integer,0)<1
 or jsonb_array_length(fields->'deliverableRequirements')=0 or nullif(fields->>'deadline','') is null
 or (fields->>'deadline')::date < (statement_timestamp() at time zone (fields->>'timezone'))::date) then raise exception 'campaign not ready'; end if;

 select exists(select 1 from ccb_private.campaign_applications a where a.campaign_id=p_id and lower(a.state) not in ('rejected','withdrawn','completed')
 and not exists(select 1 from ccb_private.collaborations closed where closed.application_id=a.id and closed.lifecycle='cancelled')
 and not exists(select 1 from ccb_private.campaign_invitations i where i.application_id=a.id and a.state='Invited' and i.expires_at<=statement_timestamp()))
 or exists(select 1 from ccb_private.collaborations where campaign_id=p_id and lifecycle not in ('completed','cancelled')) into has_dependents;
 select bool_or(old->key is distinct from fields->key) into req_changed from unnest(req_keys) key;
 money_changed:=old->'totalBudget' is distinct from fields->'totalBudget' or old->'maximumPerCreator' is distinct from fields->'maximumPerCreator'
 or old->'perDeliverableRate' is distinct from fields->'perDeliverableRate' or old->'creators' is distinct from fields->'creators';
 if p_command='save' and (req_changed or money_changed or old->'description' is distinct from fields->'description' or old->'contentGuidelines' is distinct from fields->'contentGuidelines')
 and exists(select 1 from ccb_private.accepted_agreements where campaign_id=p_id) then raise exception 'contract terms frozen';end if;
 if has_dependents and (next_stage in ('completed','cancelled','archived') or req_changed or money_changed or
  old->'description' is distinct from fields->'description' or old->'contentGuidelines' is distinct from fields->'contentGuidelines') then raise exception 'campaign has dependent work'; end if;
 if next_stage='completed' and (nullif(fields->>'endDate','') is null or (fields->>'endDate')::date>(statement_timestamp() at time zone (fields->>'timezone'))::date) then raise exception 'campaign not ended'; end if;
 rev:=p_expected+1;
 req:=coalesce(prior.current_requirements_revision,0)+case when prior.id is null or req_changed or money_changed then 1 else 0 end;
 if prior.id is null then
  insert into ccb_private.campaigns(id,owner_participant_id,status,current_revision,current_requirements_revision,created_by_account_id)
  values(p_id,p_actor,next_stage,rev,req,account);
 else
  update ccb_private.campaigns set status=next_stage,current_revision=rev,current_requirements_revision=req,updated_at=clock_timestamp() where id=p_id;
 end if;
 if req is distinct from prior.current_requirements_revision then
  insert into ccb_private.campaign_requirement_versions(campaign_id,requirements_revision,criteria_schema_version,normalized_criteria,currency,total_budget_minor,maximum_per_creator_minor,per_deliverable_rate_minor,planned_creator_slots)
  values(p_id,req,'C12.v1',fields->'opportunityCriteria','INR',(fields#>>'{totalBudget,minorUnits}')::bigint,(fields#>>'{maximumPerCreator,minorUnits}')::bigint,(fields#>>'{perDeliverableRate,minorUnits}')::bigint,(fields->>'creators')::integer);
  insert into ccb_private.campaign_deliverable_requirements(campaign_id,requirements_revision,requirement_id,format,quantity_per_creator,due_date,description)
  select p_id,req,coalesce(d.requirement_id,gen_random_uuid()),x->>'format',(x->>'quantityPerCreator')::integer,(x->>'dueDate')::date,x->>'description'
  from jsonb_array_elements(fields->'deliverableRequirements') x left join ccb_private.campaign_deliverable_requirements d
  on d.campaign_id=p_id and d.requirements_revision=prior.current_requirements_revision and d.format=x->>'format';
 end if;
 insert into ccb_private.campaign_revisions(campaign_id,revision,requirements_revision,title,description,category,city,objective,content_guidelines,application_deadline,start_date,end_date,timezone,created_by_account_id,target_country,target_age_groups,required_languages,required_formats)
 values(p_id,rev,req,fields->>'title',fields->>'description',fields->>'category',fields->>'city',fields->>'objective',fields->>'contentGuidelines',nullif(fields->>'deadline','')::date,(fields->>'startDate')::date,(fields->>'endDate')::date,fields->>'timezone',account,fields->>'targetCountry',
 array(select jsonb_array_elements_text(fields->'targetAgeGroups')),array(select jsonb_array_elements_text(fields->'requiredLanguages')),array(select jsonb_array_elements_text(fields->'requiredFormats')));
 if next_stage<>prev_stage or prior.id is null then
  insert into ccb_private.campaign_transitions(campaign_id,actor_account_id,actor_participant_id,operation_id,previous_status,next_status,revision)
  values(p_id,account,p_actor,p_op,case when prior.id is null then 'draft' else prev_stage end,next_stage,rev);
 end if;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(account,p_op,'campaign',p_id,digest,p_id,rev);
 insert into ccb_private.domain_events(kind,schema_version,source_kind,source_ref,source_revision,occurrence_key,actor_account_id,participant_id,organization_id,occurred_at,correlation_id,safe_payload,payload_digest,operation_ref)
 values('campaign-updated','1','campaign',p_id,rev,rev::text,account,p_actor,p_actor,statement_timestamp(),p_op,'{}',ccb_private.command_digest('{}'),p_op);
 return rev;
end $$;

create or replace function ccb_private.p06_negotiation(p_actor uuid,p_app uuid,p_action text,p_rev bigint,p_offer uuid,p_op uuid,p_terms jsonb,p_available boolean,p_confirm boolean)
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
 if p_op is null or p_rev is null or p_action is null or p_action not in ('propose','accept','decline','withdraw') then raise exception 'invalid negotiation'; end if;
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
  if p_action='withdraw' and o.proposer_participant_id<>p_actor then raise insufficient_privilege;end if;
  new_state:=case when p_action='withdraw' then 'cancelled' else 'declined' end;
  app_stage:=case when p_actor=a.creator_participant_id then 'Withdrawn' else 'Rejected' end;
  result_id:=n.id;event_kind:='agreement-action';
 end if;
 update ccb_private.collaboration_negotiations set current_offer_id=o.id,state=new_state,revision=revision+1,updated_at=happened where id=n.id;
 update ccb_private.collaborations set revision=revision+1,updated_at=happened,scope_confirmed=scope_confirmed or agr is not null,
 lifecycle=case when agr is not null then 'confirmed' when new_state in ('cancelled','declined') then 'cancelled' else lifecycle end where id=coll.id;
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

create or replace function ccb_private.p06_agreements(p_actor uuid,p_after uuid) returns table(
 application jsonb,campaign jsonb,negotiation jsonb,commercial_kind text,can_propose boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.is_current_member(p_actor) then raise insufficient_privilege; end if;
 return query
 select jsonb_build_object('id',a.id,'campaignId',c.id,'campaign',r.title,'brand',org.display_name,'creatorId',a.creator_participant_id,'creator',creator.display_name,'status',a.state,'revision',a.revision,'invitation',case when invitation.application_id is not null then jsonb_build_object('version',1,'state',invitation.state,'invitedAt',invitation.invited_at,'expiresAt',invitation.expires_at,'eligibility',invitation.eligibility->>'status','campaignRevision',invitation.invited_campaign_revision,'requirementsRevision',invitation.invited_requirements_revision) end),
 jsonb_build_object('id',c.id,'title',r.title,'brand',org.display_name,'status',initcap(c.status),'startDate',r.start_date,'endDate',r.end_date,
 'deadline',r.application_deadline,'timezone',r.timezone,'requiredFormats',r.required_formats,'revision',c.current_revision,'requirementsRevision',c.current_requirements_revision,
 'offerCurrency','INR','deliverableRequirements',(select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',l.requirement_id,'format',l.format,'quantityPerCreator',l.quantity_per_creator,'description',l.description,'dueDate',l.due_date)) order by l.format)
 from ccb_private.campaign_deliverable_requirements l where l.campaign_id=c.id and l.requirements_revision=c.current_requirements_revision)),
 jsonb_strip_nulls(jsonb_build_object('revision',coalesce(n.revision,0),'state',coalesce(n.state,'awaiting-offer'),
 'offers',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'version',h.version,'proposer',jsonb_build_object('role',case when h.proposer_participant_id=a.creator_participant_id then 'creator' else 'brand' end),'terms',ccb_private.p06_terms(h.id)) order by h.version)
 from (select o.id,o.version,o.proposer_participant_id from ccb_private.collaboration_offers o where o.negotiation_id=n.id order by o.version desc limit 20) h),'[]'),
 'acceptances',coalesce((select jsonb_agg(jsonb_build_object('offerId',oa.offer_id,'actor',jsonb_build_object('role',case when oa.accepting_participant_id=a.creator_participant_id then 'creator' else 'brand' end)))
 from ccb_private.offer_acceptances oa where oa.offer_id=n.current_offer_id),'[]'),
 'agreement',case when agr.id is not null then jsonb_build_object('offerVersion',agr.offer_version,'acceptedAt',agr.accepted_at,'terms',ccb_private.p06_terms(agr.offer_id)) end)),
 kind.kind::text,
 ccb_private.workspace_test_access(p_actor) and ccb_private.social_allowed(p_actor) and ccb_private.participant_discoverable(case when p_actor=a.creator_participant_id then c.owner_participant_id else a.creator_participant_id end)
 and ccb_private.no_pair_block(c.owner_participant_id,a.creator_participant_id) and (p_actor=a.creator_participant_id or exists(select 1 from ccb_core.organization_memberships m where m.organization_id=p_actor and m.account_id=ccb_private.current_account_id() and m.status='active' and m.role='owner'))
 from ccb_private.campaign_applications a join ccb_private.campaigns c on c.id=a.campaign_id
 left join ccb_private.campaign_invitations invitation on invitation.application_id=a.id
 left join ccb_private.collaborations coll on coll.application_id=a.id
 left join ccb_private.collaboration_negotiations n on n.collaboration_id=coll.id
 left join ccb_private.accepted_agreements agr on agr.collaboration_id=coll.id
 join ccb_private.campaign_revisions r on r.campaign_id=c.id and r.revision=coalesce(agr.campaign_revision,c.current_revision)
 join ccb_private.professional_profiles creator on creator.participant_id=a.creator_participant_id
 join ccb_private.professional_profiles org on org.participant_id=c.owner_participant_id join ccb_core.participants kind on kind.id=c.owner_participant_id
 where p_actor in (a.creator_participant_id,c.owner_participant_id) and (p_after is null or a.id>p_after)
 and (agr.id is not null or (a.state in ('Accepted','Negotiating','Agreement sent') or n.state in ('declined','cancelled') or invitation.application_id is not null) and ccb_private.workspace_test_access(p_actor) and ccb_private.no_pair_block(c.owner_participant_id,a.creator_participant_id) and ccb_private.social_allowed(p_actor))
 order by a.id limit 21;
end $$;

create or replace function ccb_private.p08_cases(p_actor uuid,p_after uuid) returns table(id uuid,reference text,target text,category text,status text,revision bigint,
 notice text,request text,explanation text)
language plpgsql stable security definer set search_path='' as $$
begin
 if p_actor is null then
  if ccb_private.current_admin_permission('moderation.review') is null then raise insufficient_privilege; end if;
 elsif not ccb_private.is_current_member(p_actor) then raise insufficient_privilege;end if;
 return query select c.id,c.public_reference,c.target_kind,c.category,c.status,c.revision,c.safe_resolution,
 case when p_actor is not null then (select i.request_text from ccb_private.moderation_information_requests i where i.case_id=c.id and i.closed_at is null order by i.requested_at desc limit 1) end,
 case when p_actor is not null then c.explanation end
 from ccb_private.moderation_cases c where (p_actor is null or (c.reporter_participant_id=p_actor and c.reporter_account_id=ccb_private.current_account_id()))
 and (p_after is null or c.id>p_after) order by c.id limit 21;
end $$;

-- The bounded execution page uses a single batch for the current party's visible feedback.
create function ccb_private.p08_feedback_page(p_actor uuid,p_after uuid)
returns table(header jsonb,units jsonb,feedback jsonb) language sql stable security invoker set search_path='' as $$
 select w.header,w.units,case when w.header->>'lifecycle'='completed' then
 coalesce((select jsonb_agg(f) from ccb_private.p08_feedback(p_actor,(w.header->>'id')::uuid) f),'[]'::jsonb) else '[]'::jsonb end
 from ccb_private.p07_execution_page(p_actor,p_after) w order by (w.header->>'id')::uuid
$$;
revoke all on function ccb_private.p08_feedback_page(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p08_feedback_page(uuid,uuid) to ccb_workspace_runtime;
