-- Focused corrections to existing routines only. No change to signatures, ACLs or RLS.
-- Run inside the guarded transaction in scripts/p09-correction.mjs.
do $patch$
declare f regprocedure; current_def text; revised text;
begin
 f:='ccb_private.p09_slot(text)'::regprocedure;
 current_def:=pg_get_functiondef(f);
 revised:=replace(current_def,$before$and label ~ '^ccb-demo-creator0[1-4]$'$before$,$after$and label ~ '^ccb-demo-creator0[1-4]$'
 and exists(select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test'
  and not(instagram_publishing_enabled or advertising_enabled))$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 execute current_def;
 f:='ccb_private.p09_claim()'::regprocedure;
 current_def:=pg_get_functiondef(f);
 revised:=replace(current_def,$before$where job_type='p09-sync' and
 ((state$before$,$after$where job_type='p09-sync' and
 (nullif(current_setting('ccb.instagram_job',true),'') is null or id=nullif(current_setting('ccb.instagram_job',true),'')::uuid) and
 ((state$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$if not found then
  -- Queue$before$,$after$if not found and nullif(current_setting('ccb.instagram_job',true),'') is not null then return null;end if;
 if not found then
  -- Queue$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 execute current_def;
 f:='ccb_private.p09_commit(uuid,bigint,uuid,jsonb)'::regprocedure;
 current_def:=pg_get_functiondef(f);
 revised:=replace(current_def,$before$if page->>'family'='profile' then
  update ccb_private.growth_goals$before$,$after$if page->>'family'='profile' then
  if page#>>'{profile,kind}' in ('BUSINESS','MEDIA_CREATOR','CREATOR') and length(page#>>'{profile,handle}') between 1 and 64 then
   update ccb_private.instagram_accounts set username=page#>>'{profile,handle}',account_type=page#>>'{profile,kind}',profile_observed_at=instant,updated_at=now() where id=aid;
  end if;
  update ccb_private.growth_goals$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$if finish<cutoff then continue;end if;$before$,$after$if finish<cutoff or val is null then continue;end if;$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$do update set caption=excluded.caption,permalink=excluded.permalink,metadata_observed_at=instant,state='active' returning id into mid;$before$,$after$do update set caption=excluded.caption,permalink=excluded.permalink,metadata_observed_at=instant,state='active' returning id into mid;
  if not exists(select 1 from jsonb_each_text(item->'values') as x where x.value is not null)
   and exists(select 1 from ccb_private.media_observation_sets o join ccb_private.metric_response_batches b on b.id=o.batch_id
     join ccb_private.instagram_sync_runs sr on sr.id=b.sync_run_id where o.media_id=mid and sr.connection_generation=c.generation)
   then continue;end if;$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$if page->>'family'='activity' then$before$,$after$if page->>'family'='activity' and (jsonb_array_length(page->'failures')=0 or jsonb_array_length(page->'activity')>0) then$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$where internal_key='account.'||(item->>'key') and semantic_version='p09.1';$before$,$after$where internal_key='account.'||(item->>'key') and semantic_version=case when item ? 'start' then 'p09.window.1' else 'p09.1' end;
  if item ? 'start' and ((item->>'end')::timestamptz>instant or (item->>'end')::timestamptz-(item->>'start')::timestamptz not in
   (interval '7 days',interval '14 days',interval '30 days',interval '60 days') or (item->>'start')::timestamptz<date_trunc('day',cutoff at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') then continue;end if;$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$and window_end_exclusive is not distinct from finish$before$,$after$and window_end_exclusive is not distinct from finish and (not(item ? 'start') or window_start=(item->>'start')::timestamptz)$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$batch_id,basis,window_start,window_end_exclusive,observed_at$before$,$after$batch_id,basis,reporting_zone,window_start,window_end_exclusive,observed_at$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$case when finish is null then 'snapshot' else 'day' end,finish-interval '24 hours'$before$,$after$case when item ? 'start' then 'period' when finish is null then 'snapshot' else 'day' end,
    case when item ? 'start' then 'Asia/Kolkata' end,coalesce((item->>'start')::timestamptz,finish-interval '24 hours')$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 execute current_def;
 f:='ccb_private.p10_read(uuid)'::regprocedure;
 current_def:=pg_get_functiondef(f);
 revised:=replace(current_def,$before$'username',(select username$before$,$after$'progress',(select jsonb_build_object('calls',request_count,'records',accepted_count,'error',error_class,'started',started_at,'finished',finished_at)
  from ccb_private.instagram_sync_runs where account_id=a and connection_generation=c.generation order by started_at desc limit 1),
 'username',(select username$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$latest.collected_at as collected,$before$,$after$latest.collected_at as collected,
   (select jsonb_agg(h) from (
     select o.collected_at as collected,jsonb_object_agg(split_part(d.internal_key,'.',2),v.count_value) as metrics
     from ccb_private.media_observation_sets o join ccb_private.metric_response_batches b on b.id=o.batch_id
     join ccb_private.instagram_sync_runs sr on sr.id=b.sync_run_id
     join ccb_private.media_metric_values v on v.observation_set_id=o.id join ccb_private.metric_definitions d on d.id=v.metric_definition_id
     where o.media_id=m.id and o.account_id=a and sr.connection_generation=c.generation and d.semantic_version='p09.1'
      and o.basis='lifetime' and o.paid_scope='unknown' and o.collected_at<latest.collected_at and o.collected_at>now()-interval '60 days'
     group by o.id,o.collected_at order by o.collected_at desc limit 60) h) as history,$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$'weekly',weekly_target,'objective',objective$before$,$after$'weekly',weekly_target,'schedule',availability_preferences,'objective',objective$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$revision,selected_metrics as metrics$before$,$after$revision,selected_metrics as metrics,lower(date_filter) as "from",upper(date_filter)-1 as "through"$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$x.id,x.title,x.status,(select y.title$before$,$after$x.id,x.title,x.status,(select snoozed_until from ccb_private.creator_action_dispositions where owner_id=p and source_ref=x.id and action_key='growth' and state='snoozed' limit 1) as "snoozedUntil",(select y.title$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$select e.id,e.title,e.hypothesis,e.current_revision as revision$before$,$after$select e.id,e.title,e.hypothesis,r.revision,e.current_revision as current,split_part(md.internal_key,'.',2) as metric$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$on r.experiment_id=e.id and r.revision=e.current_revision
 where e.account_id=a order by e.created_at desc limit 25$before$,$after$on r.experiment_id=e.id join ccb_private.metric_definitions md on md.id=r.metric_definition_id
 where e.account_id=a and e.owner_id=p order by (e.current_revision=r.revision) desc,e.created_at desc,r.revision desc limit 50$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$o.observed_at as at,o.window_end_exclusive$before$,$after$o.observed_at as at,o.window_start as start,o.window_end_exclusive$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$and d.semantic_version='p09.1'
  and not exists(select 1 from ccb_private.account_observations$before$,$after$and d.semantic_version in ('p09.1','p09.window.1')
  and not exists(select 1 from ccb_private.account_observations$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$o.id limit 512$before$,$after$o.id limit 1536$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$'drafts',docs,'state',case$before$,$after$'drafts',docs,'progress',(select jsonb_build_object('calls',r.request_count,'records',r.accepted_count,'error',r.error_class,'started',r.started_at,'finished',r.finished_at)
   from ccb_private.instagram_sync_runs r join ccb_private.instagram_accounts ia on ia.id=r.account_id
   where ia.creator_participant_id=p and r.error_class in ('invalid','expired','permission-denied') and ia.state='disconnected'
   order by r.started_at desc limit 1),'state',case$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 execute current_def;
 f:='ccb_private.p10_save(uuid,text,uuid,bigint,jsonb,uuid)'::regprocedure;
 current_def:=pg_get_functiondef(f);
 revised:=replace(current_def,$before$if cmd='draft' then$before$,$after$if cmd='report' and (nullif(v->>'from','') is not null or nullif(v->>'through','') is not null) and
  (nullif(v->>'from','') is null or nullif(v->>'through','') is null or (v->>'through')::date<(v->>'from')::date) then raise exception 'invalid date range';end if;
 if cmd='draft' then$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$ elsif cmd='report' then$before$,$after$  if result is not null and v ? 'schedule' then
   if jsonb_typeof((v->>'schedule')::jsonb)<>'object' then raise exception 'invalid preferences';end if;
   update ccb_private.creator_planning_preferences set availability_preferences=(v->>'schedule')::jsonb where owner_id=p and account_id=aid;
  end if;
 elsif cmd='report' then$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$ elsif cmd='goal' then$before$,$after$  if result is not null then
   update ccb_private.campaign_report_settings set date_filter=case when nullif(v->>'from','') is null then null
    else daterange((v->>'from')::date,(v->>'through')::date,'[]') end where owner_id=p and id=result;
  end if;
 elsif cmd='goal' then$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$ elsif cmd in ('done','dismissed') then$before$,$after$ elsif cmd='snooze' then
  update ccb_private.growth_plan_actions x set revision=x.revision+1 from ccb_private.weekly_growth_plans w
   where x.id=target and x.revision=expected and w.id=x.plan_id and w.account_id=aid and x.status='planned' returning x.id into result;
  if result is not null then
   insert into ccb_private.creator_action_dispositions(owner_id,action_key,source_ref,state,snoozed_until)
    values(p,'growth',result,'snoozed',now()+interval '1 day')
    on conflict(owner_id,action_key,source_ref) do update set state='snoozed',snoozed_until=excluded.snoozed_until,updated_at=now(),revision=ccb_private.creator_action_dispositions.revision+1;
  end if;
 elsif cmd in ('done','dismissed') then$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$values(p,'growth',result,cmd);$before$,$after$values(p,'growth',result,cmd) on conflict(owner_id,action_key,source_ref) do update set state=excluded.state,snoozed_until=null,updated_at=now(),revision=ccb_private.creator_action_dispositions.revision+1;$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 revised:=replace(current_def,$before$where internal_key='media.reach' and semantic_version='p09.1' returning id into parent;$before$,$after$where internal_key='media.'||coalesce(v->>'metric','reach') and internal_key in ('media.reach','media.views','media.total_interactions','media.saved','media.shares') and semantic_version='p09.1' returning id into parent;
  if parent is null then raise exception 'invalid experiment metric';end if;$after$);
 if revised=current_def then raise exception 'unexpected source for %',f;end if;
 current_def:=revised;
 execute current_def;
end $patch$;
-- Separate semantics from daily reach and lifetime post counts.
with metrics(k,agg,unit) as (values
 ('reach','unique','accounts'),('views','cumulative','views'),('total_interactions','cumulative','actions'),('profile_views','cumulative','visits'))
insert into ccb_private.metric_definitions(internal_key,semantic_version,subject_level,aggregation,canonical_unit,allowed_basis,value_kind,active)
 select 'account.period_'||k,'p09.window.1','account',agg,unit,array['period'],'count',true from metrics;
insert into ccb_private.provider_metric_mappings(metric_definition_id,oauth_route,api_version,provider_metric,endpoint_family,provider_period,source_unit,scope_rule,mapping_version,verification_state,effective_at)
 select id,'instagram-login','v27.0',replace(internal_key,'account.period_',''),'account-insights','day',canonical_unit,'unspecified','1','unverified',now()
 from ccb_private.metric_definitions where semantic_version='p09.window.1';

