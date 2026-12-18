-- Match E11 23:59 local date-only deadline semantics. An outstanding offer can require either party.
do $patch$
declare f regprocedure:='ccb_private.p15_due(text,uuid)'::regprocedure;src text:=pg_get_functiondef(f);revised text;
begin
 if ccb_private.p15_service() is null then raise insufficient_privilege;end if;
 revised:=replace(src,'d.due_date::timestamp at time zone','(d.due_date+time ''23:59'') at time zone');
 if src=revised then raise exception 'unexpected date contract';end if;
 src:=revised;
 revised:=replace(src,$old$select case when c.creator_participant_id=o.proposer_participant_id then c.commercial_owner_participant_id else c.creator_participant_id end,n.revision,o.expires_at
   into audience,rev,anchor$old$,$new$select recipient,n.revision,o.expires_at
   into audience,rev,anchor$new$);
 if src=revised then raise exception 'unexpected recipient contract';end if;
 src:=revised;
 revised:=replace(src,$old$where n.id=r and n.state in$old$,$new$cross join lateral (select p recipient from unnest(array[c.creator_participant_id,c.commercial_owner_participant_id]) p
    where not exists(select from offer_acceptances x where x.offer_id=o.id and x.accepting_participant_id=p)
    order by (p=o.proposer_participant_id),p limit 1) next_actor
   where n.id=r and n.state in$new$);
 if src=revised then raise exception 'unexpected negotiation contract';end if;
 execute revised;
 src:=pg_get_functiondef('ccb_private.p15_schedule(text,uuid)'::regprocedure);
 revised:=replace(src,'or d.anchor is distinct from anchor_at','or d.anchor is distinct from anchor_at or d.audience is distinct from audience_ref');
 if src=revised then raise exception 'unexpected schedule contract';end if;
 execute revised;
end$patch$;
select ccb_private.p15_schedule('deliverable',id) from ccb_private.collaboration_deliverables where completed_at is null;
select ccb_private.p15_schedule('negotiation',id) from ccb_private.collaboration_negotiations where state in ('offer-pending','counteroffer-pending','awaiting-confirmation');

