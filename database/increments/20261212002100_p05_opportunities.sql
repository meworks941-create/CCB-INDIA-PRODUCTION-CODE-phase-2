create function ccb_private.p05_opportunities(p_actor uuid,p_id uuid,p_query text,p_saved boolean,p_before timestamptz,p_before_id uuid)
returns table(listing jsonb,profile_category text,profile_revision bigint,saved boolean,stage text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.workspace_test_access(p_actor) or not ccb_private.social_allowed(p_actor)
 or not exists(select 1 from ccb_core.creator_accounts where participant_id=p_actor) then raise insufficient_privilege; end if;
 if length(p_query)>120 or p_query is null or (p_before is null)<>(p_before_id is null) then raise exception 'invalid page'; end if;
 return query select jsonb_strip_nulls(jsonb_build_object('id',c.id,'title',r.title,'description',r.description,'category',r.category,'city',r.city,
  'objective',r.objective,'deadline',r.application_deadline,'startDate',r.start_date,'endDate',r.end_date,'timezone',r.timezone,
  'contentGuidelines',r.content_guidelines,'targetCountry',r.target_country,'targetAgeGroups',r.target_age_groups,'requiredLanguages',r.required_languages,
  'requiredFormats',r.required_formats,'opportunityCriteria',v.normalized_criteria,'creators',v.planned_creator_slots,
  'deliverableCount',(select max(quantity_per_creator) from ccb_private.campaign_deliverable_requirements where campaign_id=c.id and requirements_revision=c.current_requirements_revision),
  'brand',f.display_name,'status','Open','updatedAt',c.updated_at,'revision',c.current_revision,'requirementsRevision',c.current_requirements_revision)),
  me.category,me.revision,s.campaign_id is not null,a.state
 from ccb_private.campaigns c
 join ccb_private.campaign_revisions r on (r.campaign_id,r.revision)=(c.id,c.current_revision)
 join ccb_private.campaign_requirement_versions v on (v.campaign_id,v.requirements_revision)=(c.id,c.current_requirements_revision)
 join ccb_private.professional_profiles f on f.participant_id=c.owner_participant_id
 join ccb_private.professional_profiles me on me.participant_id=p_actor
 left join ccb_private.saved_opportunities s on (s.campaign_id,s.creator_participant_id)=(c.id,p_actor)
 left join ccb_private.campaign_applications a on (a.campaign_id,a.creator_participant_id)=(c.id,p_actor)
 where (p_id is null or c.id=p_id) and c.status='open' and ccb_private.participant_discoverable(c.owner_participant_id) and ccb_private.no_pair_block(p_actor,c.owner_participant_id)
 and r.application_deadline>=(statement_timestamp() at time zone r.timezone)::date and (not p_saved or s.campaign_id is not null)
 and (p_query='' or strpos(lower(concat_ws(' ',r.title,r.category,r.city,f.display_name,r.description,array_to_string(r.required_formats,' '))),lower(p_query))>0)
 and (p_before is null or (c.updated_at,c.id)<(p_before,p_before_id)) order by c.updated_at desc,c.id desc limit 21;
end $$;

create function ccb_private.p05_opportunity_command(p_actor uuid,p_campaign uuid,p_command text,p_revision bigint,p_profile_rev bigint,p_amount bigint,p_op uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare owner_id uuid; account uuid; c ccb_private.campaigns%rowtype; receipt ccb_private.operation_receipts%rowtype;
 d text; app_id uuid; cap int; profile_rev bigint;
begin
 select owner_participant_id into owner_id from ccb_private.campaigns where id=p_campaign;
 if owner_id is null then raise insufficient_privilege; end if;
 account:=ccb_private.lock_social_pair(p_actor,owner_id,true);
 if not exists(select 1 from ccb_core.creator_accounts where participant_id=p_actor) then raise insufficient_privilege; end if;
 if p_command is null or p_command not in ('apply','save','unsave') or p_op is null then raise exception 'invalid opportunity action'; end if;
 select * into c from ccb_private.campaigns where id=p_campaign for update;
 d:=ccb_private.command_digest(jsonb_build_array(p_actor,p_campaign,p_command,p_revision,p_profile_rev,p_amount));
 select * into receipt from ccb_private.operation_receipts where actor_account_id=account and operation_id=p_op;
 if found then
  if receipt.command_type<>'opportunity' or receipt.normalized_payload_fingerprint<>d then raise exception 'operation reused'; end if;
  return receipt.result_ref;
 end if;
 select p.revision into profile_rev from ccb_private.professional_profiles p where p.participant_id=p_actor for share;
 if p_command<>'unsave' and (p_revision is distinct from c.current_revision or p_profile_rev is distinct from profile_rev
 or not exists(select 1 from ccb_private.p05_opportunities(p_actor,p_campaign,'',false,null,null))) then raise exception 'listing changed'; end if;
 if p_command='apply' then
  if p_amount is null or p_amount not between 100 and 10000000000 or mod(p_amount,100)<>0 then raise exception 'invalid proposed fee'; end if;
  select planned_creator_slots into cap from ccb_private.campaign_requirement_versions where campaign_id=c.id and requirements_revision=c.current_requirements_revision;
  if (select count(*) from ccb_private.campaign_applications where campaign_id=c.id and state not in ('Invited','Under review','Shortlisted','Withdrawn','Rejected'))>=cap then raise exception 'no slots'; end if;
  insert into ccb_private.campaign_applications(campaign_id,creator_participant_id,state,submitted_campaign_revision,submitted_requirements_revision,proposed_rate_minor,currency)
  values(c.id,p_actor,'Under review',c.current_revision,c.current_requirements_revision,p_amount,'INR') returning id into app_id;
  insert into ccb_private.application_stage_events(application_id,actor_account_id,actor_participant_id,operation_id,next_state,revision,campaign_revision,requirements_revision)
  values(app_id,account,p_actor,p_op,'Under review',1,c.current_revision,c.current_requirements_revision);
  insert into ccb_private.domain_events(kind,schema_version,source_kind,source_ref,source_revision,occurrence_key,actor_account_id,participant_id,organization_id,occurred_at,correlation_id,safe_payload,payload_digest,operation_ref)
  values('application-received','1','application',app_id,1,'1',account,p_actor,owner_id,statement_timestamp(),p_op,'{}',ccb_private.command_digest('{}'),p_op);
 elsif p_command='save' then
  insert into ccb_private.saved_opportunities(creator_participant_id,campaign_id) values(p_actor,c.id) on conflict do nothing;
 else
  delete from ccb_private.saved_opportunities where creator_participant_id=p_actor and campaign_id=c.id;
 end if;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(account,p_op,'opportunity',c.id,d,coalesce(app_id,c.id),case when app_id is null then c.current_revision else 1 end);
 return coalesce(app_id,c.id);
end $$;
revoke all on function ccb_private.p05_opportunities(uuid,uuid,text,boolean,timestamptz,uuid),ccb_private.p05_opportunity_command(uuid,uuid,text,bigint,bigint,bigint,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p05_opportunities(uuid,uuid,text,boolean,timestamptz,uuid) to ccb_workspace_runtime,ccb_p02_profile;
grant execute on function ccb_private.p05_opportunity_command(uuid,uuid,text,bigint,bigint,bigint,uuid) to ccb_p02_profile;

