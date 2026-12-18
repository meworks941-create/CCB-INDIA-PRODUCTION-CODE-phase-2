-- A published selection must remain live at read time. The same C14 projection gates discovery, comparison and planning.
create function ccb_private.p11_features(viewer uuid,requested uuid[]) returns table(id uuid,name text,category text,location text,followers bigint,observed text,saved boolean,outcomes jsonb)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ccb_private.workspace_test_access(viewer) or not ccb_private.social_allowed(viewer)
 or not exists(select 1 from ccb_core.participants where participants.id=viewer and kind in('brand','agent'))
 or cardinality(requested)>500 then raise insufficient_privilege;end if;
 return query
 with pool as materialized(
  select f.participant_id,f.display_name,f.category,f.location from ccb_private.professional_profiles f
  join ccb_core.creator_accounts ca on ca.participant_id=f.participant_id
  where (requested is null or f.participant_id=any(requested)) and ccb_private.participant_discoverable(f.participant_id)
   and ccb_private.no_pair_block(viewer,f.participant_id) and ccb_private.social_allowed(f.participant_id)
  order by f.participant_id limit 500
 ), permitted as materialized(
  select pool.participant_id from pool cross join lateral ccb_private.p03_portfolio_projection(viewer,pool.participant_id,null) pub
  where pub.viewer_kind='brand' and pub.connected and pub.metrics ? 'followers' and (pub.snapshot#>'{details,sections}') ? 'analytics'
 )
 select f.participant_id,f.display_name::text,f.category::text,f.location::text,visible.n,visible.day,
  exists(select 1 from ccb_private.saved_creator_refs s where s.owner_participant_id=viewer and s.creator_participant_id=f.participant_id),history.counts
 from pool f left join (
  select w.creator_participant_id,jsonb_build_object('due',count(*),'completed',count(*) filter(where d.done),
   'timed',count(d.completed_at) filter(where d.done),'onTime',count(*) filter(where d.done and (d.completed_at at time zone o.timezone)::date<=d.due_date),
   'reviewed',count(*) filter(where d.reviewed),'revised',count(*) filter(where d.revised)) counts
  from ccb_private.collaborations w join pool f2 on f2.participant_id=w.creator_participant_id
  join ccb_private.accepted_agreements ag on ag.collaboration_id=w.id
  join ccb_private.collaboration_offers o on o.id=ag.offer_id
  cross join lateral (
   select u.due_date,u.completed_at,case when u.requires_publication then u.state='published'
    when u.requires_approval then u.state in('approved','completed','published') else u.state in('completed','published') end as done,
    exists(select 1 from ccb_private.deliverable_review_decisions q where q.deliverable_id=u.id) as reviewed,
    exists(select 1 from ccb_private.deliverable_review_decisions q where q.deliverable_id=u.id and q.decision='changes-requested') as revised
   from ccb_private.collaboration_deliverables u where u.collaboration_id=w.id and u.mandatory and u.due_date<(now() at time zone o.timezone)::date
  ) d
  where w.commercial_owner_participant_id=viewer and w.scope_confirmed and w.source_kind='platform' and w.lifecycle in('confirmed','in-progress','completed')
  group by w.creator_participant_id
 ) history on history.creator_participant_id=f.participant_id left join (
  select distinct on (allow.participant_id) allow.participant_id,o.count_value n,(o.observed_at at time zone 'UTC')::date::text as day
  from permitted allow join ccb_private.instagram_accounts a on a.creator_participant_id=allow.participant_id and a.state='connected'
  join ccb_private.instagram_connections c on c.instagram_account_id=a.id and c.state='connected' and c.revoked_at is null and c.expires_at>now()
  join ccb_private.account_observations o on o.account_id=a.id and o.collected_at>now()-interval '60 days' and o.basis='snapshot'
  join ccb_private.metric_definitions d on d.id=o.metric_definition_id and d.semantic_version='p09.1' and d.internal_key='account.followers_count'
  join ccb_private.metric_response_batches b on b.id=o.batch_id join ccb_private.instagram_sync_runs r on r.id=b.sync_run_id and r.connection_generation=c.generation
  where c.granted_scopes @> array['instagram_business_basic','instagram_business_manage_insights']
  and exists(select 1 from ccb_private.internal_test_grants g where g.participant_id=allow.participant_id and g.environment_key='internal_test'
   and g.permission_key='features.internal_test' and g.revoked_at is null and g.granted_at<=now() and g.expires_at>now())
  order by allow.participant_id,o.observed_at desc,o.source_revision desc
 ) visible on visible.participant_id=f.participant_id order by f.participant_id;
end $$;
create function ccb_private.p11_preview(p uuid) returns table(id uuid,followers bigint,observed text)
language sql stable security definer set search_path='' as $$
 select p,o.count_value,(o.observed_at at time zone 'UTC')::date::text
 from ccb_private.p03_portfolio_projection(p,p,'connected') pub
 join ccb_private.instagram_connections c on c.instagram_account_id=ccb_private.p10_active(p) and c.revoked_at is null
 join ccb_private.instagram_sync_runs s on s.account_id=c.instagram_account_id and s.connection_generation=c.generation
 join ccb_private.metric_response_batches b on b.sync_run_id=s.id
 join ccb_private.account_observations o on o.batch_id=b.id and o.basis='snapshot' and o.collected_at>now()-interval '60 days'
 join ccb_private.metric_definitions d on d.id=o.metric_definition_id and d.semantic_version='p09.1' and d.internal_key='account.followers_count'
 where pub.metrics ? 'followers' and (pub.snapshot#>'{details,sections}') ? 'analytics' order by o.observed_at desc,o.source_revision desc limit 1
$$;
revoke all on function ccb_private.p11_preview(uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p11_preview(uuid) to ccb_workspace_runtime;
create unique index p11_active_reference on ccb_private.verified_media_associations(publication_ref_id) where revoked_at is null;
create unique index p11_active_media on ccb_private.verified_media_associations(account_id,media_id) where revoked_at is null;
create function ccb_private.p11_associate(p uuid,publication uuid,media uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid;proof uuid;item record;result uuid;
begin
 perform ccb_private.lock_actor(p,true);
 a:=ccb_private.p10_active(p);
 if a is null then raise insufficient_privilege;end if;
 select w.id as collaboration,u.id as unit,r.submission_id,c.generation,m.external_media_id,m.metadata_observed_at,m.permalink into strict item
 from ccb_private.collaborations w join ccb_private.collaboration_deliverables u on u.collaboration_id=w.id and u.state='published'
 join ccb_private.deliverable_publication_refs r on r.deliverable_id=u.id and r.submission_id=u.current_submission_id
 join ccb_private.instagram_media m on m.id=media and m.account_id=a and m.state='active' and m.provenance='measured'
 join ccb_private.instagram_connections c on c.instagram_account_id=a and c.state='connected' and c.revoked_at is null
 where w.source_kind='platform' and w.creator_participant_id=p and r.id=publication
 and m.published_at>now()-interval '60 days'
 and m.permalink ~ '^https://www[.]instagram[.]com/(p|reel|tv)/[a-zA-Z0-9_-]+/$'
 and rtrim(replace(r.public_reference,'https://instagram.com/','https://www.instagram.com/'),'/')=rtrim(m.permalink,'/')
 and exists(select 1 from ccb_private.media_observation_sets o join ccb_private.metric_response_batches b on b.id=o.batch_id
 join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id where o.media_id=m.id and s.connection_generation=c.generation and b.source='instagram-login')
 for update of c,u,m;
 select id into result from ccb_private.verified_media_associations where publication_ref_id=publication and media_id=media and account_id=a and revoked_at is null;
 if found then return result;end if;
 insert into ccb_private.media_verification_receipts(account_id,media_id,connection_generation,provider_api_version,evidence_digest,observed_at,outcome)
 values(a,media,item.generation,'v27.0',ccb_private.command_digest(jsonb_build_array(a,item.external_media_id,item.permalink,item.generation,item.submission_id,publication)),item.metadata_observed_at,'verified') returning id into proof;
 insert into ccb_private.verified_media_associations(account_id,media_id,collaboration_id,deliverable_id,submission_id,publication_ref_id,verification_receipt_id,association_state,verified_at)
 values(a,media,item.collaboration,item.unit,item.submission_id,publication,proof,'verified',now()) returning id into result;
 return result;
end $$;
-- A separate, explicit single-publication release. A generic portfolio rule alone cannot authorize it.
create function ccb_private.p11_release(p uuid,ref uuid,association uuid,enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
declare x record;head uuid;release_key text;
begin
 perform ccb_private.lock_actor(p,true);
 if not ccb_private.p09_owner(p) or enabled is null then raise insufficient_privilege;end if;
 select w.commercial_owner_participant_id as brand,v.id into strict x
 from ccb_private.verified_media_associations v join ccb_private.collaborations w on w.id=v.collaboration_id
 join ccb_core.participants org on org.id=w.commercial_owner_participant_id and org.kind='brand'
 join ccb_private.media_verification_receipts r on r.id=v.verification_receipt_id
 join ccb_private.instagram_connections c on c.instagram_account_id=v.account_id and c.generation=r.connection_generation and c.revoked_at is null
 where v.publication_ref_id=ref and v.id=association and v.account_id=ccb_private.p10_active(p) and v.revoked_at is null
 and w.creator_participant_id=p and w.source_kind='platform' and w.scope_confirmed for update of v;
 select current_publication_id into head from ccb_private.portfolio_publication_heads where creator_participant_id=p;
 release_key:=x.brand::text||':'||x.id::text||':'||head::text;
 update ccb_private.portfolio_disclosure_selections set revoked_at=clock_timestamp() where owner_id=p and selection_kind='execution-views'
  and split_part(key,':',2)=association::text and revoked_at is null;
 if enabled then
  if head is null or not exists(select 1 from ccb_private.p03_portfolio_projection(p,p,'connected') pub where pub.metrics ? 'views'
   and (pub.snapshot#>'{details,sections}') ? 'analytics') or not ccb_private.no_pair_block(p,x.brand)
   or not exists(select 1 from ccb_private.participant_relationships where left_participant_id=least(p,x.brand) and right_participant_id=greatest(p,x.brand) and state='accepted')
   then raise insufficient_privilege;end if;
  insert into ccb_private.portfolio_disclosure_selections(owner_id,selection_kind,key,audience_kind,granted_at,grant_revision,expires_at)
  select p,'execution-views',release_key,'brand',clock_timestamp(),coalesce(max(grant_revision),0)+1,now()+interval '30 days'
   from ccb_private.portfolio_disclosure_selections where owner_id=p and selection_kind='execution-views' and key=release_key;
 end if;
end $$;
create function ccb_private.p11_campaign_views(viewer uuid,ids uuid[]) returns table(collaboration uuid,unit uuid,views bigint,observed text)
language sql stable security definer set search_path='' as $$
 select w.id,u.id,mv.count_value,(latest.collected_at at time zone 'UTC')::date::text
 from ccb_private.collaborations w join ccb_core.participants org on org.id=w.commercial_owner_participant_id and org.kind='brand'
 join ccb_private.collaboration_deliverables u on u.collaboration_id=w.id and u.state='published' and u.requires_publication
 join ccb_private.verified_media_associations v on v.deliverable_id=u.id and v.submission_id=u.current_submission_id and v.association_state='verified' and v.revoked_at is null
 join ccb_private.instagram_accounts a on a.id=v.account_id and a.creator_participant_id=w.creator_participant_id and a.state='connected'
 join ccb_private.media_verification_receipts proof on proof.id=v.verification_receipt_id and proof.outcome='verified'
 join ccb_private.instagram_connections c on c.instagram_account_id=a.id and c.generation=proof.connection_generation and c.revoked_at is null and c.state='connected' and c.expires_at>now()
 join ccb_private.portfolio_publication_heads h on h.creator_participant_id=w.creator_participant_id
 join ccb_private.portfolio_disclosure_selections g on g.owner_id=w.creator_participant_id and g.selection_kind='execution-views' and g.audience_kind='brand'
  and g.key=viewer::text||':'||v.id::text||':'||h.current_publication_id::text and g.revoked_at is null and g.expires_at>now()
 join ccb_private.participant_relationships rel on rel.left_participant_id=least(viewer,g.owner_id) and rel.right_participant_id=greatest(viewer,g.owner_id) and rel.state='accepted' and rel.connected_at<=g.granted_at
 cross join lateral ccb_private.p03_portfolio_projection(viewer,w.creator_participant_id,null) pub
 join ccb_private.instagram_media m on m.id=v.media_id and m.state='active' and m.published_at>now()-interval '60 days'
 cross join lateral (select o.id,o.collected_at from ccb_private.media_observation_sets o join ccb_private.metric_response_batches b on b.id=o.batch_id
  join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id where o.media_id=v.media_id and o.account_id=a.id and s.connection_generation=c.generation
  and o.basis='lifetime' and o.paid_scope='unknown' and o.provenance='measured' order by o.collected_at desc,o.source_revision desc limit 1) latest
 join ccb_private.media_metric_values mv on mv.observation_set_id=latest.id and mv.availability='available'
 join ccb_private.metric_definitions d on d.id=mv.metric_definition_id and d.internal_key='media.views' and d.semantic_version='p09.1'
 where w.commercial_owner_participant_id=viewer and w.id=any(ids) and cardinality(ids)<=10 and w.source_kind='platform' and w.scope_confirmed
 and ccb_private.workspace_test_access(viewer) and ccb_private.social_allowed(viewer) and ccb_private.social_allowed(g.owner_id)
 and pub.viewer_kind='brand' and pub.connected and pub.metrics ? 'views' and (pub.snapshot#>'{details,sections}') ? 'analytics'
 and c.granted_scopes @> array['instagram_business_basic','instagram_business_manage_insights']
 and exists(select 1 from ccb_private.portfolio_disclosure_selections sel where sel.owner_id=g.owner_id and sel.selection_kind='metric' and sel.key='views' and sel.revoked_at is null and sel.granted_at<=g.granted_at)
 and exists(select 1 from ccb_private.internal_test_grants ig where ig.participant_id=g.owner_id and ig.environment_key='internal_test' and ig.permission_key='features.internal_test' and ig.revoked_at is null and ig.granted_at<=now() and ig.expires_at>now())
 limit 500
$$;
revoke all on function ccb_private.p11_release(uuid,uuid,uuid,boolean),ccb_private.p11_campaign_views(uuid,uuid[]) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p11_release(uuid,uuid,uuid,boolean) to ccb_p02_profile;
grant execute on function ccb_private.p11_campaign_views(uuid,uuid[]) to ccb_workspace_runtime;

create function ccb_private.p11_publications(p uuid) returns table(publication uuid,collaboration uuid,title text,link text,media uuid,association uuid,brand text,shared boolean)
language sql stable security definer set search_path='' as $$
 select r.id,w.id,u.title,r.public_reference,v.media_id,v.id,
 case when org.kind='brand' then (select display_name::text from ccb_private.professional_profiles where participant_id=org.id) end,
 exists(select 1 from ccb_private.portfolio_disclosure_selections g where g.owner_id=p and g.selection_kind='execution-views' and split_part(g.key,':',2)=v.id::text and g.revoked_at is null and g.expires_at>now())
 from ccb_private.collaborations w join ccb_core.participants org on org.id=w.commercial_owner_participant_id
 join ccb_private.collaboration_deliverables u on u.collaboration_id=w.id and u.state='published'
 join ccb_private.deliverable_publication_refs r on r.deliverable_id=u.id and r.submission_id=u.current_submission_id
 left join ccb_private.verified_media_associations v on v.publication_ref_id=r.id and v.account_id=ccb_private.p10_active(p) and v.revoked_at is null
 and exists(select 1 from ccb_private.media_verification_receipts proof join ccb_private.instagram_connections c on c.instagram_account_id=proof.account_id and c.generation=proof.connection_generation where proof.id=v.verification_receipt_id and c.revoked_at is null)
 where w.creator_participant_id=p and ccb_private.p09_owner(p) order by r.reported_at desc,r.id limit 100
$$;
revoke all on function ccb_private.p11_features(uuid,uuid[]),ccb_private.p11_publications(uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p11_features(uuid,uuid[]),ccb_private.p11_publications(uuid) to ccb_workspace_runtime;
revoke all on function ccb_private.p11_associate(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p11_associate(uuid,uuid,uuid) to ccb_p02_profile;
