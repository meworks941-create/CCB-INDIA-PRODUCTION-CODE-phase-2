# F05 reference functions

> **Historical snapshot from before migration 67.** The current [integration report](../F05-integrated/README.md) and [verified function definitions](../F05-integrated/FUNCTIONS.md) supersede the earlier eligibility findings, compatibility handling and release instructions.

Authorized Supabase catalog, 20 December 2026. Each block is the output of pg_get_functiondef. These reference definitions are for review only. No migration is included.

## f01_discovery

```sql
CREATE OR REPLACE FUNCTION ccb_private.f01_discovery(p uuid, term text, cat text, city text, connected boolean, ordering text, n integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not coalesce(ccb_private.workspace_test_access(p) and ccb_private.social_allowed(p),false)
 or not exists(select from ccb_core.participants where id=p and kind in ('brand','agent'))
 or n is null or n<0 or term is null or length(term)>120 or cat is null or city is null or connected is null or ordering is null or ordering not in ('name','reverse','connected') then raise insufficient_privilege;end if;
 return (with eligible as materialized (
  select f.participant_id,f.display_name as name,f.category,f.location,r.id relationship_id,coalesce(r.revision,0)::text revision,
   coalesce(r.state,'none') state,r.sender_participant_id sender
  from ccb_private.professional_profiles f join ccb_core.creator_accounts a on a.participant_id=f.participant_id
  left join ccb_private.participant_relationships r on r.left_participant_id=least(p,f.participant_id) and r.right_participant_id=greatest(p,f.participant_id)
  where ccb_private.participant_discoverable(f.participant_id) and ccb_private.no_pair_block(p,f.participant_id)
   and ccb_private.social_allowed(f.participant_id) and ccb_private.pair_allowed(p,f.participant_id,false)
 ), filtered as (
  select * from eligible where (cat='' or category=cat) and (city='' or location=city) and (not connected or state='accepted')
  and (term='' or strpos(lower(concat_ws(' ',name,category,location)),lower(term))>0)
 ), page as (
  select *,row_number() over(order by case when ordering='connected' then state='accepted' end desc,
    case when ordering='reverse' then lower(name) end desc,lower(name),participant_id) as pos
  from filtered order by pos limit 20 offset n
 )
 select jsonb_build_object('categories',array(select distinct category from eligible where category is not null order by category),
 'locations',array(select distinct location from eligible where location is not null order by location),
 'total',(select count(*) from filtered),'rows',array(select (to_jsonb(t)-'pos')||jsonb_build_object('kind','creator','description',f.description,'own_block',false,
 'can_message',coalesce(t.state='accepted' and ccb_private.pair_allowed(p,t.participant_id,true),false))
 from page t join ccb_private.professional_profiles f using(participant_id) order by pos)));
end$function$

```

## f01_plan_population

```sql
CREATE OR REPLACE FUNCTION ccb_private.f01_plan_population(p_actor uuid, p_campaign uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c ccb_private.campaigns%rowtype; pool jsonb; settings jsonb;
begin
 select * into c from ccb_private.campaigns where id=p_campaign and owner_participant_id=p_actor;
 if c.id is null or not ccb_private.workspace_test_access(p_actor) or not ccb_private.social_allowed(p_actor) then raise insufficient_privilege; end if;
 select coalesce(jsonb_agg(item),'[]') into pool from (
  select jsonb_build_object('id',f.participant_id,'name',f.display_name,'category',f.category,'location',f.location,
   'fee',a.proposed_rate_minor,'listed',exists(select 1 from ccb_private.creator_shortlists l join ccb_private.creator_shortlist_members m on m.shortlist_id=l.id
   where l.owner_participant_id=p_actor and l.campaign_id=c.id and m.creator_participant_id=f.participant_id)) item
  from ccb_core.creator_accounts ca join ccb_private.professional_profiles f on f.participant_id=ca.participant_id
  left join ccb_private.campaign_applications a on a.campaign_id=c.id and a.creator_participant_id=f.participant_id and a.submitted_requirements_revision=c.current_requirements_revision
   and a.state in('Under review','Shortlisted','Accepted')
  where ccb_private.participant_discoverable(f.participant_id) and ccb_private.no_pair_block(p_actor,f.participant_id)
  and ccb_private.social_allowed(f.participant_id) and ccb_private.pair_allowed(p_actor,f.participant_id,false)
  order by f.participant_id
 ) candidates;
 select jsonb_build_object('owner',p_actor,'id',c.id,'revision',p.campaign_revision,'requirementsRevision',p.requirements_revision,
 'scope',p.scope,'objective',p.objective,'explicit',array(select creator_participant_id from ccb_private.campaign_planning_choices where preference_id=p.id and choice_kind='explicit'),
 'locked',array(select creator_participant_id from ccb_private.campaign_planning_choices where preference_id=p.id and choice_kind='locked'),
 'excluded',array(select creator_participant_id from ccb_private.campaign_planning_choices where preference_id=p.id and choice_kind='excluded'))
 into settings from ccb_private.campaign_planning_preferences p where p.owner_participant_id=p_actor and p.campaign_id=c.id order by p.updated_at desc,p.id limit 1;
 if exists(select 1 from jsonb_array_elements_text((settings->'explicit')||(settings->'locked')||(settings->'excluded')) x
 where not exists(select 1 from jsonb_array_elements(pool) candidate where candidate->>'id'=x)) then settings:=null; end if;
 return jsonb_build_object('campaign',ccb_private.p05_campaign_record(c.id),'people',pool,'settings',settings,
 'applications',(select count(*) from ccb_private.campaign_applications where campaign_id=c.id),
 'ongoing',(select count(*) from ccb_private.collaborations where campaign_id=c.id and lifecycle not in('completed','cancelled')));
end $function$

```

## f02_follower_state

```sql
CREATE OR REPLACE FUNCTION ccb_private.f02_follower_state(p_pair uuid, p_version bigint)
 RETURNS TABLE(state text, revision bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select case when d.decision='approved' and not exists(
  select 1 from ccb_private.portfolio_disclosure_selections s
  where s.id=d.selection_id and s.owner_id=d.actor_id and s.revoked_at is null
   and (s.expires_at is null or s.expires_at>statement_timestamp())
 ) then 'revoked' else coalesce(d.decision,'none') end,coalesce(d.revision,0)
 from (values(1)) seed(n) left join lateral (
  select x.decision,x.selection_id,x.actor_id,x.revision from ccb_private.f02_follower_decisions x
  where x.relationship_id=p_pair and x.relationship_revision=p_version order by x.revision desc limit 1
 ) d on true
$function$

```

## no_pair_block

```sql
CREATE OR REPLACE FUNCTION ccb_private.no_pair_block(a uuid, b uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select not exists(select 1 from ccb_private.directional_blocks d where (d.blocker_participant_id=a and d.blocked_participant_id=b) or (d.blocker_participant_id=b and d.blocked_participant_id=a))
$function$

```

## owns_instagram

```sql
CREATE OR REPLACE FUNCTION ccb_private.owns_instagram(p uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select exists(select 1 from ccb_private.instagram_accounts a where a.id=p and ccb_private.is_current_member(a.creator_participant_id))
$function$

```

## p03_network

```sql
CREATE OR REPLACE FUNCTION ccb_private.p03_network(p_actor uuid, p_list text, p_kind text, p_query text, p_after uuid)
 RETURNS TABLE(participant_id uuid, kind text, name text, description text, location text, category text, relationship_id uuid, revision bigint, state text, sender uuid, own_block boolean, can_message boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not ccb_private.workspace_test_access(p_actor) or not ccb_private.social_allowed(p_actor) then raise insufficient_privilege;end if;
 if p_list not in('discover','received','sent','connected','blocked','recipient') or p_query is null or length(p_query)>120
    or p_kind not in('all','creator','brand','agent') then raise exception 'invalid directory selection';end if;
 return query
 select p.id,p.kind::text,f.display_name,
   case when p_list<>'blocked' then f.description end,
   case when p_list<>'blocked' then f.location end,
   case when p_list<>'blocked' then f.category end,
   r.id,coalesce(r.revision,0),coalesce(r.state,'none'),r.sender_participant_id,b.relationship_id is not null,
   coalesce(p_list<>'blocked' and r.state='accepted' and ccb_private.pair_allowed(p_actor,p.id,true), false)
 from ccb_core.participants p
 join ccb_private.professional_profiles f on f.participant_id=p.id
 left join ccb_private.participant_relationships r
   on r.left_participant_id=least(p_actor,p.id) and r.right_participant_id=greatest(p_actor,p.id)
 left join ccb_private.directional_blocks b on b.relationship_id=r.id and b.blocker_participant_id=p_actor
 where p.id<>p_actor and (p_after is null or p.id>p_after)
   and (p_kind='all' or p.kind::text=p_kind)
   and (p_query='' or strpos(lower(concat_ws(' ',f.display_name,case when p_list<>'blocked' then f.location end,case when p_list<>'blocked' then f.category end)),lower(p_query))>0)
   and ((p_list='blocked' and b.relationship_id is not null) or (p_list<>'blocked'
     and ccb_private.pair_allowed(p_actor,p.id,false) and ccb_private.participant_discoverable(p.id)
     and ccb_private.no_pair_block(p_actor,p.id) and
       (p_list='discover' or (p_list='connected' and r.state='accepted')
        or (p_list='recipient' and r.state='accepted' and ccb_private.pair_allowed(p_actor,p.id,true))
        or (p_list='received' and r.state='pending' and r.sender_participant_id<>p_actor)
        or (p_list='sent' and r.state='pending' and r.sender_participant_id=p_actor))))
 order by p.id limit 21;
end $function$

```

## p03_portfolio_draft

```sql
CREATE OR REPLACE FUNCTION ccb_private.p03_portfolio_draft(p_owner uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('owner',p_owner,'handle','@'||c.public_ccb_id,
   'name',d.display_name,'headline',d.headline,'bio',d.bio,'location',d.location,'template',d.template_key,'revision',d.revision,
   'details',coalesce(i.text_value::jsonb,'{}'::jsonb),'published',h.current_publication_id is not null,
   'metrics',coalesce((select jsonb_agg(s.key order by s.key) from ccb_private.portfolio_disclosure_selections s
       where s.owner_id=p_owner and s.audience_kind='brand' and s.selection_kind='metric' and s.revoked_at is null
       and (s.expires_at is null or s.expires_at>statement_timestamp())), '[]'::jsonb))
 from ccb_core.creator_accounts c join ccb_private.creator_portfolio_drafts d on d.creator_participant_id=c.participant_id
 left join ccb_private.portfolio_draft_items i on i.creator_participant_id=c.participant_id and i.kind='p03-details' and i.ordinal=0
 left join ccb_private.portfolio_publication_heads h on h.creator_participant_id=c.participant_id
 where c.participant_id=p_owner and ccb_private.p03_portfolio_owner(p_owner)
$function$

```

## p03_portfolio_projection

```sql
CREATE OR REPLACE FUNCTION ccb_private.p03_portfolio_projection(p_viewer uuid, p_owner uuid, p_preview text)
 RETURNS TABLE(snapshot jsonb, metrics jsonb, viewer_kind text, connected boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare audience text;
begin
 if not ccb_private.workspace_test_access(p_viewer) or not ccb_private.social_allowed(p_viewer) then return;end if;
 select kind::text into audience from ccb_core.participants where id=p_viewer;
 if p_preview is not null then
  if p_owner<>p_viewer or not ccb_private.p03_portfolio_owner(p_viewer) or p_preview not in('connected','not-connected') then return;end if;
  audience:='brand';
 elsif p_owner=p_viewer then
  if not ccb_private.p03_portfolio_owner(p_viewer) then return;end if;
 elsif audience<>'brand' or not (ccb_private.pair_allowed(p_viewer,p_owner,false)
     and ccb_private.participant_discoverable(p_owner) and ccb_private.no_pair_block(p_viewer,p_owner)) then return;
 end if;
 return query
 select s.immutable_profile_snapshot-'metrics',
  case when audience='brand' then coalesce((
   select jsonb_agg(d.key order by d.key)
   from ccb_private.portfolio_disclosure_selections d where d.owner_id=p_owner and d.audience_kind='brand'
    and d.selection_kind='metric' and (s.immutable_profile_snapshot->'metrics' ? d.key)
    and d.revoked_at is null and (d.expires_at is null or d.expires_at>statement_timestamp())), '[]'::jsonb)
   else '[]'::jsonb end,
  audience,case when p_preview is not null then p_preview='connected' else coalesce(r.state='accepted',false) end
 from ccb_private.portfolio_publication_heads h
 join ccb_private.portfolio_publications s on s.id=h.current_publication_id and s.creator_participant_id=h.creator_participant_id
 left join ccb_private.participant_relationships r on r.left_participant_id=least(p_owner,p_viewer) and r.right_participant_id=greatest(p_owner,p_viewer)
 where h.creator_participant_id=p_owner;
end $function$

```

## p09_owner

```sql
CREATE OR REPLACE FUNCTION ccb_private.p09_owner(p uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select ccb_private.workspace_test_access(p) and ccb_private.social_allowed(p) and exists(
 select 1 from ccb_core.creator_accounts where participant_id=p and owner_account_id=ccb_private.current_account_id())
$function$

```

## p10_active

```sql
CREATE OR REPLACE FUNCTION ccb_private.p10_active(p uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select a.id from ccb_private.instagram_accounts a join ccb_private.instagram_connections c on c.instagram_account_id=a.id
 where a.creator_participant_id=p and a.state='connected' and c.state='connected' and c.revoked_at is null and c.expires_at>statement_timestamp()
 and ((c.oauth_route='instagram-login' and c.granted_scopes @> array['instagram_business_basic','instagram_business_manage_insights'])
     or (c.oauth_route='unified-login' and c.granted_scopes @> array['instagram_basic','instagram_manage_insights'])) and ccb_private.p09_owner(p)
$function$

```

## p11_campaign_views

```sql
CREATE OR REPLACE FUNCTION ccb_private.p11_campaign_views(viewer uuid, ids uuid[])
 RETURNS TABLE(collaboration uuid, unit uuid, views bigint, observed text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 and ((c.oauth_route='instagram-login' and c.granted_scopes @> array['instagram_business_basic','instagram_business_manage_insights'])
     or (c.oauth_route='unified-login' and c.granted_scopes @> array['instagram_basic','instagram_manage_insights']))
 and exists(select 1 from ccb_private.portfolio_disclosure_selections sel where sel.owner_id=g.owner_id and sel.selection_kind='metric' and sel.key='views' and sel.revoked_at is null and sel.granted_at<=g.granted_at)
 and exists(select 1 from ccb_private.internal_test_grants ig where ig.participant_id=g.owner_id and ig.environment_key='internal_test' and ig.permission_key='features.internal_test' and ig.revoked_at is null and ig.granted_at<=now() and ig.expires_at>now())
 limit 500
$function$

```

## p11_features

```sql
CREATE OR REPLACE FUNCTION ccb_private.p11_features(viewer uuid, requested uuid[])
 RETURNS TABLE(id uuid, name text, category text, location text, followers bigint, observed text, saved boolean, outcomes jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  where pub.viewer_kind='brand' and pub.connected and pub.metrics ? 'followers' and exists (
  select 1 from ccb_private.participant_relationships pair
  cross join lateral ccb_private.f02_follower_state(pair.id,pair.revision) decision
  where pair.left_participant_id=least(viewer,pool.participant_id) and pair.right_participant_id=greatest(viewer,pool.participant_id)
   and pair.state='accepted' and decision.state='approved'
 ) and (pub.snapshot#>'{details,sections}') ? 'analytics'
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
  where ((c.oauth_route='instagram-login' and c.granted_scopes @> array['instagram_business_basic','instagram_business_manage_insights'])
     or (c.oauth_route='unified-login' and c.granted_scopes @> array['instagram_basic','instagram_manage_insights']))
  and exists(select 1 from ccb_private.internal_test_grants g where g.participant_id=allow.participant_id and g.environment_key='internal_test'
   and g.permission_key='features.internal_test' and g.revoked_at is null and g.granted_at<=now() and g.expires_at>now())
  order by allow.participant_id,o.observed_at desc,o.source_revision desc
 ) visible on visible.participant_id=f.participant_id order by f.participant_id;
end $function$

```

## p11_preview

```sql
CREATE OR REPLACE FUNCTION ccb_private.p11_preview(p uuid)
 RETURNS TABLE(id uuid, followers bigint, observed text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select p,o.count_value,(o.observed_at at time zone 'UTC')::date::text
 from ccb_private.p03_portfolio_projection(p,p,'connected') pub
 join ccb_private.instagram_connections c on c.instagram_account_id=ccb_private.p10_active(p) and c.revoked_at is null
 join ccb_private.instagram_sync_runs s on s.account_id=c.instagram_account_id and s.connection_generation=c.generation
 join ccb_private.metric_response_batches b on b.sync_run_id=s.id
 join ccb_private.account_observations o on o.batch_id=b.id and o.basis='snapshot' and o.collected_at>now()-interval '60 days'
 join ccb_private.metric_definitions d on d.id=o.metric_definition_id and d.semantic_version='p09.1' and d.internal_key='account.followers_count'
 where pub.metrics ? 'followers' and (pub.snapshot#>'{details,sections}') ? 'analytics' order by o.observed_at desc,o.source_revision desc limit 1
$function$

```

## pair_allowed

```sql
CREATE OR REPLACE FUNCTION ccb_private.pair_allowed(a uuid, b uuid, for_message boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select exists(select 1 from ccb_core.participants p join ccb_core.participants q on q.id=b where p.id=a and a<>b and p.status='active' and q.status='active' and ((p.kind<>q.kind) or (p.kind='creator' and q.kind='creator' and not for_message))) $function$

```

## participant_discoverable

```sql
CREATE OR REPLACE FUNCTION ccb_private.participant_discoverable(p uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select ccb_private.social_allowed(p) and exists(select 1 from ccb_core.participants x where x.id=p and ((x.kind='creator' and exists(select 1 from ccb_core.creator_accounts c join ccb_core.app_accounts a on a.id=c.owner_account_id join auth.users u on u.id=a.auth_user_id where c.participant_id=x.id and a.status='active' and u.email_confirmed_at is not null)) or exists(select 1 from ccb_private.internal_test_grants g join ccb_core.organization_memberships m on m.organization_id=g.participant_id and m.account_id=g.account_id and m.status='active' join ccb_core.app_accounts a on a.id=m.account_id and a.status='active' join ccb_private.deployment_state d on d.singleton and d.environment_key='internal_test' and d.demo_access_enabled where g.participant_id=x.id and g.permission_key='workspace.eligibility' and g.revoked_at is null and g.granted_at<=statement_timestamp() and g.expires_at>statement_timestamp())))
$function$

```

## social_allowed

```sql
CREATE OR REPLACE FUNCTION ccb_private.social_allowed(p uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select exists(select 1 from ccb_core.participants q where q.id=p and q.status='active') and not exists(select 1 from ccb_private.moderation_restrictions r where r.subject_participant_id=p and r.scope='social' and r.reversed_at is null and r.effective_at<=statement_timestamp())
$function$

```

## workspace_test_access

```sql
CREATE OR REPLACE FUNCTION ccb_private.workspace_test_access(p uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select ccb_private.can_enter_workspace(p) and exists(select 1 from ccb_private.deployment_state d where d.singleton and d.environment_key='internal_test' and d.demo_access_enabled) and exists(select 1 from ccb_private.internal_test_grants g where g.account_id=(select ccb_private.current_account_id()) and g.participant_id=p and g.environment_key='internal_test' and g.permission_key='features.internal_test' and g.revoked_at is null and g.granted_at<=statement_timestamp() and g.expires_at>statement_timestamp())
$function$

```

## can_read_private_analytics

```sql
CREATE OR REPLACE FUNCTION ccb_private.can_read_private_analytics(p uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select exists(select 1 from ccb_private.instagram_accounts a where a.id=p and ccb_private.workspace_test_access(a.creator_participant_id)) $function$

```

## f02_follower_change

```sql
CREATE OR REPLACE FUNCTION ccb_private.f02_follower_change(p_actor uuid, p_target uuid, p_pair_version bigint, p_version bigint, p_action text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare pair uuid; prior record; link uuid; side text;
begin
 perform ccb_private.lock_actor(p_actor,true);
 if not coalesce(ccb_private.p12_owner(p_actor),false) then raise insufficient_privilege;end if;
 select id into pair from ccb_private.participant_relationships
  where left_participant_id=least(p_actor,p_target) and right_participant_id=greatest(p_actor,p_target)
    and state='accepted' and revision=p_pair_version for update;
 if pair is null then raise insufficient_privilege;end if;
 select * into prior from ccb_private.f02_follower_requests(p_actor,array[p_target]);
 if prior.target is null then raise insufficient_privilege;end if;
 if prior.version::bigint is distinct from p_version then raise exception 'stale consent decision';end if;
 select kind::text into side from ccb_core.participants where id=p_actor;
 if not coalesce(
    (side='brand' and p_action='requested' and prior.decision in ('none','rejected','revoked','withdrawn'))
 or (side='brand' and p_action='withdrawn' and prior.decision='requested')
 or (side='creator' and p_action in ('approved','rejected') and prior.decision='requested')
 or (side='creator' and p_action='revoked' and prior.decision='approved'),false) then raise insufficient_privilege;end if;
 if p_action='approved' then
  select id into link from ccb_private.portfolio_disclosure_selections where owner_id=p_actor
   and selection_kind='metric' and audience_kind='brand' and key='followers' and revoked_at is null
   and (expires_at is null or expires_at>statement_timestamp()) for update;
  if link is null then raise exception 'select followers first';end if;
 end if;
 insert into ccb_private.f02_follower_decisions(relationship_id,relationship_revision,revision,actor_id,actor_account,decision,selection_id)
 values(pair,p_pair_version,p_version+1,p_actor,ccb_private.current_account_id(),p_action,link);
end $function$

```

## f02_follower_requests

```sql
CREATE OR REPLACE FUNCTION ccb_private.f02_follower_requests(p_actor uuid, p_targets uuid[])
 RETURNS TABLE(target uuid, pair_version text, decision text, version text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select b.id,r.revision::text,f.state,f.revision::text
 from ccb_core.participants a join ccb_core.participants b on b.id=any(p_targets)
 join ccb_private.participant_relationships r on r.left_participant_id=least(a.id,b.id) and r.right_participant_id=greatest(a.id,b.id)
 cross join lateral ccb_private.f02_follower_state(r.id,r.revision) f
 where a.id=p_actor and cardinality(p_targets) between 1 and 20 and r.state='accepted'
  and ((a.kind='brand' and b.kind='creator') or (a.kind='creator' and b.kind='brand'))
  and ccb_private.workspace_test_access(a.id) and ccb_private.p12_owner(a.id)
  and ccb_private.social_allowed(a.id) and ccb_private.social_allowed(b.id)
  and ccb_private.participant_discoverable(b.id) and ccb_private.pair_allowed(a.id,b.id,false)
  and ccb_private.no_pair_block(a.id,b.id)
$function$

```

## f02_permission_refresh

```sql
CREATE OR REPLACE FUNCTION ccb_private.f02_permission_refresh()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare pairs uuid[]:='{}'; self_id uuid; recipient uuid;
begin
 if tg_table_name='f02_follower_decisions' then
  pairs:=array[new.relationship_id];
 elsif tg_table_name='portfolio_disclosure_selections' then
  -- Only current approvals made under the selection being withdrawn.
  select array_agg(d.relationship_id) into pairs
   from ccb_private.f02_follower_decisions d
   join ccb_private.participant_relationships r on r.id=d.relationship_id and r.revision=d.relationship_revision
   where d.selection_id=new.id and d.actor_id=new.owner_id and d.decision='approved'
    and not exists(select from ccb_private.f02_follower_decisions later where later.relationship_id=d.relationship_id
     and later.relationship_revision=d.relationship_revision and later.revision>d.revision);
 elsif tg_table_name='portfolio_disclosure_settings' then
  self_id:=new.creator_participant_id;
 elsif tg_table_name='conversation_read_positions' then
  -- Mute is private. Never signal a private read.
  if tg_op='INSERT' and not new.disclose_reads then return new; end if;
  if tg_op='UPDATE' and old.disclose_reads=new.disclose_reads and
   (not new.disclose_reads or old.through_sequence=new.through_sequence) then return new; end if;
  select array[c.relationship_id] into pairs from ccb_private.conversations c where c.id=new.conversation_id;
 end if;
 for recipient in
  with targets as (
   select self_id as id where self_id is not null
   union
   select unnest(array[r.left_participant_id,r.right_participant_id])
    from ccb_private.participant_relationships r where r.id=any(pairs) and r.state='accepted'
    and ccb_private.no_pair_block(r.left_participant_id,r.right_participant_id)
  )
  select distinct a.auth_user_id from targets t
   join ccb_core.participants p on p.id=t.id and p.status='active'
   join ccb_private.internal_test_grants g on g.participant_id=p.id
   join ccb_core.app_accounts a on a.id=g.account_id and a.status='active'
   join auth.users u on u.id=a.auth_user_id and u.email_confirmed_at is not null
   join ccb_private.deployment_state ds on ds.singleton and ds.demo_access_enabled and ds.environment_key='internal_test'
   where g.permission_key='features.internal_test' and g.environment_key='internal_test' and g.revoked_at is null
    and g.granted_at<=statement_timestamp() and g.expires_at>statement_timestamp()
    and ccb_private.social_allowed(p.id)
    and (exists(select from ccb_core.creator_accounts ca where ca.participant_id=p.id and ca.owner_account_id=a.id)
      or exists(select from ccb_core.organization_memberships m where m.organization_id=p.id and m.account_id=a.id
        and m.status='active' and m.revoked_at is null and (tg_table_name='conversation_read_positions' or m.role='owner')))
 loop
  begin
   perform realtime.send('{}'::jsonb,'invalidate','ccb-network:'||recipient::text,true);
  exception when others then
   -- Never make a withdrawal depend on transport availability. P04 also rechecks periodically.
   raise warning 'Private permission refresh unavailable (%)',sqlstate;
  end;
 end loop;
 return new;
end $function$

```

## p03_portfolio_owner

```sql
CREATE OR REPLACE FUNCTION ccb_private.p03_portfolio_owner(p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select ccb_private.workspace_test_access(p_owner) and exists(
  select 1 from ccb_core.creator_accounts c where c.participant_id=p_owner and c.owner_account_id=ccb_private.current_account_id())
$function$

```

## p03_relationship

```sql
CREATE OR REPLACE FUNCTION ccb_private.p03_relationship(p_actor uuid, p_target uuid, p_action text, p_rev bigint, p_op uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform ccb_private.lock_social_pair(p_actor,p_target,false);
 if not ccb_private.workspace_test_access(p_actor) or not ccb_private.social_allowed(p_actor) then raise insufficient_privilege;end if;
 return ccb_api.change_relationship(p_actor,p_target,p_action,p_rev,p_op);
end $function$

```

## p03_update_portfolio

```sql
CREATE OR REPLACE FUNCTION ccb_private.p03_update_portfolio(p_owner uuid, p_rev bigint, p_fields jsonb, p_action text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare old_draft jsonb; last_rev bigint; disclosure_rev bigint; pub uuid;
begin
 perform ccb_private.lock_actor(p_owner,true);
 if not ccb_private.p03_portfolio_owner(p_owner) then raise insufficient_privilege;end if;
 old_draft:=ccb_private.p03_portfolio_draft(p_owner);
 if old_draft is null or p_rev is null or (old_draft->>'revision')::bigint<>p_rev then raise exception 'stale portfolio revision';end if;
 if p_action='save' then
  if p_fields is null or not (length(p_fields->>'name') between 1 and 100 and length(p_fields->>'headline') between 0 and 100
    and length(p_fields->>'bio')<=3000 and length(p_fields->>'location')<=160
    and p_fields->>'template' in('editorial','minimal','studio','spotlight','journal','gallery') and jsonb_typeof(p_fields->'details')='object')
    or length(p_fields::text)>32000 then raise exception 'invalid portfolio';end if;
  update ccb_private.creator_portfolio_drafts set display_name=p_fields->>'name',headline=p_fields->>'headline',bio=p_fields->>'bio',
    location=p_fields->>'location',template_key=p_fields->>'template',revision=revision+1,updated_at=clock_timestamp() where creator_participant_id=p_owner;
  insert into ccb_private.portfolio_draft_items(creator_participant_id,kind,ordinal,text_value) values(p_owner,'p03-details',0,(p_fields->'details')::text)
   on conflict(creator_participant_id,kind,ordinal) do update set text_value=excluded.text_value,revision=ccb_private.portfolio_draft_items.revision+1;
 elsif p_action='consent' then
  if jsonb_typeof(p_fields->'metrics')<>'array' or length(p_fields::text)>4096 then raise exception 'invalid consent';end if;
  insert into ccb_private.portfolio_disclosure_settings(creator_participant_id,policy_version) values(p_owner,'c14-p03')
   on conflict(creator_participant_id) do update set revision=ccb_private.portfolio_disclosure_settings.revision+1,updated_at=clock_timestamp()
   returning revision into disclosure_rev;
  update ccb_private.portfolio_disclosure_selections set revoked_at=clock_timestamp()
   where owner_id=p_owner and selection_kind='metric' and audience_kind='brand' and revoked_at is null
    and (not (p_fields->'metrics' ? key) or expires_at<=statement_timestamp());
  insert into ccb_private.portfolio_disclosure_selections(owner_id,selection_kind,key,audience_kind,granted_at,grant_revision)
   select distinct p_owner,'metric',x.key,'brand'::ccb_core.participant_kind,clock_timestamp(),disclosure_rev
    from jsonb_array_elements_text(p_fields->'metrics') x(key)
    where not exists(select 1 from ccb_private.portfolio_disclosure_selections s where s.owner_id=p_owner and s.key=x.key
      and s.selection_kind='metric' and s.audience_kind='brand' and s.revoked_at is null);
  update ccb_private.creator_portfolio_drafts set revision=revision+1,updated_at=clock_timestamp() where creator_participant_id=p_owner;
 elsif p_action in ('publish','unpublish') then
  if p_action='publish' then
   if length(trim(coalesce(old_draft->>'headline','')))=0 then raise exception 'headline required';end if;
   if exists(select 1 from ccb_private.portfolio_publication_heads h join ccb_private.portfolio_publications s on s.id=h.current_publication_id where h.creator_participant_id=p_owner and (s.immutable_profile_snapshot-'revision')=(old_draft-'published'-'revision')) then return;end if;
   select coalesce(max(publication_revision),0)+1 into last_rev from ccb_private.portfolio_publications where creator_participant_id=p_owner;
   insert into ccb_private.portfolio_publications(creator_participant_id,publication_revision,published_at,draft_revision,immutable_profile_snapshot,policy_version)
    values(p_owner,last_rev,clock_timestamp(),p_rev,old_draft-'published','c14-p03') returning id into pub;
  end if;
  insert into ccb_private.portfolio_publication_heads(creator_participant_id,current_publication_id) values(p_owner,pub)
   on conflict(creator_participant_id) do update set current_publication_id=excluded.current_publication_id,
    updated_at=clock_timestamp(),revision=ccb_private.portfolio_publication_heads.revision+1;
  update ccb_private.creator_portfolio_drafts set revision=revision+1,updated_at=clock_timestamp() where creator_participant_id=p_owner;
 else raise exception 'invalid portfolio command';
 end if;
end $function$

```

## p04_recipient

```sql
CREATE OR REPLACE FUNCTION ccb_private.p04_recipient(p_actor uuid, p_relationship uuid)
 RETURNS TABLE(relationship_id uuid, participant_id uuid, name text, conversation_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select r.id,p.id,f.display_name,c.id
 from ccb_private.participant_relationships r
 join ccb_core.participants p on p.id=case when p_actor=r.left_participant_id then r.right_participant_id else r.left_participant_id end
 join ccb_private.professional_profiles f on f.participant_id=p.id
 left join ccb_private.conversations c on c.relationship_id=r.id
 where r.id=p_relationship and p_actor in(r.left_participant_id,r.right_participant_id)
  and r.state='accepted' and ccb_private.workspace_test_access(p_actor) and ccb_private.social_allowed(p_actor)
  and ccb_private.participant_discoverable(p.id) and ccb_private.no_pair_block(p_actor,p.id) and ccb_private.pair_allowed(p_actor,p.id,true)
$function$

```

## p10_read

```sql
CREATE OR REPLACE FUNCTION ccb_private.p10_read(p uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a uuid;c ccb_private.instagram_connections%rowtype;docs jsonb;cached jsonb;rev bigint;recent timestamptz;
begin
 if not ccb_private.p09_owner(p) then raise insufficient_privilege;end if;
 a:=ccb_private.p10_active(p);
 select x.* into c from ccb_private.instagram_connections x join ccb_private.instagram_accounts i on i.id=x.instagram_account_id
 where i.creator_participant_id=p and x.revoked_at is null and x.state='connected' limit 1;
 select coalesce(jsonb_agg(t),'[]') into docs from (
  select d.id,d.title,d.caption,d.format,d.status,d.revision,r.metadata->>'day' as day,r.permitted_url as link
  from ccb_private.creator_studio_drafts d left join ccb_private.studio_draft_references r on r.draft_id=d.id and r.ordinal=0
  where d.owner_id=p and d.status<>'archived' order by d.updated_at desc,d.id limit 100
 ) t;
 if a is null then return jsonb_build_object('drafts',docs,'progress',(select jsonb_build_object('calls',r.request_count,'records',r.accepted_count,'error',r.error_class,'started',r.started_at,'finished',r.finished_at)
   from ccb_private.instagram_sync_runs r join ccb_private.instagram_accounts ia on ia.id=r.account_id
   where ia.creator_participant_id=p and r.error_class in ('invalid','expired','permission-denied') and ia.state='disconnected'
   order by r.started_at desc limit 1),'state',case when c.id is null then 'disconnected' else 'expired' end,'connection',c.id);end if;
 select revision,last_committed_at into rev,recent from ccb_private.analytics_source_versions where account_id=a and source_family='instagram';
 select result into cached from ccb_private.analytics_feature_cache where account_id=a and feature_family='creator' and context_digest='p09.1'
 and input_revision_vector=jsonb_build_object('revision',rev,'generation',c.generation) and expires_at>now()
 and engine_version='latest-lifetime-1' and config_version='unknown-scope-200' and result_schema_version='1';
 return jsonb_build_object('drafts',docs,'state','connected','account',a,'connection',c.id,'generation',c.generation,'revision',coalesce(rev,0),
    'facts',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
     'group',d.population,'key',split_part(d.internal_key,'.',2),'value',v.amount,'ref',v.external_ref,'format',v.format,
     'dimension',v.dimension,'bucket',v.bucket,'start',v.start_at,'end',v.end_at,'collected',b.collected_at)) order by b.collected_at,v.ordinal)
     from ccb_private.instagram_detail_values v join ccb_private.metric_response_batches b on b.id=v.batch_id
     join ccb_private.metric_definitions d on d.id=v.definition_id
     where b.account_id=a and c.oauth_route='unified-login' and b.collected_at>now()-interval '60 days'
     and (v.end_at is null or v.end_at>now()-interval '60 days')
     and b.sync_run_id=(select sr.id from ccb_private.instagram_sync_runs sr where sr.account_id=a and sr.connection_generation=c.generation
       and sr.status in ('complete','partial') and sr.finished_at is not null order by sr.finished_at desc limit 1)
     and (d.population<>'shared' or not exists(select 1 from ccb_private.instagram_media z where z.account_id=a and z.external_media_id=v.external_ref and z.state='active'))),'[]'),
 'progress',(select jsonb_build_object('calls',request_count,'records',accepted_count,'error',error_class,'started',started_at,'finished',finished_at)
  from ccb_private.instagram_sync_runs where account_id=a and connection_generation=c.generation order by started_at desc limit 1),
 'route',c.oauth_route,'import',(select jsonb_build_object('clock',clock_timestamp(),'limited',coalesce((j.safe_payload->>'limited')::boolean,false),
    'resume',case when (j.state='pending' and j.updated_at<clock_timestamp()-interval '20 seconds') or (j.state='retry-scheduled' and j.available_at<=clock_timestamp()) or (j.state='running' and j.lease_until<=clock_timestamp()) then j.id end,
    'purpose',r.purpose,'historyDays',(k.cursor_ref::jsonb->>'historyDays')::int,'state',j.state,'started',j.created_at,'finished',coalesce(j.completed_at,r.finished_at),'updated',j.updated_at,
    'available',j.available_at,'retry',j.attempts,'calls',coalesce(r.request_count,0),'error',r.error_class,
    'phase',coalesce(k.cursor_ref::jsonb->>'phase','profile'),'offset',coalesce((k.cursor_ref::jsonb->>'offset')::int,0),
    'totals',jsonb_build_object('pages',j.safe_payload->'pages','media',j.safe_payload->'media','batches',j.safe_payload->'batches','saved',j.safe_payload->'saved','insights',j.safe_payload->'insights'),'computed',exists(select 1 from ccb_private.analytics_compute_status ac
     where ac.account_id=a and ac.job_id=j.id and ac.feature_family='creator' and ac.context_digest='p09.1' and ac.state='complete'))
    from ccb_private.background_jobs j left join ccb_private.instagram_sync_runs r on r.job_id=j.id and r.account_id=a
    left join ccb_private.instagram_sync_checkpoints k on k.account_id=a and k.connection_generation=c.generation and k.context_key=j.id::text and k.endpoint_family='p09'
    where j.work_ref=c.id and j.work_version=c.generation and j.job_type='p09-sync' order by j.created_at desc limit 1),
   'lastSuccess',(select max(finished_at) from ccb_private.instagram_sync_runs where account_id=a and connection_generation=c.generation and status in ('complete','partial')),
   'username',(select username from ccb_private.instagram_accounts where id=a),'lastSync',recent,
 'sync',(select status from ccb_private.instagram_sync_runs where account_id=a and connection_generation=c.generation order by started_at desc limit 1),
 'balances',coalesce((select jsonb_agg(t) from (select split_part(d.internal_key,'.',2) as key,o.count_value as value,o.observed_at as at,o.window_start as start,o.window_end_exclusive as ending,o.collected_at as collected
  from ccb_private.account_observations o join ccb_private.metric_definitions d on d.id=o.metric_definition_id
  join ccb_private.metric_response_batches b on b.id=o.batch_id join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id
  where o.account_id=a and s.connection_generation=c.generation and o.collected_at>now()-interval '60 days' and d.semantic_version in ('p09.1','p09.window.1')
  and not exists(select 1 from ccb_private.account_observations newer where newer.supersedes_id=o.id)
  order by o.collected_at desc,o.id limit 1536)t),'[]'),
 'media',coalesce((select jsonb_agg(t) from (
  select m.id,cl.primary_category as category,coalesce(cl.revision,0) as "classificationRevision",
   array(select label from ccb_private.content_classification_tags where classification_id=cl.id order by tag_key) as tags,m.external_media_id as external,m.format,m.provider_product_type as product,m.caption,m.permalink,m.published_at as published,
   latest.collected_at as collected,
   (select jsonb_agg(h) from (
     select o.collected_at as collected,jsonb_object_agg(split_part(d.internal_key,'.',2),v.count_value) as metrics
     from ccb_private.media_observation_sets o join ccb_private.metric_response_batches b on b.id=o.batch_id
     join ccb_private.instagram_sync_runs sr on sr.id=b.sync_run_id
     join ccb_private.media_metric_values v on v.observation_set_id=o.id join ccb_private.metric_definitions d on d.id=v.metric_definition_id
     where o.media_id=m.id and o.account_id=a and sr.connection_generation=c.generation and d.semantic_version='p09.1'
      and o.basis='lifetime' and o.paid_scope='unknown' and o.collected_at<latest.collected_at and o.collected_at>now()-interval '60 days'
     group by o.id,o.collected_at order by o.collected_at desc limit 60) h) as history,(select jsonb_object_agg(split_part(d.internal_key,'.',2),v.count_value)
    from ccb_private.media_metric_values v join ccb_private.metric_definitions d on d.id=v.metric_definition_id where v.observation_set_id=latest.id and d.semantic_version='p09.1') as metrics
  from ccb_private.instagram_media m left join ccb_private.content_classifications cl on cl.media_id=m.id and cl.owner_participant_id=p and cl.classification_definition='creator-v1' join lateral (select o.id,o.collected_at from ccb_private.media_observation_sets o
   join ccb_private.metric_response_batches b on b.id=o.batch_id join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id
   where o.media_id=m.id and s.connection_generation=c.generation and o.basis='lifetime' and o.paid_scope='unknown'
    and o.id=coalesce((cached->>m.id::text)::uuid,o.id) order by o.collected_at desc,o.source_revision desc limit 1) latest on true
  where m.account_id=a and m.state='active' and m.published_at>now()-interval '60 days' order by m.published_at desc,m.id limit 200)t),'[]'),
 'audience',coalesce((select jsonb_agg(t) from (
  select d.population,d.breakdown_definition as dimension,d.collected_at as collected,d.timeframe,d.availability,
   (select jsonb_agg(jsonb_build_object('label',original_label,'value',count_value,'status',status)) from ccb_private.audience_categories where dataset_id=d.id) as categories
  from ccb_private.audience_datasets d join ccb_private.metric_response_batches b on b.id=d.batch_id join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id
  where d.account_id=a and s.connection_generation=c.generation and d.collected_at>now()-interval '60 days' order by d.collected_at desc,d.id limit 36)t),'[]'),
 'activity',coalesce((select jsonb_agg(t) from (select v.hour,v.count_value as value,d.source_zone as zone,d.collected_at as collected from ccb_private.activity_datasets d
  join ccb_private.activity_values v on v.dataset_id=d.id join ccb_private.metric_response_batches b on b.id=d.batch_id join ccb_private.instagram_sync_runs s on s.id=b.sync_run_id
  where d.account_id=a and s.connection_generation=c.generation and d.collected_at>now()-interval '60 days'
  and d.id=(select id from ccb_private.activity_datasets where account_id=a order by collected_at desc,id limit 1) order by v.hour limit 24)t),'[]'),
 'savedMarkets',array(select candidate_key from ccb_private.market_saved_candidates where owner_id=p and account_id=a and state='saved' order by saved_at desc limit 100),
 'savedFindings',array(select finding_key from ccb_private.improvement_saved_findings where owner_id=p and account_id=a and state='saved' order by window_anchor desc limit 100),
 'targets',coalesce((select jsonb_agg(t) from (select id,revision,target_definition as label,value from ccb_private.improvement_targets where owner_id=p and account_id=a and active order by id limit 50)t),'[]'),
 'preferences',(select jsonb_build_object('groups',action_groups,'countries',country_targets,'weekly',weekly_target,'schedule',availability_preferences,'objective',objective,'revision',revision) from ccb_private.creator_planning_preferences where account_id=a and owner_id=p),
 'reports',coalesce((select jsonb_agg(t) from (select collaboration_id as collaboration,revision,minimum_target as minimum,selected_metrics as metrics,lower(date_filter) as "from",upper(date_filter)-1 as "through" from ccb_private.campaign_report_settings where owner_id=p and collaboration_id is not null order by id limit 100)t),'[]'),
 'goals',coalesce((select jsonb_agg(t) from (select id,revision,target_count as target,deadline_day as deadline,baseline_day as start,baseline_value as baseline,status,revision from ccb_private.growth_goals where instagram_account_id=a order by updated_at desc limit 25)t),'[]'),
 'actions',coalesce((select jsonb_agg(t) from (select x.id,x.title,x.status,(select snoozed_until from ccb_private.creator_action_dispositions where owner_id=p and source_ref=x.id and action_key='growth' and state='snoozed' limit 1) as "snoozedUntil",(select y.title from ccb_private.growth_action_dependencies z join ccb_private.growth_plan_actions y on y.id=z.prerequisite_action_id where z.action_id=x.id and y.status<>'done' limit 1) as waiting,x.scheduled_start as start,x.scheduled_end as ending,x.revision from ccb_private.growth_plan_actions x join ccb_private.weekly_growth_plans w on x.plan_id=w.id where w.account_id=a order by w.week_start desc,x.id limit 100)t),'[]'),
 'experiments',coalesce((select jsonb_agg(t) from (
 select e.id,e.title,e.hypothesis,e.archived_at as archived,r.revision,e.current_revision as current,split_part(md.internal_key,'.',2) as metric,r.start_day as start,r.end_day_inclusive as ending,
 (select jsonb_agg(jsonb_build_object('id',v.id,'label',v.label,'media',array(select media_id from ccb_private.experiment_assignments where variant_id=v.id))) from (select * from ccb_private.experiment_variants where revision_id=r.id order by variant_key) v) as variants
 from ccb_private.creator_experiments e join ccb_private.experiment_revisions r on r.experiment_id=e.id join ccb_private.metric_definitions md on md.id=r.metric_definition_id
 where e.account_id=a and e.owner_id=p order by (e.current_revision=r.revision) desc,e.created_at desc,r.revision desc limit 50)t),'[]'));
end $function$

```

## p11_release

```sql
CREATE OR REPLACE FUNCTION ccb_private.p11_release(p uuid, ref uuid, association uuid, enabled boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$

```

## p12_scope

```sql
CREATE OR REPLACE FUNCTION ccb_private.p12_scope(p uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare h ccb_private.subscription_entitlement_heads%rowtype; k text; s text:='unknown'; f record; tm timestamptz:=statement_timestamp();
begin
 if not coalesce(ccb_private.is_current_member(p) and ccb_private.can_enter_workspace(p),false) then raise insufficient_privilege;end if;
 select kind::text into strict k from ccb_core.participants where id=p;
 select * into h from ccb_private.subscription_entitlement_heads where participant_id=p and purpose='workspace' and policy_version='e07.1-internal';
 if found and ccb_private.p12_merchant() is not null then
  if h.status in ('suspended','revoked','unknown') then s:=h.status;
  elsif h.status='free' and h.effective_plan_id=k||'-free' and h.current_subscription_id is null then s:='free';
  elsif h.current_subscription_id is not null then
   select c.start_at,c.end_at,x.closed_at into f from ccb_private.subscriptions x
    join ccb_private.subscription_purchase_terms t on t.subscription_id=x.id and t.plan_id=k||'-pro' and t.participant_kind::text=k
    join ccb_private.subscription_funded_cycles c on c.subscription_id=x.id
    join ccb_private.collection_applications a on a.funded_cycle_ref=c.id and a.collection_id=c.funding_collection_id and a.application_state='applied'
    join ccb_private.verified_collections v on v.id=a.collection_id and v.merchant_scope_id=x.provider_merchant_scope_id and v.amount_minor=t.amount_minor and v.currency=t.currency
    where x.id=h.current_subscription_id and x.participant_id=p and x.provider_merchant_scope_id=ccb_private.p12_merchant()
    and c.start_at<=tm and c.end_at>tm and not exists(select from ccb_private.subscription_coverage_adjustments z where z.cycle_id=c.id and z.effective_at<=tm)
    order by c.start_at desc limit 1;
   if found and h.effective_plan_id=k||'-pro' and h.status in ('active','scheduled-cancellation') then
    s:=case when f.closed_at is null then 'active' else 'scheduled-cancellation' end;
    h.valid_from:=f.start_at; h.valid_until:=f.end_at;
   elsif h.status in ('pending','expired') then s:=h.status;
   elsif h.valid_until<=tm then s:='expired';
   elsif h.valid_from>tm then s:='pending';end if;
  end if;
 end if;
 return jsonb_build_object('kind',k,'owner',p,'manage',ccb_private.p12_owner(p),'internal',ccb_private.workspace_test_access(p) and ccb_private.p12_merchant() is not null,
  'status',s,'plan',case when s='unknown' then null when s in ('active','scheduled-cancellation') then k||'-pro' else k||'-free' end,
  'start',h.valid_from,'end',h.valid_until,'revision',h.revision,'now',tm,'policy',h.policy_version);
end $function$

```
