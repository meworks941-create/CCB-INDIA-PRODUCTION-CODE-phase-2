-- Internal Unified Login observations. Reuse the fenced job, provider batch and owner read.
-- Atomic installation only via the guarded internal rehearsal script.
with catalog as (
 select s.key as family,m.key as metric,m.value as unit
 from jsonb_each('{"account":{"accounts_engaged":"accounts","viewers":"accounts","likes":"actions","comments":"actions","shares":"actions","saves":"actions","replies":"actions","reposts":"actions","profile_links_taps":"taps","website_clicks":"clicks","follows_and_unfollows":"followers","views":"views","reach":"accounts","total_interactions":"actions"},"profile":{"follows_count":"accounts","biography":"characters","name":"present","website":"present"},"native":{"active_follower_count":"followers","online_followers":"followers","viewers":"accounts"},"audience":{"follower_demographics_percentage":"percent","reached_audience_demographics":"accounts","engaged_audience_demographics":"accounts"},"owned":{"reposts":"actions","ig_reels_avg_watch_time":"milliseconds","ig_reels_video_view_total_time":"milliseconds","reels_skip_rate":"percent","facebook_views":"views","crossposted_views":"views","profile_visits":"visits","follows":"followers","profile_activity":"actions"},"node":{"like_count":"actions","comments_count":"actions","is_ai_generated":"flag","is_shared_to_feed":"flag","is_comment_enabled":"flag","media_audio_type":"flag"},"shared":{"like_count":"actions","comments_count":"actions","shares_count":"actions","saved_count":"actions","reposts_count":"actions","total_views_count":"views"}}'::jsonb) s
 cross join lateral jsonb_each_text(s.value) m
)
insert into ccb_private.metric_definitions(internal_key,semantic_version,subject_level,aggregation,canonical_unit,allowed_basis,population,value_kind,active)
select family||'.'||metric,'p09.detail.1',case when family in ('owned','node','shared') then 'media' else 'account' end,
 case when unit='percent' then 'percentage' when metric='ig_reels_avg_watch_time' then 'mean'
 when family in ('profile','node') or metric in ('active_follower_count','online_followers') then 'balance'
 when metric in ('reach','accounts_engaged','viewers') then 'unique' else 'cumulative' end,unit,
 array[case family when 'native' then 'day' when 'account' then 'period' when 'profile' then 'snapshot' else 'lifetime' end],
 family,case when unit in ('percent','milliseconds') then 'decimal' else 'count' end,true from catalog;
insert into ccb_private.provider_metric_mappings(metric_definition_id,oauth_route,api_version,provider_metric,endpoint_family,provider_period,source_unit,scope_rule,mapping_version,verification_state,effective_at)
select id,'unified-login','v27.0',split_part(internal_key,'.',2),
 case population when 'shared' then 'collaborative_media' when 'node' then 'media' when 'owned' then 'media-insights'
 when 'profile' then 'profile' else 'account-insights' end,
 case when internal_key='native.online_followers' then 'lifetime' when population='account' then 'day' else allowed_basis[1] end,
 canonical_unit,'unspecified','1','unverified',now() from ccb_private.metric_definitions where semantic_version='p09.detail.1';

-- Typed dimensional values support fractional watch time and percentages. No raw responses or media URLs.
create table ccb_private.instagram_detail_values (
 batch_id uuid not null references ccb_private.metric_response_batches(id) on delete cascade,
 definition_id uuid not null references ccb_private.metric_definitions(id),
 ordinal integer not null check(ordinal between 1 and 2000),
 amount numeric not null check(amount between 0 and 9007199254740991),
 external_ref text check(external_ref ~ '^[0-9]{1,40}$'),
 format text check(format in ('image','video','carousel','reel','story','unknown')),
 dimension text check(dimension in ('follow_type','media_product_type','contact_button_type','action_type','age','gender','country','city','hour')),
 bucket text check(length(bucket) between 1 and 100),
 start_at timestamptz, end_at timestamptz,
 check((dimension is null)=(bucket is null) and (external_ref is null)=(format is null)),
 check(start_at is null or end_at>start_at),
 primary key(batch_id,ordinal)
);
alter table ccb_private.instagram_detail_values enable row level security;
alter table ccb_private.instagram_detail_values force row level security;
revoke all on ccb_private.instagram_detail_values from public,anon,authenticated,service_role,ccb_p09_worker,ccb_workspace_runtime;
do $patch$
declare r record;s text;t text;
begin
 for r in select * from (values
 ('p09_commit','199ec44b35c4a3836f9a90f32bf6a957'),
 ('p10_read','a0695333feace81a666611c1bd5fb609'),
 ('p09_disconnect','b82fab0a3a3689d4a4386b6c1ee8a119')) x(fn,h)
 loop
  select pg_get_functiondef(oid) into strict s from pg_proc where pronamespace='ccb_private'::regnamespace and proname=r.fn;
  if md5(s)<>r.h then raise exception 'unexpected source %',r.fn;end if;
  case r.fn
  when 'p09_commit' then
   t:=replace(s,$a$returning id into batch;$a$,$b$returning id into batch;
   if page ? 'facts' then
    if c.oauth_route<>'unified-login' or jsonb_typeof(page->'facts')<>'array' then raise insufficient_privilege;end if;
    insert into ccb_private.instagram_detail_values(batch_id,definition_id,ordinal,amount,external_ref,format,dimension,bucket,start_at,end_at)
    select batch,d.id,f.n,(f.x->>'value')::numeric,f.x->>'ref',f.x->>'format',f.x->>'dimension',f.x->>'bucket',
     (f.x->>'start')::timestamptz,(f.x->>'end')::timestamptz
    from jsonb_array_elements(page->'facts') with ordinality f(x,n)
    join ccb_private.metric_definitions d on d.semantic_version='p09.detail.1' and d.active and d.internal_key=(f.x->>'group')||'.'||(f.x->>'key')
    where jsonb_typeof(f.x->'value')='number'
     and (d.value_kind='decimal' or (f.x->>'value')::numeric=trunc((f.x->>'value')::numeric))
     and (d.canonical_unit<>'percent' or (f.x->>'value')::numeric<=100)
     and (not(f.x?'end') or (f.x->>'end')::timestamptz between cutoff and instant)
     and (not(f.x?'start') or (f.x->>'start')::timestamptz>=date_trunc('day',cutoff at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')
     and case d.population
      when 'account' then page->>'family'='daily' and f.x?'start' and f.x?'end'
      when 'native' then page->>'family' in ('daily','activity') and f.x?'end'
      when 'profile' then page->>'family'='profile'
      when 'audience' then page->>'family'='audience'
      when 'shared' then page->>'family'='media' and f.x?'ref' and f.x?'end'
       and not exists(select 1 from ccb_private.instagram_media z where z.account_id=aid and z.external_media_id=f.x->>'ref' and z.state='active')
      else page->>'family'='media' and f.x?'end' and exists(select 1 from jsonb_array_elements(page->'media') z where z->>'id'=f.x->>'ref') end;
    -- Keep a single complete detail snapshot plus the fenced in-flight run.
    if not more then
     delete from ccb_private.instagram_detail_values v using ccb_private.metric_response_batches b
      where b.id=v.batch_id and b.account_id=aid and b.sync_run_id<>run;
    end if;
   end if;$b$);
   if t=s then raise exception 'batch substitution failed';end if;
   t:=replace(t,$a$'saved',coalesce((job.safe_payload->>'saved')::int,0)$a$,$b$'saved',coalesce((job.safe_payload->>'saved')::int,0)
     +(select count(*) from ccb_private.instagram_detail_values where batch_id=batch)$b$);
   if position('from ccb_private.instagram_detail_values where batch_id=batch' in t)=0 then raise exception 'counter substitution failed';end if;
  when 'p10_read' then
   t:=replace(s,$a$'revision',coalesce(rev,0),$a$,$b$'revision',coalesce(rev,0),
    'facts',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
     'group',d.population,'key',split_part(d.internal_key,'.',2),'value',v.amount,'ref',v.external_ref,'format',v.format,
     'dimension',v.dimension,'bucket',v.bucket,'start',v.start_at,'end',v.end_at,'collected',b.collected_at)) order by b.collected_at,v.ordinal)
     from ccb_private.instagram_detail_values v join ccb_private.metric_response_batches b on b.id=v.batch_id
     join ccb_private.metric_definitions d on d.id=v.definition_id
     where b.account_id=a and c.oauth_route='unified-login' and b.collected_at>now()-interval '60 days'
     and (v.end_at is null or v.end_at>now()-interval '60 days')
     and b.sync_run_id=(select sr.id from ccb_private.instagram_sync_runs sr where sr.account_id=a and sr.connection_generation=c.generation
       and sr.status in ('complete','partial') and sr.finished_at is not null order by sr.finished_at desc limit 1)
     and (d.population<>'shared' or not exists(select 1 from ccb_private.instagram_media z where z.account_id=a and z.external_media_id=v.external_ref and z.state='active'))),'[]'),$b$);
  else
   t:=replace(s,$a$return ref;$a$,$b$delete from ccb_private.instagram_detail_values v using ccb_private.metric_response_batches b where b.id=v.batch_id and b.account_id=a;
   return ref;$b$);
  end case;
  if t=s then raise exception 'unchanged %',r.fn;end if;
  execute t;
 end loop;
end $patch$;
