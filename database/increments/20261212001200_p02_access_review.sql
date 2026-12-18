-- Applicant and reviewer use distinct projections. Reviewer authority is checked on every operation.
create function ccb_private.p02_access_list(review boolean) returns table(request_id uuid,organization_id uuid, business_name text,status text,revision bigint,description text,reason text,explanation text)
language plpgsql stable security definer set search_path='' as $$
begin
 if review and ccb_private.current_admin_permission('access.review') is null then raise insufficient_privilege; end if;
 return query select r.id,r.organization_id,r.business_name,r.status,r.revision,r.description,r.reason,d.applicant_explanation from ccb_private.organization_access_requests r left join ccb_private.access_request_decisions d on d.request_id=r.id and d.revision=r.revision where review or r.applicant_account_id=ccb_private.current_account_id() order by r.updated_at desc,r.id limit 50;
end $$;

create function ccb_private.p02_request_access(org uuid, fields jsonb, operation uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; mail text; evidence uuid; req uuid;
begin
 actor:=ccb_private.lock_actor(org,false);
 if not exists(select 1 from ccb_core.organizations where participant_id=org and kind='brand') then raise insufficient_privilege;end if;
 select lower(u.email) into strict mail from auth.users u join ccb_core.app_accounts a on a.auth_user_id=u.id where a.id=actor and u.email_confirmed_at is not null;
 if mail is distinct from fields->>'email' or fields->>'consent' is distinct from 'true' then raise insufficient_privilege;end if;
 select id into req from ccb_private.organization_access_requests where applicant_account_id=actor and organization_id=org and status in ('pending','under-review','approved') order by created_at desc limit 1;
 if req is not null then return req;end if;
 select id into evidence from ccb_private.verified_email_evidence where account_id=actor and lower(email_snapshot)=mail and invalidated_at is null;
 -- A reserved internal identity is never mailbox or company evidence.
 if evidence is null and split_part(mail,'@',2)<>'example.com' and not exists(select 1 from auth.users u where u.id=auth.uid() and u.raw_app_meta_data ? 'ccb_provision_operation') then
 update ccb_private.verified_email_evidence set invalidated_at=now() where account_id=actor and invalidated_at is null;
 insert into ccb_private.verified_email_evidence(account_id,email_snapshot,normalized_host,verified_at,source_ref) values(actor,mail,split_part(mail,'@',2),now(),'supabase-auth-confirmed') returning id into evidence;
 end if;
 insert into ccb_private.organization_access_requests(applicant_account_id,organization_id,applicant_name,business_name,email_snapshot,verified_email_evidence_id,contact_number,industry_key,country_key,state_key,city,public_https_url,description,reason,consent,consent_version,consent_at,status)
 values(actor,org,fields->>'name',fields->>'business',mail,evidence,fields->>'phone',fields->>'industry',fields->>'country',fields->>'state',fields->>'city',nullif(fields->>'link',''),fields->>'description',fields->>'reason',true,'E01',now(),'pending') returning id into req;
 insert into ccb_private.access_request_decisions(request_id,revision,actor_account_id,operation_id,next_status) values(req,1,actor,operation,'pending');
 return req;
end $$;

create function ccb_private.p02_review_access(req uuid, expected bigint, decision text, explanation text, note text, operation uuid) returns void
language plpgsql security definer set search_path='' as $$
declare reviewer uuid; principal uuid; r ccb_private.organization_access_requests%rowtype;
begin
 reviewer:=ccb_private.current_account_id();
 select g.admin_id into principal from ccb_private.admin_permission_grants g join ccb_private.admin_principals p on p.id=g.admin_id where g.id=ccb_private.current_admin_permission('access.review') for share of g,p;
 if principal is null then raise insufficient_privilege;end if;
 select * into strict r from ccb_private.organization_access_requests where id=req for update;
 if r.applicant_account_id=reviewer or r.revision<>expected or not ((r.status in ('pending','under-review') and decision in ('approved','rejected')) or (r.status='approved' and decision='revoked')) or decision is null then raise insufficient_privilege;end if;
 if length(explanation) not between 1 and 1000 or length(note)>2000 then raise exception 'invalid decision';end if;
 if decision='approved' and not exists(select 1 from ccb_private.verified_email_evidence v join ccb_core.app_accounts a on a.id=v.account_id join auth.users u on u.id=a.auth_user_id join ccb_core.organization_memberships m on m.account_id=a.id join ccb_core.participants p on p.id=m.organization_id where v.id=r.verified_email_evidence_id and a.id=r.applicant_account_id and a.status='active' and m.status='active' and p.status='active' and p.id=r.organization_id and v.invalidated_at is null and lower(v.email_snapshot)=lower(r.email_snapshot) and lower(u.email)=lower(r.email_snapshot) and u.email_confirmed_at is not null and not (u.raw_app_meta_data ? 'ccb_provision_operation') for share of v,a,m,p) then raise insufficient_privilege;end if;
 update ccb_private.organization_access_requests set status=decision,revision=revision+1,updated_at=now() where id=req;
 insert into ccb_private.access_request_decisions(request_id,revision,actor_account_id,actor_admin_id,operation_id,previous_status,next_status,applicant_explanation,private_note) values(req,expected+1,reviewer,principal,operation,r.status,decision,explanation,note);
 if decision='approved' then
 insert into ccb_private.individual_access_grants(request_id,applicant_account_id,organization_id,email_evidence_id,email_snapshot,approved_decision_revision,status) values(req,r.applicant_account_id,r.organization_id,r.verified_email_evidence_id,r.email_snapshot,expected+1,'active');
 elsif decision='revoked' then update ccb_private.individual_access_grants set status='revoked',revoked_at=now() where request_id=req and status='active';end if;
end $$;
revoke all on function ccb_private.p02_access_list(boolean),ccb_private.p02_request_access(uuid,jsonb,uuid),ccb_private.p02_review_access(uuid,bigint,text,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function ccb_private.p02_access_list(boolean),ccb_private.p02_request_access(uuid,jsonb,uuid),ccb_private.p02_review_access(uuid,bigint,text,text,text,uuid) to ccb_p02_profile;
