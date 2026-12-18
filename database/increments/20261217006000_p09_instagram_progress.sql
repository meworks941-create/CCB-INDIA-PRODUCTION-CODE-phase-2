-- Apply with scripts/p09-mapped-pipeline.mjs only. Keep existing function
-- signatures, RLS, owners, fixed search paths and grants. Reject source drift.
do $patch$
declare r record; s text; t text;
begin
 for r in select * from (values
 ('p09_bind','3de2e02d71c9f5721e4d59e4bf23cece'),
 ('p09_claim','cf109e12f43e2f0b5986096e822db594'),
 ('p09_commit','b433f86cc70bef757e8061d66248781c'),
 ('p09_start','e9c0a23e8f5f424b911a7648e6bd1663'),
 ('p10_active','76bdaa13b7b700d4fb9f1eab0303d4d9'),
 ('p10_read','761272a7689d994c36dbe24122d73e3f'),
 ('p10_save','73d30094dab9f9739b43e9ad4988ed1a'),
 ('p11_associate','ace53b8a60b7377d8945abd808e0d4df'),
 ('p11_campaign_views','4040e0ac3257d6555ceaae75ef5732ce'),
 ('p11_features','e9731cdfc0827e814ed0662914d71a40')) x(fn,h)
 loop
  select pg_get_functiondef(oid) into strict s from pg_proc where pronamespace='ccb_private'::regnamespace and proname=r.fn;
  if md5(s)<>r.h then raise exception 'unexpected source %',r.fn;end if;
  case r.fn
  when 'p09_start' then
   t:=replace(s,$a$array['instagram_business_basic','instagram_business_manage_insights']$a$,
    $b$case when current_setting('ccb.instagram_route',true)='unified' then array['instagram_basic','instagram_manage_insights'] else array['instagram_business_basic','instagram_business_manage_insights'] end$b$);
  when 'p09_bind' then
   t:=replace(s,$a$kind not in ('BUSINESS','MEDIA_CREATOR','CREATOR')$a$,$b$kind not in ('BUSINESS','MEDIA_CREATOR','CREATOR','PROFESSIONAL')$b$);
   t:=replace(t,$a$'instagram-login:'||app$a$,$b$(case when kind='PROFESSIONAL' then 'unified-login:' else 'instagram-login:' end)||app$b$);
   t:=replace(t,$a$insert into ccb_private.instagram_accounts$a$,$b$perform pg_advisory_xact_lock(hashtextextended(external_id,91));
 if exists(select 1 from ccb_private.instagram_accounts where external_account_id=external_id and creator_participant_id<>p) then raise insufficient_privilege;end if;
 insert into ccb_private.instagram_accounts$b$);
   t:=replace(t,$a$values(a.id,'instagram-login','internal_test',app,'connected',array['instagram_business_basic','instagram_business_manage_insights'],$a$,
    $b$values(a.id,case when kind='PROFESSIONAL' then 'unified-login' else 'instagram-login' end,'internal_test',app,'connected',
     case when kind='PROFESSIONAL' then array['instagram_basic','instagram_manage_insights'] else array['instagram_business_basic','instagram_business_manage_insights'] end,$b$);
  when 'p09_claim' then
   t:=replace(s,$a$'lease',job.generation$a$,$b$'route',c.oauth_route,'app',c.provider_app_ref,'started',job.created_at,'attempt',job.attempts,'totals',job.safe_payload,'lease',job.generation$b$);
  when 'p09_commit' then
   t:=replace(s,$a$page->>'family','instagram-login'$a$,$b$page->>'family',c.oauth_route$b$);
   t:=replace(t,$a$set worker_id=null,lease_until=null,state=case when more$a$,$b$set safe_payload=job.safe_payload||jsonb_build_object(
    'pages',coalesce((job.safe_payload->>'pages')::int,0)+coalesce((page->>'pages')::int,0),
    'media',coalesce((job.safe_payload->>'media')::int,0)+jsonb_array_length(page->'media'),
    'insights',coalesce((job.safe_payload->>'insights')::int,0)+coalesce((page->>'insights')::int,0),
    'batches',coalesce((job.safe_payload->>'batches')::int,0)+1,
    'saved',coalesce((job.safe_payload->>'saved')::int,0)
     +(select count(*) from ccb_private.account_observations where batch_id=batch)
     +(select count(*) from ccb_private.media_observation_sets where batch_id=batch)
     +(select count(*) from ccb_private.media_metric_values v join ccb_private.media_observation_sets o on o.id=v.observation_set_id where o.batch_id=batch and v.count_value is not null)
     +(select count(*) from ccb_private.audience_categories v join ccb_private.audience_datasets d on d.id=v.dataset_id where d.batch_id=batch and v.count_value is not null)
     +(select count(*) from ccb_private.activity_values v join ccb_private.activity_datasets d on d.id=v.dataset_id where d.batch_id=batch and v.count_value is not null)),
    worker_id=null,lease_until=null,state=case when more$b$);
  when 'p10_read' then
   t:=replace(s,$a$'username',(select username$a$,$b$'import',(select jsonb_build_object(
    'state',j.state,'started',j.created_at,'finished',coalesce(j.completed_at,r.finished_at),'updated',j.updated_at,
    'available',j.available_at,'retry',j.attempts,'calls',coalesce(r.request_count,0),'error',r.error_class,
    'phase',coalesce(k.cursor_ref::jsonb->>'phase','profile'),'offset',coalesce((k.cursor_ref::jsonb->>'offset')::int,0),
    'totals',j.safe_payload-'cursor','computed',exists(select 1 from ccb_private.analytics_compute_status ac
     where ac.account_id=a and ac.job_id=j.id and ac.feature_family='creator' and ac.context_digest='p09.1' and ac.state='complete'))
    from ccb_private.background_jobs j left join ccb_private.instagram_sync_runs r on r.job_id=j.id and r.account_id=a
    left join ccb_private.instagram_sync_checkpoints k on k.account_id=a and k.connection_generation=c.generation and k.context_key=j.id::text and k.endpoint_family='p09'
    where j.work_ref=c.id and j.work_version=c.generation and j.job_type='p09-sync' order by j.created_at desc limit 1),
   'lastSuccess',(select max(finished_at) from ccb_private.instagram_sync_runs where account_id=a and connection_generation=c.generation and status in ('complete','partial')),
   'username',(select username$b$);
  when 'p10_save','p11_associate' then
   t:=replace(s,$a$.source='instagram-login'$a$,$b$.source in ('instagram-login','unified-login')$b$);
  else
   t:=replace(s,$a$c.granted_scopes @> array['instagram_business_basic','instagram_business_manage_insights']$a$,
    $b$((c.oauth_route='instagram-login' and c.granted_scopes @> array['instagram_business_basic','instagram_business_manage_insights'])
     or (c.oauth_route='unified-login' and c.granted_scopes @> array['instagram_basic','instagram_manage_insights']))$b$);
  end case;
  if t=s then raise exception 'unchanged %',r.fn;end if;
  execute t;
 end loop;
end $patch$;
