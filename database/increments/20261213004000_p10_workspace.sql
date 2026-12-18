-- Exact creator and connection scoping. No token, external account ID, raw response or cursor is projected.
create function ccb_private.p10_active(p uuid) returns uuid language sql stable security definer set search_path='' as $$
 select a.id from ccb_private.instagram_accounts a join ccb_private.instagram_connections c on c.instagram_account_id=a.id
 where a.creator_participant_id=p and a.state='connected' and c.state='connected' and c.revoked_at is null and c.expires_at>statement_timestamp()
 and c.granted_scopes @> array['instagram_business_basic','instagram_business_manage_insights'] and ccb_private.p09_owner(p)
$$;
create function ccb_private.p10_read(p uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a uuid;c ccb_private.instagram_connections%rowtype;docs jsonb;cached jsonb;rev bigint;recent timestamptz;
begin
 if not ccb_private.p09_owner(p) then raise insufficient_privilege;end if;
 a:=ccb_private.p10_active(p);
 select x.* into c from ccb_private.instagram_connections x join ccb_private.instagram_accounts i on i.id=x.instagram_account_id
 where i.creator_participant_id=p and x.revoked_at is null and x.state='connected' limit 1;
 select coalesce(jsonb_agg(t),'[]') into docs from (
  select d.id,d.title,d.caption,d.format,d.status,d.revision,r.metadata->>'day' as day,r.permitted_url as link
  from ccb_private.creator_studio_drafts d left join ccb_private.studio_draft_references r on r.draft_id=d.id and r.ordinal=0
  where d.owner_id=p and d.status<>'archived' order by d.updated_at desc,d.id limit 100
 ) t;
 if a is null then return jsonb_build_object('drafts',docs,'state',case when c.id is null then 'disconnected' else 'expired' end,'connection',c.id);end if;
 select revision,last_committed_at into rev,recent from ccb_private.analytics_source_versions where account_id=a and source_family='instagram';
 select result into cached from ccb_private.analytics_feature_cache where account_id=a and feature_family='creator' and context_digest='p09.1'
 and input_revision_vector=jsonb_build_object('revision',rev,'generation',c.generation) and expires_at>now()
 and engine_version='latest-lifetime-1' and config_version='unknown-scope-200' and result_schema_version='1';
 return jsonb_build_object('drafts',docs,'state','connected','account',a,'connection',c.id,'generation',c.generation,'revision',coalesce(rev,0),
 'username',(select username from ccb_private.instagram_accounts where id=a),'lastSync',recent,
 'sync',(select status from ccb_private.instagram_sync_runs where account_id=a and connection_generation=c.generation order by started_at desc limit 1),
 'balances',coalesce((select jsonb_agg(t) from (select split_part(d.internal_key,'.',2) as key,o.count_value as value,o.observed_at as at,o.window_end_exclusive as ending,o.collected_at as collected
  from ccb_private.account_observations o join ccb_private.metric_definitions d on d.id=o.metric_definition_id
  join ccb_private.metric_response_batches b on b.id=o.batch_id join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id
  where o.account_id=a and s.connection_generation=c.generation and o.collected_at>now()-interval '60 days' and d.semantic_version='p09.1'
  and not exists(select 1 from ccb_private.account_observations newer where newer.supersedes_id=o.id)
  order by o.collected_at desc,o.id limit 512)t),'[]'),
 'media',coalesce((select jsonb_agg(t) from (
  select m.id,cl.primary_category as category,coalesce(cl.revision,0) as "classificationRevision",
   array(select label from ccb_private.content_classification_tags where classification_id=cl.id order by tag_key) as tags,m.external_media_id as external,m.format,m.provider_product_type as product,m.caption,m.permalink,m.published_at as published,
   latest.collected_at as collected,(select jsonb_object_agg(split_part(d.internal_key,'.',2),v.count_value)
    from ccb_private.media_metric_values v join ccb_private.metric_definitions d on d.id=v.metric_definition_id where v.observation_set_id=latest.id and d.semantic_version='p09.1') as metrics
  from ccb_private.instagram_media m left join ccb_private.content_classifications cl on cl.media_id=m.id and cl.owner_participant_id=p and cl.classification_definition='creator-v1' join lateral (select o.id,o.collected_at from ccb_private.media_observation_sets o
   join ccb_private.metric_response_batches b on b.id=o.batch_id join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id
   where o.media_id=m.id and s.connection_generation=c.generation and o.basis='lifetime' and o.paid_scope='unknown'
    and o.id=coalesce((cached->>m.id::text)::uuid,o.id) order by o.collected_at desc,o.source_revision desc limit 1) latest on true
  where m.account_id=a and m.state='active' and m.published_at>now()-interval '60 days' order by m.published_at desc,m.id limit 200)t),'[]'),
 'audience',coalesce((select jsonb_agg(t) from (
  select d.population,d.breakdown_definition as dimension,d.collected_at as collected,d.timeframe,d.availability,
   (select jsonb_agg(jsonb_build_object('label',original_label,'value',count_value,'status',status)) from ccb_private.audience_categories where dataset_id=d.id) as categories
  from ccb_private.audience_datasets d join ccb_private.metric_response_batches b on b.id=d.batch_id join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id
  where d.account_id=a and s.connection_generation=c.generation and d.collected_at>now()-interval '60 days' order by d.collected_at desc,d.id limit 36)t),'[]'),
 'activity',coalesce((select jsonb_agg(t) from (select v.hour,v.count_value as value,d.source_zone as zone,d.collected_at as collected from ccb_private.activity_datasets d
  join ccb_private.activity_values v on v.dataset_id=d.id join ccb_private.metric_response_batches b on b.id=d.batch_id join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id
  where d.account_id=a and s.connection_generation=c.generation and d.collected_at>now()-interval '60 days'
  and d.id=(select id from ccb_private.activity_datasets where account_id=a order by collected_at desc,id limit 1) order by v.hour limit 24)t),'[]'),
 'savedMarkets',array(select candidate_key from ccb_private.market_saved_candidates where owner_id=p and account_id=a and state='saved' order by saved_at desc limit 100),
 'savedFindings',array(select finding_key from ccb_private.improvement_saved_findings where owner_id=p and account_id=a and state='saved' order by window_anchor desc limit 100),
 'targets',coalesce((select jsonb_agg(t) from (select id,target_definition as label,value from ccb_private.improvement_targets where owner_id=p and account_id=a and active order by id limit 50)t),'[]'),
 'preferences',(select jsonb_build_object('weekly',weekly_target,'objective',objective,'revision',revision) from ccb_private.creator_planning_preferences where account_id=a and owner_id=p),
 'reports',coalesce((select jsonb_agg(t) from (select collaboration_id as collaboration,revision,selected_metrics as metrics from ccb_private.campaign_report_settings where owner_id=p and collaboration_id is not null order by id limit 100)t),'[]'),
 'goals',coalesce((select jsonb_agg(t) from (select id,target_count as target,deadline_day as deadline,baseline_day as start,baseline_value as baseline,status,revision from ccb_private.growth_goals where instagram_account_id=a order by updated_at desc limit 25)t),'[]'),
 'actions',coalesce((select jsonb_agg(t) from (select x.id,x.title,x.status,(select y.title from ccb_private.growth_action_dependencies z join ccb_private.growth_plan_actions y on y.id=z.prerequisite_action_id where z.action_id=x.id and y.status<>'done' limit 1) as waiting,x.scheduled_start as start,x.scheduled_end as ending,x.revision from ccb_private.growth_plan_actions x join ccb_private.weekly_growth_plans w on x.plan_id=w.id where w.account_id=a order by w.week_start desc,x.id limit 100)t),'[]'),
 'experiments',coalesce((select jsonb_agg(t) from (
 select e.id,e.title,e.hypothesis,e.current_revision as revision,r.start_day as start,r.end_day_inclusive as ending,
 (select jsonb_agg(jsonb_build_object('id',v.id,'label',v.label,'media',array(select media_id from ccb_private.experiment_assignments where variant_id=v.id))) from (select * from ccb_private.experiment_variants where revision_id=r.id order by variant_key) v) as variants
 from ccb_private.creator_experiments e join ccb_private.experiment_revisions r on r.experiment_id=e.id and r.revision=e.current_revision
 where e.account_id=a order by e.created_at desc limit 25)t),'[]'));
end $$;

create function ccb_private.p10_save(p uuid,cmd text,target uuid,expected bigint,v jsonb,op uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare ac uuid;aid uuid;finger text;memo ccb_private.operation_receipts%rowtype;result uuid;parent uuid;start_at timestamptz;end_at timestamptz;goal bigint;title_ text:=btrim(v->>'title');day_ date;
begin
 ac:=ccb_private.lock_actor(p,true);
 if not ccb_private.p09_owner(p) or target is null or op is null or expected is null or expected<0 or v is null or octet_length(v::text)>16000 then raise insufficient_privilege;end if;
 aid:=ccb_private.p10_active(p);
 if cmd not in ('draft','archive') and (aid is null or aid is distinct from (v->>'account')::uuid) then raise insufficient_privilege;end if;
 finger:=ccb_private.command_digest(jsonb_build_array(p,cmd,target,expected,v));
 select * into memo from ccb_private.operation_receipts where actor_account_id=ac and operation_id=op;
 if found then
  if memo.command_type<>'creator-tools' or memo.normalized_payload_fingerprint<>finger then raise exception 'operation reused';end if;
  return memo.result_ref;
 end if;
 if cmd in ('draft','action','experiment') and (title_ is null or length(title_) not between 1 and 140) then raise exception 'invalid title';end if;
 if cmd='draft' then
  day_:=nullif(v->>'day','')::date;
  if v->>'format' not in ('reel','image','carousel','story','video') or length(v->>'caption')>2200 or v->>'status' not in ('idea','draft','planned') or v->>'status'='planned' and day_ is null then raise exception 'invalid draft';end if;
  if expected=0 then
   insert into ccb_private.creator_studio_drafts(id,owner_id,title,caption,format,status) values(target,p,title_,v->>'caption',v->>'format',v->>'status') returning id into result;
  else
   update ccb_private.creator_studio_drafts set title=title_,caption=v->>'caption',format=v->>'format',status=v->>'status',revision=revision+1,updated_at=now()
   where id=target and owner_id=p and revision=expected and status<>'archived' returning id into result;
  end if;
  if result is null then raise exception 'draft changed';end if;
  insert into ccb_private.studio_draft_references(draft_id,ordinal,reference_kind,permitted_url,metadata)
   values(result,0,'planning',nullif(v->>'link',''),jsonb_build_object('day',day_))
   on conflict(draft_id,ordinal) do update set permitted_url=excluded.permitted_url,metadata=excluded.metadata;
 elsif cmd='archive' then
  update ccb_private.creator_studio_drafts set status='archived',revision=revision+1,updated_at=now() where owner_id=p and id=target and revision=expected returning id into result;
 elsif cmd='classify' then
  if length(coalesce(v->>'category',''))>80 or length(coalesce(v->>'tags',''))>240 then raise exception 'invalid classification';end if;
  perform 1 from ccb_private.instagram_media m join ccb_private.instagram_connections c on c.instagram_account_id=m.account_id and c.revoked_at is null
   where m.id=target and m.account_id=aid and m.state='active' and exists(select 1 from ccb_private.media_observation_sets obs join ccb_private.metric_response_batches batch on batch.id=obs.batch_id
    join ccb_private.instagram_sync_runs sr on sr.id=batch.sync_run_id where obs.media_id=m.id and sr.account_id=aid and sr.connection_generation=c.generation and batch.source='instagram-login');
  if not found then raise insufficient_privilege;end if;
  if expected=0 then
   insert into ccb_private.content_classifications(media_id,owner_participant_id,classification_definition,primary_category,source)
   values(target,p,'creator-v1',nullif(btrim(v->>'category'),''),'creator') returning id into result;
  else
   update ccb_private.content_classifications set primary_category=nullif(btrim(v->>'category'),''),revision=revision+1,updated_at=now()
    where media_id=target and classification_definition='creator-v1' and owner_participant_id=p and revision=expected returning id into result;
  end if;
  delete from ccb_private.content_classification_tags where classification_id=result;
  insert into ccb_private.content_classification_tags(classification_id,tag_key,label,origin)
   select result,lower(btrim(t)),min(btrim(t)),'creator' from unnest(string_to_array(v->>'tags',',')) t
   where length(btrim(t)) between 1 and 40 group by lower(btrim(t)) order by lower(btrim(t)) limit 10;
 elsif cmd='preferences' then
  if (v->>'weekly')::int not between 0 and 70 or v->>'objective' not in ('views','reach','interactions') then raise exception 'invalid preferences';end if;
  if expected=0 then
   insert into ccb_private.creator_planning_preferences(owner_id,account_id,zone,weekly_target,objective)
    values(p,aid,'Asia/Kolkata',(v->>'weekly')::int,v->>'objective') returning account_id into result;
  else
   update ccb_private.creator_planning_preferences set weekly_target=(v->>'weekly')::int,objective=v->>'objective',revision=revision+1
    where owner_id=p and account_id=aid and revision=expected returning account_id into result;
  end if;
 elsif cmd='report' then
  if v->>'metric' not in ('views','reach','total_interactions') or not exists(select 1 from ccb_private.collaborations where id=target and creator_participant_id=p and source_kind='platform') then raise insufficient_privilege;end if;
  if expected=0 then
   insert into ccb_private.campaign_report_settings(owner_id,collaboration_id,report_basis,selected_metrics)
   values(p,target,'lifetime',array[v->>'metric']) returning id into result;
  else
   update ccb_private.campaign_report_settings set selected_metrics=array[v->>'metric'],revision=revision+1 where owner_id=p and collaboration_id=target and revision=expected returning id into result;
  end if;
 elsif cmd='goal' then
  goal:=(v->>'target')::bigint;day_:=(v->>'deadline')::date;
  if goal not between 1 and 9007199254740991 or day_<=current_date then raise exception 'invalid goal';end if;
  insert into ccb_private.growth_goals(id,owner_participant_id,instagram_account_id,target_count,deadline_day,zone,status,baseline_observation_id,baseline_value,baseline_day)
  select target,p,aid,goal,day_,'Asia/Kolkata','active',o.id,o.count_value,(o.observed_at at time zone 'Asia/Kolkata')::date from ccb_private.account_observations o
   join ccb_private.metric_definitions d on d.id=o.metric_definition_id join ccb_private.metric_response_batches b on b.id=o.batch_id
   join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id join ccb_private.instagram_connections c on c.instagram_account_id=aid and c.generation=s.connection_generation and c.revoked_at is null
   where o.account_id=aid and d.internal_key='account.followers_count' and d.semantic_version='p09.1' and o.availability='available' and o.collected_at>now()-interval '60 days'
   order by o.collected_at desc limit 1 returning id into result;
  if exists(select 1 from ccb_private.growth_goals where id=result and baseline_value>=target_count) then raise exception 'target must exceed baseline';end if;
 elsif cmd='action' then
  start_at:=(v->>'start')::timestamptz;end_at:=(v->>'ending')::timestamptz;
  if start_at is null or end_at is null or end_at<=start_at or end_at>start_at+interval '1 day' then raise exception 'invalid interval';end if;
  insert into ccb_private.weekly_growth_plans(owner_id,account_id,week_start,zone,status)
  values(p,aid,date_trunc('week',start_at at time zone 'Asia/Kolkata')::date,'Asia/Kolkata','active')
  on conflict(owner_id,account_id,week_start,zone) do update set updated_at=now() returning id into parent;
  insert into ccb_private.growth_plan_actions(id,plan_id,candidate_key,title,status,locked,scheduled_start,scheduled_end)
  values(target,parent,target::text,title_,'planned',false,start_at,end_at) returning id into result;
  if nullif(v->>'dependency','') is not null then
   insert into ccb_private.growth_action_dependencies(plan_id,action_id,prerequisite_action_id)
    select parent,result,x.id from ccb_private.growth_plan_actions x where x.id=(v->>'dependency')::uuid and x.plan_id=parent and x.status='planned' and x.scheduled_end<=start_at;
   if not found then raise exception 'invalid dependency';end if;
  end if;
 elsif cmd in ('done','dismissed') then
  if cmd='done' and exists(select 1 from ccb_private.growth_action_dependencies d join ccb_private.growth_plan_actions x on x.id=d.prerequisite_action_id where d.action_id=target and x.status<>'done') then raise exception 'incomplete prerequisite';end if;
  update ccb_private.growth_plan_actions x set status=cmd,revision=x.revision+1,completed_at=case when cmd='done' then now() end
  from ccb_private.weekly_growth_plans w where x.id=target and x.revision=expected and w.id=x.plan_id and w.account_id=aid and x.status='planned' returning x.id into result;
  if result is not null then insert into ccb_private.creator_action_dispositions(owner_id,action_key,source_ref,state) values(p,'growth',result,cmd);end if;
 elsif cmd='market' then
  if length(coalesce(v->>'key','')) not between 1 and 512 or v->>'state' not in ('saved','removed') then raise exception 'invalid market';end if;
  insert into ccb_private.market_saved_candidates(owner_id,account_id,candidate_key,context_version,state,saved_at)
   values(p,aid,v->>'key','C17.1',v->>'state',now()) on conflict(owner_id,account_id,candidate_key,context_version) do update set state=excluded.state,saved_at=now(),revision=ccb_private.market_saved_candidates.revision+1 returning id into result;
 elsif cmd='finding' then
  if length(coalesce(v->>'key','')) not between 1 and 1024 or v->>'state' not in ('saved','removed') then raise exception 'invalid finding';end if;
  update ccb_private.improvement_saved_findings set state='removed',revision=revision+1 where owner_id=p and account_id=aid and finding_key=v->>'key' and state='saved';
  insert into ccb_private.improvement_saved_findings(owner_id,account_id,finding_key,window_anchor,state)
   values(p,aid,v->>'key',date_trunc('day',now()),v->>'state') on conflict(owner_id,account_id,finding_key,window_anchor) do update set state=excluded.state,revision=ccb_private.improvement_saved_findings.revision+1 returning id into result;
 elsif cmd='target' then
  if length(coalesce(title_,'')) not between 1 and 120 or (v->>'share')::numeric not between 0 and 100 then raise exception 'invalid goal';end if;
  insert into ccb_private.improvement_targets(id,owner_id,account_id,target_definition,value,unit,scope,active) values(target,p,aid,title_,(v->>'share')::numeric,'percent','country',true) returning id into result;
 elsif cmd in ('experiment','revise-experiment') then
  if length(btrim(coalesce(v->>'hypothesis',''))) not between 1 and 500 or v->>'left'=v->>'right' or
   length(btrim(v->>'left')) not between 1 and 80 or length(btrim(v->>'right')) not between 1 and 80 then raise exception 'invalid experiment';end if;
  if length(coalesce(title_,'')) not between 1 and 140 or (v->>'ending')::date<(v->>'start')::date or (v->>'ending')::date-(v->>'start')::date>59 then raise exception 'invalid experiment range';end if;
  if cmd='experiment' and expected=0 then
   insert into ccb_private.creator_experiments(id,owner_id,account_id,title,hypothesis,current_revision,status) values(target,p,aid,title_,v->>'hypothesis',1,'active') returning id into result;
  elsif cmd='revise-experiment' and expected>0 then
   update ccb_private.creator_experiments set title=title_,hypothesis=v->>'hypothesis',current_revision=current_revision+1
    where id=target and account_id=aid and owner_id=p and current_revision=expected returning id into result;
   update ccb_private.experiment_revisions set frozen_at=now() where experiment_id=result and revision=expected;
  end if;
  if result is null then raise exception 'experiment changed';end if;
  insert into ccb_private.experiment_revisions(experiment_id,revision,dimension,metric_definition_id,scope,basis,start_day,end_day_inclusive,zone)
  select result,expected+1,'content',id,'unknown','lifetime',(v->>'start')::date,(v->>'ending')::date,'Asia/Kolkata' from ccb_private.metric_definitions where internal_key='media.reach' and semantic_version='p09.1' returning id into parent;
  insert into ccb_private.experiment_variants(revision_id,variant_key,label,selection_rule) values(parent,'A',v->>'left','{}'),(parent,'B',v->>'right','{}');
 elsif cmd='assign' then
  insert into ccb_private.experiment_assignments(revision_id,variant_id,media_id,source,assigned_at)
  select r.id,t.id,m.id,'creator',now() from ccb_private.creator_experiments e join ccb_private.experiment_revisions r on r.experiment_id=e.id and r.revision=e.current_revision
   join ccb_private.experiment_variants t on t.revision_id=r.id join ccb_private.instagram_media m on m.account_id=e.account_id
   where e.id=p10_save.target and e.current_revision=expected and e.owner_id=p and e.account_id=aid and exists(select 1 from ccb_private.instagram_connections c where c.instagram_account_id=aid and c.revoked_at is null and exists(select 1 from ccb_private.media_observation_sets obs join ccb_private.metric_response_batches batch on batch.id=obs.batch_id
    join ccb_private.instagram_sync_runs sr on sr.id=batch.sync_run_id where obs.media_id=m.id and sr.account_id=aid and sr.connection_generation=c.generation and batch.source='instagram-login')) and t.id=(v->>'variant')::uuid and m.id=(v->>'media')::uuid and m.state='active'
   and (m.published_at at time zone r.zone)::date between r.start_day and r.end_day_inclusive returning id into result;
 end if;
 if result is null then raise exception 'record unavailable';end if;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,op,'creator-tools',target,finger,result,expected+1);
 return result;
end $$;
revoke all on function ccb_private.p10_active(uuid) from public,anon,authenticated,service_role;

revoke all on function ccb_private.p10_read(uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p10_read(uuid) to ccb_workspace_runtime;
revoke all on function ccb_private.p10_save(uuid,text,uuid,bigint,jsonb,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p10_save(uuid,text,uuid,bigint,jsonb,uuid) to ccb_p02_profile;
