-- Filter and roll up all owned agreements before selecting a bounded page.
create function ccb_private.f01_contracts(p uuid,mode_ text,term text,lo date,hi date,stage text,n integer)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare creator_view boolean;
begin
 if not coalesce(can_enter_workspace(p) and is_current_member(p) and workspace_test_access(p),false)
 or mode_ is null or mode_ not in ('passport','rates','activity','conflicts','feed','reports')
 or n is null or n not between 0 and 1000000 or length(term)>120 or term is null or lo>hi or stage is null
 or stage not in ('','confirmed','in-progress','completed','cancelled') then raise insufficient_privilege;end if;
 creator_view:=exists(select from ccb_core.creator_accounts where participant_id=p);
 if creator_view<>(mode_='passport') then raise insufficient_privilege;end if;
 return (with base as materialized(
 select w.id,w.campaign_id,ag.offer_version,ag.accepted_at,w.lifecycle,r.title,o.timezone,
 case when mode_='rates' then o.amount_minor::text end amount,
 partner.display_name partner,partner.participant_id party
 from collaborations w join accepted_agreements ag on ag.collaboration_id=w.id join collaboration_offers o on o.id=ag.offer_id
 join campaign_revisions r on (r.campaign_id,r.revision)=(ag.campaign_id,ag.campaign_revision)
 join professional_profiles partner on partner.participant_id=case when creator_view then w.commercial_owner_participant_id else w.creator_participant_id end
 where w.source_kind='platform' and w.scope_confirmed and
 case when creator_view then w.creator_participant_id=p and w.lifecycle='completed' else w.commercial_owner_participant_id=p end
 ), dates as materialized(
 select u.id,u.collaboration_id,u.due_date,
 case when u.due_date is not null then count(*) over(partition by u.due_date) else 0 end simultaneously
 from base b join collaboration_deliverables u on u.collaboration_id=b.id
 where b.lifecycle in ('confirmed','in-progress') and u.state<>'cancelled'
 and not(case when u.requires_publication then u.state='published' when u.requires_approval then u.state in('approved','published','completed') else u.state in('completed','published') end)
 ), filtered as (
 select b.*,count(*) over(partition by party) agreements,count(*) filter(where b.lifecycle='completed') over(partition by party) finished
 from base b where (term='' or strpos(lower(b.title||' '||b.partner),lower(term))>0)
 and (lo is null or (b.accepted_at at time zone 'Asia/Kolkata')::date>=lo) and (hi is null or (b.accepted_at at time zone 'Asia/Kolkata')::date<=hi)
 and (stage='' or b.lifecycle=stage)
 ), important as (
 select b.*,d.deadline,d.overdue,d.overlap_count
 from filtered b left join (select collaboration_id,min(due_date) deadline,count(*) filter(where due_date<(now() at time zone k.timezone)::date) overdue,count(*) filter(where simultaneously>1) overlap_count
 from dates join base k on k.id=dates.collaboration_id group by collaboration_id) d on d.collaboration_id=b.id
 ), limited as (
 select *,row_number() over(order by case when mode_='feed' then coalesce(overdue,0) end desc,
 case when mode_ in ('feed','conflicts') then deadline end nulls last,accepted_at desc,id) pos
 from important where mode_<>'conflicts' or overlap_count>0
 order by pos limit 11 offset n
 )
 select jsonb_build_object('rows',coalesce(jsonb_agg(jsonb_build_object('id',b.id,'campaignId',b.campaign_id,'campaign',b.title,'partner',b.partner,
 'acceptedAt',b.accepted_at,'agreementVersion',b.offer_version,'amount',b.amount,'lifecycle',b.lifecycle,'overdue',coalesce(b.overdue,0),'deadline',b.deadline,
 'agreements',b.agreements,'finished',b.finished,'progress',a.progress,'units',a.units) order by b.pos),'[]'::jsonb))
 from limited b cross join lateral (
 select jsonb_build_object('total',count(*) filter(where mandatory and state<>'cancelled'),
 'completed',count(*) filter(where mandatory and (case when requires_publication then state='published' when requires_approval then state in ('approved','completed','published') else state in ('completed','published') end)),
 'approved',count(*) filter(where requires_approval and state in ('approved','published','completed')),'published',count(*) filter(where state='published')) progress,
 coalesce(jsonb_agg(jsonb_build_object('id',u.id,'title',u.title,'state',u.state,'dueDate',u.due_date,'simultaneous',coalesce(d.simultaneously,0)) order by u.due_date,u.id),'[]'::jsonb) units
 from collaboration_deliverables u left join dates d on d.id=u.id where u.collaboration_id=b.id
 ) a);
end$$;
revoke all on function ccb_private.f01_contracts(uuid,text,text,date,date,text,int) from public,anon,authenticated,service_role,ccb_p02_profile,ccb_workspace_runtime;
grant execute on function ccb_private.f01_contracts(uuid,text,text,date,date,text,int) to ccb_workspace_runtime;

