-- Private draft intervals never count as bookings. Only manual scope is editable.
alter policy rt_workspace_read on ccb_private.deliverable_planned_intervals using (exists(
 select 1 from ccb_private.collaboration_deliverables d join ccb_private.collaborations w on w.id=d.collaboration_id
 where d.id=deliverable_id and ccb_private.is_current_member(w.creator_participant_id)
));

create function ccb_private.p07_private_intervals(p_coll uuid) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'unit',u.id,'title',u.title,'startAt',i.start_at,'endAt',i.end_at,'minutes',i.effort_minutes,'certainty',i.certainty) order by i.start_at,i.id),'[]')
 from ccb_private.collaboration_deliverables u join ccb_private.deliverable_planned_intervals i on i.deliverable_id=u.id
 where u.collaboration_id=p_coll
$$;
revoke all on function ccb_private.p07_private_intervals(uuid) from public,anon,authenticated,service_role;
create or replace function ccb_private.p07_calendar(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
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
 'plans',ccb_private.p07_private_intervals(w.id),
 'deliverables',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',u.id,'collaborationId',w.id,'dependencies',coalesce((select jsonb_agg(jsonb_build_object('deliverableId',dep.prerequisite_unit_id,'requires',dep.requires)) from ccb_private.deliverable_dependencies dep where dep.dependent_unit_id=u.id),'[]'),'title',u.title,'state',u.state,'dueDate',u.due_date,'estimatedEffortMinutes',u.estimated_effort_minutes))) from ccb_private.collaboration_deliverables u where u.collaboration_id=w.id),'[]'),
 'commitments',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',cm.id,'ownerCreatorId',p_actor,'collaborationId',w.id,'deliverableId',cm.deliverable_id,'certainty',cm.certainty,
 'state',cm.state,'startAt',cm.start_at,'endAt',cm.end_at,'allocatedMinutes',cm.allocated_minutes,'deadlineDate',cm.deadline_date))) from ccb_private.collaboration_commitments cm where cm.collaboration_id=w.id and cm.state='scheduled'),'[]')))
 into items from (select * from ccb_private.collaborations where creator_participant_id=p_actor and (lifecycle in ('confirmed','in-progress') or source_kind='external')
 order by (lifecycle in ('confirmed','in-progress')) desc,updated_at desc,id limit 201) w
 left join ccb_private.accepted_agreements ag on ag.collaboration_id=w.id left join ccb_private.campaign_revisions r on r.campaign_id=w.campaign_id and r.revision=ag.campaign_revision;
 return jsonb_build_object('revision',coalesce(rev,0),'settings',settings,'items',coalesce(items,'[]'));
end $$;

create or replace function ccb_private.p07_schedule(p_actor uuid,p_coll uuid,p_rev bigint,p_action text,p_value jsonb,p_op uuid)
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
 elsif w.source_kind='external' and w.lifecycle='confirmed' and p_action='add-unit' then
  next_stage:=w.lifecycle;
  if length(btrim(coalesce(p_value->>'deliverable',''))) not between 1 and 140 or
    (select count(*) from ccb_private.collaboration_deliverables where collaboration_id=w.id)>=100 then raise exception 'invalid external scope';end if;
  insert into ccb_private.collaboration_deliverables(collaboration_id,format,title,description,requirements,due_date,mandatory,requires_approval,requires_publication,state)
  values(w.id,'custom',p_value->>'deliverable','','',nullif(p_value->>'deadline','')::date,true,false,false,'pending') returning id into result_id;
  if nullif(p_value->>'after','') is not null then
   if not exists(select 1 from ccb_private.collaboration_deliverables where id=(p_value->>'after')::uuid and collaboration_id=w.id and state='pending') then raise exception 'invalid prerequisite';end if;
   insert into ccb_private.deliverable_dependencies(collaboration_id,dependent_unit_id,prerequisite_unit_id,requires)
   values(w.id,result_id,(p_value->>'after')::uuid,'completed');
  end if;
 elsif w.source_kind='external' and w.lifecycle='confirmed' and p_action='remove-unit' then
  next_stage:=w.lifecycle;
  select * into u from ccb_private.collaboration_deliverables where id=(p_value->>'unit')::uuid and collaboration_id=w.id and state='pending' for update;
  if u.id is null or p_value->>'confirmation' is distinct from 'remove' or
   not exists(select 1 from ccb_private.collaboration_deliverables where collaboration_id=w.id and id<>u.id and state='pending')
   or exists(select 1 from ccb_private.deliverable_dependencies d join ccb_private.collaboration_deliverables child on child.id=d.dependent_unit_id where d.prerequisite_unit_id=u.id and child.state<>'cancelled')
   or exists(select 1 from ccb_private.collaboration_commitments where deliverable_id=u.id and state='scheduled')
   or exists(select 1 from ccb_private.deliverable_planned_intervals where deliverable_id=u.id)
   then raise exception 'remove dependent work or bookings first';end if;
  insert into ccb_private.deliverable_scope_removals(deliverable_id,external_owner_confirmation_ref,removed_at)
  values(u.id,p_op,statement_timestamp()) returning id into result_id;
  update ccb_private.collaboration_deliverables set state='cancelled',revision=revision+1 where id=u.id;
 elsif p_action='discard-plan' then
  next_stage:=w.lifecycle;
  delete from ccb_private.deliverable_planned_intervals i using ccb_private.collaboration_deliverables unit
  where unit.collaboration_id=w.id and unit.id=i.deliverable_id and i.id=(p_value->>'plan')::uuid returning i.id into result_id;
  if not found then raise exception 'plan unavailable';end if;
 elsif p_action in ('schedule','plan') then
  next_stage:=w.lifecycle;
  select * into u from ccb_private.collaboration_deliverables where collaboration_id=w.id and id=(p_value->>'unit')::uuid and state not in('completed','published','cancelled') for update;
  if u.id is null or coalesce(p_value->>'certainty','') not in ('tentative','confirmed') then raise exception 'invalid commitment'; end if;
  if not isfinite((p_value->>'startAt')::timestamptz) or not isfinite((p_value->>'endAt')::timestamptz) or
    (p_value->>'minutes')::integer > extract(epoch from ((p_value->>'endAt')::timestamptz-(p_value->>'startAt')::timestamptz))/60
    or exists(select 1 from ccb_private.collaboration_commitments where deliverable_id=u.id and state='scheduled'
     and start_at=(p_value->>'startAt')::timestamptz and end_at=(p_value->>'endAt')::timestamptz) then raise exception 'invalid or duplicate booking';end if;
  if p_action='plan' then
   if exists(select 1 from ccb_private.deliverable_planned_intervals where deliverable_id=u.id and start_at=(p_value->>'startAt')::timestamptz and end_at=(p_value->>'endAt')::timestamptz)
    or (select count(*) from ccb_private.deliverable_planned_intervals where deliverable_id=u.id)>=100 then raise exception 'invalid plan';end if;
   insert into ccb_private.deliverable_planned_intervals(deliverable_id,start_at,end_at,certainty,effort_minutes)
   values(u.id,(p_value->>'startAt')::timestamptz,(p_value->>'endAt')::timestamptz,p_value->>'certainty',(p_value->>'minutes')::integer) returning id into result_id;
  else
   -- Promote only the matching draft interval. A booked interval has one source of truth.
   delete from ccb_private.deliverable_planned_intervals where deliverable_id=u.id and start_at=(p_value->>'startAt')::timestamptz and end_at=(p_value->>'endAt')::timestamptz;
   insert into ccb_private.collaboration_commitments(collaboration_id,deliverable_id,creator_participant_id,start_at,end_at,certainty,state,allocated_minutes,deadline_date)
  values(w.id,u.id,p_actor,(p_value->>'startAt')::timestamptz,(p_value->>'endAt')::timestamptz,p_value->>'certainty','scheduled',(p_value->>'minutes')::integer,u.due_date) returning id into result_id;
  end if;
 elsif p_action='unschedule' then
  next_stage:=w.lifecycle;
  update ccb_private.collaboration_commitments set state='cancelled' where id=(p_value->>'commitment')::uuid and collaboration_id=w.id and state='scheduled' returning id into result_id;
  if not found then raise exception 'commitment unavailable';end if;
 elsif w.source_kind='external' and p_action in ('start','finish','cancel') then
  next_stage:=case when p_action='start' and w.lifecycle='confirmed' then 'in-progress' when p_action='finish' and w.lifecycle='in-progress' then 'completed' when p_action='cancel' then 'cancelled' end;
  if next_stage is null then raise exception 'invalid transition';end if;
  if next_stage in ('completed','cancelled') then
   update ccb_private.collaboration_deliverables set state=next_stage,completed_at=case when next_stage='completed' then statement_timestamp() end where collaboration_id=w.id and state<>'cancelled';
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

create or replace function ccb_private.p07_execution_page(p_actor uuid,p_after uuid)
returns table(header jsonb,units jsonb) language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.is_current_member(p_actor) then raise insufficient_privilege; end if;
 return query select jsonb_build_object('id',w.id,'campaignId',c.id,'campaign',r.title,'brand',org.display_name,'creator',creator.display_name,
 'campaignStatus',initcap(c.status),'revision',w.revision,'lifecycle',w.lifecycle,'acceptedAt',ag.accepted_at,'agreementVersion',ag.offer_version,'currency',o.currency,'amount',o.amount_minor,
 'timezone',o.timezone,'allowance',o.revision_allowance,'commercialKind',part.kind), unit_list.items
 from (select co.* from ccb_private.collaborations co where p_actor in(co.creator_participant_id,co.commercial_owner_participant_id)
 and co.source_kind='platform' and co.scope_confirmed and (p_after is null or co.id>p_after) order by co.id limit 11) w
 join ccb_private.accepted_agreements ag on ag.collaboration_id=w.id join ccb_private.collaboration_offers o on o.id=ag.offer_id
 join ccb_private.campaigns c on c.id=w.campaign_id join ccb_private.campaign_revisions r on (r.campaign_id,r.revision)=(c.id,ag.campaign_revision)
 join ccb_private.professional_profiles org on org.participant_id=c.owner_participant_id join ccb_core.participants part on part.id=c.owner_participant_id
 join ccb_private.professional_profiles creator on creator.participant_id=w.creator_participant_id
 cross join lateral (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',u.id,'collaborationId',w.id,'type',u.format,'title',u.title,'description',u.description,
 'requirements',u.requirements,'dueDate',u.due_date,'mandatory',u.mandatory,'state',u.state,'requiresApproval',u.requires_approval,'requiresPublication',u.requires_publication,
 'completedAt',u.completed_at,'dependencies',coalesce((select jsonb_agg(jsonb_build_object('deliverableId',dep.prerequisite_unit_id,'requires',dep.requires)) from ccb_private.deliverable_dependencies dep where dep.dependent_unit_id=u.id),'[]'),
 'plannedIntervals',coalesce((select jsonb_agg(jsonb_build_object('startAt',i.start_at,'endAt',i.end_at,'certainty',i.certainty)) from ccb_private.deliverable_planned_intervals i where i.deliverable_id=u.id and w.creator_participant_id=p_actor),'[]'),
 'submissionHistory',coalesce((select jsonb_agg(h.event order by h.v,h.step) from (
 select s.version v,1 step,jsonb_build_object('id',s.id,'operationId',s.operation_id,'version',s.version,'source','creator-submission','url',s.reference_url,'notes',s.notes,'submittedAt',s.submitted_at,'state',case when s.version=1 then 'submitted' else 'resubmitted' end) event
 from ccb_private.deliverable_submissions s where s.deliverable_id=u.id union all
 select s.version,2,jsonb_build_object('id',q.id,'operationId',q.operation_id,'version',s.version,'source','brand-review','url',s.reference_url,'notes',s.notes,'submittedAt',q.reviewed_at,'reviewerNote',q.feedback,'reviewedSubmissionId',s.id,'state',q.decision)
 from ccb_private.deliverable_review_decisions q join ccb_private.deliverable_submissions s on s.id=q.submission_id where q.deliverable_id=u.id union all
 select s.version,3,jsonb_build_object('id',p.id,'operationId',p.operation_id,'version',s.version,'source','manual-publication','url',p.public_reference,'notes','','submittedAt',p.reported_at,'state','published')
 from ccb_private.deliverable_publication_refs p join ccb_private.deliverable_submissions s on s.id=p.submission_id where p.deliverable_id=u.id) h),'[]'))) order by u.agreement_offer_line_id,u.unit_ordinal) items
 from ccb_private.collaboration_deliverables u where u.collaboration_id=w.id) unit_list order by w.id;
end $$;
