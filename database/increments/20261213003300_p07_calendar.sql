-- C13 also accepts day-only availability and qualitative duration. Keep these distinct from timed intervals.
alter table ccb_private.creator_availability_settings
 add column availability_status text check(availability_status in ('Available','Limited','Unavailable')),
 add column duration_label text,
 add column available_days text[] not null default '{}',
 add column unavailable_dates date[] not null default '{}';
alter table ccb_private.collaborations add column external_title text,add column external_organization text,
 add constraint p07_external_labels check(source_kind='external' or (external_title is null and external_organization is null));

create function ccb_private.p07_availability(p_actor uuid,p_rev bigint,p_value jsonb,p_op uuid)
returns bigint language plpgsql security definer set search_path='' as $$
declare ac uuid;rev bigint;d text;receipt ccb_private.operation_receipts%rowtype;e jsonb;exception_id_ uuid;
begin
 ac:=ccb_private.lock_actor(p_actor,true);
 if not exists(select 1 from ccb_core.creator_accounts where participant_id=p_actor) then raise insufficient_privilege;end if;
 d:=ccb_private.command_digest(jsonb_build_array(p_actor,p_rev,p_value));
 select * into receipt from ccb_private.operation_receipts where actor_account_id=ac and operation_id=p_op;
 if found then
  if receipt.command_type<>'availability' or receipt.normalized_payload_fingerprint<>d then raise exception 'operation reused';end if;
  return receipt.result_revision;
 end if;
 select revision into rev from ccb_private.creator_availability_settings where creator_participant_id=p_actor for update;
 if coalesce(rev,0) is distinct from p_rev or p_op is null or p_value is null or octet_length(p_value::text)>65536 then raise exception 'availability changed';end if;
 rev:=p_rev+1;
 insert into ccb_private.creator_availability_settings(creator_participant_id,timezone,availability_status,available_days,unavailable_dates,
 buffer_before_minutes,buffer_after_minutes,max_daily_work_minutes,max_weekly_work_minutes,max_concurrent,duration_label,preferred_formats,revision)
 values(p_actor,p_value->>'timezone',p_value->>'status',array(select jsonb_array_elements_text(p_value->'availableDays')),
 array(select x::date from jsonb_array_elements_text(p_value->'unavailableDates') x),
 (p_value->>'bufferBeforeMinutes')::integer,(p_value->>'bufferAfterMinutes')::integer,(p_value->>'maxDailyWorkMinutes')::integer,
 (p_value->>'maxWeeklyWorkMinutes')::integer,(p_value->>'maxConcurrent')::integer,p_value->>'preferredDuration',array(select jsonb_array_elements_text(p_value->'preferredFormats')),rev)
 on conflict(creator_participant_id) do update set timezone=excluded.timezone,availability_status=excluded.availability_status,available_days=excluded.available_days,unavailable_dates=excluded.unavailable_dates,
 buffer_before_minutes=excluded.buffer_before_minutes,buffer_after_minutes=excluded.buffer_after_minutes,max_daily_work_minutes=excluded.max_daily_work_minutes,
 max_weekly_work_minutes=excluded.max_weekly_work_minutes,max_concurrent=excluded.max_concurrent,duration_label=excluded.duration_label,preferred_formats=excluded.preferred_formats,revision=excluded.revision;
 delete from ccb_private.creator_weekly_intervals where creator_participant_id=p_actor;
 insert into ccb_private.creator_weekly_intervals(creator_participant_id,weekday,local_start,local_end)
 select p_actor,array_position(array['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],k)-1,(v->>'start')::time,(v->>'end')::time
 from jsonb_each(p_value->'weeklyIntervals') days(k,slots) cross join lateral jsonb_array_elements(slots) v;
 delete from ccb_private.creator_exception_intervals where exception_id in(select id from ccb_private.creator_availability_exceptions where creator_participant_id=p_actor);
 delete from ccb_private.creator_availability_exceptions where creator_participant_id=p_actor;
 for e in select * from jsonb_array_elements(p_value->'dateExceptions') loop
  insert into ccb_private.creator_availability_exceptions(creator_participant_id,local_date,state,private_reason)
  values(p_actor,(e->>'date')::date,e->>'state',e->>'privateReason') returning id into exception_id_;
  insert into ccb_private.creator_exception_intervals(exception_id,local_start,local_end)
  select exception_id_,(v->>'start')::time,(v->>'end')::time from jsonb_array_elements(e->'intervals') v;
 end loop;
 delete from ccb_private.creator_unavailable_intervals where creator_participant_id=p_actor;
 insert into ccb_private.creator_unavailable_intervals(creator_participant_id,start_at,end_at,private_reason)
 select p_actor,(v->>'startAt')::timestamptz,(v->>'endAt')::timestamptz,v->>'privateReason' from jsonb_array_elements(p_value->'unavailableIntervals') v;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,p_op,'availability',p_actor,d,p_actor,rev);
 return rev;
end $$;

create function ccb_private.p07_calendar(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare settings jsonb;rev bigint;items jsonb;
begin
 if not ccb_private.is_current_member(p_actor) or not exists(select 1 from ccb_core.creator_accounts where participant_id=p_actor) then raise insufficient_privilege;end if;
 select s.revision,jsonb_strip_nulls(jsonb_build_object('timezone',s.timezone,'availableDays',s.available_days,'unavailableDates',s.unavailable_dates,
 'status',s.availability_status,'preferredDuration',s.duration_label,'preferredFormats',s.preferred_formats,'maxConcurrent',s.max_concurrent,
 'bufferBeforeMinutes',s.buffer_before_minutes,'bufferAfterMinutes',s.buffer_after_minutes,'maxDailyWorkMinutes',s.max_daily_work_minutes,'maxWeeklyWorkMinutes',s.max_weekly_work_minutes,
 'weeklyIntervals',(select jsonb_object_agg(day_name,slots) from (select (array['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'])[weekday+1] as day_name,
 jsonb_agg(jsonb_build_object('start',to_char(local_start,'HH24:MI'),'end',to_char(local_end,'HH24:MI')) order by local_start) slots from ccb_private.creator_weekly_intervals where creator_participant_id=p_actor group by weekday) w),
 'dateExceptions',(select jsonb_agg(jsonb_build_object('date',e.local_date,'state',e.state,'privateReason',e.private_reason,'intervals',
 (select jsonb_agg(jsonb_build_object('start',to_char(local_start,'HH24:MI'),'end',to_char(local_end,'HH24:MI'))) from ccb_private.creator_exception_intervals where exception_id=e.id)) order by e.local_date) from ccb_private.creator_availability_exceptions e where creator_participant_id=p_actor),
 'unavailableIntervals',(select jsonb_agg(jsonb_build_object('startAt',start_at,'endAt',end_at,'privateReason',private_reason)) from ccb_private.creator_unavailable_intervals where creator_participant_id=p_actor)))
 into rev,settings from ccb_private.creator_availability_settings s where creator_participant_id=p_actor;
 select jsonb_agg(jsonb_build_object('id',w.id,'title',coalesce(w.external_title,r.title),'organization',w.external_organization,'revision',w.revision,'lifecycle',w.lifecycle,'source',w.source_kind,
 'deliverables',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',u.id,'title',u.title,'state',u.state,'dueDate',u.due_date,'estimatedEffortMinutes',u.estimated_effort_minutes))) from ccb_private.collaboration_deliverables u where u.collaboration_id=w.id),'[]'),
 'commitments',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',cm.id,'ownerCreatorId',p_actor,'collaborationId',w.id,'deliverableId',cm.deliverable_id,'certainty',cm.certainty,
 'state',cm.state,'startAt',cm.start_at,'endAt',cm.end_at,'allocatedMinutes',cm.allocated_minutes,'deadlineDate',cm.deadline_date))) from ccb_private.collaboration_commitments cm where cm.collaboration_id=w.id and cm.state='scheduled'),'[]')))
 into items from (select * from ccb_private.collaborations where creator_participant_id=p_actor and (lifecycle in ('confirmed','in-progress') or source_kind='external')
 order by (lifecycle in ('confirmed','in-progress')) desc,updated_at desc,id limit 201) w
 left join ccb_private.accepted_agreements ag on ag.collaboration_id=w.id left join ccb_private.campaign_revisions r on r.campaign_id=w.campaign_id and r.revision=ag.campaign_revision;
 return jsonb_build_object('revision',coalesce(rev,0),'settings',settings,'items',coalesce(items,'[]'));
end $$;

create function ccb_private.p07_schedule(p_actor uuid,p_coll uuid,p_rev bigint,p_action text,p_value jsonb,p_op uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare ac uuid;w ccb_private.collaborations%rowtype;u ccb_private.collaboration_deliverables%rowtype;d text;receipt ccb_private.operation_receipts%rowtype;
 result_id uuid;next_stage text;new_rev bigint;
begin
 ac:=ccb_private.lock_actor(p_actor,p_action='external');
 if not exists(select 1 from ccb_core.creator_accounts where participant_id=p_actor) or p_coll is null or p_op is null then raise insufficient_privilege;end if;
 d:=ccb_private.command_digest(jsonb_build_array(p_actor,p_coll,p_rev,p_action,p_value));
 select * into receipt from ccb_private.operation_receipts where actor_account_id=ac and operation_id=p_op;
 if found then
  if receipt.command_type<>'schedule' or receipt.normalized_payload_fingerprint<>d then raise exception 'operation reused';end if;
  return receipt.result_ref;
 end if;
 select * into w from ccb_private.collaborations where id=p_coll for update;
 if w.id is not null and w.creator_participant_id<>p_actor then raise insufficient_privilege; end if;
 if p_rev is distinct from coalesce(w.revision,0) or octet_length(p_value::text)>8192 then raise exception 'calendar changed';end if;
 result_id:=p_coll;new_rev:=p_rev+1;
 if p_action='external' then
  if w.id is not null or length(btrim(coalesce(p_value->>'title',''))) not between 1 and 140 or length(btrim(coalesce(p_value->>'organization',''))) not between 1 and 140
  or length(btrim(coalesce(p_value->>'deliverable',''))) not between 1 and 140 then raise exception 'invalid external work';end if;
  next_stage:='confirmed';
  insert into ccb_private.collaborations(id,source_kind,provenance,creator_participant_id,lifecycle,scope_confirmed,external_title,external_organization)
  values(p_coll,'external','manual-entry',p_actor,next_stage,true,p_value->>'title',p_value->>'organization');
  insert into ccb_private.collaboration_deliverables(collaboration_id,format,title,description,requirements,due_date,mandatory,requires_approval,requires_publication,state)
  values(p_coll,'custom',p_value->>'deliverable','','',nullif(p_value->>'deadline','')::date,true,false,false,'pending');
 elsif w.id is null or w.lifecycle not in ('confirmed','in-progress') then raise exception 'schedule unavailable';
 elsif p_action='schedule' then
  next_stage:=w.lifecycle;
  select * into u from ccb_private.collaboration_deliverables where collaboration_id=w.id and id=(p_value->>'unit')::uuid and state not in('completed','published','cancelled') for update;
  if u.id is null or coalesce(p_value->>'certainty','') not in ('tentative','confirmed') then raise exception 'invalid commitment'; end if;
  insert into ccb_private.collaboration_commitments(collaboration_id,deliverable_id,creator_participant_id,start_at,end_at,certainty,state,allocated_minutes,deadline_date)
  values(w.id,u.id,p_actor,(p_value->>'startAt')::timestamptz,(p_value->>'endAt')::timestamptz,p_value->>'certainty','scheduled',(p_value->>'minutes')::integer,u.due_date) returning id into result_id;
 elsif p_action='unschedule' then
  next_stage:=w.lifecycle;
  update ccb_private.collaboration_commitments set state='cancelled' where id=(p_value->>'commitment')::uuid and collaboration_id=w.id and state='scheduled' returning id into result_id;
  if not found then raise exception 'commitment unavailable';end if;
 elsif w.source_kind='external' and p_action in ('start','finish','cancel') then
  next_stage:=case when p_action='start' and w.lifecycle='confirmed' then 'in-progress' when p_action='finish' and w.lifecycle='in-progress' then 'completed' when p_action='cancel' then 'cancelled' end;
  if next_stage is null then raise exception 'invalid transition';end if;
  if next_stage in ('completed','cancelled') then
   update ccb_private.collaboration_deliverables set state=next_stage,completed_at=case when next_stage='completed' then statement_timestamp() end where collaboration_id=w.id;
   update ccb_private.collaboration_commitments set state=next_stage where collaboration_id=w.id and state='scheduled';
  end if;
 else raise insufficient_privilege;end if;
 if w.id is not null then
  update ccb_private.collaborations set lifecycle=next_stage,revision=new_rev,updated_at=clock_timestamp(),completed_at=case when next_stage='completed' then statement_timestamp() end where id=w.id;
 end if;
 insert into ccb_private.collaboration_transitions(collaboration_id,actor_account_id,actor_participant_id,action,previous_state,next_state,operation_id,revision)
 values(p_coll,ac,p_actor,p_action,w.lifecycle,next_stage,p_op,new_rev);
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,p_op,'schedule',p_coll,d,result_id,new_rev);
 return result_id;
end $$;
revoke all on function ccb_private.p07_calendar(uuid),ccb_private.p07_availability(uuid,bigint,jsonb,uuid),ccb_private.p07_schedule(uuid,uuid,bigint,text,jsonb,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p07_calendar(uuid) to ccb_workspace_runtime;
grant execute on function ccb_private.p07_availability(uuid,bigint,jsonb,uuid),ccb_private.p07_schedule(uuid,uuid,bigint,text,jsonb,uuid) to ccb_p02_profile;
