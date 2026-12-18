create function ccb_private.p08_review(p_actor uuid,p_coll uuid,p_rating smallint,p_text text,p_op uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare account uuid;w ccb_private.collaborations%rowtype;subject uuid;e uuid;r uuid;d text; rec ccb_private.operation_receipts%rowtype;published record;
begin
 account:=ccb_private.lock_actor(p_actor,false);
 select * into w from ccb_private.collaborations where id=p_coll and source_kind='platform' and lifecycle='completed' for update;
 if w.id is null or p_actor not in (w.creator_participant_id,w.commercial_owner_participant_id) then raise insufficient_privilege; end if;
 if p_actor=w.commercial_owner_participant_id and not exists(select 1 from ccb_core.organization_memberships where organization_id=p_actor and account_id=account and role='owner' and status='active') then raise insufficient_privilege; end if;
 if p_op is null or p_rating is null or p_rating not between 1 and 5 or nullif(btrim(p_text),'') is null or length(p_text)>2000 then raise exception 'invalid feedback'; end if;
 d:=ccb_private.command_digest(jsonb_build_array(p_actor,p_coll,p_rating,p_text));
 select * into rec from ccb_private.operation_receipts where actor_account_id=account and operation_id=p_op;
 if found then
  if rec.command_type<>'review' or rec.normalized_payload_fingerprint<>d then raise exception 'operation reused'; end if;
  return rec.result_ref;
 end if;
 select id into strict e from ccb_private.domain_events where kind='collaboration-completed' and source_kind='collaboration' and source_ref=w.id;
 subject:=case p_actor when w.creator_participant_id then w.commercial_owner_participant_id else w.creator_participant_id end;
 insert into ccb_private.collaboration_reviews(collaboration_id,completion_event_id,author_participant_id,subject_participant_id,author_account_id,operation_id,rating,feedback,submitted_at,release_policy_version,release_eligible_at)
 values(w.id,e,p_actor,subject,account,p_op,p_rating,p_text,statement_timestamp(),'E04-provisional-14d',w.completed_at+interval '14 days') returning id into r;
 if statement_timestamp()>=w.completed_at+interval '14 days' or (select count(*) from ccb_private.collaboration_reviews q where q.collaboration_id=w.id and not exists(select 1 from ccb_private.moderation_restrictions m where m.review_id=q.id and m.reversed_at is null and m.effective_at<=statement_timestamp()))=2 then
  for published in update ccb_private.collaboration_reviews q set published_at=statement_timestamp(),revision=revision+1 where q.collaboration_id=w.id and published_at is null and not exists(select 1 from ccb_private.moderation_restrictions m where m.review_id=q.id and m.reversed_at is null and m.effective_at<=statement_timestamp()) returning id,revision loop
   perform ccb_private.p06_event('review-published','review',published.id,published.revision,p_actor,w.commercial_owner_participant_id,p_op);
  end loop;
 end if;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(account,p_op,'review',w.id,d,r,1);
 return r;
end $$;
create function ccb_private.p08_feedback(p_actor uuid,p_coll uuid) returns table(id uuid,own boolean,rating smallint,feedback text,published boolean)
language sql stable security definer set search_path='' as $$
 select q.id,q.author_participant_id=p_actor,q.rating,q.feedback,q.published_at is not null or q.release_eligible_at<=statement_timestamp()
 from ccb_private.collaboration_reviews q join ccb_private.collaborations w on w.id=q.collaboration_id
 where q.collaboration_id=p_coll and ccb_private.is_current_member(p_actor) and p_actor in(w.creator_participant_id,w.commercial_owner_participant_id)
 and (q.author_participant_id=p_actor or q.published_at is not null or q.release_eligible_at<=statement_timestamp())
 and not exists(select 1 from ccb_private.moderation_restrictions m where m.review_id=q.id and m.reversed_at is null and m.effective_at<=statement_timestamp())
 order by q.author_participant_id
$$;
revoke all on function ccb_private.p08_review(uuid,uuid,smallint,text,uuid),ccb_private.p08_feedback(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p08_review(uuid,uuid,smallint,text,uuid) to ccb_p02_profile;
grant execute on function ccb_private.p08_feedback(uuid,uuid) to ccb_workspace_runtime;

