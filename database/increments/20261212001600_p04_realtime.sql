-- A topic belongs to one immutable Auth subject. No browser broadcast permission is granted.
create policy ccb_p04_own_invalidation on realtime.messages
 for select to authenticated
 using (extension='broadcast' and (select auth.uid()) is not null
   and (select realtime.topic())='ccb-network:'||(select auth.uid())::text);

-- Realtime joins may cache policy results. Re-evaluate current recipients at every send.
create function ccb_private.p04_emit_change() returns trigger language plpgsql security definer set search_path='' as $$
declare rel uuid; recipient record;
begin
 if tg_table_name='messages' then
  select relationship_id into rel from ccb_private.conversations where id=new.conversation_id;
 else rel:=new.relationship_id;
 end if;
 for recipient in
  select distinct a.auth_user_id from ccb_private.participant_relationships r
  join ccb_core.participants p on p.id in(r.left_participant_id,r.right_participant_id)
  join ccb_core.app_accounts a on a.status='active' and a.auth_user_id is not null
   and (exists(select 1 from ccb_core.creator_accounts c where c.participant_id=p.id and c.owner_account_id=a.id)
    or exists(select 1 from ccb_core.organization_memberships m where m.organization_id=p.id and m.account_id=a.id and m.status='active'))
  join auth.users u on u.id=a.auth_user_id and u.email_confirmed_at is not null
  where r.id=rel and p.status='active' and ccb_private.social_allowed(p.id)
   and exists(select 1 from ccb_private.internal_test_grants g join ccb_private.deployment_state d on d.singleton and d.demo_access_enabled
     and d.environment_key='internal_test'
     where g.account_id=a.id and g.participant_id=p.id and g.permission_key='features.internal_test'
     and g.environment_key='internal_test' and g.revoked_at is null and g.granted_at<=statement_timestamp() and g.expires_at>statement_timestamp())
   and (tg_table_name<>'messages' or ccb_private.no_pair_block(r.left_participant_id,r.right_participant_id))
 loop
   perform realtime.send('{}'::jsonb,'invalidate','ccb-network:'||recipient.auth_user_id::text,true);
 end loop;
 return new;
end $$;
revoke all on function ccb_private.p04_emit_change() from public,anon,authenticated,service_role;
create trigger p04_relationship_invalidate after insert on ccb_private.relationship_transitions for each row execute function ccb_private.p04_emit_change();
create trigger p04_message_invalidate after insert on ccb_private.messages for each row execute function ccb_private.p04_emit_change();
