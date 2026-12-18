-- Daily account totals share period semantics. Follow activity is never a balance.
insert into ccb_private.metric_definitions(internal_key,semantic_version,subject_level,aggregation,canonical_unit,allowed_basis,value_kind,active)
 values('account.follower_count','p09.1','account','cumulative','followers',array['day'],'count',true);
insert into ccb_private.provider_metric_mappings(metric_definition_id,oauth_route,api_version,provider_metric,endpoint_family,provider_period,source_unit,scope_rule,mapping_version,verification_state,effective_at)
 select id,'unified-login','v27.0',replace(replace(internal_key,'account.',''),'period_',''),'account-insights','day',canonical_unit,'unspecified','1','unverified',now()
 from ccb_private.metric_definitions where semantic_version='p09.window.1' or (semantic_version='p09.1' and internal_key in ('account.follower_count','account.reach'));

do $patch$
declare r record; s text; t text;
begin
 for r in select * from (values
 ('p09_claim','5c96219f3b0e0700da2c0b0777a75a68'),
 ('p09_commit','5977e58a3cab47e2e7d3a3b9119d0836'),
 ('p10_read','0fec25707f5453686d30ca00ce0e39d1')) x(fn,h)
 loop
  select pg_get_functiondef(oid) into strict s from pg_proc where pronamespace='ccb_private'::regnamespace and proname=r.fn;
  if md5(s)<>r.h then raise exception 'unexpected source %',r.fn;end if;
  case r.fn
  when 'p09_claim' then
   -- Freeze the requested lookback in the cursor, including recovery on older accounts.
   t:=replace(s,$a$jsonb_build_object('phase','profile','anchor'$a$,$b$jsonb_build_object('phase','profile','historyDays',
    case when c.oauth_route='unified-login' then
      (select least(60,greatest(2,coalesce(ceil(extract(epoch from (now()-max(o.window_end_exclusive)))/86400)::int+1,60)))
       from ccb_private.account_observations o join ccb_private.metric_definitions md on md.id=o.metric_definition_id
       join ccb_private.metric_response_batches mb on mb.id=o.batch_id join ccb_private.instagram_sync_runs sr on sr.id=mb.sync_run_id
       where o.account_id=a.id and sr.connection_generation=c.generation and md.internal_key='account.period_views'
       and o.window_end_exclusive-o.window_start=interval '24 hours' and sr.status in ('complete','partial'))
    else null end,'anchor'$b$);
  when 'p09_commit' then
   t:=replace(s,$a$(interval '7 days',interval '14 days'$a$,$b$(interval '24 hours',interval '7 days',interval '14 days'$b$);
   -- Keep the disabled destructive maintenance branch disabled.
   t:=replace(t,$a$if false and page->>'family'='profile' then$a$,$b$if page->>'family'='profile' and c.oauth_route='unified-login' and page#>>'{profile,kind}'='PROFESSIONAL' and length(page#>>'{profile,handle}') between 1 and 64 then
   update ccb_private.instagram_accounts set username=page#>>'{profile,handle}',profile_observed_at=instant,updated_at=now() where id=aid;
  end if;
  if false and page->>'family'='profile' then$b$);
  else
   t:=replace(s,$a$'state',j.state,'started',j.created_at$a$,$b$'purpose',r.purpose,'historyDays',(k.cursor_ref::jsonb->>'historyDays')::int,'state',j.state,'started',j.created_at$b$);
  end case;
  if t=s then raise exception 'unchanged %',r.fn;end if;
  execute t;
 end loop;
end $patch$;
