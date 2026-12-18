-- Both application and invitation creation lock the same campaign and share its Creator uniqueness constraint.
create function ccb_private.p05_invitation(p_actor uuid,p_campaign uuid,p_target uuid,p_rev bigint,p_app_rev bigint,p_action text,p_op uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 c ccb_private.campaigns%rowtype; a ccb_private.campaign_applications%rowtype; i ccb_private.campaign_invitations%rowtype;
 r ccb_private.campaign_revisions%rowtype; req ccb_private.campaign_requirement_versions%rowtype;
 owner_id uuid; creator_id uuid; ac uuid; d text; receipt ccb_private.operation_receipts%rowtype;
 deadline timestamptz; stage text; invitation_state text; category text; rev bigint;
begin
 if p_action is null or p_action not in ('invite','accept','decline','withdraw') or p_op is null then raise exception 'invalid invitation'; end if;
 select owner_participant_id into owner_id from ccb_private.campaigns where id=p_campaign;
 if p_action='invite' then creator_id:=p_target;
 else select creator_participant_id into creator_id from ccb_private.campaign_applications where id=p_target and campaign_id=p_campaign; end if;
 if owner_id is null or creator_id is null or p_actor is distinct from (case when p_action in ('invite','withdraw') then owner_id else creator_id end)
 then raise insufficient_privilege; end if;
 ac:=ccb_private.lock_social_pair(p_actor,case when p_actor=creator_id then owner_id else creator_id end,true);
 if p_actor=owner_id and not exists(select 1 from ccb_core.organization_memberships where organization_id=owner_id and account_id=ac and status='active' and role='owner') then raise insufficient_privilege; end if;
 if not exists(select 1 from ccb_core.creator_accounts where participant_id=creator_id) then raise insufficient_privilege; end if;
 select * into strict c from ccb_private.campaigns where id=p_campaign for update;
 d:=ccb_private.command_digest(jsonb_build_array(p_actor,p_campaign,p_target,p_rev,p_app_rev,p_action));
 select * into receipt from ccb_private.operation_receipts where actor_account_id=ac and operation_id=p_op;
 if found then
  if receipt.command_type<>'invitation' or receipt.normalized_payload_fingerprint<>d then raise exception 'operation reused'; end if;
  return receipt.result_ref;
 end if;
 if c.current_revision is distinct from p_rev or c.status not in ('open','active') then raise exception 'campaign changed'; end if;
 select * into strict r from ccb_private.campaign_revisions where campaign_id=c.id and revision=c.current_revision;
 select * into strict req from ccb_private.campaign_requirement_versions where campaign_id=c.id and requirements_revision=c.current_requirements_revision;
 deadline:=(r.application_deadline+1)::timestamp at time zone r.timezone;
 if deadline is null or deadline<=statement_timestamp() then raise exception 'invitation closed'; end if;
 select * into a from ccb_private.campaign_applications where campaign_id=c.id and creator_participant_id=creator_id for update;
 select * into i from ccb_private.campaign_invitations where application_id=a.id for update;
 if p_action in ('accept','invite') then
  select f.category into category from ccb_private.professional_profiles f where f.participant_id=creator_id for share;
  if not found or not ccb_private.participant_discoverable(creator_id) then raise insufficient_privilege; end if;
  if nullif(btrim(category),'') is not null and jsonb_array_length(coalesce(req.normalized_criteria#>'{categories,required}','[]'))>0 and
   not exists(select 1 from jsonb_array_elements_text(req.normalized_criteria#>'{categories,required}') v where lower(v)=lower(btrim(category))) then raise exception 'required category mismatch'; end if;
  if (select count(*) from ccb_private.campaign_applications where campaign_id=c.id and state in ('Accepted','Negotiating','Agreement sent','In progress','Submitted','Revision requested','Approved','Published','Completed'))>=req.planned_creator_slots then raise exception 'no available slot'; end if;
 end if;
 if p_action='invite' then
  if p_app_rev is distinct from 0 then raise exception 'invalid invitation revision'; end if;
  if a.id is null then
   insert into ccb_private.campaign_applications(campaign_id,creator_participant_id,state,submitted_campaign_revision,submitted_requirements_revision)
   values(c.id,creator_id,'Invited',c.current_revision,c.current_requirements_revision) returning * into a;
   insert into ccb_private.campaign_invitations(application_id,state,eligibility,invited_by_account_id,invited_at,expires_at,invited_campaign_revision,invited_requirements_revision)
   values(a.id,'pending','{"status":"confirmation-required"}',ac,statement_timestamp(),deadline,c.current_revision,c.current_requirements_revision);
   stage:='Invited';
  elsif i.state is distinct from 'pending' or i.expires_at<=statement_timestamp() then raise exception 'application already exists'; end if;
  rev:=a.revision;
 else
  if i.application_id is null or i.state<>'pending' or i.expires_at<=statement_timestamp() or i.invited_requirements_revision<>c.current_requirements_revision or a.state<>'Invited' or a.revision is distinct from p_app_rev then raise exception 'invitation changed'; end if;
  invitation_state:=case p_action when 'accept' then 'accepted' when 'decline' then 'declined' else 'withdrawn' end;
  stage:=case p_action when 'accept' then 'Accepted' else 'Withdrawn' end;
  rev:=a.revision+1;
  update ccb_private.campaign_invitations set state=invitation_state,responded_at=statement_timestamp() where application_id=a.id;
  update ccb_private.campaign_applications set state=stage,revision=rev,updated_at=clock_timestamp() where id=a.id;
 end if;
 if stage is not null then
  insert into ccb_private.application_stage_events(application_id,actor_account_id,actor_participant_id,operation_id,previous_state,next_state,revision,campaign_revision,requirements_revision)
  values(a.id,ac,p_actor,p_op,case when rev>1 then 'Invited' end,stage,rev,c.current_revision,c.current_requirements_revision);
  perform ccb_private.p06_event(case when stage='Invited' then 'campaign-invitation' else 'application-updated' end,'application',a.id,rev,p_actor,owner_id,p_op);
 end if;
 insert into ccb_private.operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision)
 values(ac,p_op,'invitation',c.id,d,a.id,rev);
 return a.id;
end $$;
revoke all on function ccb_private.p05_invitation(uuid,uuid,uuid,bigint,bigint,text,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p05_invitation(uuid,uuid,uuid,bigint,bigint,text,uuid) to ccb_p02_profile;
