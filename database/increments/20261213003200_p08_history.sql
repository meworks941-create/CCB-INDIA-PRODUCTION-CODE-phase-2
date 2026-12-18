create or replace function ccb_private.p05_saved_creators(p_actor uuid,p_list uuid,p_after uuid) returns table(id uuid,name text,category text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.workspace_test_access(p_actor) or not ccb_private.social_allowed(p_actor) or not exists(select 1 from ccb_core.organizations where participant_id=p_actor)
 or p_list is not null and not exists(select 1 from ccb_private.creator_shortlists l where l.id=p_list and owner_participant_id=p_actor) then raise insufficient_privilege; end if;
 return query select f.participant_id,f.display_name,f.category from (
 select s.creator_participant_id from ccb_private.saved_creator_refs s where p_list is null and s.owner_participant_id=p_actor
 union all select m.creator_participant_id from ccb_private.creator_shortlist_members m where m.shortlist_id=p_list
 ) members join ccb_private.professional_profiles f on f.participant_id=members.creator_participant_id
 where (p_after is null or f.participant_id>p_after) and ccb_private.participant_discoverable(f.participant_id) and ccb_private.no_pair_block(p_actor,f.participant_id)
 order by f.participant_id limit 21;
end $$;
-- An assigned reviewer can see the decision trail only via an audited case read.
create function ccb_private.p08_case_detail(p_case uuid,p_op uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare evidence jsonb; trail jsonb; accesses jsonb; restrictions jsonb;
begin
 if exists(select 1 from ccb_private.moderation_cases c where c.id=p_case and ccb_private.is_current_member(c.reported_participant_id)) then raise insufficient_privilege; end if;
 select jsonb_agg(e) into evidence from ccb_private.p08_inspect(p_case,p_op) e;
 if evidence is null then raise insufficient_privilege;end if;
 select jsonb_agg(t order by t.revision) into trail from (
  select action,reason,occurred_at as at,resulting_revision as revision from ccb_private.moderation_case_commands where case_id=p_case order by resulting_revision desc limit 100
 ) t;
 select jsonb_agg(a order by a.at desc) into accesses from (
  select accessed_at as at,result from ccb_private.moderation_evidence_access_audit where case_id=p_case order by accessed_at desc limit 100
 ) a;
 select jsonb_agg(r) into restrictions from (select id,scope from ccb_private.moderation_restrictions where case_id=p_case and reversed_at is null order by effective_at desc limit 100) r;
 return jsonb_build_object('evidence',evidence,'decisions',coalesce(trail,'[]'),'accesses',coalesce(accesses,'[]'),'restrictions',coalesce(restrictions,'[]'));
end $$;
revoke all on function ccb_private.p08_case_detail(uuid,uuid) from public,anon,authenticated,service_role;
revoke execute on function ccb_private.p08_inspect(uuid,uuid) from ccb_p02_profile;
grant execute on function ccb_private.p08_case_detail(uuid,uuid) to ccb_p02_profile;
