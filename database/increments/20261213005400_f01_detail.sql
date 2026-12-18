-- Read-only variants. Existing access tests and the saved campaign scope are authoritative.
create function ccb_private.f01_contributions(p uuid,c uuid,v bigint,n int)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare current_report jsonb:=f01_report(p,c); lo date:=(current_report->>'from')::date; hi date:=(current_report->>'through')::date; prior_start date;
begin
 if n is null or n not between 0 and 1000000 or v is distinct from (current_report->>'revision')::bigint then raise insufficient_privilege;end if;
 if lo is not null and hi-lo<lo-date '1900-01-01' then prior_start:=lo-(hi-lo+1);end if;
 return (with units as materialized (
  select w.creator_participant_id creator,coalesce(d.due_date<lo,false) earlier,d.requires_publication,
    case when d.requires_publication then d.state='published' when d.requires_approval then d.state in ('approved','completed','published') else d.state in ('completed','published') end done
  from collaborations w join accepted_agreements a on a.collaboration_id=w.id
  join collaboration_deliverables d on d.collaboration_id=w.id
  where w.campaign_id=c and w.commercial_owner_participant_id=p and w.source_kind='platform' and w.scope_confirmed
    and w.lifecycle in ('confirmed','in-progress','completed') and d.mandatory and d.state<>'cancelled'
    and (lo is null or d.due_date between coalesce(prior_start,lo) and hi)
 ), totals as (
  select earlier,case when not earlier then creator end party,count(*) as total,count(*) filter(where done) as done,
   count(*) filter(where requires_publication) as required,count(*) filter(where requires_publication and done) as published
  from units group by 1,2
 )
 select jsonb_build_object('previous',(select jsonb_build_object('from',prior_start,'through',lo-1,'total',t.total,'done',t.done,'published',t.published,'required',t.required) from totals t where earlier),
 'rows',array(select jsonb_build_object('name',coalesce(f.display_name,'Creator'),'total',t.total,'done',t.done,'published',t.published,'required',t.required)
 from totals t left join professional_profiles f on f.participant_id=t.party where not earlier order by f.display_name,t.party limit 11 offset n)));
end$$;

create function ccb_private.f01_find_notes(p uuid,k text,r uuid,n int,arch boolean,term text,oldest boolean)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
begin
 if not coalesce(f01_allowed(p,k,r),false) or k='amendment' or arch is null or oldest is null or n is null or n not between 0 and 10000
 or term is null or length(term)>120 then raise insufficient_privilege;end if;
 return jsonb_build_object('rows',array(select jsonb_build_object('id',id,'title',title,'body',body,'day',dated,'minor',amount_minor::text,'revision',revision) from professional_notes
 where owner_id=p and kind=k and collaboration_id is not distinct from r and archived=arch
 and (term='' or strpos(lower(concat_ws(' ',title,body,to_char(dated,'YYYY-MM-DD'))),lower(term))>0)
 order by case when oldest then dated end asc,dated desc,id limit 11 offset n),
 'expenses',case when k='expense' then (select coalesce(sum(amount_minor),0)::text from professional_notes where owner_id=p and kind='expense' and not archived) end);
end$$;
revoke all on function ccb_private.f01_contributions(uuid,uuid,bigint,int),ccb_private.f01_find_notes(uuid,text,uuid,int,boolean,text,boolean) from public,anon,authenticated,service_role,ccb_p02_profile,ccb_workspace_runtime;
grant execute on function ccb_private.f01_contributions(uuid,uuid,bigint,int),ccb_private.f01_find_notes(uuid,text,uuid,int,boolean,text,boolean) to ccb_workspace_runtime;
