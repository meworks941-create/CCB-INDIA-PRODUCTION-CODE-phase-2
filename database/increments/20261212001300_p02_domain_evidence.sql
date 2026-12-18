-- Extend the installed eligibility predicate with current organization-specific proof.
create or replace function ccb_private.can_enter_workspace(p_participant uuid) returns boolean language sql stable security definer set search_path='' as $$
 select ccb_private.is_current_member(p_participant) and exists(select 1 from ccb_core.participants p where p.id=p_participant and (p.kind='creator' or (
 exists(select 1 from ccb_private.deployment_state d where d.singleton and d.environment_key='internal_test' and d.demo_access_enabled)
 and exists(select 1 from ccb_private.internal_test_grants g where g.account_id=(select ccb_private.current_account_id()) and g.participant_id=p.id and g.permission_key='workspace.eligibility' and g.environment_key='internal_test' and g.revoked_at is null and g.granted_at<=statement_timestamp() and g.expires_at>statement_timestamp())) or (p.kind='brand' and exists(
 select 1 from ccb_core.app_accounts a join auth.users u on u.id=a.auth_user_id
 join ccb_private.organization_domain_evidence d on d.organization_id=p.id and d.normalized_ascii_domain=lower(split_part(u.email,'@',2))
 where a.id=ccb_private.current_account_id() and u.email_confirmed_at is not null and not(coalesce(u.raw_app_meta_data,'{}'::jsonb) ? 'ccb_provision_operation')
 and d.revoked_at is null and d.checked_at<=statement_timestamp() and (d.expires_at is null or d.expires_at>statement_timestamp())
 and length(btrim(d.method))>0 and length(btrim(d.provider_reference))>0
 and d.normalized_ascii_domain not in ('example.com','gmail.com','googlemail.com','yahoo.com','yahoo.co.in','outlook.com','hotmail.com','live.com','icloud.com','aol.com','proton.me','protonmail.com','rediffmail.com')
 and d.normalized_ascii_domain !~ '(^|\.)(mailinator|guerrillamail|10minutemail|yopmail|tempmail)\.com$')) or (p.kind='brand' and exists(
 select 1 from ccb_private.individual_access_grants g join ccb_private.organization_access_requests ar on ar.id=g.request_id join ccb_private.access_request_decisions ad on ad.request_id=g.request_id and ad.revision=g.approved_decision_revision join ccb_private.verified_email_evidence ve on ve.id=g.email_evidence_id join ccb_core.app_accounts a on a.id=g.applicant_account_id join auth.users u on u.id=a.auth_user_id
 where g.organization_id=p.id and g.applicant_account_id=(select ccb_private.current_account_id()) and g.status='active' and g.revoked_at is null and ar.status='approved' and ad.next_status='approved' and ve.invalidated_at is null and u.email_confirmed_at is not null and lower(u.email)=lower(ve.email_snapshot) and lower(g.email_snapshot)=lower(ve.email_snapshot)))) )
$$;
-- Writes now use the owner-checked private P02 command only.
revoke execute on function ccb_api.save_professional_profile(uuid,text,text,text,bigint) from authenticated,ccb_workspace_runtime;
