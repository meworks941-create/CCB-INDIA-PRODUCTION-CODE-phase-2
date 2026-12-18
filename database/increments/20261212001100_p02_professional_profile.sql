-- Forward-only addition for category and the professional HTTPS reference.
-- Applied by the pinned P02 provisioning transaction. No client table privileges.
alter table ccb_private.professional_profiles
  add column category text check (length(category) between 1 and 100),
  add column professional_url text check (length(professional_url)<=512 and professional_url ~ '^https://');

create function ccb_private.edit_owned_profile(p_id uuid, p_revision bigint, p_name text,
 p_description text, p_location text, p_category text, p_url text)
returns bigint language plpgsql security definer set search_path='' as $$
declare actor uuid; next_revision bigint;
begin
 actor:=ccb_private.lock_actor(p_id,false);
 if not ccb_private.can_enter_workspace(p_id) or not (
    exists(select 1 from ccb_core.creator_accounts where participant_id=p_id and owner_account_id=actor)
    or exists(select 1 from ccb_core.organization_memberships where organization_id=p_id and account_id=actor and status='active' and role='owner')
 ) then raise exception 'workspace denied' using errcode='42501'; end if;
 if p_revision<1 or p_revision is null then raise exception 'revision required'; end if;
 next_revision:=ccb_api.save_professional_profile(p_id,p_name,p_description,p_location,p_revision);
 update ccb_private.professional_profiles set category=nullif(p_category,''),professional_url=nullif(p_url,'') where participant_id=p_id;
 return next_revision;
end $$;
revoke all on function ccb_private.edit_owned_profile(uuid,bigint,text,text,text,text,text) from public,authenticated,anon,service_role;
grant usage on schema ccb_private to ccb_p02_profile;
grant execute on function ccb_private.edit_owned_profile(uuid,bigint,text,text,text,text,text) to ccb_p02_profile;
