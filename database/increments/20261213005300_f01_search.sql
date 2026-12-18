-- Owner-only history and discoverable candidate ids. Apply predicates before bounded pages.
create function ccb_private.f01_history(p uuid,billing boolean,term text,stage text,lo date,hi date,oldest boolean,n integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(ccb_private.p12_owner(p),false) or ccb_private.p12_merchant() is null then raise insufficient_privilege;end if;
 if billing is null or oldest is null or n is null or n<0 or term is null or length(term)>120 or stage is null or length(stage)>120 or lo>hi then raise exception 'invalid filter';end if;
 return (with visible as (
  select id,source_kind as kind,safe_status as status,amount_minor::text as amount,occurred_at as created
  from ccb_private.financial_history_items where participant_id=p and visibility_kind='owner' and (source_kind='subscription')=billing
 ), entries as (
  select kind,status,amount,created from visible
  where (lo is null or created>=(lo::timestamp at time zone 'Asia/Kolkata'))
  and (hi is null or created<((hi+1)::timestamp at time zone 'Asia/Kolkata'))
  and (stage='' or status=stage)
  and (term='' or strpos(lower(replace(kind||' '||status,'_',' ')),lower(term))>0
   or (regexp_replace(term,'[₹ ,]','','g')<>'' and strpos(round(amount::numeric/100,2)::text,regexp_replace(term,'[₹ ,]','','g'))>0))
  order by case when oldest then created end asc,created desc,id desc limit 11 offset n
 )
 select jsonb_build_object('rows',array(select to_jsonb(e) from entries e),'statuses',array(select distinct status from visible order by status)));
end$$;

create function ccb_private.f01_candidates(p uuid,term text,n integer) returns uuid[] language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(ccb_private.workspace_test_access(p) and ccb_private.social_allowed(p),false) or
 not exists(select 1 from ccb_core.participants where id=p and kind in('brand','agent')) then raise insufficient_privilege;end if;
 if n is null or n<0 or term is null or length(term)>120 then raise exception 'invalid search';end if;
 return array(select f.participant_id from ccb_private.professional_profiles f
 join ccb_core.creator_accounts ca on ca.participant_id=f.participant_id
 where (term='' or strpos(lower(concat_ws(' ',f.display_name,f.category,f.location)),lower(term))>0)
 and ccb_private.participant_discoverable(f.participant_id) and ccb_private.no_pair_block(p,f.participant_id) and ccb_private.social_allowed(f.participant_id)
 order by f.participant_id limit 501 offset n);
end$$;
revoke all on function ccb_private.f01_history(uuid,boolean,text,text,date,date,boolean,integer),ccb_private.f01_candidates(uuid,text,integer) from public,anon,authenticated,service_role,ccb_p02_profile,ccb_workspace_runtime;
grant execute on function ccb_private.f01_history(uuid,boolean,text,text,date,date,boolean,integer),ccb_private.f01_candidates(uuid,text,integer) to ccb_workspace_runtime;

