-- Moderator queue may only expose case headers. Evidence access is a separate audited command.
create function ccb_private.p08_report(p_actor uuid,p_kind text,p_ref uuid,p_messages uuid[],p_category text,p_text text,p_op uuid)
returns text language plpgsql security definer set search_path='' as $$
declare ac uuid;target uuid; rep text;case_id uuid; receipt ccb_private.operation_receipts%rowtype; digest text;
 fact text;happened timestamptz; incident text;message_id uuid;
begin
 ac:=ccb_private.lock_actor(p_actor,false);
 if p_op is null or p_ref is null or p_category not in ('harassment','spam','impersonation','fraud','inappropriate','privacy','misconduct','other')
 or p_kind not in ('profile','message','conversation','review','collaboration') or p_kind is null or p_category is null or length(btrim(coalesce(p_text,''))) not between 1 and 2000
 or p_category='misconduct' and p_kind<>'collaboration' or p_category='impersonation' and p_kind<>'profile'
 or p_category='spam' and p_kind not in ('profile','message','conversation') or p_category='inappropriate' and p_kind='collaboration'
 or p_category='fraud' and p_kind='review' then raise exception 'invalid report';end if;
 if p_kind in ('message','conversation') then
  if coalesce(cardinality(p_messages),0) not between 1 and 3 or p_kind='message' and cardinality(p_messages)<>1
  or (select count(distinct v) from unnest(p_messages) v)<>cardinality(p_messages) then raise exception 'invalid evidence'; end if;
  select case when p_actor=r.left_participant_id then r.right_participant_id else r.left_participant_id end into target
  from ccb_private.conversations cv join ccb_private.participant_relationships r on r.id=cv.relationship_id where cv.id=p_ref and p_actor in(r.left_participant_id,r.right_participant_id);
  if (select count(*) from ccb_private.messages m where m.conversation_id=p_ref and m.sender_participant_id=target and m.id=any(p_messages))<>cardinality(p_messages) then raise insufficient_privilege;end if;
  message_id:=case when p_kind='message' then p_messages[1] end;
 elsif cardinality(p_messages)>0 then raise exception 'unexpected evidence';
 elsif p_kind='profile' then
  select f.participant_id,f.display_name into target,fact from ccb_private.professional_profiles f where f.participant_id=p_ref
  and ccb_private.participant_discoverable(p_ref) and ccb_private.pair_allowed(p_actor,p_ref,false) and ccb_private.no_pair_block(p_actor,p_ref);
 elsif p_kind='collaboration' then
  select case when p_actor=w.creator_participant_id then w.commercial_owner_participant_id else w.creator_participant_id end,w.lifecycle,w.updated_at into target,fact,happened
  from ccb_private.collaborations w where w.id=p_ref and w.source_kind='platform' and p_actor in(w.creator_participant_id,w.commercial_owner_participant_id);
 else
  select q.author_participant_id,'Published collaboration review',q.submitted_at into target,fact,happened from ccb_private.collaboration_reviews q
  where q.id=p_ref and q.subject_participant_id=p_actor and (q.published_at is not null or q.release_eligible_at<=statement_timestamp())
  and not exists(select 1 from ccb_private.moderation_restrictions m where m.review_id=q.id and m.reversed_at is null);
 end if;
 if target is null or target=p_actor then raise insufficient_privilege; end if;
 incident:=ccb_private.command_digest(jsonb_build_array(p_actor,p_kind,p_ref,p_messages,p_category));
 digest:=ccb_private.command_digest(jsonb_build_array(incident,p_text));
 select * into receipt from ccb_private.operation_receipts where actor_account_id=ac and operation_id=p_op;
 if found then
  if receipt.command_type<>'report' or receipt.normalized_payload_fingerprint<>digest then raise exception 'operation reused';end if;
  select public_reference into rep from ccb_private.moderation_cases where id=receipt.result_ref;return rep;
 end if;
 select c.id,c.public_reference into case_id,rep from ccb_private.moderation_cases c where c.reporter_account_id=ac and c.reporter_participant_id=p_actor and c.target_kind=p_kind and c.category=p_category
 and c.status in('submitted','under-review','reopened','needs-information') and exists(select 1 from ccb_private.moderation_case_evidence e where e.case_id=c.id and e.integrity_reference=incident) limit 1;
 if case_id is null then
  rep:='CCB-'||gen_random_uuid()::text;
  insert into ccb_private.moderation_cases(public_reference,reporter_participant_id,reporter_account_id,reported_participant_id,target_kind,profile_participant_id,conversation_id,message_id,review_id,collaboration_id,category,explanation,status)
  values(rep,p_actor,ac,target,p_kind,case when p_kind='profile' then p_ref end,case when p_kind in('conversation','message') then p_ref end,message_id,
  case when p_kind='review' then p_ref end,case when p_kind='collaboration' then p_ref end,p_category,p_text,'submitted') returning id into case_id;
  if p_kind in ('message','conversation') then
   insert into ccb_private.moderation_case_evidence(case_id,source_kind,source_ref,fact_summary,selected_excerpt,source_time,captured_at,integrity_reference)
   select case_id,'message',m.id,'Reporter-selected message',left(m.body,2000),m.created_at,statement_timestamp(),incident from ccb_private.messages m where m.id=any(p_messages) and m.conversation_id=p_ref;
  else
   insert into ccb_private.moderation_case_evidence(case_id,source_kind,source_ref,fact_summary,source_time,captured_at,integrity_reference)
   values(case_id,p_kind,p_ref,fact,happened,statement_timestamp(),incident);
  end if;
  perform ccb_private.p06_event('report-submitted','case',case_id,1,p_actor,null,p_op);
 end if;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,p_op,'report',p_ref,digest,case_id,1);
 return rep;
end $$;
create function ccb_private.p08_cases(p_actor uuid,p_after uuid) returns table(id uuid,reference text,target text,category text,status text,revision bigint,
 notice text,request text,explanation text)
language plpgsql stable security definer set search_path='' as $$
begin
 if p_actor is null then
  if ccb_private.current_admin_permission('moderation.review') is null then raise insufficient_privilege; end if;
 elsif not ccb_private.is_current_member(p_actor) then raise insufficient_privilege;end if;
 return query select c.id,c.public_reference,c.target_kind,c.category,c.status,c.revision,c.safe_resolution,
 (select i.request_text from ccb_private.moderation_information_requests i where i.case_id=c.id and i.closed_at is null order by i.requested_at desc limit 1),
 case when p_actor is not null then c.explanation end
 from ccb_private.moderation_cases c where (p_actor is null or (c.reporter_participant_id=p_actor and c.reporter_account_id=ccb_private.current_account_id()))
 and (p_after is null or c.id>p_after) order by c.id limit 21;
end $$;
create function ccb_private.p08_inspect(p_case uuid,p_op uuid) returns table(kind text,facts text,excerpt text,explanation text) language plpgsql security definer set search_path='' as $$
declare admin uuid;account uuid:=ccb_private.current_account_id();
begin
 select g.admin_id into admin from ccb_private.admin_permission_grants g join ccb_private.admin_principals a on a.id=g.admin_id where g.id=ccb_private.current_admin_permission('moderation.review') for share of g,a;
 if admin is null or p_op is null or not exists(select 1 from ccb_private.moderation_cases c where c.id=p_case and c.assigned_admin_id=admin and c.reporter_account_id<>account) then raise insufficient_privilege; end if;
 insert into ccb_private.moderation_evidence_access_audit(case_id,evidence_id,admin_id,actor_account_id,operation_id,result)
 select p_case,e.id,admin,account,p_op,'read' from ccb_private.moderation_case_evidence e where e.case_id=p_case;
 return query select e.source_kind,e.fact_summary,e.selected_excerpt,c.explanation from ccb_private.moderation_case_evidence e join ccb_private.moderation_cases c on c.id=e.case_id where e.case_id=p_case order by e.id;
end $$;
create function ccb_private.p08_case_action(p_actor uuid,p_case uuid,p_rev bigint,p_op uuid,p_action text,p_reason text,p_notice text,p_restriction uuid)
returns bigint language plpgsql security definer set search_path='' as $$
declare c ccb_private.moderation_cases%rowtype;ac uuid;admin uuid;next_status text;safe_result text; cmd uuid;d text;receipt ccb_private.operation_receipts%rowtype;kind text;
begin
 if p_actor is null then
  ac:=ccb_private.current_account_id();
  select g.admin_id into admin from ccb_private.admin_permission_grants g join ccb_private.admin_principals a on a.id=g.admin_id where g.id=ccb_private.current_admin_permission('moderation.review') for share of g,a;
  if admin is null or p_action in ('respond','withdraw') then raise insufficient_privilege;end if;
 else
  ac:=ccb_private.lock_actor(p_actor,false);
  if p_action not in ('respond','withdraw') then raise insufficient_privilege;end if;
 end if;
 select * into c from ccb_private.moderation_cases where id=p_case for update;
 if c.id is null or (p_actor is not null and (c.reporter_account_id<>ac or c.reporter_participant_id<>p_actor))
 or (admin is not null and (c.reporter_account_id=ac or ccb_private.is_current_member(c.reported_participant_id) or c.assigned_admin_id is not null and c.assigned_admin_id<>admin))
 then raise insufficient_privilege;end if;
 if p_op is null or p_action is null or length(coalesce(p_reason,''))>2000 or length(coalesce(p_notice,''))>2000 then raise exception 'invalid decision';end if;
 d:=ccb_private.command_digest(jsonb_build_array(p_actor,p_case,p_rev,p_action,p_reason,p_notice,p_restriction));
 select * into receipt from ccb_private.operation_receipts where actor_account_id=ac and operation_id=p_op;
 if found then
  if receipt.command_type<>'case-decision' or receipt.normalized_payload_fingerprint<>d then raise exception 'operation reused';end if;
  return receipt.result_revision;
 end if;
 next_status:=case
 when p_action='start' and c.status in('submitted','reopened') then 'under-review'
 when p_action='respond' and c.status='needs-information' then 'under-review'
 when p_action='request-information' and c.status='under-review' then 'needs-information'
 when p_action='withdraw' and c.status='submitted' then 'withdrawn'
 when p_action='dismiss' and c.status='under-review' then 'dismissed'
 when p_action in('resolve','warn','restrict-social','restrict-review') and c.status='under-review' then 'resolved'
 when p_action='reopen' and c.status in('resolved','dismissed') then 'reopened'
 when p_action='reverse' and c.status in('resolved','under-review') or p_action='note' and c.assigned_admin_id=admin then c.status end;
 if next_status is null or c.revision is distinct from p_rev or p_action<>'start' and nullif(btrim(p_reason),'') is null or p_action in ('warn','restrict-review','restrict-social') and nullif(btrim(p_notice),'') is null then raise exception 'case action unavailable';end if;
 if p_action='restrict-review' and c.review_id is null then raise exception 'review required';end if;
 safe_result:=case p_action when 'dismiss' then 'Review completed without enforcement.' when 'resolve' then 'The report was resolved.' when 'warn' then 'Review completed.' when 'restrict-review' then 'Review completed.' when 'restrict-social' then 'Review completed.' else c.safe_resolution end;
 insert into ccb_private.moderation_case_commands(case_id,actor_account_id,actor_admin_id,operation_id,action,expected_revision,resulting_revision,reason,safe_notice)
 values(c.id,ac,admin,p_op,p_action,c.revision,c.revision+1,p_reason,p_notice) returning id into cmd;
 if p_action='request-information' then
  insert into ccb_private.moderation_information_requests(case_id,requested_by_admin_id,request_text,requested_at) values(c.id,admin,p_reason,statement_timestamp());
 elsif p_action='respond' then
  update ccb_private.moderation_information_requests set responded_by_account_id=ac,response_text=p_reason,responded_at=statement_timestamp(),closed_at=statement_timestamp() where case_id=c.id and closed_at is null;
 elsif p_action in ('restrict-social','restrict-review') then
  insert into ccb_private.moderation_restrictions(case_id,issuing_command_id,subject_participant_id,scope,review_id,issued_by_admin_id,effective_at,safe_notice)
  values(c.id,cmd,c.reported_participant_id,case when p_action='restrict-social' then 'social' else 'review' end,case when p_action='restrict-review' then c.review_id end,admin,statement_timestamp(),p_notice);
 elsif p_action='reverse' then
  update ccb_private.moderation_restrictions set reversed_by_command_id=cmd,reversed_at=statement_timestamp() where id=p_restriction and case_id=c.id and reversed_at is null;
  if not found then raise exception 'restriction unavailable';end if;
 end if;
 update ccb_private.moderation_cases set status=next_status,revision=revision+1,safe_resolution=safe_result,assigned_admin_id=coalesce(assigned_admin_id,admin) where id=c.id;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,p_op,'case-decision',c.id,d,c.id,c.revision+1);
 kind:=case p_action when 'request-information' then 'information-requested' when 'respond' then 'information-received' when 'reverse' then 'restriction-reversed'
 when 'restrict-review' then 'restriction-applied' when 'restrict-social' then 'restriction-applied' else case when next_status in ('resolved','dismissed') then 'report-resolved' else 'case-audit' end end;
 insert into ccb_private.domain_events(kind,schema_version,source_kind,source_ref,source_revision,occurrence_key,actor_account_id,actor_admin_id,participant_id,occurred_at,correlation_id,safe_payload,payload_digest,operation_ref)
 values(kind,'1','case',c.id,c.revision+1,(c.revision+1)::text,ac,admin,p_actor,statement_timestamp(),p_op,'{}',ccb_private.command_digest('{}'),p_op);
 return c.revision+1;
end $$;
revoke all on function ccb_private.p08_report(uuid,text,uuid,uuid[],text,text,uuid),ccb_private.p08_cases(uuid,uuid),ccb_private.p08_inspect(uuid,uuid),ccb_private.p08_case_action(uuid,uuid,bigint,uuid,text,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p08_cases(uuid,uuid) to ccb_workspace_runtime;
grant execute on function ccb_private.p08_report(uuid,text,uuid,uuid[],text,text,uuid),ccb_private.p08_inspect(uuid,uuid),ccb_private.p08_case_action(uuid,uuid,bigint,uuid,text,text,text,uuid) to ccb_p02_profile;

