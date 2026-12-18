-- Preserve draft, immutable publication and revocable disclosure heads.
create function ccb_private.p03_portfolio_owner(p_owner uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select ccb_private.workspace_test_access(p_owner) and exists(
  select 1 from ccb_core.creator_accounts c where c.participant_id=p_owner and c.owner_account_id=ccb_private.current_account_id())
$$;

create function ccb_private.p03_portfolio_draft(p_owner uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('owner',p_owner,'handle','@'||c.public_ccb_id,
   'name',d.display_name,'headline',d.headline,'bio',d.bio,'location',d.location,'template',d.template_key,'revision',d.revision,
   'details',coalesce(i.text_value::jsonb,'{}'::jsonb),'published',h.current_publication_id is not null,
   'metrics',coalesce((select jsonb_agg(s.key order by s.key) from ccb_private.portfolio_disclosure_selections s
       where s.owner_id=p_owner and s.audience_kind='brand' and s.selection_kind='metric' and s.revoked_at is null
       and (s.expires_at is null or s.expires_at>statement_timestamp())), '[]'::jsonb))
 from ccb_core.creator_accounts c join ccb_private.creator_portfolio_drafts d on d.creator_participant_id=c.participant_id
 left join ccb_private.portfolio_draft_items i on i.creator_participant_id=c.participant_id and i.kind='p03-details' and i.ordinal=0
 left join ccb_private.portfolio_publication_heads h on h.creator_participant_id=c.participant_id
 where c.participant_id=p_owner and ccb_private.p03_portfolio_owner(p_owner)
$$;

create function ccb_private.p03_update_portfolio(p_owner uuid,p_rev bigint,p_fields jsonb,p_action text)
returns void language plpgsql security definer set search_path='' as $$
declare old_draft jsonb; last_rev bigint; disclosure_rev bigint; pub uuid;
begin
 perform ccb_private.lock_actor(p_owner,true);
 if not ccb_private.p03_portfolio_owner(p_owner) then raise insufficient_privilege;end if;
 old_draft:=ccb_private.p03_portfolio_draft(p_owner);
 if old_draft is null or p_rev is null or (old_draft->>'revision')::bigint<>p_rev then raise exception 'stale portfolio revision';end if;
 if p_action='save' then
  if p_fields is null or not (length(p_fields->>'name') between 1 and 100 and length(p_fields->>'headline') between 0 and 100
    and length(p_fields->>'bio')<=3000 and length(p_fields->>'location')<=160
    and p_fields->>'template' in('editorial','minimal','studio','spotlight','journal','gallery') and jsonb_typeof(p_fields->'details')='object')
    or length(p_fields::text)>32000 then raise exception 'invalid portfolio';end if;
  update ccb_private.creator_portfolio_drafts set display_name=p_fields->>'name',headline=p_fields->>'headline',bio=p_fields->>'bio',
    location=p_fields->>'location',template_key=p_fields->>'template',revision=revision+1,updated_at=clock_timestamp() where creator_participant_id=p_owner;
  insert into ccb_private.portfolio_draft_items(creator_participant_id,kind,ordinal,text_value) values(p_owner,'p03-details',0,(p_fields->'details')::text)
   on conflict(creator_participant_id,kind,ordinal) do update set text_value=excluded.text_value,revision=ccb_private.portfolio_draft_items.revision+1;
 elsif p_action='consent' then
  if jsonb_typeof(p_fields->'metrics')<>'array' or length(p_fields::text)>4096 then raise exception 'invalid consent';end if;
  insert into ccb_private.portfolio_disclosure_settings(creator_participant_id,policy_version) values(p_owner,'c14-p03')
   on conflict(creator_participant_id) do update set revision=ccb_private.portfolio_disclosure_settings.revision+1,updated_at=clock_timestamp()
   returning revision into disclosure_rev;
  update ccb_private.portfolio_disclosure_selections set revoked_at=clock_timestamp()
   where owner_id=p_owner and selection_kind='metric' and audience_kind='brand' and revoked_at is null
    and not (p_fields->'metrics' ? key);
  insert into ccb_private.portfolio_disclosure_selections(owner_id,selection_kind,key,audience_kind,granted_at,grant_revision)
   select distinct p_owner,'metric',x.key,'brand',clock_timestamp(),disclosure_rev
    from jsonb_array_elements_text(p_fields->'metrics') x(key)
    where not exists(select 1 from ccb_private.portfolio_disclosure_selections s where s.owner_id=p_owner and s.key=x.key
      and s.selection_kind='metric' and s.audience_kind='brand' and s.revoked_at is null);
  update ccb_private.creator_portfolio_drafts set revision=revision+1,updated_at=clock_timestamp() where creator_participant_id=p_owner;
 elsif p_action in ('publish','unpublish') then
  if p_action='publish' then
   if length(trim(coalesce(old_draft->>'headline','')))=0 then raise exception 'headline required';end if;
   select coalesce(max(publication_revision),0)+1 into last_rev from ccb_private.portfolio_publications where creator_participant_id=p_owner;
   insert into ccb_private.portfolio_publications(creator_participant_id,publication_revision,published_at,draft_revision,immutable_profile_snapshot,policy_version)
    values(p_owner,last_rev,clock_timestamp(),p_rev,old_draft-'published','c14-p03') returning id into pub;
  end if;
  insert into ccb_private.portfolio_publication_heads(creator_participant_id,current_publication_id) values(p_owner,pub)
   on conflict(creator_participant_id) do update set current_publication_id=excluded.current_publication_id,
    updated_at=clock_timestamp(),revision=ccb_private.portfolio_publication_heads.revision+1;
  update ccb_private.creator_portfolio_drafts set revision=revision+1,updated_at=clock_timestamp() where creator_participant_id=p_owner;
 else raise exception 'invalid portfolio command';
 end if;
end $$;

create function ccb_private.p03_portfolio_projection(p_viewer uuid,p_owner uuid,p_preview text)
returns table(snapshot jsonb,metrics jsonb,viewer_kind text,connected boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.workspace_test_access(p_viewer) or not ccb_private.social_allowed(p_viewer) then return;end if;
 if p_preview is not null then
  if p_owner<>p_viewer or not ccb_private.p03_portfolio_owner(p_viewer) or p_preview not in('connected','not-connected') then return;end if;
  return query select p,case when p_preview='connected' then p->'metrics' else '[]'::jsonb end,'brand',p_preview='connected'
   from ccb_private.p03_portfolio_draft(p_owner) p;return;
 end if;
 if p_owner=p_viewer then
  if not ccb_private.p03_portfolio_owner(p_viewer) then return;end if;
 elsif not (ccb_private.pair_allowed(p_viewer,p_owner,false) and ccb_private.participant_discoverable(p_owner)
      and ccb_private.no_pair_block(p_viewer,p_owner)) then return;
 end if;
 return query
 select s.immutable_profile_snapshot-'metrics',
  case when viewer.kind='brand' and r.state='accepted' then coalesce((
   select jsonb_agg(d.key order by d.key)
   from ccb_private.portfolio_disclosure_selections d where d.owner_id=p_owner and d.audience_kind='brand'
    and d.selection_kind='metric' and d.revoked_at is null and (d.expires_at is null or d.expires_at>statement_timestamp())), '[]'::jsonb)
   else '[]'::jsonb end,
  viewer.kind::text,coalesce(r.state='accepted',false)
 from ccb_private.portfolio_publication_heads h join ccb_private.portfolio_publications s on s.id=h.current_publication_id and s.creator_participant_id=h.creator_participant_id
 join ccb_core.participants viewer on viewer.id=p_viewer
 left join ccb_private.participant_relationships r on r.left_participant_id=least(p_owner,p_viewer) and r.right_participant_id=greatest(p_owner,p_viewer)
 where h.creator_participant_id=p_owner;
end $$;

revoke all on function ccb_private.p03_portfolio_owner(uuid),ccb_private.p03_portfolio_draft(uuid),
 ccb_private.p03_update_portfolio(uuid,bigint,jsonb,text),ccb_private.p03_portfolio_projection(uuid,uuid,text)
 from public,anon,authenticated,service_role;
grant execute on function ccb_private.p03_portfolio_draft(uuid),ccb_private.p03_portfolio_projection(uuid,uuid,text) to ccb_workspace_runtime;
grant execute on function ccb_private.p03_update_portfolio(uuid,bigint,jsonb,text) to ccb_p02_profile;
