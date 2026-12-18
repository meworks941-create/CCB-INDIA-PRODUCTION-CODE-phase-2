create or replace function ccb_private.p06_agreements(p_actor uuid,p_after uuid) returns table(
 application jsonb,campaign jsonb,negotiation jsonb,commercial_kind text,can_propose boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.is_current_member(p_actor) then raise insufficient_privilege; end if;
 return query
 select jsonb_build_object('id',a.id,'campaignId',c.id,'campaign',r.title,'brand',org.display_name,'creatorId',a.creator_participant_id,'creator',creator.display_name,'status',a.state,'revision',a.revision,'invitation',case when invitation.application_id is not null then jsonb_build_object('version',1,'state',invitation.state,'invitedAt',invitation.invited_at,'expiresAt',invitation.expires_at,'eligibility',invitation.eligibility->>'status','campaignRevision',invitation.invited_campaign_revision,'requirementsRevision',invitation.invited_requirements_revision) end),
 jsonb_build_object('id',c.id,'title',r.title,'brand',org.display_name,'status',initcap(c.status),'startDate',r.start_date,'endDate',r.end_date,
 'deadline',r.application_deadline,'timezone',r.timezone,'requiredFormats',r.required_formats,'revision',c.current_revision,'requirementsRevision',c.current_requirements_revision,
 'offerCurrency','INR','deliverableRequirements',(select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',l.requirement_id,'format',l.format,'quantityPerCreator',l.quantity_per_creator,'description',l.description,'dueDate',l.due_date)) order by l.format)
 from ccb_private.campaign_deliverable_requirements l where l.campaign_id=c.id and l.requirements_revision=c.current_requirements_revision)),
 jsonb_strip_nulls(jsonb_build_object('revision',coalesce(n.revision,0),'state',coalesce(n.state,'awaiting-offer'),
 'offers',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'version',h.version,'proposer',jsonb_build_object('role',case when h.proposer_participant_id=a.creator_participant_id then 'creator' else 'brand' end),'terms',ccb_private.p06_terms(h.id)) order by h.version)
 from (select o.id,o.version,o.proposer_participant_id from ccb_private.collaboration_offers o where o.negotiation_id=n.id order by o.version desc limit 20) h),'[]'),
 'acceptances',coalesce((select jsonb_agg(jsonb_build_object('offerId',oa.offer_id,'actor',jsonb_build_object('role',case when oa.accepting_participant_id=a.creator_participant_id then 'creator' else 'brand' end)))
 from ccb_private.offer_acceptances oa where oa.offer_id=n.current_offer_id),'[]'),
 'agreement',case when agr.id is not null then jsonb_build_object('offerVersion',agr.offer_version,'acceptedAt',agr.accepted_at,'terms',ccb_private.p06_terms(agr.offer_id)) end)),
 kind.kind::text,
 ccb_private.workspace_test_access(p_actor) and ccb_private.social_allowed(p_actor) and ccb_private.participant_discoverable(case when p_actor=a.creator_participant_id then c.owner_participant_id else a.creator_participant_id end)
 and ccb_private.no_pair_block(c.owner_participant_id,a.creator_participant_id) and (p_actor=a.creator_participant_id or exists(select 1 from ccb_core.organization_memberships m where m.organization_id=p_actor and m.account_id=ccb_private.current_account_id() and m.status='active' and m.role='owner'))
 from ccb_private.campaign_applications a join ccb_private.campaigns c on c.id=a.campaign_id
 left join ccb_private.campaign_invitations invitation on invitation.application_id=a.id
 left join ccb_private.collaborations coll on coll.application_id=a.id
 left join ccb_private.collaboration_negotiations n on n.collaboration_id=coll.id
 left join ccb_private.accepted_agreements agr on agr.collaboration_id=coll.id
 join ccb_private.campaign_revisions r on r.campaign_id=c.id and r.revision=coalesce(agr.campaign_revision,c.current_revision)
 join ccb_private.professional_profiles creator on creator.participant_id=a.creator_participant_id
 join ccb_private.professional_profiles org on org.participant_id=c.owner_participant_id join ccb_core.participants kind on kind.id=c.owner_participant_id
 where p_actor in (a.creator_participant_id,c.owner_participant_id) and (p_after is null or a.id>p_after)
 and (agr.id is not null or (a.state in ('Accepted','Negotiating','Agreement sent') or invitation.application_id is not null) and ccb_private.workspace_test_access(p_actor) and ccb_private.no_pair_block(c.owner_participant_id,a.creator_participant_id) and ccb_private.social_allowed(p_actor))
 order by a.id limit 21;
end $$;

create function ccb_private.p05_history(p_actor uuid,p_campaign uuid,p_before bigint)
returns table(revision bigint,requirements bigint,title text,status text) language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.workspace_test_access(p_actor) or not exists(select 1 from ccb_private.campaigns where id=p_campaign and owner_participant_id=p_actor) then raise insufficient_privilege;end if;
 return query select r.revision,r.requirements_revision,r.title,t.next_status from ccb_private.campaign_revisions r
 left join ccb_private.campaign_transitions t on t.campaign_id=r.campaign_id and t.revision=r.revision
 where r.campaign_id=p_campaign and (p_before is null or r.revision<p_before) order by r.revision desc limit 21;
end $$;
create function ccb_private.p05_overview(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.workspace_test_access(p_actor) or not exists(select 1 from ccb_core.organizations where participant_id=p_actor) then raise insufficient_privilege; end if;
 return (with owned as (
 select c.id,c.status,c.current_revision,c.current_requirements_revision,c.committed_compensation_minor,c.updated_at
 from ccb_private.campaigns c where c.owner_participant_id=p_actor
 ), apps as (
 select a.id,a.creator_participant_id,a.campaign_id,a.state,i.expires_at,i.state as invitation
 from ccb_private.campaign_applications a join owned c on c.id=a.campaign_id left join ccb_private.campaign_invitations i on i.application_id=a.id
 ), work as (
 select w.id,w.campaign_id,w.lifecycle from ccb_private.collaborations w where w.commercial_owner_participant_id=p_actor
 ), offers as (
 select n.state,o.expires_at from work w join ccb_private.collaboration_negotiations n on n.collaboration_id=w.id
 join ccb_private.collaboration_offers o on o.id=n.current_offer_id where n.state in('offer-pending','counteroffer-pending','awaiting-confirmation') and o.expires_at>statement_timestamp()
 ), saved as (
 select creator_participant_id from ccb_private.saved_creator_refs where owner_participant_id=p_actor
 union select m.creator_participant_id from ccb_private.creator_shortlists l join ccb_private.creator_shortlist_members m on m.shortlist_id=l.id where l.owner_participant_id=p_actor
 union select creator_participant_id from apps where state='Shortlisted'
 ), deadlines as (
 select r.application_deadline as due,(statement_timestamp() at time zone r.timezone)::date as today from owned c join ccb_private.campaign_revisions r on (r.campaign_id,r.revision)=(c.id,c.current_revision) where c.status='open'
 union all select u.due_date,(statement_timestamp() at time zone o.timezone)::date from work w join ccb_private.collaboration_deliverables u on u.collaboration_id=w.id
 join ccb_private.accepted_agreements ag on ag.collaboration_id=w.id join ccb_private.collaboration_offers o on o.id=ag.offer_id
 where w.lifecycle in('confirmed','in-progress') and u.state not in('cancelled','completed','published') and (u.state<>'approved' or u.requires_publication)
 )
 select jsonb_build_object(
 'activeCampaigns',(select count(*) from owned where status in('open','active')),
 'draftCampaigns',(select count(*) from owned where status='draft'),
 'publishedOpportunities',(select count(*) from owned where status='open'),
 'acceptedApplications',(select count(*) from apps where state in('Accepted','Negotiating','Agreement sent','In progress','Submitted','Revision requested','Approved','Published','Completed')),
 'rejectedApplications',(select count(*) from apps where state='Rejected'),
 'awaitingContentReview',(select count(*) from work w join ccb_private.collaboration_deliverables u on u.collaboration_id=w.id where u.requires_approval and u.state in('submitted','resubmitted')),
 'plannedDeliverables',(select coalesce(sum(l.quantity_per_creator::bigint*v.planned_creator_slots),0) from owned c join ccb_private.campaign_requirement_versions v on (v.campaign_id,v.requirements_revision)=(c.id,c.current_requirements_revision) join ccb_private.campaign_deliverable_requirements l on (l.campaign_id,l.requirements_revision)=(c.id,c.current_requirements_revision) where c.status in ('draft','open','active')),
 'budget',(select sum(v.total_budget_minor)::text from owned c join ccb_private.campaign_requirement_versions v on (v.campaign_id,v.requirements_revision)=(c.id,c.current_requirements_revision) where c.status in ('draft','open','active')),
 'shortlistedCreators',(select count(*) from saved where ccb_private.social_allowed(p_actor) and ccb_private.participant_discoverable(creator_participant_id) and ccb_private.no_pair_block(p_actor,creator_participant_id)),
 'receivedApplications',(select count(*) from apps where invitation is null),
 'applicationsAwaitingDecision',(select count(*) from apps where state in('Under review','Shortlisted')),
 'ongoingCollaborations',(select count(*) from work where lifecycle in('confirmed','in-progress')),
 'upcomingDeadlines',(select count(*) from deadlines where due between today and today+7),
 'overdueCommitments',(select count(*) from deadlines where due<today),
 'pendingInvitations',(select count(*) from apps where invitation='pending' and expires_at>statement_timestamp()),
 'offersAwaitingResponse',(select count(*) from offers where state<>'awaiting-confirmation'),
 'agreementsAwaitingConfirmation',(select count(*) from offers where state='awaiting-confirmation'),
 'confirmedCollaborations',(select count(*) from work w join ccb_private.accepted_agreements ag on ag.collaboration_id=w.id),
 'expiries',(select count(*) from offers where expires_at<=statement_timestamp()+interval '7 days')+
  (select count(*) from apps where invitation='pending' and expires_at>statement_timestamp() and expires_at<=statement_timestamp()+interval '7 days'),
 'committed',(select coalesce(sum(committed_compensation_minor),0)::text from owned),
 'campaigns',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',r.title,'status',initcap(c.status),'deadline',r.application_deadline,
 'deliveryProgress',(select case when count(*)>0 then jsonb_build_object('completed',count(*) filter(where u.state in('published','completed') or u.state='approved' and not u.requires_publication),'total',count(*)) end from work w join ccb_private.collaboration_deliverables u on u.collaboration_id=w.id where w.campaign_id=c.id),
 'deadlineState',case when c.status in('completed','cancelled','archived') then 'terminal' when r.application_deadline is null then 'not-set' when r.application_deadline<(statement_timestamp() at time zone r.timezone)::date then 'overdue' when r.application_deadline=(statement_timestamp() at time zone r.timezone)::date then 'due-today' else 'upcoming' end,
 'creatorCount',(select count(*) from apps a where a.campaign_id=c.id and a.state not in('Invited','Rejected','Withdrawn')),'awaitingDecisionCount',(select count(*) from apps a where a.campaign_id=c.id and a.state in('Under review','Shortlisted')),
 'ongoingCollaborationCount',(select count(*) from work w where w.campaign_id=c.id and w.lifecycle in('confirmed','in-progress'))))
 from (select * from owned order by updated_at desc,id limit 5) c join ccb_private.campaign_revisions r on (r.campaign_id,r.revision)=(c.id,c.current_revision)),'[]')));
end $$;
revoke all on function ccb_private.p05_overview(uuid),ccb_private.p05_history(uuid,uuid,bigint) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p05_overview(uuid),ccb_private.p05_history(uuid,uuid,bigint) to ccb_workspace_runtime;
