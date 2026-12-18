-- Preferences belong to the reader, not the entire organization.
alter table ccb_private.conversation_read_positions
 add column muted boolean not null default false,add column disclose_reads boolean not null default false,
 add column preference_revision bigint not null default 0,add column membership_generation bigint;
create function ccb_private.f01_member(p uuid,a uuid) returns bigint language sql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
 select coalesce((select revision from ccb_core.organization_memberships where organization_id=p and account_id=a and status='active' and revoked_at is null),
 (select 1 from ccb_core.creator_accounts where participant_id=p and owner_account_id=a))
$$;
create function ccb_private.f01_thread(p uuid,c uuid) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare ac uuid:=current_account_id(); own conversation_read_positions%rowtype;peer uuid;upto bigint;
begin
 if not coalesce(can_read_conversation(c,p) and workspace_test_access(p),false) then raise insufficient_privilege;end if;
 select * into own from conversation_read_positions where conversation_id=c and participant_id=p and account_id=ac;
 select case when r.left_participant_id=p then r.right_participant_id else r.left_participant_id end into peer from conversations t join participant_relationships r on r.id=t.relationship_id where t.id=c and r.state='accepted' and p in(r.left_participant_id,r.right_participant_id) and no_pair_block(r.left_participant_id,r.right_participant_id);
 select max(q.through_sequence) into upto from conversation_read_positions q join ccb_core.app_accounts u on u.id=q.account_id and u.status='active'
 where q.conversation_id=c and q.participant_id=peer and q.disclose_reads and q.membership_generation=f01_member(peer,q.account_id) and social_allowed(peer);
 return jsonb_build_object('revision',coalesce(own.preference_revision,0),'muted',coalesce(own.muted and own.membership_generation=f01_member(p,ac),false),
 'share',coalesce(own.disclose_reads and own.membership_generation=f01_member(p,ac),false),'seen',upto::text);
end$$;
create function ccb_private.f01_thread_set(p uuid,c uuid,rev bigint,m boolean,s boolean) returns jsonb language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare ac uuid:=lock_actor(p,true);current_ jsonb;
begin
 current_:=f01_thread(p,c);
 if rev is distinct from (current_->>'revision')::bigint then
  if (current_->>'muted')::boolean=m and (current_->>'share')::boolean=s then return current_;end if;
  raise exception 'changed';
 end if;
 insert into conversation_read_positions(conversation_id,participant_id,account_id,muted,disclose_reads,preference_revision,membership_generation)
 values(c,p,ac,m,s,rev+1,f01_member(p,ac))
 on conflict(conversation_id,participant_id,account_id) do update set muted=m,disclose_reads=s,preference_revision=rev+1,membership_generation=f01_member(p,ac) where conversation_read_positions.preference_revision=rev;
 if not found then raise exception 'stale';end if;
 perform p15_wake(ac);
 perform p15_wake(account_id) from conversation_read_positions where conversation_id=c and participant_id<>p;
 return f01_thread(p,c);
end$$;
revoke all on function ccb_private.f01_member(uuid,uuid),ccb_private.f01_thread(uuid,uuid),ccb_private.f01_thread_set(uuid,uuid,bigint,boolean,boolean) from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile;
grant execute on function ccb_private.f01_thread(uuid,uuid) to ccb_workspace_runtime;
grant execute on function ccb_private.f01_thread_set(uuid,uuid,bigint,boolean,boolean) to ccb_p02_profile;
do $patch$
declare src text:=pg_get_functiondef('ccb_private.p15_notify(ccb_private.domain_events)'::regprocedure);changed text;
begin
 changed:=replace(src,$old$when exists(select from notification_preferences$old$,$new$when t.k='message-received' and exists(select from conversation_read_positions where conversation_id=t.r and account_id=ac and participant_id=t.p and muted and membership_generation=f01_member(t.p,ac)) then 'disabled' when exists(select from notification_preferences$new$);
 if src=changed then raise exception 'unexpected notify';end if;
 execute changed;
end$patch$;

