-- F04 proposal 66, after source 65. Review only. Do not auto-run.
-- Operator independently verifies the internal project and sets the transaction-local
-- target acknowledgement in the guarded runner. A custom setting is NOT proof of host.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
set local search_path=pg_catalog,pg_temp;
do $guard$
begin
 if current_setting('ccb.f04_target',true) is distinct from 'xwywyiinrwjelzcwwgyb'
 or current_setting('server_version_num')::integer < 150000
 or not exists(select from ccb_private.deployment_state where singleton and environment_key='internal_test'
   and demo_access_enabled and not (external_payments_enabled or external_delivery_enabled or instagram_publishing_enabled or advertising_enabled))
 or to_regprocedure('ccb_private.p09_owner(uuid)') is null
 or to_regprocedure('ccb_private.p10_read(uuid)') is null
 or to_regprocedure('ccb_private.p10_save(uuid,text,uuid,bigint,jsonb,uuid)') is null
 or to_regprocedure('ccb_private.f02_permission_refresh()') is null
 or to_regclass('ccb_private.instagram_detail_values') is null
 or not has_schema_privilege('ccb_workspace_runtime','ccb_private','USAGE')
 or exists(select from pg_proc where pronamespace='ccb_private'::regnamespace and left(proname,4)='f04_')
 then raise exception 'F04 preflight failed'; end if;
end $guard$;
create role ccb_f04_worker nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema ccb_private to ccb_f04_worker;

create table ccb_private.trend_markets (
 geo text collate "C" primary key check (geo ~ '^[A-Z]{2}$'),
 cadence_min smallint not null check (cadence_min between 15 and 120),
 keep_days smallint not null check (keep_days between 1 and 30),
 generation bigint not null default 0 check (generation>=0),
 lease_token uuid, lease_until timestamptz,
 attempted_at timestamptz, success_at timestamptz,
 due_at timestamptz not null default '-infinity',
 pause_until timestamptz,
 failures integer not null default 0 check (failures between 0 and 9999),
 last_error text check (last_error in ('timeout','network','http','403','429','invalid','expired')),
 check ((lease_token is null)=(lease_until is null)),
 check ((failures=0)=(last_error is null))
);
create table ccb_private.trend_topics (
 geo text collate "C" not null references ccb_private.trend_markets(geo) on delete restrict,
 id uuid not null default gen_random_uuid(),
 topic_key text collate "C" not null check (octet_length(topic_key) between 1 and 768 and topic_key=btrim(topic_key) and topic_key !~ '[[:cntrl:]]'),
 title text not null check (octet_length(title) between 1 and 768 and title=btrim(title) and title !~ '[[:cntrl:]]'),
 published_at timestamptz check (isfinite(published_at)),
 traffic text check (traffic ~ '^[0-9]{1,15}[+]$'),
 sources jsonb not null default '[]' check (jsonb_typeof(sources)='array' and jsonb_array_length(sources)<=3 and octet_length(sources::text)<=8192),
 entered_at timestamptz not null, changed_at timestamptz not null, left_at timestamptz,
 primary key(geo,id), unique(geo,topic_key),
 check (entered_at<=changed_at and (left_at is null or (left_at=changed_at and sources='[]'::jsonb)))
);
create index trend_topics_live on ccb_private.trend_topics(geo,id) where left_at is null;
create index trend_topics_expiry on ccb_private.trend_topics(geo,left_at desc,id) where left_at is not null;
create table ccb_private.trend_observations (
 geo text collate "C" not null, topic_id uuid not null,
 generation bigint not null check (generation>0),
 observed_at timestamptz not null, event_kind text not null check(event_kind in ('enter','traffic','leave')),
 traffic text check(traffic ~ '^[0-9]{1,15}[+]$'),
 primary key(geo,topic_id,generation),
 foreign key(geo,topic_id) references ccb_private.trend_topics(geo,id) on delete cascade,
 check(event_kind<>'leave' or traffic is null)
);
create index trend_observations_expiry on ccb_private.trend_observations(geo,observed_at desc,generation desc,topic_id);
alter table ccb_private.trend_markets enable row level security;
alter table ccb_private.trend_topics enable row level security;
alter table ccb_private.trend_observations enable row level security;
revoke all on ccb_private.trend_markets,ccb_private.trend_topics,ccb_private.trend_observations
 from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_f04_worker;

-- No runtime policies. Only the trusted table owner runs the definer paths.
create function ccb_private.f04_gate() returns void language plpgsql stable security definer
 set search_path=pg_catalog,pg_temp as $fn$
begin
 if not exists(select from ccb_private.deployment_state where singleton and environment_key='internal_test'
    and demo_access_enabled and not(external_payments_enabled or external_delivery_enabled or instagram_publishing_enabled or advertising_enabled))
 then raise insufficient_privilege; end if;
end $fn$;

-- Called under the provider lock. Never delete user-created plans.
create function ccb_private.f04_trim(g text,ts timestamptz) returns void language plpgsql security definer
 set search_path=pg_catalog,pg_temp as $fn$
declare cutoff timestamptz;
begin
 select ts-m.keep_days*interval '24 hours' into strict cutoff from ccb_private.trend_markets m where m.geo=g;
 delete from ccb_private.trend_topics t where t.geo=g and (t.left_at<=cutoff or
  (t.left_at is null and exists(select from ccb_private.trend_markets m where m.geo=g and m.success_at<=cutoff)));
 delete from ccb_private.trend_topics t where t.geo=g and t.id in
  (select a.id from ccb_private.trend_topics a where a.geo=g and a.left_at is not null
   order by a.left_at desc,a.id offset 4096);
 delete from ccb_private.trend_observations o where o.geo=g and o.observed_at<=cutoff;
 delete from ccb_private.trend_observations o where o.geo=g and (o.topic_id,o.generation) in
  (select a.topic_id,a.generation from ccb_private.trend_observations a where a.geo=g
   order by a.observed_at desc,a.generation desc,a.topic_id offset 16384);
end $fn$;

create function ccb_private.f04_sweep(g text,days_to_keep integer) returns void language plpgsql security definer
 set search_path=pg_catalog,pg_temp as $fn$
begin
 perform ccb_private.f04_gate();
 if g is null or g !~ '^[A-Z]{2}$' or days_to_keep is null or days_to_keep not between 1 and 30 then raise invalid_parameter_value; end if;
 perform pg_advisory_xact_lock(40406,6601);
 update ccb_private.trend_markets set keep_days=days_to_keep where geo=g and keep_days<>days_to_keep;
 if exists(select from ccb_private.trend_markets where geo=g) then perform ccb_private.f04_trim(g,clock_timestamp()); end if;
end $fn$;

-- Return at most one lease. Never hold a SQL transaction during network I/O.
create function ccb_private.f04_claim(g text,minutes_between integer,days_to_keep integer)
 returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $fn$
declare ts timestamptz; m ccb_private.trend_markets%rowtype;
begin
 perform ccb_private.f04_gate();
 if g is null or g !~ '^[A-Z]{2}$' or minutes_between is null or minutes_between not between 15 and 120
  or days_to_keep is null or days_to_keep not between 1 and 30 then raise invalid_parameter_value; end if;
 if not pg_try_advisory_xact_lock(40406,6601) then return null; end if;
 ts:=clock_timestamp();
 if exists(select from ccb_private.trend_markets where lease_until>ts or pause_until>ts or attempted_at>ts-interval '3 seconds') then return null; end if;
 update ccb_private.trend_markets set lease_token=null,lease_until=null,failures=least(failures+1,9999),
  last_error='expired',due_at=ts+make_interval(secs=>least(60*cadence_min,60*(1<<least(failures,7))))
  where lease_until<=ts;
 select * into m from ccb_private.trend_markets where geo=g for update;
 if not found then
  if (select count(*) from ccb_private.trend_markets)>=32 then raise exception 'F04 market capacity'; end if;
  insert into ccb_private.trend_markets(geo,cadence_min,keep_days) values(g,minutes_between,days_to_keep);
 elsif m.due_at>ts then return null;
 end if;
 update ccb_private.trend_markets set generation=generation+1,lease_token=gen_random_uuid(),
  lease_until=ts+interval '60 seconds',attempted_at=ts,cadence_min=minutes_between,keep_days=days_to_keep
  where geo=g returning * into strict m;
 return jsonb_build_object('geo',g,'token',m.lease_token,'generation',m.generation::text,'until',m.lease_until);
end $fn$;

-- Normalized JSON only. An error must have SQL NULL items. A valid feed is one atomic snapshot.
create function ccb_private.f04_finish(g text,gen bigint,token uuid,items jsonb,err text,retry_after timestamptz)
 returns boolean language plpgsql security definer set search_path=pg_catalog,pg_temp as $fn$
declare m ccb_private.trend_markets%rowtype; prev ccb_private.trend_topics%rowtype;
 ts timestamptz; due timestamptz; x jsonb; n jsonb; k text; label text; bucket text; pub timestamptz;
 seen text[]:='{}'; links text[]; tid uuid; kind text;
begin
 perform ccb_private.f04_gate();
 perform pg_advisory_xact_lock(40406,6601);
 select * into m from ccb_private.trend_markets where geo=g for update;
 ts:=clock_timestamp();
 if not found or m.lease_token is null or m.lease_token is distinct from token or m.generation is distinct from gen
   or m.lease_until<=ts then return false; end if;
 if err is not null then
  if items is not null or err not in ('timeout','network','http','403','429','invalid')
    or (retry_after is not null and not isfinite(retry_after)) then raise invalid_parameter_value; end if;
  due:=greatest(retry_after,ts+make_interval(secs=>least(m.cadence_min*60,60*(1<<least(m.failures,7)))+floor(random()*16)::int),
     case when err in ('403','429') then ts+interval '1 hour' end);
  update ccb_private.trend_markets set lease_token=null,lease_until=null,failures=least(failures+1,9999),
    last_error=err,due_at=due,pause_until=case when err in ('403','429') then due else retry_after end where geo=g;
  return true;
 end if;
 if retry_after is not null or jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 50
   or octet_length(items::text)>524288 then raise invalid_parameter_value; end if;
 if m.success_at<=ts-m.keep_days*interval '24 hours' then perform ccb_private.f04_trim(g,ts); end if;
 for x in select value from jsonb_array_elements(items) loop
  if jsonb_typeof(x)<>'object' or not (x ?& array['key','title','published','traffic','sources'])
    or x-array['key','title','published','traffic','sources']<>'{}'::jsonb
    or jsonb_typeof(x->'key')<>'string' or jsonb_typeof(x->'title')<>'string'
    or jsonb_typeof(x->'published') not in ('string','null') or jsonb_typeof(x->'traffic') not in ('string','null')
    or jsonb_typeof(x->'sources')<>'array' then raise invalid_parameter_value; end if;
  k:=x->>'key'; label:=x->>'title'; bucket:=x->>'traffic';
  if k collate "C"=any(seen) or (x->>'published') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$'
     or jsonb_array_length(x->'sources')>3 then raise invalid_parameter_value; end if;
  pub:=(x->>'published')::timestamptz;
  if pub>ts+interval '10 minutes' then raise invalid_parameter_value; end if;
  seen:=array_append(seen,k); links:='{}';
  for n in select value from jsonb_array_elements(x->'sources') loop
   if jsonb_typeof(n)<>'object' or not (n ?& array['publisher','url']) or n-array['publisher','url']<>'{}'::jsonb
    or jsonb_typeof(n->'url')<>'string' or jsonb_typeof(n->'publisher')<>'string'
    or octet_length(n->>'publisher') not between 1 and 160 or btrim(n->>'publisher')=''
    or (n->>'publisher') ~ '[[:cntrl:]]' or octet_length(n->>'url')>2048
    or (n->>'url') !~ '^https://[a-z0-9.-]+[.][a-z]{2,63}/[^[:space:][:cntrl:]]*$'
    or position(chr(92) in (n->>'url'))>0 or (n->>'url')=any(links) then raise invalid_parameter_value; end if;
   links:=array_append(links,n->>'url');
  end loop;
  select * into prev from ccb_private.trend_topics t where t.geo=g and t.topic_key=k;
  kind:=null;
  if not found then
   insert into ccb_private.trend_topics(geo,topic_key,title,published_at,traffic,sources,entered_at,changed_at)
    values(g,k,label,pub,bucket,x->'sources',ts,ts) returning id into tid;
   kind:='enter';
  else
   tid:=prev.id;
   if prev.left_at is not null then kind:='enter';
   elsif prev.traffic is distinct from bucket then kind:='traffic'; end if;
   if kind is not null or prev.title is distinct from label or prev.published_at is distinct from pub or prev.sources is distinct from x->'sources' then
    update ccb_private.trend_topics set title=label,published_at=pub,traffic=bucket,sources=x->'sources',
     entered_at=case when kind='enter' then ts else prev.entered_at end,changed_at=ts,left_at=null
     where geo=g and id=tid;
   end if;
  end if;
  if kind is not null then
   insert into ccb_private.trend_observations(geo,topic_id,generation,observed_at,event_kind,traffic)
    values(g,tid,gen,ts,kind,bucket);
  end if;
 end loop;
 with gone as (
  update ccb_private.trend_topics t set left_at=ts,changed_at=ts,sources='[]'
   where t.geo=g and t.left_at is null and not (t.topic_key=any(seen)) returning t.id
 )
 insert into ccb_private.trend_observations(geo,topic_id,generation,observed_at,event_kind)
  select g,id,gen,ts,'leave' from gone;
 update ccb_private.trend_markets set success_at=ts,failures=0,last_error=null,lease_token=null,lease_until=null,
  due_at=ts+make_interval(mins=>m.cadence_min),pause_until=null where geo=g;
 perform ccb_private.f04_trim(g,ts);
 if clock_timestamp()>=m.lease_until then raise exception 'expired before finish' using errcode='40001'; end if;
 return true;
end $fn$;

-- Server-only regional read, optional single topic history. No worker diagnostics.
create function ccb_private.f04_read(p uuid,g text,mode text,topic uuid)
 returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $fn$
declare m ccb_private.trend_markets%rowtype; ts timestamptz:=statement_timestamp();
 cutoff timestamptz; result jsonb; health text;
begin
 perform ccb_private.f04_gate();
 if p is null or ccb_private.p09_owner(p) is not true then raise insufficient_privilege; end if;
 if g is null or g !~ '^[A-Z]{2}$' or mode is null or mode not in ('current','library','history')
   or (mode='history')<>(topic is not null) then raise invalid_parameter_value; end if;
 select * into m from ccb_private.trend_markets where geo=g;
 if not found or m.success_at is null then
  return jsonb_build_object('geo',g,'state','unavailable','asOf',null,'items','[]'::jsonb);
 end if;
 cutoff:=ts-m.keep_days*interval '24 hours';
 health:=case when m.success_at<=cutoff then 'unavailable'
  when m.success_at+make_interval(mins=>2*m.cadence_min)<ts then 'stale' else 'fresh' end;
 if mode='history' then
  select jsonb_agg(jsonb_build_object('at',o.observed_at,'event',o.event_kind,'traffic',o.traffic) order by o.generation)
   into result from ccb_private.trend_observations o where o.geo=g and o.topic_id=topic and o.observed_at>cutoff;
 else
  select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'published',t.published_at,
    'traffic',t.traffic,'sources',t.sources,'entered',t.entered_at,'left',t.left_at)
    order by t.left_at desc nulls first,t.published_at desc nulls last,t.id)
   into result from ccb_private.trend_topics t
    where t.geo=g and ((t.left_at is null and health<>'unavailable') or (mode='library' and t.left_at>cutoff));
 end if;
 return jsonb_build_object('geo',g,'state',health,'asOf',m.success_at,'items',coalesce(result,'[]'::jsonb));
end $fn$;

revoke all on function ccb_private.f04_gate(),ccb_private.f04_trim(text,timestamptz),
 ccb_private.f04_claim(text,integer,integer),ccb_private.f04_finish(text,bigint,uuid,jsonb,text,timestamptz),
 ccb_private.f04_sweep(text,integer),ccb_private.f04_read(uuid,text,text,uuid)
 from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_f04_worker;
grant execute on function ccb_private.f04_claim(text,integer,integer),
 ccb_private.f04_finish(text,bigint,uuid,jsonb,text,timestamptz),ccb_private.f04_sweep(text,integer) to ccb_f04_worker;
grant execute on function ccb_private.f04_read(uuid,text,text,uuid) to ccb_workspace_runtime;
-- Fail closed on unexpected default ACLs, including preconfigured default grants.
do $acl$
begin
 if exists(select from pg_class c cross join lateral aclexplode(c.relacl) a
  where c.relnamespace='ccb_private'::regnamespace and c.relname in ('trend_markets','trend_topics','trend_observations')
   and a.grantee<>c.relowner)
 or exists(select from pg_proc f cross join lateral aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) a
  where f.pronamespace='ccb_private'::regnamespace and left(f.proname,4)='f04_' and a.grantee<>f.proowner
   and not (f.proname='f04_read' and a.grantee='ccb_workspace_runtime'::regrole
     or f.proname in ('f04_claim','f04_sweep','f04_finish') and a.grantee='ccb_f04_worker'::regrole))
 then raise exception 'unexpected F04 grants'; end if;
end $acl$;
commit;
