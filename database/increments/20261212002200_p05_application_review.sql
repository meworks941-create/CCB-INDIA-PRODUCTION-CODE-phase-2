-- Application feeds and atomic owner decisions. Post-selection stages belong to their source workflow.
create function ccb_private.p05_applications(p_actor uuid,p_campaign uuid,p_query text,p_before timestamptz,p_id uuid)
returns table(id uuid,campaign_id uuid,campaign_revision bigint,campaign_title text,creator_name text,organization_name text,
 state text,fee bigint,revision bigint,submitted_revision bigint,requirements_revision bigint,updated_time text,history jsonb)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.workspace_test_access(p_actor) then raise insufficient_privilege; end if;
 if p_query is null or length(p_query)>120 or (p_before is null)<>(p_id is null) then raise exception 'invalid page'; end if;
 return query select a.id,c.id,c.current_revision,r.title,f.display_name,o.display_name,a.state,a.proposed_rate_minor,a.revision,
 a.submitted_campaign_revision,a.submitted_requirements_revision,a.updated_at::text,
 (select jsonb_agg(jsonb_build_object('at',h.occurred_at,'stage',h.next_state) order by h.revision) from
 (select e.revision,e.occurred_at,e.next_state from ccb_private.application_stage_events e where e.application_id=a.id order by e.revision desc limit 30) h)
 from ccb_private.campaign_applications a join ccb_private.campaigns c on c.id=a.campaign_id
 join ccb_private.campaign_revisions r on (r.campaign_id,r.revision)=(c.id,a.submitted_campaign_revision)
 join ccb_private.professional_profiles f on f.participant_id=a.creator_participant_id
 join ccb_private.professional_profiles o on o.participant_id=c.owner_participant_id
 where p_actor in (a.creator_participant_id,c.owner_participant_id) and (p_campaign is null or c.id=p_campaign)
 and (p_query='' or strpos(lower(concat_ws(' ',r.title,f.display_name,o.display_name,a.state)),lower(p_query))>0)
 and (p_before is null or (a.updated_at,a.id)<(p_before,p_id))
 order by a.updated_at desc,a.id desc limit 21;
end $$;

create function ccb_private.p05_decide(p_actor uuid,p_campaign uuid,p_campaign_revision bigint,p_next text,p_batch jsonb,p_confirm boolean,p_op uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare account uuid;c ccb_private.campaigns%rowtype; req ccb_private.campaign_requirement_versions%rowtype;
 row_ ccb_private.campaign_applications%rowtype; seen int:=0; occupied int; reserved numeric; target jsonb; rev bigint;
 d text; receipt ccb_private.operation_receipts%rowtype; event_type text;
begin
 account:=ccb_private.lock_actor(p_actor,true);
 if p_op is null or p_next is null or p_next not in ('Withdrawn','Accepted','Shortlisted','Rejected') or jsonb_typeof(p_batch) is distinct from 'array'
 or jsonb_array_length(p_batch) not between 1 and 20 then raise exception 'invalid decision'; end if;
 select * into c from ccb_private.campaigns where id=p_campaign for update;
 if not found then raise insufficient_privilege; end if;
 if p_next='Withdrawn' then
  if jsonb_array_length(p_batch)<>1 or not exists(select 1 from ccb_core.creator_accounts where participant_id=p_actor) then raise insufficient_privilege; end if;
 elsif c.owner_participant_id<>p_actor or not exists(select 1 from ccb_core.organization_memberships where organization_id=p_actor and account_id=account and role='owner' and status='active') then raise insufficient_privilege;
 end if;
 d:=ccb_private.command_digest(jsonb_build_array(p_actor,p_campaign,p_campaign_revision,p_next,p_batch,p_confirm));
 select * into receipt from ccb_private.operation_receipts where actor_account_id=account and operation_id=p_op;
 if found then
  if receipt.command_type<>'application-decision' or receipt.normalized_payload_fingerprint<>d then raise exception 'operation reused'; end if;
  return jsonb_array_length(p_batch);
 end if;
 if c.current_revision is distinct from p_campaign_revision or p_next<>'Withdrawn' and c.status not in ('open','active') then raise exception 'campaign changed'; end if;
 if (select count(distinct v->>'id') from jsonb_array_elements(p_batch) v)<>jsonb_array_length(p_batch) then raise exception 'duplicate applicant'; end if;
 select * into req from ccb_private.campaign_requirement_versions where (campaign_id,requirements_revision)=(c.id,c.current_requirements_revision);
 if p_next='Accepted' then
  select count(*),coalesce(sum(proposed_rate_minor),0) into occupied,reserved from ccb_private.campaign_applications where campaign_id=c.id
   and state in ('Accepted','Negotiating','Agreement sent','In progress','Submitted','Revision requested','Approved','Published','Completed');
  if not coalesce(p_confirm,false) or occupied+jsonb_array_length(p_batch)>req.planned_creator_slots then raise exception 'selection requires available slots and confirmation'; end if;
 end if;
 for target in select v from jsonb_array_elements(p_batch) v order by v->>'id' loop
  select * into row_ from ccb_private.campaign_applications where id=(target->>'id')::uuid and campaign_id=c.id for update;
  if not found or p_next='Withdrawn' and p_actor<>row_.creator_participant_id then raise insufficient_privilege; end if;
  if p_next<>'Withdrawn' and (not ccb_private.no_pair_block(c.owner_participant_id,row_.creator_participant_id)
  or not ccb_private.participant_discoverable(row_.creator_participant_id) or not ccb_private.social_allowed(p_actor)) then raise insufficient_privilege; end if;
  if row_.revision is distinct from (target->>'revision')::bigint or exists(select 1 from ccb_private.collaborations where application_id=row_.id)
  or not ((row_.state='Under review' and p_next in ('Shortlisted','Withdrawn')) or (row_.state='Shortlisted' and p_next in ('Accepted','Rejected','Withdrawn'))) then raise exception 'application changed'; end if;
  if p_next='Accepted' then
   if row_.submitted_requirements_revision<>c.current_requirements_revision or row_.proposed_rate_minor is null or row_.currency is distinct from 'INR'
   or row_.proposed_rate_minor>req.maximum_per_creator_minor then raise exception 'proposal unavailable'; end if;
   if exists(select 1 from ccb_private.professional_profiles f where f.participant_id=row_.creator_participant_id and nullif(btrim(f.category),'') is not null
    and jsonb_array_length(coalesce(req.normalized_criteria#>'{categories,required}','[]'))>0 and not exists(select 1 from
    jsonb_array_elements_text(req.normalized_criteria#>'{categories,required}') v where lower(v)=lower(btrim(f.category)))) then raise exception 'category mismatch'; end if;
   reserved:=reserved+row_.proposed_rate_minor;
   if reserved>req.total_budget_minor then raise exception 'combined proposal budget exceeded'; end if;
  end if;
  rev:=row_.revision+1;
  update ccb_private.campaign_applications set state=p_next,revision=rev,updated_at=clock_timestamp() where id=row_.id;
  insert into ccb_private.application_stage_events(application_id,actor_account_id,actor_participant_id,operation_id,previous_state,next_state,revision,campaign_revision,requirements_revision)
  values(row_.id,account,p_actor,p_op,row_.state,p_next,rev,c.current_revision,c.current_requirements_revision);
  event_type:=case when p_next='Accepted' then 'creator-selected' else 'application-updated' end;
  insert into ccb_private.domain_events(kind,schema_version,source_kind,source_ref,source_revision,occurrence_key,actor_account_id,participant_id,organization_id,occurred_at,correlation_id,safe_payload,payload_digest,operation_ref)
  values(event_type,'1','application',row_.id,rev,rev::text,account,p_actor,c.owner_participant_id,statement_timestamp(),p_op,'{}',ccb_private.command_digest('{}'),p_op);
  seen:=seen+1;
 end loop;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(account,p_op,'application-decision',c.id,d,c.id,c.current_revision);
 return seen;
end $$;
revoke all on function ccb_private.p05_applications(uuid,uuid,text,timestamptz,uuid),ccb_private.p05_decide(uuid,uuid,bigint,text,jsonb,boolean,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p05_applications(uuid,uuid,text,timestamptz,uuid) to ccb_workspace_runtime;
grant execute on function ccb_private.p05_decide(uuid,uuid,bigint,text,jsonb,boolean,uuid) to ccb_p02_profile;

