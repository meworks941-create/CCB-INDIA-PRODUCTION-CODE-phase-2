-- Internal request history for the only individual Instagram metric supported by P11.
-- No measured values, keys, contact details or delivery side effects.
create table ccb_private.f02_follower_decisions(
 relationship_id uuid not null references ccb_private.participant_relationships(id),
 relationship_revision bigint not null,
 revision bigint not null check(revision>0),
 actor_id uuid not null references ccb_core.participants(id),
 actor_account uuid not null references ccb_core.app_accounts(id),
 decision text not null check(decision in ('requested','withdrawn','approved','rejected','revoked')),
 selection_id uuid references ccb_private.portfolio_disclosure_selections(id),
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(relationship_id,relationship_revision,revision),
 check((decision='approved')=(selection_id is not null))
);
alter table ccb_private.f02_follower_decisions enable row level security;
revoke all on ccb_private.f02_follower_decisions from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile;

-- Private helper, never executable by a browser or either application role.
create function ccb_private.f02_follower_state(p_pair uuid,p_version bigint)
returns table(state text,revision bigint)
language sql stable security definer set search_path='' as $$
 select case when d.decision='approved' and not exists(
  select 1 from ccb_private.portfolio_disclosure_selections s
  where s.id=d.selection_id and s.owner_id=d.actor_id and s.revoked_at is null
   and (s.expires_at is null or s.expires_at>statement_timestamp())
 ) then 'revoked' else coalesce(d.decision,'none') end,coalesce(d.revision,0)
 from (values(1)) seed(n) left join lateral (
  select x.decision,x.selection_id,x.actor_id,x.revision from ccb_private.f02_follower_decisions x
  where x.relationship_id=p_pair and x.relationship_revision=p_version order by x.revision desc limit 1
 ) d on true
$$;

create function ccb_private.f02_follower_requests(p_actor uuid,p_targets uuid[])
returns table(target uuid,pair_version text,decision text,version text)
language sql stable security definer set search_path='' as $$
 select b.id,r.revision::text,f.state,f.revision::text
 from ccb_core.participants a join ccb_core.participants b on b.id=any(p_targets)
 join ccb_private.participant_relationships r on r.left_participant_id=least(a.id,b.id) and r.right_participant_id=greatest(a.id,b.id)
 cross join lateral ccb_private.f02_follower_state(r.id,r.revision) f
 where a.id=p_actor and cardinality(p_targets) between 1 and 20 and r.state='accepted'
  and ((a.kind='brand' and b.kind='creator') or (a.kind='creator' and b.kind='brand'))
  and ccb_private.workspace_test_access(a.id) and ccb_private.p12_owner(a.id)
  and ccb_private.social_allowed(a.id) and ccb_private.social_allowed(b.id)
  and ccb_private.participant_discoverable(b.id) and ccb_private.pair_allowed(a.id,b.id,false)
  and ccb_private.no_pair_block(a.id,b.id)
$$;

create function ccb_private.f02_follower_change(p_actor uuid,p_target uuid,p_pair_version bigint,p_version bigint,p_action text)
returns void language plpgsql security definer set search_path='' as $$
declare pair uuid; prior record; link uuid; side text;
begin
 perform ccb_private.lock_actor(p_actor,true);
 if not coalesce(ccb_private.p12_owner(p_actor),false) then raise insufficient_privilege;end if;
 select id into pair from ccb_private.participant_relationships
  where left_participant_id=least(p_actor,p_target) and right_participant_id=greatest(p_actor,p_target)
    and state='accepted' and revision=p_pair_version for update;
 if pair is null then raise insufficient_privilege;end if;
 select * into prior from ccb_private.f02_follower_requests(p_actor,array[p_target]);
 if prior.target is null then raise insufficient_privilege;end if;
 if prior.version::bigint is distinct from p_version then raise exception 'stale consent decision';end if;
 select kind::text into side from ccb_core.participants where id=p_actor;
 if not coalesce(
    (side='brand' and p_action='requested' and prior.decision in ('none','rejected','revoked','withdrawn'))
 or (side='brand' and p_action='withdrawn' and prior.decision='requested')
 or (side='creator' and p_action in ('approved','rejected') and prior.decision='requested')
 or (side='creator' and p_action='revoked' and prior.decision='approved'),false) then raise insufficient_privilege;end if;
 if p_action='approved' then
  select id into link from ccb_private.portfolio_disclosure_selections where owner_id=p_actor
   and selection_kind='metric' and audience_kind='brand' and key='followers' and revoked_at is null
   and (expires_at is null or expires_at>statement_timestamp()) for update;
  if link is null then raise exception 'select followers first';end if;
 end if;
 insert into ccb_private.f02_follower_decisions(relationship_id,relationship_revision,revision,actor_id,actor_account,decision,selection_id)
 values(pair,p_pair_version,p_version+1,p_actor,ccb_private.current_account_id(),p_action,link);
end $$;

revoke all on function ccb_private.f02_follower_state(uuid,bigint),ccb_private.f02_follower_requests(uuid,uuid[]),
 ccb_private.f02_follower_change(uuid,uuid,bigint,bigint,text) from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile;
grant execute on function ccb_private.f02_follower_requests(uuid,uuid[]) to ccb_workspace_runtime;
grant execute on function ccb_private.f02_follower_change(uuid,uuid,bigint,bigint,text) to ccb_p02_profile;

-- Narrow the named viewer permission. The release switch and C14 rules still apply.
do $$
declare def text; updated text;
begin
 select pg_get_functiondef('ccb_private.p11_features(uuid,uuid[])'::regprocedure) into def;
 if md5(def)<>'4420d4e7bccfa6f0bf337391d63f8d98' then raise exception 'Review P11 drift';end if;
 updated:=replace(def,$old$pub.connected and pub.metrics ? 'followers'$old$,
 $new$pub.connected and pub.metrics ? 'followers' and exists (
  select 1 from ccb_private.participant_relationships pair
  cross join lateral ccb_private.f02_follower_state(pair.id,pair.revision) decision
  where pair.left_participant_id=least(viewer,pool.participant_id) and pair.right_participant_id=greatest(viewer,pool.participant_id)
   and pair.state='accepted' and decision.state='approved'
 )$new$);
 if updated=def then raise exception 'Review P11 predicate';end if;
 execute updated;
end $$;
