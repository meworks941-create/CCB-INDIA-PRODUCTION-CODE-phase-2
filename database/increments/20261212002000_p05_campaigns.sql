-- The composer accepts independent targeting fields even before criteria are complete.
alter table ccb_private.campaign_revisions
 add column target_country text,
 add column target_age_groups text[] not null default '{}',
 add column required_languages text[] not null default '{}',
 add column required_formats text[] not null default '{}';

create function ccb_private.p05_campaign_record(p_id uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_strip_nulls(jsonb_build_object(
  'id',c.id,'brand',f.display_name,'title',r.title,'description',r.description,
  'status',initcap(c.status),'category',coalesce(r.category,''),'city',coalesce(r.city,''),
  'objective',r.objective,'contentGuidelines',r.content_guidelines,'deadline',coalesce(r.application_deadline::text,''),
  'startDate',r.start_date,'endDate',r.end_date,'timezone',r.timezone,
  'targetCountry',r.target_country,'targetAgeGroups',r.target_age_groups,'requiredLanguages',r.required_languages,
  'requiredFormats',r.required_formats,'deliverableRequirements',lines.items,'deliverableCount',lines.largest,
  'opportunityCriteria',v.normalized_criteria,'creators',v.planned_creator_slots,
  'budget',v.total_budget_minor::numeric/100,'totalBudget',jsonb_build_object('minorUnits',v.total_budget_minor,'currency',v.currency),
  'maximumPerCreator',case when v.maximum_per_creator_minor is not null then jsonb_build_object('minorUnits',v.maximum_per_creator_minor,'currency',v.currency) end,
  'perDeliverableRate',case when v.per_deliverable_rate_minor is not null then jsonb_build_object('minorUnits',v.per_deliverable_rate_minor,'currency',v.currency) end,
  'revision',c.current_revision,'requirementsRevision',c.current_requirements_revision,'createdAt',c.created_at,'updatedAt',c.updated_at))
 from ccb_private.campaigns c
 join ccb_private.professional_profiles f on f.participant_id=c.owner_participant_id
 join ccb_private.campaign_revisions r on (r.campaign_id,r.revision)=(c.id,c.current_revision)
 join ccb_private.campaign_requirement_versions v on (v.campaign_id,v.requirements_revision)=(c.id,c.current_requirements_revision)
 cross join lateral (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id','deliverable:'||d.format,'format',d.format,
  'description',d.description,'quantityPerCreator',d.quantity_per_creator,'dueDate',d.due_date)) order by d.format),'[]') items,
  max(d.quantity_per_creator) largest from ccb_private.campaign_deliverable_requirements d
  where (d.campaign_id,d.requirements_revision)=(c.id,c.current_requirements_revision)) lines
 where c.id=p_id
$$;

create function ccb_private.p05_campaign_page(p_actor uuid,p_query text,p_before timestamptz,p_before_id uuid)
returns table(record jsonb) language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.workspace_test_access(p_actor) or not exists(select 1 from ccb_core.organizations where participant_id=p_actor)
 then raise insufficient_privilege; end if;
 if length(p_query)>120 or p_query is null or (p_before is null)<>(p_before_id is null) then raise exception 'invalid campaign page'; end if;
 return query select ccb_private.p05_campaign_record(page.id) from (
  select c.id,c.updated_at from ccb_private.campaigns c join ccb_private.campaign_revisions r on (r.campaign_id,r.revision)=(c.id,c.current_revision)
  where c.owner_participant_id=p_actor and (p_before is null or (c.updated_at,c.id)<(p_before,p_before_id))
  and (p_query='' or strpos(lower(concat_ws(' ',r.title,r.category,r.city)),lower(p_query))>0)
  order by c.updated_at desc,c.id desc limit 21) page order by page.updated_at desc,page.id desc;
end $$;

create function ccb_private.p05_write_campaign(p_actor uuid,p_id uuid,p_expected bigint,p_op uuid,p_command text,p_fields jsonb)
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

 select exists(select 1 from ccb_private.campaign_applications where campaign_id=p_id and lower(state) not in ('rejected','withdrawn','completed'))
 or exists(select 1 from ccb_private.collaborations where campaign_id=p_id and lifecycle not in ('completed','cancelled')) into has_dependents;
 select bool_or(old->key is distinct from fields->key) into req_changed from unnest(req_keys) key;
 money_changed:=old->'totalBudget' is distinct from fields->'totalBudget' or old->'maximumPerCreator' is distinct from fields->'maximumPerCreator'
 or old->'perDeliverableRate' is distinct from fields->'perDeliverableRate' or old->'creators' is distinct from fields->'creators';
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
revoke all on function ccb_private.p05_campaign_record(uuid),ccb_private.p05_campaign_page(uuid,text,timestamptz,uuid),ccb_private.p05_write_campaign(uuid,uuid,bigint,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p05_campaign_page(uuid,text,timestamptz,uuid) to ccb_workspace_runtime;
grant execute on function ccb_private.p05_write_campaign(uuid,uuid,bigint,uuid,text,jsonb) to ccb_p02_profile;

