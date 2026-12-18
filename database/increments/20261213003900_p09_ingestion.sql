-- Each job advances one bounded page per lease. The run remains resumable after a process exit.
with defs(level,k,agg,unit,basis) as (values
 ('account','followers_count','balance','followers','snapshot'),('account','media_count','balance','media','snapshot'),
 ('account','reach','unique','accounts','day'),
 ('media','views','cumulative','views','lifetime'),('media','reach','unique','accounts','lifetime'),
 ('media','total_interactions','cumulative','actions','lifetime'),('media','likes','cumulative','actions','lifetime'),
 ('media','comments','cumulative','actions','lifetime'),('media','saved','cumulative','actions','lifetime'),('media','shares','cumulative','actions','lifetime'))
insert into ccb_private.metric_definitions(internal_key,semantic_version,subject_level,aggregation,canonical_unit,allowed_basis,value_kind,active)
select level||'.'||k,'p09.1',level,agg,unit,array[basis],'count',true from defs on conflict do nothing;
insert into ccb_private.provider_metric_mappings(metric_definition_id,oauth_route,api_version,provider_metric,endpoint_family,provider_period,source_unit,scope_rule,mapping_version,verification_state,effective_at)
select id,'instagram-login','v27.0',split_part(internal_key,'.',2),case when allowed_basis[1]='snapshot' then 'profile' else subject_level||'-insights' end,
 allowed_basis[1],canonical_unit,'unspecified','1','unverified',now() from ccb_private.metric_definitions where semantic_version='p09.1' on conflict do nothing;

create function ccb_private.p09_claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare job ccb_private.background_jobs%rowtype;worker uuid;cred ccb_private.instagram_credential_refs%rowtype;
 a ccb_private.instagram_accounts%rowtype;c ccb_private.instagram_connections%rowtype;run uuid;cursor_data jsonb;lookback int;
begin
 select id into strict worker from ccb_private.service_principals where service_key='p09-instagram' and environment_key='internal_test' and status='active' and revoked_at is null;
 select * into job from ccb_private.background_jobs where job_type='p09-sync' and
 ((state in('pending','retry-scheduled') and available_at<=now()) or (state='running' and lease_until<=now()))
 order by available_at,id limit 1 for update skip locked;
 if not found then
  -- Queue one due connection when the bounded worker is idle. Never schedule
  -- a second lease while the current generation is running or backing off.
  select i.* into a from ccb_private.instagram_accounts i join ccb_private.instagram_connections x on x.instagram_account_id=i.id
   join ccb_core.creator_accounts ca on ca.participant_id=i.creator_participant_id
   where i.state='connected' and x.state='connected' and x.revoked_at is null and x.expires_at>now()
   and ccb_private.social_allowed(i.creator_participant_id) and ccb_private.participant_discoverable(i.creator_participant_id)
   and exists(select 1 from ccb_private.internal_test_grants g where g.participant_id=i.creator_participant_id and g.account_id=ca.owner_account_id and g.environment_key='internal_test' and g.permission_key='features.internal_test' and g.revoked_at is null and g.granted_at<=now() and g.expires_at>now())
   and not exists(select 1 from ccb_private.background_jobs q where q.work_ref=x.id and q.job_type='p09-sync' and (q.created_at>now()-interval '6 hours' or q.state in('pending','claimed','running','retry-scheduled')))
   order by i.id limit 1;
  if not found then return null;end if;
  perform ccb_private.p09_subject(a.creator_participant_id);
  run:=ccb_private.p09_queue(a.creator_participant_id);
  select * into job from ccb_private.background_jobs where id=run and state='pending' for update skip locked;
  if not found then return null;end if;
  run:=null;
 end if;
 select * into c from ccb_private.instagram_connections where id=job.work_ref and generation=job.work_version and revoked_at is null and state='connected';
 if c.id is null or c.expires_at<=now() or job.attempts>=job.max_attempts then
  update ccb_private.instagram_sync_runs set status='terminal-failure',finished_at=now(),error_class='expired-or-exhausted' where job_id=job.id and finished_at is null;
  update ccb_private.background_jobs set state='terminal-failure',worker_id=null,lease_until=null,last_failure_code='expired-or-exhausted' where id=job.id;return null;
 end if;
 select * into strict a from ccb_private.instagram_accounts where id=c.instagram_account_id and state='connected';
 if not ccb_private.participant_discoverable(a.creator_participant_id) or not ccb_private.social_allowed(a.creator_participant_id)
    or not exists(select 1 from ccb_private.internal_test_grants g where g.participant_id=a.creator_participant_id and g.environment_key='internal_test' and g.permission_key='features.internal_test' and g.revoked_at is null and g.granted_at<=now() and g.expires_at>now()) then
  update ccb_private.background_jobs set state='cancelled',worker_id=null,lease_until=null,updated_at=now() where id=job.id;
  update ccb_private.instagram_sync_runs set status='revoked',finished_at=now() where job_id=job.id and finished_at is null;
  return null;
 end if;
 select * into strict cred from ccb_private.instagram_credential_refs where connection_id=c.id and retired_at is null;
 select id into run from ccb_private.instagram_sync_runs where job_id=job.id and finished_at is null;
 if run is null then
  select case when exists(select 1 from ccb_private.instagram_sync_runs where account_id=a.id and status in ('complete','partial') and connection_generation=c.generation and finished_at>now()-interval '1 day') then 2 else 60 end into lookback;
  insert into ccb_private.instagram_sync_runs(account_id,connection_generation,job_id,purpose,started_at,status,provider_api_version,correlation_id)
   values(a.id,c.generation,job.id,case when lookback=2 then 'incremental' else 'initial' end,now(),'running','v27.0',gen_random_uuid()) returning id into run;
 end if;
 select cursor_ref::jsonb into cursor_data from ccb_private.instagram_sync_checkpoints where account_id=a.id and endpoint_family='p09' and context_key=job.id::text and connection_generation=c.generation;
 update ccb_private.background_jobs set state='running',attempts=attempts+1,generation=generation+1,worker_id=worker,lease_until=clock_timestamp()+interval '2 minutes',updated_at=now() where id=job.id returning * into job;
 return jsonb_build_object('job',job.id,'lease',job.generation,'account',a.external_account_id,'run',run,'ref',cred.encrypted_secret_ref,'version',cred.credential_version,
 'issuedAt',coalesce(cred.refreshed_at,c.connected_at),'expiresAt',cred.expires_at,'connection',c.id,
 'cursor',coalesce(cursor_data,jsonb_build_object('phase','profile','anchor',floor(extract(epoch from now())))),
 'days',(select case when purpose='incremental' then 2 else 60 end from ccb_private.instagram_sync_runs where id=run));
end $$;

create function ccb_private.p09_commit(j uuid,lease bigint,run uuid,page jsonb) returns void language plpgsql security definer set search_path='' as $$
declare job ccb_private.background_jobs%rowtype;c ccb_private.instagram_connections%rowtype;owner uuid;aid uuid;batch uuid;rev bigint;
 item jsonb;metric uuid;old ccb_private.account_observations%rowtype;instant timestamptz;finish timestamptz;val bigint;
 mid uuid;obs uuid;dataset uuid;status_ text;more boolean;cred text;cutoff timestamptz;failure text:=page->>'error';
begin
 select * into strict job from ccb_private.background_jobs where id=j and job_type='p09-sync';
 select * into strict c from ccb_private.instagram_connections where id=job.work_ref and generation=job.work_version and state='connected' and revoked_at is null;
 aid:=c.instagram_account_id;
 select creator_participant_id into strict owner from ccb_private.instagram_accounts where id=aid and state='connected';
 perform ccb_private.p09_subject(owner);
 perform 1 from ccb_private.instagram_connections where id=c.id and revoked_at is null and state='connected' and expires_at>now() for update;
 if not found or not exists(select 1 from ccb_private.instagram_sync_runs where id=run and job_id=j and account_id=aid and connection_generation=c.generation and finished_at is null) then raise insufficient_privilege;end if;
 perform ccb_private.assert_live_job_claim(j,job.worker_id,lease);
 if failure is not null then
  if failure not in ('temporary','rate-limited','invalid','expired','permission-denied','unsupported') then raise exception 'invalid error';end if;
  status_:=case when failure in ('temporary','rate-limited') and job.attempts<job.max_attempts then 'retry-scheduled' else 'terminal-failure' end;
  update ccb_private.background_jobs set state=status_,last_failure_code=failure,worker_id=null,lease_until=null,
   available_at=now()+make_interval(secs=>(case when failure='rate-limited' then 120 else 5 end)*power(2,attempts)),updated_at=now() where id=j;
  update ccb_private.instagram_sync_runs set status=status_,error_class=failure,request_count=request_count+coalesce((page->>'calls')::int,0),finished_at=case when status_='terminal-failure' then now() end where id=run;
  if failure in ('expired','invalid','permission-denied') then perform ccb_private.p09_disconnect(owner,c.id);end if;
  return;
 end if;
 if page ? 'rotation' then
  update ccb_private.instagram_credential_refs set retired_at=now() where connection_id=c.id and retired_at is null and credential_version=(page->>'version')::bigint returning encrypted_secret_ref into cred;
  if cred is null or (page->>'expiry')::timestamptz<=now() or page->>'rotation'!~'^[a-f0-9]{64}$' then raise exception 'stale credential';end if;
  insert into ccb_private.instagram_credential_refs(connection_id,credential_version,encrypted_secret_ref,expires_at,refreshed_at)
   values(c.id,(page->>'version')::bigint+1,page->>'rotation',(page->>'expiry')::timestamptz,now());
  update ccb_private.instagram_connections set expires_at=(page->>'expiry')::timestamptz,revision=revision+1 where id=c.id;
  return;
 end if;
 instant:=(page->>'at')::timestamptz;
 cutoff:=now()-make_interval(days=>least(60,greatest(1,(page->>'retention')::int)));
 if page->>'family' is distinct from coalesce((select cursor_ref::jsonb->>'phase' from ccb_private.instagram_sync_checkpoints where account_id=aid and context_key=j::text and endpoint_family='p09'),'profile') then raise exception 'out of order';end if;
 if instant is null or instant<cutoff or instant>now()+interval '1 minute' or octet_length(page::text)>256000 or page->>'family' not in ('profile','daily','media','audience','activity') then raise exception 'invalid page';end if;
 more:=page->>'next' is not null;
 -- Only a live, fenced worker can trim this account. Keep user-authored goals,
 -- experiment IDs, contractual references and payment records independent.
 if page->>'family'='profile' then
  update ccb_private.growth_goals set baseline_observation_id=null where instagram_account_id=aid and baseline_observation_id in
   (select id from ccb_private.account_observations where account_id=aid and collected_at<cutoff);
  update ccb_private.account_observations set supersedes_id=null where account_id=aid and collected_at>=cutoff
   and supersedes_id in (select id from ccb_private.account_observations where account_id=aid and collected_at<cutoff);
  delete from ccb_private.account_observations where account_id=aid and collected_at<cutoff;
  delete from ccb_private.activity_values where dataset_id in (select id from ccb_private.activity_datasets where account_id=aid and collected_at<cutoff);
  delete from ccb_private.activity_datasets where account_id=aid and collected_at<cutoff;
  delete from ccb_private.audience_categories where dataset_id in (select id from ccb_private.audience_datasets where account_id=aid and collected_at<cutoff);
  delete from ccb_private.audience_datasets where account_id=aid and collected_at<cutoff;
  delete from ccb_private.media_metric_values where observation_set_id in (select id from ccb_private.media_observation_sets where account_id=aid and collected_at<cutoff);
  delete from ccb_private.media_observation_sets where account_id=aid and collected_at<cutoff;
  update ccb_private.instagram_media set caption=null,title=null,permalink=null,state='expired' where account_id=aid and published_at<cutoff and state='active';
  delete from ccb_private.publishing_coverage where account_id=aid and checked_at<cutoff;
 end if;
 insert into ccb_private.analytics_source_versions(account_id,source_family,last_committed_at,quality_status)
 values(aid,'instagram',now(),'partial') on conflict(account_id,source_family) do update set revision=ccb_private.analytics_source_versions.revision+1,last_committed_at=now(),quality_status='partial' returning revision into rev;
 insert into ccb_private.metric_response_batches(account_id,sync_run_id,endpoint_family,source,provider_api_version,collected_at,received_at,provenance,definition_set_version,request_context_digest,quality_state)
 values(aid,run,page->>'family','instagram-login','v27.0',instant,now(),'measured','p09.1',ccb_private.command_digest(jsonb_build_array(j,lease)),case when jsonb_array_length(page->'failures')>0 then 'partial' else 'received' end) returning id into batch;
 for item in select value from jsonb_array_elements(page->'account') loop
  select id into strict metric from ccb_private.metric_definitions where internal_key='account.'||(item->>'key') and semantic_version='p09.1';
  finish:=(item->>'end')::timestamptz;val:=(item->>'value')::bigint;
  if finish<cutoff then continue;end if;
  select * into old from ccb_private.account_observations where account_id=aid and metric_definition_id=metric and window_end_exclusive is not distinct from finish
   and batch_id in (select b.id from ccb_private.metric_response_batches b join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id where b.account_id=aid and s.connection_generation=c.generation)
   order by source_revision desc limit 1;
  if old.id is not null and old.count_value is not distinct from val and (finish is not null or old.collected_at::date=instant::date) then continue;end if;
  insert into ccb_private.account_observations(account_id,metric_definition_id,batch_id,basis,window_start,window_end_exclusive,observed_at,collected_at,paid_scope,availability,count_value,provenance,source_revision,supersedes_id)
   values(aid,metric,batch,case when finish is null then 'snapshot' else 'day' end,finish-interval '24 hours',finish,case when finish is null then instant end,instant,'unknown',
   case when val is null then 'unavailable' else 'available' end,val,'measured',rev,case when finish is not null then old.id end);
 end loop;
 for item in select value from jsonb_array_elements(page->'media') loop
  if (item->>'publishedAt')::timestamptz<cutoff then continue;end if;
  insert into ccb_private.instagram_media(account_id,external_media_id,format,provider_product_type,published_at,caption,permalink,metadata_observed_at,state,provenance)
  values(aid,item->>'id',item->>'format',item->>'product',(item->>'publishedAt')::timestamptz,item->>'caption',item->>'permalink',instant,'active','measured')
  on conflict(account_id,external_media_id) do update set caption=excluded.caption,permalink=excluded.permalink,metadata_observed_at=instant,state='active' returning id into mid;
  if exists(select 1 from ccb_private.media_observation_sets where media_id=mid and batch_id in(select id from ccb_private.metric_response_batches where sync_run_id=run)) then continue;end if;
  insert into ccb_private.media_observation_sets(media_id,account_id,batch_id,basis,collected_at,paid_scope,provenance,source_revision,component_semantics,quality_state)
   values(mid,aid,batch,'lifetime',instant,'unknown','measured',rev,'partial','partial') returning id into obs;
  insert into ccb_private.media_metric_values(observation_set_id,metric_definition_id,availability,count_value,source_unit,normalized_unit,quality_state)
   select obs,d.id,case when v.value is null then 'unavailable' else 'available' end,v.value::bigint,d.canonical_unit,d.canonical_unit,'measured'
   from jsonb_each_text(item->'values') v join ccb_private.metric_definitions d on d.internal_key='media.'||v.key and d.semantic_version='p09.1';
 end loop;
 for item in select value from jsonb_array_elements(page->'audience') loop
  insert into ccb_private.audience_datasets(account_id,batch_id,population,breakdown_definition,unit,timeframe,collected_at,completeness,suppressed,availability,provenance,definition_version)
  values(aid,batch,item->>'population',item->>'dimension','count','last_30_days',instant,'unknown',false,case when jsonb_array_length(item->'rows')>0 then 'available' else 'insufficient' end,'measured','p09.1') returning id into dataset;
  insert into ccb_private.audience_categories(dataset_id,category_key,dimension_values,original_label,recognition_state,status,count_value)
   select dataset,r->>'label',jsonb_build_object(item->>'dimension',r->>'label'),r->>'label','provider',case when r->>'value' is null then 'withheld' else 'reported' end,(r->>'value')::bigint from jsonb_array_elements(item->'rows') r;
 end loop;
 if page->>'family'='activity' then
  insert into ccb_private.activity_datasets(account_id,batch_id,aggregation,completeness,availability,definition_version,collected_at)
  values(aid,batch,'aggregate-hour','unknown',case when jsonb_array_length(page->'activity')=0 then 'unavailable' else 'available' end,'p09.1',instant) returning id into dataset;
  insert into ccb_private.activity_values(dataset_id,hour,count_value,availability)
  select dataset,(r->>'hour')::int,(r->>'value')::bigint,case when r->>'value' is null then 'unavailable' else 'available' end from jsonb_array_elements(page->'activity') r;
 end if;
 if page->>'family'='media' then
  insert into ccb_private.publishing_coverage(account_id,range_start,range_end,zone,completeness,provenance,batch_id,checked_at)
  values(aid,cutoff,instant,'UTC','partial','measured',batch,instant);
 end if;
 insert into ccb_private.instagram_sync_checkpoints(account_id,endpoint_family,context_key,connection_generation,cursor_ref,last_success_at)
 values(aid,'p09',j::text,c.generation,(page->'next')::text,now())
 on conflict(account_id,endpoint_family,context_key) do update set cursor_ref=excluded.cursor_ref,last_success_at=now(),revision=ccb_private.instagram_sync_checkpoints.revision+1;
 update ccb_private.instagram_sync_runs set request_count=request_count+(page->>'calls')::int,accepted_count=accepted_count+jsonb_array_length(page->'account')+jsonb_array_length(page->'media'),
  error_class=coalesce(page#>>'{failures,0,status}',error_class),status=case when more then 'running' when error_class is null and jsonb_array_length(page->'failures')=0 then 'complete' else 'partial' end,finished_at=case when more then null else now() end where id=run;
 update ccb_private.background_jobs set worker_id=null,lease_until=null,state=case when more then 'pending' else 'succeeded' end,attempts=0,available_at=now(),updated_at=now(),completed_at=case when not more then now() end where id=j;
 insert into ccb_private.analytics_compute_status(account_id,feature_family,context_digest,requested_revision,state,job_id)
 values(aid,'creator','p09.1',rev,'pending',j) on conflict(account_id,feature_family,context_digest) do update set requested_revision=rev,state='pending',job_id=j;
 delete from ccb_private.analytics_feature_cache where account_id=aid and feature_family='creator';
 if not more then
  -- Cache only the latest compatible observation IDs. No profile, captions or disclosures.
  insert into ccb_private.analytics_feature_cache(account_id,feature_family,context_digest,input_revision_vector,engine_version,config_version,result_schema_version,result,computed_at,expires_at,quality_state)
  select aid,'creator','p09.1',jsonb_build_object('revision',rev,'generation',c.generation),'latest-lifetime-1','unknown-scope-200','1',
   coalesce(jsonb_object_agg(t.media_id,t.id),'{}'::jsonb),now(),now()+interval '1 hour','partial'
  from (select distinct on (o.media_id) o.media_id,o.id from ccb_private.media_observation_sets o
   join ccb_private.metric_response_batches b on b.id=o.batch_id join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id
   where o.account_id=aid and s.connection_generation=c.generation and o.basis='lifetime' and o.paid_scope='unknown' and o.collected_at>=cutoff
   order by o.media_id,o.collected_at desc,o.source_revision desc limit 200)t;
  update ccb_private.analytics_compute_status set state='complete',last_completed_at=now() where account_id=aid and requested_revision=rev and feature_family='creator' and context_digest='p09.1';
  update ccb_private.analytics_source_versions set quality_status=(select status from ccb_private.instagram_sync_runs where id=run) where account_id=aid and source_family='instagram' and revision=rev;
 end if;
end $$;
revoke all on function ccb_private.p09_claim(),ccb_private.p09_commit(uuid,bigint,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p09_claim(),ccb_private.p09_commit(uuid,bigint,uuid,jsonb) to ccb_p09_worker;
