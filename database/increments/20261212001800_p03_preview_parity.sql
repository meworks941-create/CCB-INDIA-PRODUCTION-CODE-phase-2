-- E06 previews use the same published projection as actual eligible Brand viewers.
create or replace function ccb_private.p03_portfolio_projection(p_viewer uuid,p_owner uuid,p_preview text)
returns table(snapshot jsonb,metrics jsonb,viewer_kind text,connected boolean)
language plpgsql stable security definer set search_path='' as $$
declare audience text;
begin
 if not ccb_private.workspace_test_access(p_viewer) or not ccb_private.social_allowed(p_viewer) then return;end if;
 select kind::text into audience from ccb_core.participants where id=p_viewer;
 if p_preview is not null then
  if p_owner<>p_viewer or not ccb_private.p03_portfolio_owner(p_viewer) or p_preview not in('connected','not-connected') then return;end if;
  audience:='brand';
 elsif p_owner=p_viewer then
  if not ccb_private.p03_portfolio_owner(p_viewer) then return;end if;
 elsif audience<>'brand' or not (ccb_private.pair_allowed(p_viewer,p_owner,false)
     and ccb_private.participant_discoverable(p_owner) and ccb_private.no_pair_block(p_viewer,p_owner)) then return;
 end if;
 return query
 select s.immutable_profile_snapshot-'metrics',
  case when audience='brand' then coalesce((
   select jsonb_agg(d.key order by d.key)
   from ccb_private.portfolio_disclosure_selections d where d.owner_id=p_owner and d.audience_kind='brand'
    and d.selection_kind='metric' and (s.immutable_profile_snapshot->'metrics' ? d.key)
    and d.revoked_at is null and (d.expires_at is null or d.expires_at>statement_timestamp())), '[]'::jsonb)
   else '[]'::jsonb end,
  audience,case when p_preview is not null then p_preview='connected' else coalesce(r.state='accepted',false) end
 from ccb_private.portfolio_publication_heads h
 join ccb_private.portfolio_publications s on s.id=h.current_publication_id and s.creator_participant_id=h.creator_participant_id
 left join ccb_private.participant_relationships r on r.left_participant_id=least(p_owner,p_viewer) and r.right_participant_id=greatest(p_owner,p_viewer)
 where h.creator_participant_id=p_owner;
end $$;
