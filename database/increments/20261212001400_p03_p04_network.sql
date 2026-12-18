-- Narrow application projections around the installed lifecycle commands.
create or replace function ccb_private.can_read_conversation(p_conversation uuid,p_actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select ccb_private.workspace_test_access(p_actor) and exists(
  select 1 from ccb_private.conversations c join ccb_private.participant_relationships r on r.id=c.relationship_id
  where c.id=p_conversation and p_actor in(r.left_participant_id,r.right_participant_id)
    and ccb_private.pair_allowed(r.left_participant_id,r.right_participant_id,true)
    and ccb_private.participant_discoverable(r.left_participant_id) and ccb_private.participant_discoverable(r.right_participant_id)
    and ccb_private.no_pair_block(r.left_participant_id,r.right_participant_id))
$$;

create function ccb_private.p03_network(p_actor uuid,p_list text,p_kind text,p_query text,p_after uuid)
returns table(participant_id uuid,kind text,name text,description text,location text,category text,
 relationship_id uuid,revision bigint,state text,sender uuid,own_block boolean,can_message boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.workspace_test_access(p_actor) or not ccb_private.social_allowed(p_actor) then raise insufficient_privilege;end if;
 if p_list not in('discover','received','sent','connected','blocked','recipient') or p_query is null or length(p_query)>120
    or p_kind not in('all','creator','brand','agent') then raise exception 'invalid directory selection';end if;
 return query
 select p.id,p.kind::text,f.display_name,
   case when p_list<>'blocked' then f.description end,
   case when p_list<>'blocked' then f.location end,
   case when p_list<>'blocked' then f.category end,
   r.id,coalesce(r.revision,0),coalesce(r.state,'none'),r.sender_participant_id,b.relationship_id is not null,
   coalesce(p_list<>'blocked' and r.state='accepted' and ccb_private.pair_allowed(p_actor,p.id,true), false)
 from ccb_core.participants p
 join ccb_private.professional_profiles f on f.participant_id=p.id
 left join ccb_private.participant_relationships r
   on r.left_participant_id=least(p_actor,p.id) and r.right_participant_id=greatest(p_actor,p.id)
 left join ccb_private.directional_blocks b on b.relationship_id=r.id and b.blocker_participant_id=p_actor
 where p.id<>p_actor and (p_after is null or p.id>p_after)
   and (p_kind='all' or p.kind::text=p_kind)
   and (p_query='' or strpos(lower(concat_ws(' ',f.display_name,case when p_list<>'blocked' then f.location end,case when p_list<>'blocked' then f.category end)),lower(p_query))>0)
   and ((p_list='blocked' and b.relationship_id is not null) or (p_list<>'blocked'
     and ccb_private.pair_allowed(p_actor,p.id,false) and ccb_private.participant_discoverable(p.id)
     and ccb_private.no_pair_block(p_actor,p.id) and
       (p_list='discover' or (p_list='connected' and r.state='accepted')
        or (p_list='recipient' and r.state='accepted' and ccb_private.pair_allowed(p_actor,p.id,true))
        or (p_list='received' and r.state='pending' and r.sender_participant_id<>p_actor)
        or (p_list='sent' and r.state='pending' and r.sender_participant_id=p_actor))))
 order by p.id limit 21;
end $$;

create function ccb_private.p03_relationship(p_actor uuid,p_target uuid,p_action text,p_rev bigint,p_op uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform ccb_private.lock_social_pair(p_actor,p_target,false);
 if not ccb_private.workspace_test_access(p_actor) or not ccb_private.social_allowed(p_actor) then raise insufficient_privilege;end if;
 return ccb_api.change_relationship(p_actor,p_target,p_action,p_rev,p_op);
end $$;

create function ccb_private.p04_inbox(p_actor uuid,p_query text,p_unread boolean,p_before timestamptz,p_id uuid,p_selected uuid)
returns table(id uuid,relationship_id uuid,participant_id uuid,name text,kind text,latest_at text,last_sequence bigint,
 count_unread bigint,preview text,can_send boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.workspace_test_access(p_actor) then raise insufficient_privilege;end if;
 if p_query is null or length(p_query)>120 or (p_before is null)<>(p_id is null) then raise exception 'invalid inbox selection';end if;
 return query
 select c.id,r.id,other.id,f.display_name,other.kind::text,c.latest_at::text,c.last_sequence,
 unread.n, latest.body,r.state='accepted'
 from ccb_private.conversations c
 join ccb_private.participant_relationships r on r.id=c.relationship_id
 join ccb_core.participants other on other.id=case when p_actor=r.left_participant_id then r.right_participant_id else r.left_participant_id end
 join ccb_private.professional_profiles f on f.participant_id=other.id
 left join ccb_private.conversation_read_positions pr on pr.conversation_id=c.id and pr.participant_id=p_actor and pr.account_id=ccb_private.current_account_id()
 cross join lateral (select count(*) n from ccb_private.messages m where m.conversation_id=c.id and m.sequence>coalesce(pr.through_sequence,0) and m.sender_participant_id<>p_actor) unread
 cross join lateral (select left(m.body,120) body from ccb_private.messages m where m.conversation_id=c.id and m.sequence=c.last_sequence) latest
 where p_actor in(r.left_participant_id,r.right_participant_id)
   and ccb_private.can_read_conversation(c.id,p_actor)
   and ((p_selected is not null and c.id=p_selected) or (p_selected is null
     and (not p_unread or unread.n>0) and (p_query='' or strpos(lower(f.display_name),lower(p_query))>0)
     and (p_before is null or (c.latest_at,c.id)<(p_before,p_id))))
 order by c.latest_at desc,c.id desc limit 21;
end $$;

create function ccb_private.p04_recipient(p_actor uuid,p_relationship uuid)
returns table(relationship_id uuid,participant_id uuid,name text,conversation_id uuid)
language sql stable security definer set search_path='' as $$
 select r.id,p.id,f.display_name,c.id
 from ccb_private.participant_relationships r
 join ccb_core.participants p on p.id=case when p_actor=r.left_participant_id then r.right_participant_id else r.left_participant_id end
 join ccb_private.professional_profiles f on f.participant_id=p.id
 left join ccb_private.conversations c on c.relationship_id=r.id
 where r.id=p_relationship and p_actor in(r.left_participant_id,r.right_participant_id)
  and r.state='accepted' and ccb_private.workspace_test_access(p_actor) and ccb_private.social_allowed(p_actor)
  and ccb_private.participant_discoverable(p.id) and ccb_private.no_pair_block(p_actor,p.id) and ccb_private.pair_allowed(p_actor,p.id,true)
$$;

revoke all on function ccb_private.p03_network(uuid,text,text,text,uuid),ccb_private.p03_relationship(uuid,uuid,text,bigint,uuid),
 ccb_private.p04_inbox(uuid,text,boolean,timestamptz,uuid,uuid),ccb_private.p04_recipient(uuid,uuid)
 from public,anon,authenticated,service_role;
grant execute on function ccb_private.p03_network(uuid,text,text,text,uuid),
 ccb_private.p04_inbox(uuid,text,boolean,timestamptz,uuid,uuid),ccb_private.p04_recipient(uuid,uuid) to ccb_workspace_runtime;
grant usage on schema ccb_api to ccb_p02_profile;
grant execute on function ccb_private.p03_relationship(uuid,uuid,text,bigint,uuid),
 ccb_api.send_message(uuid,uuid,text,uuid),ccb_api.mark_conversation_read(uuid,uuid,bigint) to ccb_p02_profile;
-- The older reader capability remains physically read-only. Only the P02 application's server login executes these commands.
revoke execute on function ccb_api.change_relationship(uuid,uuid,text,bigint,uuid),ccb_api.send_message(uuid,uuid,text,uuid),
 ccb_api.mark_conversation_read(uuid,uuid,bigint) from ccb_workspace_runtime;
