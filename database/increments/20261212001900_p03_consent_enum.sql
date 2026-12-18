-- Cast the consent audience to the installed participant enum on insertion.
create or replace function ccb_private.p03_update_portfolio(p_owner uuid,p_rev bigint,p_fields jsonb,p_action text)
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
    and (not (p_fields->'metrics' ? key) or expires_at<=statement_timestamp());
  insert into ccb_private.portfolio_disclosure_selections(owner_id,selection_kind,key,audience_kind,granted_at,grant_revision)
   select distinct p_owner,'metric',x.key,'brand'::ccb_core.participant_kind,clock_timestamp(),disclosure_rev
    from jsonb_array_elements_text(p_fields->'metrics') x(key)
    where not exists(select 1 from ccb_private.portfolio_disclosure_selections s where s.owner_id=p_owner and s.key=x.key
      and s.selection_kind='metric' and s.audience_kind='brand' and s.revoked_at is null);
  update ccb_private.creator_portfolio_drafts set revision=revision+1,updated_at=clock_timestamp() where creator_participant_id=p_owner;
 elsif p_action in ('publish','unpublish') then
  if p_action='publish' then
   if length(trim(coalesce(old_draft->>'headline','')))=0 then raise exception 'headline required';end if;
   if exists(select 1 from ccb_private.portfolio_publication_heads h join ccb_private.portfolio_publications s on s.id=h.current_publication_id where h.creator_participant_id=p_owner and (s.immutable_profile_snapshot-'revision')=(old_draft-'published'-'revision')) then return;end if;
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


