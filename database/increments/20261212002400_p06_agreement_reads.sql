create function ccb_private.p06_terms(p_offer uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_strip_nulls(jsonb_build_object('currency',o.currency,'pricingBasis',o.pricing_basis,'amount',jsonb_build_object('currency',o.currency,'minorUnits',o.amount_minor),
 'timezone',o.timezone,'revisionAllowance',o.revision_allowance,'usageTerms',o.usage_terms,'contentInstructions',o.content_instructions,'expiresAt',o.expires_at,
 'packageAmount',case when o.package_amount_minor is not null then jsonb_build_object('currency',o.currency,'minorUnits',o.package_amount_minor) end,
 'itemizedPrices',(select jsonb_agg(jsonb_build_object('format',p.format,'quantity',p.quantity,'unitAmount',jsonb_build_object('currency',o.currency,'minorUnits',p.unit_amount_minor)) order by p.format) from ccb_private.offer_price_lines p where p.offer_id=o.id),
 'deliverables',(select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('format',l.format,'quantity',l.quantity,'requirements',l.requirements,'dueDate',l.due_date,'requiresApproval',l.requires_approval,'requiresPublication',l.requires_publication)) order by l.ordinal) from ccb_private.offer_deliverable_lines l where l.offer_id=o.id)))
 from ccb_private.collaboration_offers o where o.id=p_offer
$$;

create function ccb_private.p06_agreements(p_actor uuid,p_after uuid) returns table(
 application jsonb,campaign jsonb,negotiation jsonb,commercial_kind text,can_propose boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.is_current_member(p_actor) then raise insufficient_privilege; end if;
 return query
 select jsonb_build_object('id',a.id,'campaignId',c.id,'campaign',r.title,'brand',org.display_name,'creatorId',a.creator_participant_id,'creator',creator.display_name,'status',a.state),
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
 left join ccb_private.collaborations coll on coll.application_id=a.id
 left join ccb_private.collaboration_negotiations n on n.collaboration_id=coll.id
 left join ccb_private.accepted_agreements agr on agr.collaboration_id=coll.id
 join ccb_private.campaign_revisions r on r.campaign_id=c.id and r.revision=coalesce(agr.campaign_revision,c.current_revision)
 join ccb_private.professional_profiles creator on creator.participant_id=a.creator_participant_id
 join ccb_private.professional_profiles org on org.participant_id=c.owner_participant_id join ccb_core.participants kind on kind.id=c.owner_participant_id
 where p_actor in (a.creator_participant_id,c.owner_participant_id) and (p_after is null or a.id>p_after)
 and (agr.id is not null or a.state in ('Accepted','Negotiating','Agreement sent') and ccb_private.workspace_test_access(p_actor) and ccb_private.no_pair_block(c.owner_participant_id,a.creator_participant_id) and ccb_private.social_allowed(p_actor))
 order by a.id limit 21;
end $$;
revoke all on function ccb_private.p06_terms(uuid),ccb_private.p06_agreements(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p06_agreements(uuid,uuid) to ccb_workspace_runtime;

