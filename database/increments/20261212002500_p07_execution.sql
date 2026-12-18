-- Authenticate the participant and protect existing obligations independently of discovery or premium access.
create function ccb_private.p07_execute(p_actor uuid,p_coll uuid,p_rev bigint,p_op uuid,p_action text,p_unit uuid,p_submission uuid,p_reference text,p_notes text,p_format text)
returns uuid language plpgsql security definer set search_path='' as $$
declare account uuid;c ccb_private.campaigns%rowtype;w ccb_private.collaborations%rowtype;ag ccb_private.accepted_agreements%rowtype;
 u ccb_private.collaboration_deliverables%rowtype;s ccb_private.deliverable_submissions%rowtype;
 d text; rec ccb_private.operation_receipts%rowtype; result_id uuid; state_to text;stage text;kind text;new_lifecycle text;old_state text;app_rev bigint;
begin
 account:=ccb_private.lock_actor(p_actor,false);
 select * into w from ccb_private.collaborations where id=p_coll and source_kind='platform';
 if w.id is null or p_actor not in(w.creator_participant_id,w.commercial_owner_participant_id) then raise insufficient_privilege; end if;
 if p_action in ('approved','changes-requested') then
  if p_actor<>w.commercial_owner_participant_id or not exists(select 1 from ccb_core.organization_memberships where organization_id=p_actor and account_id=account and status='active' and role='owner') then raise insufficient_privilege; end if;
 elsif p_actor<>w.creator_participant_id then raise insufficient_privilege; end if;
 select * into c from ccb_private.campaigns where id=w.campaign_id for update;
 select * into w from ccb_private.collaborations where id=p_coll for update;
 select * into ag from ccb_private.accepted_agreements where collaboration_id=w.id;
 if ag.id is null or p_op is null or p_action is null or p_action not in('start','finish','submit','approved','changes-requested','publication','fulfill') then raise exception 'execution unavailable'; end if;
 d:=ccb_private.command_digest(jsonb_build_array(p_actor,p_coll,p_rev,p_action,p_unit,p_submission,p_reference,p_notes,p_format));
 select * into rec from ccb_private.operation_receipts where actor_account_id=account and operation_id=p_op;
 if found then
  if rec.command_type<>'execution' or rec.normalized_payload_fingerprint<>d then raise exception 'operation reused'; end if;
  return rec.result_ref;
 end if;
 if w.revision is distinct from p_rev or c.status not in('open','active') then raise exception 'workflow changed'; end if;
 if p_action in ('start','finish') and (p_unit is not null or p_submission is not null) then raise exception 'unexpected unit'; end if;
 old_state:=w.lifecycle;new_lifecycle:=w.lifecycle;result_id:=w.id;
 if p_action='start' then
  if w.lifecycle<>'confirmed' then raise exception 'start unavailable'; end if;
  new_lifecycle:='in-progress';stage:='In progress';
 else
  if w.lifecycle<>'in-progress' then raise exception 'execution not active'; end if;
  if p_action='finish' then
   if not exists(select 1 from ccb_private.collaboration_deliverables where collaboration_id=w.id) or exists(
   select 1 from ccb_private.collaboration_deliverables unit where unit.collaboration_id=w.id and (
    unit.current_submission_id is null or (unit.requires_approval and not exists(select 1 from ccb_private.deliverable_review_decisions q where q.submission_id=unit.current_submission_id and q.decision='approved'))
    or (unit.requires_publication and (unit.state<>'published' or not exists(select 1 from ccb_private.deliverable_publication_refs p where p.submission_id=unit.current_submission_id)))
    or (not unit.requires_publication and unit.state not in ('approved','completed')))) then raise exception 'delivery incomplete'; end if;
   new_lifecycle:='completed';stage:='Completed';kind:='collaboration-completed';
  else
   select * into u from ccb_private.collaboration_deliverables where id=p_unit and collaboration_id=w.id for update;
   if u.id is null then raise insufficient_privilege; end if;
   select * into s from ccb_private.deliverable_submissions where id=u.current_submission_id;
   old_state:=u.state;
   if p_action in ('submit','publication') and (p_reference is null or length(p_reference)>2048 or p_reference!~'^https://[^/@?#:]+\.[^/@?#:]+(/[^?#]*)?$') then raise exception 'invalid reference'; end if;
   if p_action='submit' then
    if u.state not in ('pending','in-progress','changes-requested') or p_format is distinct from u.format or length(btrim(coalesce(p_notes,''))) not between 1 and 2000
    or (s.reference_url=p_reference and s.notes=p_notes) then raise exception 'submission unavailable'; end if;
    if exists(select 1 from ccb_private.deliverable_dependencies dep join ccb_private.collaboration_deliverables pre on pre.id=dep.prerequisite_unit_id
      where dep.dependent_unit_id=u.id and not (case dep.requires when 'published' then pre.state='published' when 'approved' then pre.state in ('published','approved') else pre.state in ('completed','published','approved') end))
    or exists(select 1 from ccb_private.deliverable_submissions v join ccb_private.collaboration_deliverables other on other.id=v.deliverable_id where other.collaboration_id=w.id and other.id<>u.id and v.reference_url=p_reference) then raise exception 'submission conflict'; end if;
    insert into ccb_private.deliverable_submissions(deliverable_id,version,previous_submission_id,submitted_by_account_id,operation_id,reference_url,notes)
    values(u.id,coalesce(s.version,0)+1,s.id,account,p_op,p_reference,btrim(p_notes)) returning id into result_id;
    state_to:=case when s.id is null then 'submitted' else 'resubmitted' end;kind:='deliverable-submitted';
   else
    if s.id is null or s.id is distinct from p_submission then raise exception 'stale submission'; end if;
    if p_action in ('approved','changes-requested') then
     if not u.requires_approval or u.state not in ('submitted','resubmitted') or length(coalesce(p_notes,''))>2000 then raise exception 'review unavailable';end if;
     if p_action='changes-requested' and (nullif(btrim(p_notes),'') is null or (select count(*) from ccb_private.deliverable_review_decisions q join ccb_private.collaboration_deliverables u2 on u2.id=q.deliverable_id where u2.collaboration_id=w.id and q.decision='changes-requested') >= (select revision_allowance from ccb_private.collaboration_offers where id=ag.offer_id)) then raise exception 'revision unavailable'; end if;
     insert into ccb_private.deliverable_review_decisions(deliverable_id,submission_id,reviewer_account_id,reviewer_participant_id,decision,feedback,operation_id)
     values(u.id,s.id,account,p_actor,p_action,btrim(p_notes),p_op) returning id into result_id;
     state_to:=p_action;kind:=case when p_action='approved' then 'content-approved' else 'revision-requested' end;
    elsif p_action='publication' then
     if not u.requires_publication or not (u.state='approved' or not u.requires_approval and u.state='submitted') or exists(select 1 from ccb_private.deliverable_publication_refs p join ccb_private.collaboration_deliverables u2 on u2.id=p.deliverable_id where u2.collaboration_id=w.id and p.public_reference=p_reference) then raise exception 'publication unavailable';end if;
     insert into ccb_private.deliverable_publication_refs(deliverable_id,submission_id,reporter_account_id,public_reference,reported_at,operation_id,state)
     values(u.id,s.id,account,p_reference,statement_timestamp(),p_op,'creator-reported') returning id into result_id;
     state_to:='published';kind:='publication-recorded';
    else
     if u.requires_approval or u.requires_publication or u.state<>'submitted' then raise exception 'fulfillment unavailable';end if;
     state_to:='completed';result_id:=u.id;
    end if;
   end if;
   update ccb_private.collaboration_deliverables set state=state_to,revision=revision+1,
   current_submission_id=case when p_action='submit' then result_id else current_submission_id end,
   completed_at=case when state_to in ('completed','published') or state_to='approved' and not requires_publication then statement_timestamp() end where id=u.id;
  end if;
 end if;
 update ccb_private.collaborations set lifecycle=new_lifecycle,completed_at=case when new_lifecycle='completed' then statement_timestamp() end,revision=revision+1,updated_at=statement_timestamp() where id=w.id;
 insert into ccb_private.collaboration_transitions(collaboration_id,operation_id,actor_account_id,actor_participant_id,action,subject_id,previous_state,next_state,revision)
 values(w.id,p_op,account,p_actor,p_action,result_id,old_state,coalesce(state_to,new_lifecycle),w.revision+1);
 if stage is not null then
  update ccb_private.campaign_applications set state=stage,revision=revision+1,updated_at=statement_timestamp() where id=w.application_id returning revision into app_rev;
  insert into ccb_private.application_stage_events(application_id,actor_account_id,actor_participant_id,operation_id,previous_state,next_state,revision,campaign_revision,requirements_revision)
  values(w.application_id,account,p_actor,p_op,case when stage='Completed' then 'In progress' else 'Agreement sent' end,stage,app_rev,c.current_revision,c.current_requirements_revision);
 end if;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(account,p_op,'execution',w.id,d,result_id,w.revision+1);
 if kind is not null then perform ccb_private.p06_event(kind,case when p_unit is null then 'collaboration' else 'deliverable' end,coalesce(p_unit,w.id),case when p_unit is null then w.revision+1 else u.revision+1 end,p_actor,c.owner_participant_id,p_op);end if;
 return result_id;
end $$;
revoke all on function ccb_private.p07_execute(uuid,uuid,bigint,uuid,text,uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p07_execute(uuid,uuid,bigint,uuid,text,uuid,uuid,text,text,text) to ccb_p02_profile;

