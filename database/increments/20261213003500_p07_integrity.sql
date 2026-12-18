-- Use the collaboration as the serialization point for dependency additions.
create function ccb_private.p07_check_dependency() returns trigger language plpgsql set search_path='' as $$
begin
 perform 1 from ccb_private.collaborations where id=new.collaboration_id for update;
 if new.requires not in ('approved','completed','published') or exists(
  with recursive ancestors(id) as (
   select new.prerequisite_unit_id union
   select d.prerequisite_unit_id from ancestors a join ccb_private.deliverable_dependencies d on d.dependent_unit_id=a.id and d.collaboration_id=new.collaboration_id
  ) select 1 from ancestors where id=new.dependent_unit_id
 ) then raise exception 'invalid dependency';end if;
 return new;
end $$;
create trigger p07_dependency_guard before insert or update on ccb_private.deliverable_dependencies for each row execute function ccb_private.p07_check_dependency();

create function ccb_private.p07_close_schedule() returns trigger language plpgsql set search_path='' as $$
begin
 if new.lifecycle in ('completed','cancelled') and new.lifecycle<>old.lifecycle then
  update ccb_private.collaboration_commitments set state=new.lifecycle where collaboration_id=new.id and state='scheduled';
 end if;
 return new;
end $$;
create trigger p07_schedule_close after update of lifecycle on ccb_private.collaborations for each row execute function ccb_private.p07_close_schedule();

-- Cancellation closes operational work. Recorded obligations and contract evidence remain in place.
create function ccb_private.p07_cancel(p_actor uuid,p_coll uuid,p_rev bigint,p_op uuid)
returns bigint language plpgsql security definer set search_path='' as $$
declare ac uuid;w ccb_private.collaborations%rowtype;receipt ccb_private.operation_receipts%rowtype;d text;
begin
 ac:=ccb_private.lock_actor(p_actor,false);
 select * into w from ccb_private.collaborations where id=p_coll and source_kind='platform';
 if w.id is null or p_actor not in (w.commercial_owner_participant_id,w.creator_participant_id)
 or p_actor=w.commercial_owner_participant_id and not exists(select 1 from ccb_core.organization_memberships where organization_id=p_actor and account_id=ac and role='owner' and status='active') then raise insufficient_privilege;end if;
 perform 1 from ccb_private.campaigns where id=w.campaign_id for update;
 select * into strict w from ccb_private.collaborations where id=p_coll for update;
 d:=ccb_private.command_digest(jsonb_build_array(p_actor,p_coll,p_rev));
 select * into receipt from ccb_private.operation_receipts where actor_account_id=ac and operation_id=p_op;
 if found then
  if receipt.command_type<>'cancel-work' or receipt.normalized_payload_fingerprint<>d then raise exception 'operation reused';end if;
  return receipt.result_revision;
 end if;
 if p_op is null or p_rev is distinct from w.revision or w.lifecycle not in ('confirmed','in-progress') or not exists(select 1 from ccb_private.accepted_agreements where collaboration_id=w.id) then raise exception 'cancellation unavailable';end if;
 update ccb_private.collaborations set lifecycle='cancelled',revision=w.revision+1,updated_at=clock_timestamp() where id=w.id;
 insert into ccb_private.collaboration_transitions(collaboration_id,actor_account_id,actor_participant_id,action,previous_state,next_state,operation_id,revision)
 values(w.id,ac,p_actor,'cancel',w.lifecycle,'cancelled',p_op,w.revision+1);
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,p_op,'cancel-work',w.id,d,w.id,w.revision+1);
 perform ccb_private.p06_event('campaign-updated','collaboration',w.id,w.revision+1,p_actor,w.commercial_owner_participant_id,p_op);
 return w.revision+1;
end $$;
create function ccb_private.p08_notices(p_actor uuid) returns table(action text,notice text,at_time timestamptz,reversed boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.is_current_member(p_actor) then raise insufficient_privilege;end if;
 return query select d.action,d.safe_notice,d.occurred_at,r.reversed_at is not null
 from ccb_private.moderation_cases c join ccb_private.moderation_case_commands d on d.case_id=c.id
 left join ccb_private.moderation_restrictions r on r.issuing_command_id=d.id
 where c.reported_participant_id=p_actor and d.action in ('warn','restrict-social','restrict-review') and d.safe_notice is not null
 order by d.occurred_at desc,d.id limit 50;
end $$;
revoke all on function ccb_private.p07_check_dependency(),ccb_private.p07_close_schedule(),ccb_private.p07_cancel(uuid,uuid,bigint,uuid),ccb_private.p08_notices(uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p07_cancel(uuid,uuid,bigint,uuid) to ccb_p02_profile;
grant execute on function ccb_private.p08_notices(uuid) to ccb_workspace_runtime;
