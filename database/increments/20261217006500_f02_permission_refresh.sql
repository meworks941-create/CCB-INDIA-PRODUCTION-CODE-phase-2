-- Only invalidate. Authorization remains in the existing projections on every read.
create function ccb_private.f02_permission_refresh() returns trigger
 language plpgsql security definer set search_path='' as $$
declare pairs uuid[]:='{}'; self_id uuid; recipient uuid;
begin
 if tg_table_name='f02_follower_decisions' then
  pairs:=array[new.relationship_id];
 elsif tg_table_name='portfolio_disclosure_selections' then
  -- Only current approvals made under the selection being withdrawn.
  select array_agg(d.relationship_id) into pairs
   from ccb_private.f02_follower_decisions d
   join ccb_private.participant_relationships r on r.id=d.relationship_id and r.revision=d.relationship_revision
   where d.selection_id=new.id and d.actor_id=new.owner_id and d.decision='approved'
    and not exists(select from ccb_private.f02_follower_decisions later where later.relationship_id=d.relationship_id
     and later.relationship_revision=d.relationship_revision and later.revision>d.revision);
 elsif tg_table_name='portfolio_disclosure_settings' then
  self_id:=new.creator_participant_id;
 elsif tg_table_name='conversation_read_positions' then
  -- Mute is private. Never signal a private read.
  if tg_op='INSERT' and not new.disclose_reads then return new; end if;
  if tg_op='UPDATE' and old.disclose_reads=new.disclose_reads and
   (not new.disclose_reads or old.through_sequence=new.through_sequence) then return new; end if;
  select array[c.relationship_id] into pairs from ccb_private.conversations c where c.id=new.conversation_id;
 end if;
 for recipient in
  with targets as (
   select self_id as id where self_id is not null
   union
   select unnest(array[r.left_participant_id,r.right_participant_id])
    from ccb_private.participant_relationships r where r.id=any(pairs) and r.state='accepted'
    and ccb_private.no_pair_block(r.left_participant_id,r.right_participant_id)
  )
  select distinct a.auth_user_id from targets t
   join ccb_core.participants p on p.id=t.id and p.status='active'
   join ccb_private.internal_test_grants g on g.participant_id=p.id
   join ccb_core.app_accounts a on a.id=g.account_id and a.status='active'
   join auth.users u on u.id=a.auth_user_id and u.email_confirmed_at is not null
   join ccb_private.deployment_state ds on ds.singleton and ds.demo_access_enabled and ds.environment_key='internal_test'
   where g.permission_key='features.internal_test' and g.environment_key='internal_test' and g.revoked_at is null
    and g.granted_at<=statement_timestamp() and g.expires_at>statement_timestamp()
    and ccb_private.social_allowed(p.id)
    and (exists(select from ccb_core.creator_accounts ca where ca.participant_id=p.id and ca.owner_account_id=a.id)
      or exists(select from ccb_core.organization_memberships m where m.organization_id=p.id and m.account_id=a.id
        and m.status='active' and m.revoked_at is null and (tg_table_name='conversation_read_positions' or m.role='owner')))
 loop
  begin
   perform realtime.send('{}'::jsonb,'invalidate','ccb-network:'||recipient::text,true);
  exception when others then
   -- Never make a withdrawal depend on transport availability. P04 also rechecks periodically.
   raise warning 'Private permission refresh unavailable (%)',sqlstate;
  end;
 end loop;
 return new;
end $$;
revoke all on function ccb_private.f02_permission_refresh() from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile;
create index f02_active_selection_lookup on ccb_private.f02_follower_decisions(selection_id) where selection_id is not null;
create trigger f02_permission_decision after insert on ccb_private.f02_follower_decisions
 for each row execute function ccb_private.f02_permission_refresh();
create trigger f02_permission_withdrawal after update of revoked_at on ccb_private.portfolio_disclosure_selections
 for each row when(old.revoked_at is null and new.revoked_at is not null and new.key='followers')
 execute function ccb_private.f02_permission_refresh();
create trigger f02_permission_self after insert or update of revision on ccb_private.portfolio_disclosure_settings
 for each row execute function ccb_private.f02_permission_refresh();
create trigger f02_permission_position after insert or update of disclose_reads,through_sequence on ccb_private.conversation_read_positions
 for each row execute function ccb_private.f02_permission_refresh();
