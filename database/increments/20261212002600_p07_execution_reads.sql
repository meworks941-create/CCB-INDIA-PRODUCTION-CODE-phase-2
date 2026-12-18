create function ccb_private.p07_execution_page(p_actor uuid,p_after uuid)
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
 'plannedIntervals',coalesce((select jsonb_agg(jsonb_build_object('startAt',i.start_at,'endAt',i.end_at,'certainty',i.certainty)) from ccb_private.deliverable_planned_intervals i where i.deliverable_id=u.id),'[]'),
 'submissionHistory',coalesce((select jsonb_agg(h.event order by h.v,h.step) from (
 select s.version v,1 step,jsonb_build_object('id',s.id,'operationId',s.operation_id,'version',s.version,'source','creator-submission','url',s.reference_url,'notes',s.notes,'submittedAt',s.submitted_at,'state',case when s.version=1 then 'submitted' else 'resubmitted' end) event
 from ccb_private.deliverable_submissions s where s.deliverable_id=u.id union all
 select s.version,2,jsonb_build_object('id',q.id,'operationId',q.operation_id,'version',s.version,'source','brand-review','url',s.reference_url,'notes',s.notes,'submittedAt',q.reviewed_at,'reviewerNote',q.feedback,'reviewedSubmissionId',s.id,'state',q.decision)
 from ccb_private.deliverable_review_decisions q join ccb_private.deliverable_submissions s on s.id=q.submission_id where q.deliverable_id=u.id union all
 select s.version,3,jsonb_build_object('id',p.id,'operationId',p.operation_id,'version',s.version,'source','manual-publication','url',p.public_reference,'notes','','submittedAt',p.reported_at,'state','published')
 from ccb_private.deliverable_publication_refs p join ccb_private.deliverable_submissions s on s.id=p.submission_id where p.deliverable_id=u.id) h),'[]'))) order by u.agreement_offer_line_id,u.unit_ordinal) items
 from ccb_private.collaboration_deliverables u where u.collaboration_id=w.id) unit_list order by w.id;
end $$;
revoke all on function ccb_private.p07_execution_page(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p07_execution_page(uuid,uuid) to ccb_workspace_runtime;

