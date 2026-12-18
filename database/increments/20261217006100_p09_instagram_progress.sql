-- Follow-up for live v27 evidence. Only modify the previously reviewed definitions.
do $patch$
declare r record; s text; t text;
begin
 for r in select * from (values
 ('p09_claim','f7fba4443f56cd43a412ad023c8604be'),
 ('p09_commit','788123dcde620ee9b8a04b2eddc5531e'),
 ('p10_read','a8bbcdace2e67199af29be6ec58e25d3')) x(fn,h)
 loop
  select pg_get_functiondef(oid) into strict s from pg_proc where pronamespace='ccb_private'::regnamespace and proname=r.fn;
  if md5(s)<>r.h then raise exception 'unexpected source %',r.fn;end if;
  case r.fn
  when 'p09_claim' then
   t:=replace(s,$a$'started',job.created_at$a$,$b$'clock',clock_timestamp(),'calls',(select request_count from ccb_private.instagram_sync_runs where id=run),'started',job.created_at$b$);
  when 'p09_commit' then
   t:=replace(s,$a$'count','last_30_days',instant$a$,$b$'count',case when item->>'timeframe'='this_month' then 'this_month' else 'last_30_days' end,instant$b$);
   t:=replace(t,$a$'batches',coalesce$a$,$b$'limited',coalesce((job.safe_payload->>'limited')::boolean,false) or coalesce((page->>'limited')::boolean,false),
    'batches',coalesce$b$);
   t:=replace(t,$a$'CREATOR') and length(page$a$,$b$'CREATOR','PROFESSIONAL') and length(page$b$);
   t:=replace(t,$a$insert into ccb_private.analytics_compute_status$a$,$b$perform set_config('ccb.instagram_receipt',(select jsonb_build_object('saved',q.safe_payload->'saved','status',sr.status,'clock',clock_timestamp())::text from ccb_private.background_jobs q join ccb_private.instagram_sync_runs sr on sr.job_id=q.id where q.id=j and sr.id=run),true);
 insert into ccb_private.analytics_compute_status$b$);
  else
   t:=replace(s,$a$'import',(select jsonb_build_object($a$,$b$'route',c.oauth_route,'import',(select jsonb_build_object('clock',clock_timestamp(),'limited',coalesce((j.safe_payload->>'limited')::boolean,false),
    'resume',case when (j.state='pending' and j.updated_at<clock_timestamp()-interval '20 seconds') or (j.state='retry-scheduled' and j.available_at<=clock_timestamp()) or (j.state='running' and j.lease_until<=clock_timestamp()) then j.id end,$b$);
   t:=replace(t,$a$j.safe_payload-'cursor'$a$,$b$jsonb_build_object('pages',j.safe_payload->'pages','media',j.safe_payload->'media','batches',j.safe_payload->'batches','saved',j.safe_payload->'saved','insights',j.safe_payload->'insights')$b$);
  end case;
  if t=s then raise exception 'unchanged %',r.fn;end if;
  execute t;
 end loop;
end $patch$;
