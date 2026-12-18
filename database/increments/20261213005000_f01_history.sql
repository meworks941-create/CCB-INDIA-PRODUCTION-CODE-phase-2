-- Store prior owner-authored settings only. No provider observations or identity snapshots.
create table ccb_private.report_setting_revisions(
 settings_id uuid not null references ccb_private.campaign_report_settings on delete cascade,
 revision bigint not null, objective text not null, minimum_target bigint, date_filter daterange,
 superseded_at timestamptz not null default now(), primary key(settings_id,revision));
alter table ccb_private.report_setting_revisions enable row level security;
revoke all on ccb_private.report_setting_revisions from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile;
create function ccb_private.f01_prior_settings() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into ccb_private.report_setting_revisions(settings_id,revision,objective,minimum_target,date_filter)
 values(old.id,old.revision,old.selected_metrics[1],old.minimum_target,old.date_filter);
 return new;
end$$;
create trigger f01_prior_settings before update of revision on ccb_private.campaign_report_settings for each row when(old.revision<>new.revision) execute function ccb_private.f01_prior_settings();
create function ccb_private.f01_history(p uuid,ref uuid,creator boolean,n int) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
begin
 if creator is null or n is null or n not between 0 and 10000 or not coalesce(workspace_test_access(p) and is_current_member(p) and can_enter_workspace(p),false) then raise insufficient_privilege;end if;
 if creator then
  if p10_active(p) is null or not exists(select from collaborations where id=ref and creator_participant_id=p and source_kind='platform') then raise insufficient_privilege;end if;
 elsif not exists(select from campaigns where id=ref and owner_participant_id=p) then raise insufficient_privilege;end if;
 return to_jsonb(array(select jsonb_build_object('version',r.revision,'objective',r.objective,'minimum',r.minimum_target,'from',lower(r.date_filter),'through',upper(r.date_filter)-1,'replaced',r.superseded_at)
 from campaign_report_settings s join report_setting_revisions r on r.settings_id=s.id where s.owner_id=p and
 case when creator then s.collaboration_id=ref else s.campaign_id=ref end order by r.revision desc limit 11 offset n));
end$$;
revoke all on function ccb_private.f01_prior_settings(),ccb_private.f01_history(uuid,uuid,boolean,int) from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile;
grant execute on function ccb_private.f01_history(uuid,uuid,boolean,int) to ccb_workspace_runtime;
do $patch$
declare src text:=pg_get_functiondef('ccb_private.p10_save(uuid,text,uuid,bigint,jsonb,uuid)'::regprocedure);changed text;
begin
 changed:=replace(src,$old$elsif cmd='target' then$old$,$new$elsif cmd='retire-target' then
  update ccb_private.improvement_targets set active=false,revision=revision+1 where id=target and revision=expected and owner_id=p and account_id=aid and active returning id into result;
 elsif cmd='target' then$new$);
 if src=changed then raise exception 'target write contract';end if;
 execute changed;
 src:=pg_get_functiondef('ccb_private.p10_read(uuid)'::regprocedure);
 changed:=replace(src,'select id,target_definition as label','select id,revision,target_definition as label');
 if src=changed then raise exception 'target read contract';end if;
 execute changed;
end$patch$;
