# Migration 67 reference functions

Read-only catalog snapshot from the authorized internal project. The four definitions match the owner verification digests. Only the last three entry points in the access table can be called by the workspace runtime. No SQL here should be applied.

|Function|Runtime execute|
|---|---|
|f05_active_creator|No|
|f01_discovery|Yes|
|f01_plan_population|Yes|
|f05_profile|Yes|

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
   and ccb_private.f05_active_creator(f.participant_id)
 ), filtered as (
  select * from eligible where (cat='' or category=cat) and (city='' or location=city) and (not connected or state='accepted')
  and (term='' or strpos(lower(concat_ws(' ',name,category,location)),lower(term))>0)
 ), page as (
  select *,row_number() over(order by case when ordering='connected' then state='accepted' end desc,
    case when ordering='reverse' then lower(name) end desc,lower(name),participant_id) as pos
  from filtered order by pos limit 20 offset n
 )
 select jsonb_build_object('activeOnly',true,'categories',array(select distinct category from eligible where category is not null order by category),
 'locations',array(select distinct location from eligible where location is not null order by location),
 'total',(select count(*) from filtered),'rows',array(select (to_jsonb(t)-'pos')||jsonb_build_object('instagramActive',true,'kind','creator','description',f.description,'own_block',false,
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
declare c ccb_private.campaigns%rowtype; pool jsonb; settings jsonb; withheld boolean:=false;
begin
 select * into c from ccb_private.campaigns where id=p_campaign and owner_participant_id=p_actor;
 if c.id is null or not coalesce(ccb_private.workspace_test_access(p_actor) and ccb_private.social_allowed(p_actor),false)
 or not exists(select from ccb_core.participants where id=p_actor and kind in ('brand','agent')) then raise insufficient_privilege; end if;
 select coalesce(jsonb_agg(item),'[]') into pool from (
  select jsonb_build_object('instagramActive',true,'id',f.participant_id,'name',f.display_name,'category',f.category,'location',f.location,
   'fee',a.proposed_rate_minor,'listed',exists(select 1 from ccb_private.creator_shortlists l join ccb_private.creator_shortlist_members m on m.shortlist_id=l.id
   where l.owner_participant_id=p_actor and l.campaign_id=c.id and m.creator_participant_id=f.participant_id)) item
  from ccb_core.creator_accounts ca join ccb_private.professional_profiles f on f.participant_id=ca.participant_id
  left join ccb_private.campaign_applications a on a.campaign_id=c.id and a.creator_participant_id=f.participant_id and a.submitted_requirements_revision=c.current_requirements_revision
   and a.state in('Under review','Shortlisted','Accepted')
  where ccb_private.participant_discoverable(f.participant_id) and ccb_private.no_pair_block(p_actor,f.participant_id)
  and ccb_private.social_allowed(f.participant_id) and ccb_private.pair_allowed(p_actor,f.participant_id,false)
  and ccb_private.f05_active_creator(f.participant_id)
  order by f.participant_id
 ) candidates;
 select jsonb_build_object('owner',p_actor,'id',c.id,'revision',p.campaign_revision,'requirementsRevision',p.requirements_revision,
 'scope',p.scope,'objective',p.objective,'explicit',array(select creator_participant_id from ccb_private.campaign_planning_choices where preference_id=p.id and choice_kind='explicit'),
 'locked',array(select creator_participant_id from ccb_private.campaign_planning_choices where preference_id=p.id and choice_kind='locked'),
 'excluded',array(select creator_participant_id from ccb_private.campaign_planning_choices where preference_id=p.id and choice_kind='excluded'))
 into settings from ccb_private.campaign_planning_preferences p where p.owner_participant_id=p_actor and p.campaign_id=c.id order by p.updated_at desc,p.id limit 1;
 if exists(select 1 from jsonb_array_elements_text((settings->'explicit')||(settings->'locked')||(settings->'excluded')) x
 where not exists(select 1 from jsonb_array_elements(pool) candidate where candidate->>'id'=x)) then settings:=null; withheld:=true; end if;
 return jsonb_build_object('activeOnly',true,'settingsWithheld',withheld,'campaign',ccb_private.p05_campaign_record(c.id),'people',pool,'settings',settings,
 'applications',(select count(*) from ccb_private.campaign_applications where campaign_id=c.id),
 'ongoing',(select count(*) from ccb_private.collaborations where campaign_id=c.id and lifecycle not in('completed','cancelled')));
end $function$
```

## f05_active_creator

```sql
CREATE OR REPLACE FUNCTION ccb_private.f05_active_creator(p_creator uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE STRICT
 SET search_path TO ''
AS $function$
 -- Private invoker helper. The definer callers below authorize the viewer.
 -- Do not expose an arbitrary account-status probe. Never impersonate a creator.
 select exists(
  select from ccb_private.instagram_accounts a
  join ccb_private.instagram_connections c on c.instagram_account_id=a.id
  where a.creator_participant_id=p_creator and a.state='connected'
    and c.app_environment='internal_test' and c.state='connected'
    and c.revoked_at is null and c.expires_at>statement_timestamp()
    and ((c.oauth_route='instagram-login' and c.granted_scopes @> array['instagram_business_basic','instagram_business_manage_insights'])
      or (c.oauth_route='unified-login' and c.granted_scopes @> array['instagram_basic','instagram_manage_insights']))
 )
$function$
```

## f05_profile

```sql
CREATE OR REPLACE FUNCTION ccb_private.f05_profile(p_viewer uuid, p_creator uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare preview boolean := p_viewer=p_creator; result jsonb;
begin
 if p_viewer is null or p_creator is null or
    not coalesce(ccb_private.workspace_test_access(p_viewer) and ccb_private.social_allowed(p_viewer),false)
 then raise insufficient_privilege; end if;
 if preview then
  if ccb_private.p09_owner(p_viewer) is not true then raise insufficient_privilege; end if;
 elsif not exists(select from ccb_core.participants where id=p_viewer and kind in ('brand','agent'))
 then raise insufficient_privilege; end if;
 -- Self is an owner-bound neutral preview. A real viewer's pair and block rules are never simulated.
 select jsonb_build_object('participant_id',f.participant_id,'name',f.display_name,
   'category',f.category,'location',f.location,'description',f.description,
   'kind','creator','instagramActive',true,'own_block',false,
   'relationship_id',r.id,'revision',coalesce(r.revision,0)::text,
   'state',coalesce(r.state,'none'),'sender',r.sender_participant_id,
   'can_message',coalesce(not preview and r.state='accepted' and
     ccb_private.pair_allowed(p_viewer,f.participant_id,true),false))
 into result
 from ccb_private.professional_profiles f
 join ccb_core.creator_accounts a on a.participant_id=f.participant_id
 left join ccb_private.participant_relationships r on not preview
   and r.left_participant_id=least(p_viewer,f.participant_id)
   and r.right_participant_id=greatest(p_viewer,f.participant_id)
 where f.participant_id=p_creator and ccb_private.participant_discoverable(f.participant_id)
   and ccb_private.social_allowed(f.participant_id)
   and (preview or (ccb_private.no_pair_block(p_viewer,f.participant_id)
        and ccb_private.pair_allowed(p_viewer,f.participant_id,false)))
   and ccb_private.f05_active_creator(f.participant_id);
 -- Identical empty result for missing, blocked, ineligible or disconnected target.
 return result;
end
$function$
```
