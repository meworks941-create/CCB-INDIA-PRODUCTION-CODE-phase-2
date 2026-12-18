alter table ccb_private.creator_shortlists add column revision bigint not null default 1 check(revision>0);

create function ccb_private.p05_lists(p_actor uuid) returns table(id uuid,name text,campaign_id uuid,revision bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.workspace_test_access(p_actor) or not ccb_private.social_allowed(p_actor) or not exists(select 1 from ccb_core.organizations where participant_id=p_actor) then raise insufficient_privilege; end if;
 return query select l.id,l.name,l.campaign_id,l.revision from ccb_private.creator_shortlists l where l.owner_participant_id=p_actor order by lower(l.name),l.id limit 40;
end $$;
create function ccb_private.p05_saved_creators(p_actor uuid,p_list uuid,p_after uuid) returns table(id uuid,name text,category text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.workspace_test_access(p_actor) or not ccb_private.social_allowed(p_actor) or not exists(select 1 from ccb_core.organizations where participant_id=p_actor)
 or p_list is not null and not exists(select 1 from ccb_private.creator_shortlists where id=p_list and owner_participant_id=p_actor) then raise insufficient_privilege; end if;
 return query select f.participant_id,f.display_name,f.category from (
 select s.creator_participant_id from ccb_private.saved_creator_refs s where p_list is null and s.owner_participant_id=p_actor
 union all select m.creator_participant_id from ccb_private.creator_shortlist_members m where m.shortlist_id=p_list
 ) members join ccb_private.professional_profiles f on f.participant_id=members.creator_participant_id
 where (p_after is null or f.participant_id>p_after) and ccb_private.participant_discoverable(f.participant_id) and ccb_private.no_pair_block(p_actor,f.participant_id)
 order by f.participant_id limit 21;
end $$;
create function ccb_private.p05_list_command(p_actor uuid,p_list uuid,p_rev bigint,p_action text,p_name text,p_campaign uuid,p_members uuid[],p_op uuid)
returns bigint language plpgsql security definer set search_path='' as $$
declare ac uuid;r ccb_private.creator_shortlists%rowtype;d text;receipt ccb_private.operation_receipts%rowtype;new_rev bigint;
begin
 ac:=ccb_private.lock_actor(p_actor,true);
 if not exists(select 1 from ccb_core.organization_memberships where account_id=ac and organization_id=p_actor and status='active' and role='owner') or not ccb_private.social_allowed(p_actor) then raise insufficient_privilege;end if;
 if p_action is null or p_op is null or p_action not in('create','rename','delete','add','remove') or cardinality(p_members)>500 or p_members is null
 or (p_action in('add','remove')) is distinct from (cardinality(p_members)>0)
 or p_list is null and p_action not in('add','remove') then raise exception 'invalid shortlist operation';end if;
 d:=ccb_private.command_digest(jsonb_build_array(p_actor,p_list,p_rev,p_action,p_name,p_campaign,p_members));
 select * into receipt from ccb_private.operation_receipts where actor_account_id=ac and operation_id=p_op;
 if found then
  if receipt.command_type<>'shortlist' or receipt.normalized_payload_fingerprint<>d then raise exception 'operation reused';end if;
  return receipt.result_revision;
 end if;
 if p_list is not null then
  select * into r from ccb_private.creator_shortlists where id=p_list for update;
  if r.id is not null and r.owner_participant_id<>p_actor then raise insufficient_privilege;end if;
  if p_rev is distinct from coalesce(r.revision,0) or (r.id is null)<>(p_action='create') then raise exception 'list changed'; end if;
 end if;
 if p_action in('create','rename') then
  p_name:=regexp_replace(btrim(p_name),'\s+',' ','g');
  if p_name is null or length(p_name) not between 1 and 80 or lower(p_name) in('saved creators','all saved')
  or exists(select 1 from ccb_private.creator_shortlists l where l.owner_participant_id=p_actor and l.id<>p_list and l.campaign_id is not distinct from (case when p_action='create' then p_campaign else r.campaign_id end) and lower(l.name)=lower(p_name)) then raise exception 'invalid list name';end if;
 end if;
 if p_action='create' then
  if (select count(*) from ccb_private.creator_shortlists where owner_participant_id=p_actor)>=40 or p_campaign is not null and not exists(select 1 from ccb_private.campaigns where id=p_campaign and owner_participant_id=p_actor and status in('open','active') for share) then raise exception 'list unavailable';end if;
  insert into ccb_private.creator_shortlists(id,owner_participant_id,name,campaign_id) values(p_list,p_actor,p_name,p_campaign);
 elsif p_action='delete' then
  delete from ccb_private.creator_shortlist_members where shortlist_id=r.id;
  delete from ccb_private.creator_shortlists where id=r.id;
 elsif p_action='add' then
  if r.campaign_id is not null and not exists(select 1 from ccb_private.campaigns where id=r.campaign_id and owner_participant_id=p_actor and status in('open','active') for share) then raise exception 'campaign closed';end if;
  if exists(select 1 from unnest(p_members) v where not exists(select 1 from ccb_core.creator_accounts cr where cr.participant_id=v and ccb_private.participant_discoverable(v) and ccb_private.no_pair_block(p_actor,v))) then raise insufficient_privilege;end if;
  if p_list is null then insert into ccb_private.saved_creator_refs(owner_participant_id,creator_participant_id) select distinct p_actor,v from unnest(p_members) v on conflict do nothing;
  else insert into ccb_private.creator_shortlist_members(shortlist_id,creator_participant_id,added_by_account_id) select distinct r.id,v,ac from unnest(p_members) v on conflict do nothing;end if;
 elsif p_action='remove' then
  if p_list is null then delete from ccb_private.saved_creator_refs where owner_participant_id=p_actor and creator_participant_id=any(p_members);
  else delete from ccb_private.creator_shortlist_members where shortlist_id=r.id and creator_participant_id=any(p_members);end if;
 end if;
 new_rev:=coalesce(r.revision,0)+1;
 if r.id is not null and p_action<>'delete' then update ccb_private.creator_shortlists set name=case when p_action='rename' then p_name else r.name end,revision=new_rev,updated_at=clock_timestamp() where id=r.id;end if;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,p_op,'shortlist',coalesce(p_list,p_actor),d,coalesce(p_list,p_actor),new_rev);
 return new_rev;
end $$;
revoke all on function ccb_private.p05_lists(uuid),ccb_private.p05_saved_creators(uuid,uuid,uuid),ccb_private.p05_list_command(uuid,uuid,bigint,text,text,uuid,uuid[],uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p05_lists(uuid),ccb_private.p05_saved_creators(uuid,uuid,uuid) to ccb_workspace_runtime;
grant execute on function ccb_private.p05_list_command(uuid,uuid,bigint,text,text,uuid,uuid[],uuid) to ccb_p02_profile;
