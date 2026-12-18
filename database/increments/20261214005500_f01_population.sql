-- The full candidate input is for server-side scoring within one repeatable-read snapshot.
create function ccb_private.f01_plan_population(p_actor uuid,p_campaign uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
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
end $$;

create function ccb_private.f01_discovery(p uuid,term text,cat text,city text,connected boolean,ordering text,n int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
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
end$$;
create function ccb_private.f01_finance_detail(p uuid,billing boolean,n int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m uuid:=ccb_private.p12_merchant();
begin
 if not coalesce(ccb_private.p12_owner(p),false) or m is null or billing is null or n is null or n<0 then raise insufficient_privilege;end if;
 if billing then return to_jsonb(array(select to_jsonb(t) from (select s.id,s.revision,s.checkout_state as checkout,s.mandate_state as mandate,s.commitment_state as commitment,s.created_at as created,s.closed_at as closed,
  a.amount_minor::text as amount,a.plan_id as plan,a.interval_unit as interval,a.terms_version as terms,
  (select count(*) from ccb_private.subscription_funded_cycles f where f.subscription_id=s.id) as cycles,
  (select coalesce(case when l.reason_code is not null then 'Reconciliation required' end,l.qualification_state)
   from ccb_private.subscription_payment_links l join ccb_private.payment_attempts q on q.id=l.payment_id
   where l.subscription_id=s.id order by q.first_seen_at desc,q.id desc limit 1) as payment
  from ccb_private.subscriptions s join ccb_private.subscription_purchase_terms a on a.subscription_id=s.id
  where s.participant_id=p and s.provider_merchant_scope_id=m order by s.created_at desc ,s.id desc limit 26 offset n)t));end if;
 return to_jsonb(array(select to_jsonb(t) from (select id,revision,created_at as created,state,requested_minor::text as amount,reason_code as reason from ccb_private.refund_requests where requester_participant_id=p order by created_at desc,id desc limit 31 offset n)t));
end$$;
revoke all on function ccb_private.f01_plan_population(uuid,uuid),ccb_private.f01_discovery(uuid,text,text,text,boolean,text,int),ccb_private.f01_finance_detail(uuid,boolean,int) from public,anon,authenticated,service_role,ccb_p02_profile,ccb_workspace_runtime;
grant execute on function ccb_private.f01_plan_population(uuid,uuid),ccb_private.f01_discovery(uuid,text,text,text,boolean,text,int),ccb_private.f01_finance_detail(uuid,boolean,int) to ccb_workspace_runtime;
