-- A bounded pool of eligible profiles. A declared application fee is indicative only.
create function ccb_private.p05_plan_inputs(p_actor uuid,p_campaign uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c ccb_private.campaigns%rowtype; pool jsonb; settings jsonb;
begin
 select * into c from ccb_private.campaigns where id=p_campaign and owner_participant_id=p_actor;
 if c.id is null or not ccb_private.workspace_test_access(p_actor) or not ccb_private.social_allowed(p_actor) then raise insufficient_privilege; end if;
 select coalesce(jsonb_agg(item),'[]') into pool from (
  select jsonb_build_object('id',f.participant_id,'name',f.display_name,'category',f.category,'location',f.location,
   'fee',a.proposed_rate_minor,'listed',exists(select 1 from ccb_private.creator_shortlists l join ccb_private.creator_shortlist_members m on m.shortlist_id=l.id
   where l.owner_participant_id=p_actor and l.campaign_id=c.id and m.creator_participant_id=f.participant_id)) item
  from ccb_core.creator_accounts ca join ccb_private.professional_profiles f on f.participant_id=ca.participant_id
  left join ccb_private.campaign_applications a on a.campaign_id=c.id and a.creator_participant_id=f.participant_id and a.submitted_requirements_revision=c.current_requirements_revision
   and a.state in('Under review','Shortlisted','Accepted')
  where ccb_private.participant_discoverable(f.participant_id) and ccb_private.no_pair_block(p_actor,f.participant_id)
  order by f.participant_id limit 501
 ) candidates;
 select jsonb_build_object('owner',p_actor,'id',c.id,'revision',p.campaign_revision,'requirementsRevision',p.requirements_revision,
 'scope',p.scope,'objective',p.objective,'explicit',array(select creator_participant_id from ccb_private.campaign_planning_choices where preference_id=p.id and choice_kind='explicit'),
 'locked',array(select creator_participant_id from ccb_private.campaign_planning_choices where preference_id=p.id and choice_kind='locked'),
 'excluded',array(select creator_participant_id from ccb_private.campaign_planning_choices where preference_id=p.id and choice_kind='excluded'))
 into settings from ccb_private.campaign_planning_preferences p where p.owner_participant_id=p_actor and p.campaign_id=c.id order by p.updated_at desc,p.id limit 1;
 if exists(select 1 from jsonb_array_elements_text(settings->'explicit'||(settings->'locked')||(settings->'excluded')) x
 where not exists(select 1 from jsonb_array_elements(pool) candidate where candidate->>'id'=x)) then settings:=null; end if;
 return jsonb_build_object('campaign',ccb_private.p05_campaign_record(c.id),'people',pool,'settings',settings,
 'applications',(select count(*) from ccb_private.campaign_applications where campaign_id=c.id),
 'ongoing',(select count(*) from ccb_private.collaborations where campaign_id=c.id and lifecycle not in('completed','cancelled')));
end $$;
create function ccb_private.p05_save_plan(p_actor uuid,p_campaign uuid,p_settings jsonb,p_op uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare ac uuid;c ccb_private.campaigns%rowtype;preference uuid;kind text;d text;receipt ccb_private.operation_receipts%rowtype;
begin
 ac:=ccb_private.lock_actor(p_actor,true);
 if not ccb_private.social_allowed(p_actor) or not exists(select 1 from ccb_core.organization_memberships where organization_id=p_actor and account_id=ac and role='owner' and status='active') then raise insufficient_privilege;end if;
 select * into c from ccb_private.campaigns where id=p_campaign and owner_participant_id=p_actor for update;
 if c.id is null then raise insufficient_privilege; end if;
 d:=ccb_private.command_digest(jsonb_build_array(p_actor,p_campaign,p_settings));
 select * into receipt from ccb_private.operation_receipts where actor_account_id=ac and operation_id=p_op;
 if found then
  if receipt.command_type<>'campaign-plan' or receipt.normalized_payload_fingerprint<>d then raise exception 'operation reused';end if;
  return receipt.result_ref;
 end if;
 if p_op is null or c.status not in('draft','open','active') or (p_settings->>'owner')::uuid is distinct from p_actor
 or (p_settings->>'id')::uuid is distinct from c.id or (p_settings->>'revision')::bigint is distinct from c.current_revision
 or (p_settings->>'requirementsRevision')::bigint is distinct from c.current_requirements_revision
 or coalesce(p_settings->>'scope','') not in('all','explicit','shortlist') or coalesce(p_settings->>'objective','') not in('suitability','economy','typical','conservative')
 or exists(select 1 from jsonb_array_elements_text(p_settings->'locked') x where (p_settings->'excluded') ? x) then raise exception 'invalid plan';end if;
 insert into ccb_private.campaign_planning_preferences(owner_participant_id,campaign_id,campaign_revision,requirements_revision,scope,objective)
 values(p_actor,c.id,c.current_revision,c.current_requirements_revision,p_settings->>'scope',p_settings->>'objective')
 on conflict(owner_participant_id,campaign_id,scope) do update set objective=excluded.objective,campaign_revision=excluded.campaign_revision,requirements_revision=excluded.requirements_revision,updated_at=clock_timestamp() returning id into preference;
 delete from ccb_private.campaign_planning_choices where preference_id=preference;
 foreach kind in array array['explicit','locked','excluded'] loop
  if jsonb_typeof(p_settings->kind) is distinct from 'array' or jsonb_array_length(p_settings->kind)>500 then raise exception 'invalid selection';end if;
  insert into ccb_private.campaign_planning_choices(preference_id,creator_participant_id,choice_kind)
  select preference,x::uuid,kind from jsonb_array_elements_text(p_settings->kind) x
  where ccb_private.participant_discoverable(x::uuid) and ccb_private.no_pair_block(p_actor,x::uuid);
  if (select count(*) from ccb_private.campaign_planning_choices where preference_id=preference and choice_kind=kind)<>jsonb_array_length(p_settings->kind) then raise insufficient_privilege;end if;
 end loop;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,p_op,'campaign-plan',c.id,d,preference,c.current_revision);
 return preference;
end $$;
revoke all on function ccb_private.p05_plan_inputs(uuid,uuid),ccb_private.p05_save_plan(uuid,uuid,jsonb,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p05_plan_inputs(uuid,uuid) to ccb_workspace_runtime;
grant execute on function ccb_private.p05_save_plan(uuid,uuid,jsonb,uuid) to ccb_p02_profile;
