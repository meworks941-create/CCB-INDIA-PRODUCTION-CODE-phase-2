-- F01. Preserve offer, acceptance, journal and publication evidence.
do $$begin if ccb_private.p15_service() is null then raise insufficient_privilege;end if;end$$;
create table ccb_private.delivery_amendments(
 id uuid primary key,agreement_id uuid not null references ccb_private.accepted_agreements,
 unit_id uuid not null references ccb_private.collaboration_deliverables,
 version bigint not null, unit_revision bigint not null, prior_date date, proposed_date date not null,
 rationale text not null check(length(rationale) between 1 and 600),
 proposer uuid not null references ccb_core.participants, proposed_by uuid not null references ccb_core.app_accounts, proposed_at timestamptz not null default now(),
 decision text check(decision in ('accept','decline','withdraw')), decided_by uuid references ccb_core.app_accounts,decided_at timestamptz,
 unique(agreement_id,version), check((decision is null)=(decided_by is null) and (decision is null)=(decided_at is null)));
create unique index delivery_one_pending on ccb_private.delivery_amendments(agreement_id) where decision is null;
alter table ccb_private.delivery_amendments enable row level security;
create table ccb_private.professional_notes(
 id uuid primary key,owner_id uuid not null references ccb_core.participants,
 kind text not null check(kind in ('quotation','expense','template','external-feedback','brief')),
 collaboration_id uuid references ccb_private.collaborations,
 title text not null check(length(title) between 1 and 140),body text not null check(length(body)<=2000),
 dated date not null,amount_minor bigint check(amount_minor between 0 and 99999999999999),
 archived boolean not null default false, revision bigint not null default 1,
 updated_at timestamptz not null default now(),check((amount_minor is not null)=(kind in ('quotation','expense'))),
 check((kind='external-feedback')=(collaboration_id is not null)));
alter table ccb_private.professional_notes enable row level security;
create index professional_notes_owner on ccb_private.professional_notes(owner_id,kind,collaboration_id,archived,dated desc,id);
revoke all on ccb_private.professional_notes,ccb_private.delivery_amendments from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile;

create function ccb_private.f01_allowed(p uuid,kind_ text,ref uuid) returns boolean language sql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
 select coalesce(can_enter_workspace(p) and is_current_member(p) and p15_service() is not null and
 case when kind_='amendment' then exists(select from collaborations w join accepted_agreements ag on ag.collaboration_id=w.id
 where w.id=ref and w.source_kind='platform' and p in (w.creator_participant_id,w.commercial_owner_participant_id))
 when kind_='brief' then workspace_test_access(p) and ref is null and exists(select from ccb_core.organization_memberships where organization_id=p and account_id=current_account_id() and status='active' and role='owner')
 else p09_owner(p) and workspace_test_access(p) and ((kind_ in ('quotation','expense','template') and ref is null) or
 (kind_='external-feedback' and exists(select from collaborations w where w.id=ref and w.creator_participant_id=p and w.source_kind='external'))) end,false)
$$;
create function ccb_private.f01_read(p uuid,k text,r uuid,n int,arch boolean) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
begin
 if not f01_allowed(p,k,r) or n is null or n not between 0 and 10000 then raise insufficient_privilege;end if;
 if k='amendment' then
 return jsonb_build_object('revision',coalesce((select max(a.version) from delivery_amendments a join accepted_agreements ag on ag.id=a.agreement_id where ag.collaboration_id=r),0),
 'units',array(select jsonb_build_object('id',id,'title',title,'day',due_date) from collaboration_deliverables where collaboration_id=r and state in ('pending','in-progress','changes-requested') and completed_at is null order by id limit 100),
 'rows',array(select jsonb_build_object('id',a.id,'version',a.version,'title',d.title,'prior',a.prior_date,'day',a.proposed_date,'body',a.rationale,'mine',a.proposer=p,'decision',a.decision,'created',a.proposed_at,'decided',a.decided_at)
 from delivery_amendments a join accepted_agreements ag on ag.id=a.agreement_id join collaboration_deliverables d on d.id=a.unit_id
 where ag.collaboration_id=r order by a.version desc limit 11 offset n));
 end if;
 return jsonb_build_object('rows',array(select jsonb_build_object('id',id,'title',title,'body',body,'day',dated,'minor',amount_minor::text,'revision',revision) from professional_notes
 where owner_id=p and kind=k and collaboration_id is not distinct from r and archived=arch order by dated desc,id limit 11 offset n),
 'expenses',case when k='expense' then (select coalesce(sum(amount_minor),0)::text from professional_notes where owner_id=p and kind='expense' and not archived) end);
end $$;

create function ccb_private.f01_write(p uuid,k text,r uuid,id_ uuid,rev bigint,cmd text,v jsonb,op uuid) returns uuid language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare ac uuid;finger text;memo operation_receipts%rowtype;w collaborations%rowtype;ag accepted_agreements%rowtype;
 a delivery_amendments%rowtype;d collaboration_deliverables%rowtype;changed uuid;day_ date;
begin
 ac:=lock_actor(p,false);
 if not f01_allowed(p,k,r) or op is null or id_ is null or cmd is null or rev is null or rev<0 or v is null or octet_length(v::text)>14000 then raise insufficient_privilege;end if;
 finger:=command_digest(jsonb_build_array(p,k,r,id_,rev,cmd,v));
 select * into memo from operation_receipts where actor_account_id=ac and operation_id=op;
 if found then
  if memo.command_type<>'f01' or memo.normalized_payload_fingerprint<>finger then raise exception 'operation reused';end if;
  return memo.result_ref;
 end if;
 if k='amendment' then
  select * into strict w from collaborations where id=r and lifecycle in ('confirmed','in-progress') for update;
  if p=w.commercial_owner_participant_id and not exists(select from ccb_core.organization_memberships where organization_id=p and account_id=ac and status='active' and role='owner') then raise insufficient_privilege;end if;
  if not no_pair_block(w.creator_participant_id,w.commercial_owner_participant_id) then raise insufficient_privilege;end if;
  select * into strict ag from accepted_agreements where collaboration_id=r;
  if cmd='propose' then
   if rev<>coalesce((select max(version) from delivery_amendments where agreement_id=ag.id),0) then raise exception 'stale terms';end if;
   day_:=(v->>'day')::date;
   select * into strict d from collaboration_deliverables where id=(v->>'unit')::uuid and collaboration_id=r and state in ('pending','in-progress','changes-requested') and completed_at is null for update;
   if day_ is not distinct from d.due_date or day_<(now() at time zone 'Asia/Kolkata')::date then raise exception 'invalid date';end if;
   insert into delivery_amendments(id,agreement_id,unit_id,version,unit_revision,prior_date,proposed_date,rationale,proposer,proposed_by)
   values(id_,ag.id,d.id,rev+1,d.revision,d.due_date,day_,btrim(v->>'body'),p,ac) returning id into changed;
  elsif cmd in ('accept','decline','withdraw') then
   select * into strict a from delivery_amendments where id=id_ and agreement_id=ag.id and version=rev and decision is null for update;
   if (a.proposer=p)<>(cmd='withdraw') or (cmd<>'withdraw' and a.proposed_by=ac) then raise insufficient_privilege;end if;
   if cmd='accept' then
    if a.proposed_date<(now() at time zone 'Asia/Kolkata')::date then raise exception 'expired';end if;
    update collaboration_deliverables set due_date=a.proposed_date,revision=revision+1 where id=a.unit_id and collaboration_id=r and revision=a.unit_revision
    and state in ('pending','in-progress','changes-requested') and completed_at is null and due_date is not distinct from a.prior_date;
    if not found then raise exception 'superseded';end if;
    update collaboration_commitments set deadline_date=a.proposed_date where deliverable_id=a.unit_id and state='scheduled';
   end if;
   update delivery_amendments set decision=cmd,decided_at=now(),decided_by=ac where id=a.id returning id into changed;
  end if;
  if changed is not null then
   update collaborations set revision=revision+1,updated_at=now() where id=r returning * into w;
   perform p15_emit('campaign-updated','collaboration',r,w.revision,p,op,ac);
  end if;
 elsif cmd='save' then
  if k in ('quotation','expense') and coalesce(v->>'minor','')!~'^[0-9]{1,14}$' then raise exception 'invalid money';end if;
  if rev=0 then
   insert into professional_notes(id,owner_id,kind,collaboration_id,title,body,dated,amount_minor)
   values(id_,p,k,r,btrim(v->>'title'),v->>'body',(v->>'day')::date,(v->>'minor')::bigint) returning id into changed;
  else
   update professional_notes set title=btrim(v->>'title'),body=v->>'body',dated=(v->>'day')::date,amount_minor=(v->>'minor')::bigint,revision=revision+1,updated_at=now()
    where owner_id=p and id=id_ and kind=k and collaboration_id is not distinct from r and revision=rev and not archived returning id into changed;
  end if;
 elsif cmd in ('archive','restore') then
  update professional_notes set archived=cmd='archive',revision=revision+1,updated_at=now()
   where owner_id=p and id=id_ and kind=k and collaboration_id is not distinct from r and revision=rev and archived=(cmd='restore') returning id into changed;
 end if;
 if changed is null then raise exception 'unavailable';end if;
 insert into operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,op,'f01',id_,finger,changed,rev+1);
 return changed;
end$$;
revoke all on function ccb_private.f01_allowed(uuid,text,uuid),ccb_private.f01_read(uuid,text,uuid,int,boolean),ccb_private.f01_write(uuid,text,uuid,uuid,bigint,text,jsonb,uuid) from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile;
grant execute on function ccb_private.f01_read(uuid,text,uuid,int,boolean) to ccb_workspace_runtime;
grant execute on function ccb_private.f01_write(uuid,text,uuid,uuid,bigint,text,jsonb,uuid) to ccb_p02_profile;

alter table ccb_private.campaign_report_settings add column minimum_target bigint check(minimum_target between 0 and 9007199254740991);
alter table ccb_private.creator_planning_preferences add column action_groups text[] not null default array['requires-attention','upcoming','awaiting-response'];
alter table ccb_private.creator_planning_preferences add column country_targets text[] not null default '{}';
do $patch$
declare src text; patched text;
begin
 src:=pg_get_functiondef('ccb_private.p10_read(uuid)'::regprocedure);
 patched:=replace(src,'revision,selected_metrics as metrics','revision,minimum_target as minimum,selected_metrics as metrics');
 if patched=src then raise exception 'report contract'; end if;
 src:=patched;
 patched:=replace(src,'select id,target_count as target','select id,revision,target_count as target');
 if patched=src then raise exception 'goal contract'; end if;
 src:=patched;
 patched:=replace(src,'''weekly'',weekly_target','''groups'',action_groups,''countries'',country_targets,''weekly'',weekly_target');
 if patched=src then raise exception 'preferences contract'; end if;
 src:=patched;
 patched:=replace(src,'select e.id,e.title,e.hypothesis,r.revision','select e.id,e.title,e.hypothesis,e.archived_at as archived,r.revision');
 if patched=src then raise exception 'experiment contract'; end if;
 execute patched;
 src:=pg_get_functiondef('ccb_private.p10_save(uuid,text,uuid,bigint,jsonb,uuid)'::regprocedure);
 patched:=replace(src,'set date_filter=case','set minimum_target=nullif(v->>''minimum'','''')::bigint,date_filter=case');
 if patched=src then raise exception 'minimum contract';end if;
 src:=patched;
 patched:=replace(src,'if cmd=''draft'' then',$code$if cmd='edit-goal' then
  goal:=(v->>'target')::bigint;day_:=(v->>'deadline')::date;
  update ccb_private.growth_goals set target_count=goal,deadline_day=day_,revision=revision+1,updated_at=now()
   where id=target and owner_participant_id=p and instagram_account_id=aid and revision=expected and status in ('active','paused')
   and goal>baseline_value and goal<=9007199254740991 and day_>(now() at time zone zone)::date returning id into result;
 elsif cmd in ('pause-goal','resume-goal','archive-goal','complete-goal') then
  update ccb_private.growth_goals g set revision=g.revision+1,updated_at=now(),
   status=case cmd when 'pause-goal' then 'paused' when 'resume-goal' then 'active' when 'complete-goal' then 'completed' else 'archived' end,
   completed_on=case when cmd='complete-goal' then (now() at time zone zone)::date else completed_on end
   where id=target and owner_participant_id=p and instagram_account_id=aid and revision=expected and
   ((cmd='pause-goal' and status='active') or (cmd='resume-goal' and status='paused') or (cmd='archive-goal' and status in ('active','paused','completed'))
    or (cmd='complete-goal' and status='active' and target_count<=(select o.count_value from ccb_private.account_observations o
    join ccb_private.metric_definitions md on md.id=o.metric_definition_id join ccb_private.metric_response_batches b on b.id=o.batch_id
    join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id join ccb_private.instagram_connections c on c.instagram_account_id=o.account_id and c.generation=s.connection_generation and c.revoked_at is null
    where o.account_id=aid and md.internal_key='account.followers_count' and md.semantic_version='p09.1' and o.availability='available' and o.collected_at>now()-interval '60 days' and o.observed_at>=g.created_at and b.source='instagram-login' order by o.observed_at desc,o.collected_at desc limit 1))) returning id into result;
 elsif cmd='archive-experiment' then
  update ccb_private.creator_experiments set archived_at=now() where owner_id=p and account_id=aid and id=target and archived_at is null and current_revision=expected returning id into result;
 elsif cmd='reschedule' then
  start_at:=(v->>'start')::timestamptz;end_at:=(v->>'ending')::timestamptz;
  if start_at is null or end_at is null or end_at<=start_at or end_at>start_at+interval '1 day' then raise exception 'invalid interval';end if;
  select x.plan_id into strict parent from ccb_private.growth_plan_actions x join ccb_private.weekly_growth_plans w on w.id=x.plan_id
    where x.id=target and x.status='planned' and not x.locked and w.owner_id=p and w.account_id=aid and w.status='active'
    and w.week_start=date_trunc('week',start_at at time zone w.zone)::date for update of w;
  if exists(select from ccb_private.growth_action_dependencies dep join ccb_private.growth_plan_actions g on g.plan_id=dep.plan_id where dep.plan_id=parent and
     ((dep.action_id=target and dep.prerequisite_action_id=g.id and g.scheduled_end>start_at) or (dep.prerequisite_action_id=target and dep.action_id=g.id and g.scheduled_start<end_at))) then raise exception 'dependency';end if;
  update ccb_private.growth_plan_actions set scheduled_start=start_at,scheduled_end=end_at,revision=revision+1 where id=target and revision=expected returning id into result;
  if result is not null then update ccb_private.creator_action_dispositions set state='planned',snoozed_until=null,revision=revision+1,updated_at=now() where owner_id=p and source_ref=target and action_key='growth';end if;
 elsif cmd in ('action-groups','countries') then
  if jsonb_typeof((v->>'values')::jsonb) is distinct from 'array' or jsonb_array_length((v->>'values')::jsonb)>5 or exists(select from jsonb_array_elements_text((v->>'values')::jsonb) val where val is null or
   case when cmd='countries' then val!~'^[A-Z]{2}$' else val not in ('requires-attention','upcoming','awaiting-response') end) then raise exception 'invalid choice';end if;
  if expected=0 then
   insert into ccb_private.creator_planning_preferences(owner_id,account_id,zone,revision) values(p,aid,'Asia/Kolkata',1) returning account_id into result;
  else
   update ccb_private.creator_planning_preferences set revision=revision+1 where owner_id=p and account_id=aid and revision=expected returning account_id into result;
  end if;
  if result is not null then
   if cmd='countries' then update ccb_private.creator_planning_preferences set country_targets=array(select distinct jsonb_array_elements_text((v->>'values')::jsonb)) where owner_id=p and account_id=aid;
   else update ccb_private.creator_planning_preferences set action_groups=array(select distinct jsonb_array_elements_text((v->>'values')::jsonb)) where owner_id=p and account_id=aid;end if;
  end if;
 elsif cmd='draft' then$code$);
 if patched=src then raise exception 'draft contract';end if;
 src:=patched;
 patched:=src;
 patched:=replace(patched,'if cmd=''edit-goal'' then',$guard$if cmd in ('assign','revise-experiment') and not exists(select from ccb_private.creator_experiments where id=target and account_id=aid and owner_id=p and archived_at is null for update) then raise exception 'experiment unavailable';end if;
 if cmd='edit-goal' then$guard$);
 execute patched;
end$patch$;

