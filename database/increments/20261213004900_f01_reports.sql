-- Scoped commercial delivery reports and owner-only publication history.
create function ccb_private.f01_publications(p uuid,n int) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
begin
 if not coalesce(p09_owner(p) and workspace_test_access(p),false) or n is null or n not between 0 and 10000 then raise insufficient_privilege;end if;
 return to_jsonb(array(select jsonb_build_object('number',publication_revision,'published',published_at,'draft',draft_revision,'active',coalesce(h.current_publication_id=b.id,false))
 from portfolio_publications b left join portfolio_publication_heads h using(creator_participant_id)
 where b.creator_participant_id=p order by publication_revision desc limit 11 offset n));
end$$;
create function ccb_private.f01_report(p uuid,c uuid) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare cfg campaign_report_settings%rowtype;title_ text;
begin
 if not coalesce(can_enter_workspace(p) and is_current_member(p) and workspace_test_access(p),false) then raise insufficient_privilege;end if;
 select r.title into title_ from campaigns k join campaign_revisions r on (r.campaign_id,r.revision)=(k.id,k.current_revision) where k.owner_participant_id=p and k.id=c;
 if not found then raise insufficient_privilege;end if;
 select * into cfg from campaign_report_settings where owner_id=p and campaign_id=c;
 return (with base as (
 select w.creator_participant_id,d.requires_publication,d.state,case when d.requires_publication then d.state='published' when d.requires_approval then d.state in ('approved','completed','published') else d.state in ('completed','published') end as done
 from collaborations w join accepted_agreements a on a.collaboration_id=w.id
 join collaboration_deliverables d on d.collaboration_id=w.id
 where w.campaign_id=c and w.commercial_owner_participant_id=p and w.source_kind='platform' and w.scope_confirmed and w.lifecycle in ('confirmed','in-progress','completed')
 and d.mandatory and d.state<>'cancelled' and (cfg.date_filter is null or d.due_date <@ cfg.date_filter))
 select jsonb_build_object('title',title_,'objective',coalesce(cfg.selected_metrics[1],'fulfillment'),'revision',coalesce(cfg.revision,0),
 'from',lower(cfg.date_filter),'through',upper(cfg.date_filter)-1,'total',count(*),'done',count(*) filter(where done),
 'required',count(*) filter(where requires_publication),'published',count(*) filter(where requires_publication and state='published'),
 'contributors',count(distinct creator_participant_id)) from base);
end$$;
create function ccb_private.f01_save_report(p uuid,c uuid,expected bigint,objective text,lo date,hi date) returns bigint language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare ac uuid:=lock_actor(p,false);window_ daterange;result bigint;
begin
 if not exists(select from ccb_core.organization_memberships where organization_id=p and account_id=ac and status='active' and role='owner' and revoked_at is null) then raise insufficient_privilege;end if;
 perform f01_report(p,c);
 if objective is null or objective not in ('publication','fulfillment') or (lo is null)<>(hi is null) or lo>hi or lo<date '1900-01-01' or hi>date '9999-12-31' then raise exception 'invalid settings';end if;
 if lo is not null then window_:=daterange(lo,hi,'[]');end if;
 if expected=0 then
  insert into campaign_report_settings(owner_id,campaign_id,report_basis,date_filter,selected_metrics) values(p,c,'mandatory-due',window_,array[objective]) returning revision into result;
 else
  update campaign_report_settings set date_filter=window_,selected_metrics=array[objective],revision=revision+1
   where owner_id=p and campaign_id=c and revision=expected and report_basis='mandatory-due' returning revision into result;
 end if;
 if result is null then raise exception 'stale settings';end if;
 return result;
end$$;
revoke all on function ccb_private.f01_publications(uuid,int),ccb_private.f01_report(uuid,uuid),ccb_private.f01_save_report(uuid,uuid,bigint,text,date,date) from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile;
grant execute on function ccb_private.f01_publications(uuid,int),ccb_private.f01_report(uuid,uuid) to ccb_workspace_runtime;
grant execute on function ccb_private.f01_save_report(uuid,uuid,bigint,text,date,date) to ccb_p02_profile;

