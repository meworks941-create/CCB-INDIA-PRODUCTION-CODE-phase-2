-- Provider operations have no direct table grants. Only a connection reference points to the encrypted vault.
create unique index p09_active_creator on ccb_private.instagram_accounts(creator_participant_id) where state='connected';
insert into ccb_private.service_principals(service_key,environment_key,status,permission_profile)
values('p09-instagram','internal_test','active','event-worker') on conflict do nothing;

create function ccb_private.p09_owner(p uuid) returns boolean language sql stable security definer set search_path='' as $$
 select ccb_private.workspace_test_access(p) and ccb_private.social_allowed(p) and exists(
 select 1 from ccb_core.creator_accounts where participant_id=p and owner_account_id=ccb_private.current_account_id())
$$;
create function ccb_private.p09_start(p uuid,h text,r text) returns void language plpgsql security definer set search_path='' as $$
begin
 perform ccb_private.lock_actor(p,true);
 if not ccb_private.p09_owner(p) or length(r)<>64 then raise insufficient_privilege;end if;
 update ccb_private.instagram_oauth_attempts set consumed_at=coalesce(consumed_at,now()),generation=-1 where creator_participant_id=p and generation is null;
 insert into ccb_private.instagram_oauth_attempts(creator_participant_id,initiating_account_id,state_hash,redirect_config_id,requested_scope_set,expires_at)
 values(p,ccb_private.current_account_id(),h,r,array['instagram_business_basic','instagram_business_manage_insights'],now()+interval '10 minutes');
end $$;
create function ccb_private.p09_consume(h text,r text) returns uuid language plpgsql security definer set search_path='' as $$
declare p uuid;
begin
 update ccb_private.instagram_oauth_attempts set consumed_at=clock_timestamp() where state_hash=h and redirect_config_id=r
 and consumed_at is null and expires_at>clock_timestamp() and initiating_account_id=ccb_private.current_account_id()
 and ccb_private.p09_owner(creator_participant_id) returning creator_participant_id into p;
 if p is null then raise insufficient_privilege;end if;
 return p;
end $$;
create function ccb_private.p09_subject(p uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare sub uuid;
begin
 select a.auth_user_id into strict sub from ccb_core.creator_accounts ca join ccb_core.app_accounts a on a.id=ca.owner_account_id where ca.participant_id=p and a.status='active';
 perform set_config('request.jwt.claim.sub',sub::text,true);
 perform ccb_private.lock_actor(p,true);
 if not ccb_private.p09_owner(p) then raise insufficient_privilege;end if;
 return sub;
end $$;
create function ccb_private.p09_slot(label text) returns uuid language sql stable security definer set search_path='' as $$
 select participant_id from ccb_core.creator_accounts where public_ccb_id=label and label ~ '^ccb-demo-creator0[1-4]$'
$$;
create function ccb_private.p09_queue(p uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare c ccb_private.instagram_connections%rowtype;j uuid;
begin
 perform ccb_private.lock_actor(p,true);
 if not ccb_private.p09_owner(p) then raise insufficient_privilege;end if;
 select x.* into strict c from ccb_private.instagram_accounts a join ccb_private.instagram_connections x on x.instagram_account_id=a.id
 where a.creator_participant_id=p and a.state='connected' and x.state='connected' and x.revoked_at is null and x.expires_at>now() for update of x;
 select id into j from ccb_private.background_jobs where job_type='p09-sync' and work_ref=c.id and work_version=c.generation
 and state in ('pending','claimed','running','retry-scheduled') limit 1;
 if j is not null then return j;end if;
 insert into ccb_private.background_jobs(job_type,work_ref,work_version,dedupe_key,payload_version,safe_payload,available_at,state,max_attempts)
 values('p09-sync',c.id,c.generation,c.id::text||':'||floor(extract(epoch from now())/900)::text,'1','{}',now(),'pending',6)
 on conflict(job_type,dedupe_key) do update set updated_at=ccb_private.background_jobs.updated_at returning id into j;
 return j;
end $$;
create function ccb_private.p09_retire(x uuid) returns text language plpgsql set search_path='' as $$
declare ref text;
begin
 update ccb_private.instagram_connections set state='revoked',revoked_at=now(),revision=revision+1 where id=x and revoked_at is null;
 update ccb_private.instagram_credential_refs set retired_at=now() where connection_id=x and retired_at is null returning encrypted_secret_ref into ref;
 update ccb_private.background_jobs set state='cancelled',worker_id=null,lease_until=null,updated_at=now()
 where job_type='p09-sync' and work_ref=x and state in ('pending','running','retry-scheduled','claimed');
 update ccb_private.instagram_sync_runs set status='revoked',finished_at=now() where job_id in (select id from ccb_private.background_jobs where job_type='p09-sync' and work_ref=x) and finished_at is null;
 return ref;
end $$;
create function ccb_private.p09_bind(p uuid,app text,external_id text,kind text,handle text,ref text,expiry timestamptz,attempt text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a ccb_private.instagram_accounts%rowtype;old uuid;x uuid;g bigint;prior text;
begin
 perform ccb_private.p09_subject(p);
 if app!~'^[0-9]+$' or external_id!~'^[0-9]+$' or kind not in ('BUSINESS','MEDIA_CREATOR','CREATOR') or expiry<=now() or ref!~'^[a-f0-9]{64}$' then raise exception 'invalid evidence';end if;
 if attempt is not null then
  update ccb_private.instagram_oauth_attempts set generation=1 where creator_participant_id=p and state_hash=attempt and consumed_at is not null and generation is null and expires_at>now();
  if not found then raise insufficient_privilege;end if;
 elsif not exists(select 1 from ccb_core.creator_accounts where participant_id=p and public_ccb_id ~ '^ccb-demo-creator0[1-4]$') then raise insufficient_privilege;end if;
 insert into ccb_private.instagram_accounts(creator_participant_id,provider,provider_identity_namespace,external_account_id,state)
 values(p,'instagram','instagram-login:'||app,external_id,'pending') on conflict do nothing;
 select * into strict a from ccb_private.instagram_accounts where provider='instagram' and provider_identity_namespace='instagram-login:'||app and external_account_id=external_id for update;
 if a.creator_participant_id<>p then raise insufficient_privilege;end if;
 select id into old from ccb_private.instagram_connections where instagram_account_id=a.id and revoked_at is null and state='connected' for update;
 if attempt is null and old is null and a.state<>'pending' then raise insufficient_privilege;end if;
 if old is not null then
  if attempt is null then return jsonb_build_object('job',ccb_private.p09_queue(p),'prior',ref);end if;
  if exists(select 1 from ccb_private.instagram_credential_refs where connection_id=old and encrypted_secret_ref=ref and retired_at is null) then return jsonb_build_object('job',ccb_private.p09_queue(p));end if;
  prior:=ccb_private.p09_retire(old);
 end if;
 update ccb_private.instagram_accounts set account_type=kind,username=handle,state='connected',profile_observed_at=now(),updated_at=now() where id=a.id;
 select coalesce(max(generation),0)+1 into g from ccb_private.instagram_connections where instagram_account_id=a.id;
 insert into ccb_private.instagram_connections(instagram_account_id,oauth_route,app_environment,provider_app_ref,state,granted_scopes,generation,connected_at,expires_at,last_verified_at)
 values(a.id,'instagram-login','internal_test',app,'connected',array['instagram_business_basic','instagram_business_manage_insights'],g,now(),expiry,now()) returning id into x;
 insert into ccb_private.instagram_credential_refs(connection_id,encrypted_secret_ref,credential_version,expires_at) values(x,ref,1,expiry);
 delete from ccb_private.analytics_feature_cache where account_id=a.id;
 return jsonb_build_object('job',ccb_private.p09_queue(p),'prior',prior);
end $$;
create function ccb_private.p09_disconnect(p uuid,x uuid) returns text language plpgsql security definer set search_path='' as $$
declare a uuid;ref text;
begin
 perform ccb_private.lock_actor(p,false);
 select i.id into strict a from ccb_private.instagram_accounts i join ccb_private.instagram_connections c on c.instagram_account_id=i.id
 where c.id=x and i.creator_participant_id=p and c.revoked_at is null and ccb_private.is_current_member(p) for update of i,c;
 ref:=ccb_private.p09_retire(x);
 update ccb_private.instagram_accounts set state='disconnected',username=null,display_name=null,updated_at=now() where id=a;
 update ccb_private.instagram_oauth_attempts set generation=-1,consumed_at=now() where creator_participant_id=p and generation is null;
 update ccb_private.verified_media_associations set revoked_at=now() where account_id=a and revoked_at is null;
 delete from ccb_private.analytics_feature_cache where account_id=a;
 return ref;
end $$;
-- Owner-initiated erasure of synced analytics. Preserve business rows and
-- authored plans, keeping only opaque link keys needed by their foreign keys.
create function ccb_private.p09_erase(p uuid,x uuid) returns text language plpgsql security definer set search_path='' as $$
declare aid uuid;ref text;
begin
 ref:=ccb_private.p09_disconnect(p,x);
 select instagram_account_id into strict aid from ccb_private.instagram_connections where id=x;
 update ccb_private.growth_goals set baseline_observation_id=null,baseline_value=null,baseline_day=null,status='archived' where instagram_account_id=aid;
 delete from ccb_private.account_observations where account_id=aid;
 delete from ccb_private.activity_values where dataset_id in (select id from ccb_private.activity_datasets where account_id=aid);
 delete from ccb_private.activity_datasets where account_id=aid;
 delete from ccb_private.audience_categories where dataset_id in (select id from ccb_private.audience_datasets where account_id=aid);
 delete from ccb_private.audience_datasets where account_id=aid;
 delete from ccb_private.media_metric_values where observation_set_id in (select id from ccb_private.media_observation_sets where account_id=aid);
 delete from ccb_private.media_observation_sets where account_id=aid;
 delete from ccb_private.publishing_coverage where account_id=aid;
 delete from ccb_private.metric_response_batches where account_id=aid;
 delete from ccb_private.instagram_sync_checkpoints where account_id=aid;
 delete from ccb_private.analytics_compute_status where account_id=aid;
 delete from ccb_private.analytics_source_versions where account_id=aid;
 update ccb_private.instagram_media set external_media_id='erased-'||id::text,title=null,caption=null,format='unknown',provider_product_type=null,published_at=null,permalink=null,duration_seconds=null,duration_source=null,state='erased' where account_id=aid;
 update ccb_private.instagram_accounts set state='erased',account_type=null,reporting_zone=null,profile_observed_at=null where id=aid;
 return ref;
end $$;
revoke all on function ccb_private.p09_erase(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p09_erase(uuid,uuid) to ccb_p02_profile;
revoke all on function ccb_private.p09_owner(uuid),ccb_private.p09_subject(uuid),ccb_private.p09_retire(uuid) from public,anon,authenticated,service_role;

revoke all on function ccb_private.p09_start(uuid,text,text),ccb_private.p09_consume(text,text),ccb_private.p09_queue(uuid),ccb_private.p09_disconnect(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p09_start(uuid,text,text),ccb_private.p09_consume(text,text),ccb_private.p09_queue(uuid),ccb_private.p09_disconnect(uuid,uuid) to ccb_p02_profile;
revoke all on function ccb_private.p09_slot(text),ccb_private.p09_bind(uuid,text,text,text,text,text,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p09_slot(text),ccb_private.p09_bind(uuid,text,text,text,text,text,timestamptz,text) to ccb_p09_worker;
