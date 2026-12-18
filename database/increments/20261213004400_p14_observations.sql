-- Internal observations only. No vendor provisioning, payout or split initiation.
do $$begin
 if ccb_private.p12_merchant() is null or ccb_private.p14_service() is null then raise insufficient_privilege;end if;
end$$;
create unique index p14_once_settled on ccb_private.settlement_allocations(split_instruction_id) where provider_line_ref='ccb-controlled-full';
create index p14_settlement_ref on ccb_private.settlement_observations(merchant_scope_id,provider_settlement_ref);

-- Keep the installed collection and refund handler private behind one restricted worker capability.
alter function ccb_private.p14_evidence(jsonb,text) rename to p14_collection;
revoke all on function ccb_private.p14_collection(jsonb,text) from ccb_p14_controlled;
create function ccb_private.p14_evidence(v jsonb,digest text) returns text language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare m uuid:=p12_merchant(); svc uuid:=p14_service(); k text:=v->>'kind'; ref text:=v->>'payment'; event_ref text:=v->>'event';
 amount bigint:=(v->>'amount')::bigint; e uuid; s split_instructions%rowtype; creator uuid; a campaign_allocation_heads%rowtype;
 h payment_refund_heads%rowtype; src uuid; j uuid:=gen_random_uuid(); effect uuid; payable uuid; clearing uuid;
begin
 if k not in ('split','settlement') or v->>'verified' is distinct from 'true' or v->>'currency' is distinct from 'INR' then
  if k='refund' and not exists(select from provider_refund_intents where merchant_scope_id=m and merchant_refund_ref=v->>'reference') then
   return p14_collection(jsonb_set(v,'{verified}','false'),digest);
  end if;
  return p14_collection(v,digest);
 end if;
 if m is null or svc is null or v->>'merchant' is distinct from 'ccb-controlled-v1' or v->>'environment' is distinct from 'internal_test'
 or ref is null or event_ref is null or amount is null or amount<0 then raise insufficient_privilege;end if;
 insert into provider_evidence(merchant_scope_id,evidence_kind,endpoint_or_webhook_type,api_version,provider_event_ref,raw_digest,signature_outcome,verification_outcome,received_at,normalized_at)
 values(m,'fictional',k,'2025-01-01',event_ref,digest,'valid','fixture',now(),now()) on conflict do nothing returning id into e;
 if e is null then
  if exists(select from provider_evidence where merchant_scope_id=m and raw_digest=digest and provider_event_ref=event_ref) then return 'duplicate';end if;
  perform p14_case(m,'delivery-conflict-'||digest,null,null);return 'review';
 end if;
 select i.* into s from split_instructions i join creator_vendor_bindings b on b.id=i.vendor_binding_id
 join campaign_payment_obligations o on o.id=i.obligation_id and o.creator_participant_id=b.creator_participant_id
 join provider_operations z on z.id=i.provider_operation_id and z.merchant_scope_id=b.merchant_scope_id
 join collection_applications c on c.collection_id=i.applied_collection_id and c.campaign_obligation_id=o.id and c.application_state='applied'
 join verified_collections vc on vc.id=c.collection_id and vc.merchant_scope_id=b.merchant_scope_id
 where b.merchant_scope_id=m and b.effective_at<=now() and b.revoked_at is null and b.eligibility_state='eligible' and b.verification_state='verified'
 and b.provider_vendor_ref=v->>'vendor' and b.creator_participant_id::text=v->>'beneficiary' and o.payer_participant_id::text=v->>'owner'
 and o.id::text=v->>'obligation' and i.applied_collection_id::text=v->>'collection' and i.provider_split_ref=v->>'split'
 and z.merchant_operation_ref=v->>'reference' and z.kind='split' for update of i for share of b;
 if not found or s.amount_minor<>amount or v->>'status' is distinct from 'success' then
  perform p14_case(e,k||'-discrepancy',s.amount_minor,amount);return 'review';
 end if;
 creator:=(v->>'beneficiary')::uuid;
 select * into strict a from campaign_allocation_heads where applied_collection_id=s.applied_collection_id and obligation_id=s.obligation_id for update;
 select * into strict h from payment_refund_heads where collection_id=s.applied_collection_id for update;
 if a.recognized_creator_minor<>amount or h.reserved_minor<>0 or h.verified_refunded_minor<>0 or a.reversed_creator_minor<>0 then
  perform p14_case(e,k||'-refund-conflict',a.recognized_creator_minor,amount);return 'review';
 end if;
 if k='split' then
  if ref<>s.provider_split_ref then perform p14_case(e,'split-discrepancy',s.amount_minor,amount);return 'review';end if;
  if s.state in ('confirmed','settled') then return 'duplicate';end if;
  if s.state<>'submitted' then perform p14_case(e,'split-state',s.amount_minor,amount);return 'review';end if;
  insert into split_observations(instruction_id,evidence_id,provider_state,observed_amount_minor,observed_at) values(s.id,e,'confirmed',amount,now());
  update split_instructions set state='confirmed',revision=revision+1 where id=s.id;
  perform p14_event('split-confirmed',s.id,e,null,svc);
  return 'confirmed';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(m::text||ref,0));
 if exists(select from settlement_observations t join settlement_allocations l on l.settlement_observation_id=t.id
  where t.merchant_scope_id=m and t.provider_settlement_ref=ref and l.split_instruction_id=s.id and l.amount_minor=amount) then return 'duplicate';end if;
 if s.state<>'confirmed' or a.settled_minor<>0 or not exists(select from split_observations where instruction_id=s.id and provider_state='confirmed' and observed_amount_minor=amount)
 or exists(select from settlement_observations where merchant_scope_id=m and provider_settlement_ref=ref) then
  perform p14_case(e,'settlement-discrepancy',s.amount_minor,amount);return 'review';end if;
 insert into settlement_observations(merchant_scope_id,provider_settlement_ref,vendor_binding_id,evidence_id,state,amount_minor,currency)
 values(m,ref,s.vendor_binding_id,e,'verified',amount,'INR') returning id into src;
 select id into strict payable from finance_ledger_accounts where merchant_scope_id=m and account_code='creator-payable' and owner_participant_id=creator and currency='INR';
 select id into strict clearing from finance_ledger_accounts where merchant_scope_id=m and account_code='provider-clearing' and owner_participant_id is null and currency='INR';
 insert into financial_effect_receipts(merchant_scope_id,effect_kind,canonical_source_ref,fingerprint,journal_transaction_id)
 values(m,k,s.id,command_digest(jsonb_build_array(src,k,amount,creator)),j) returning id into effect;
 insert into finance_journal_transactions(id,merchant_scope_id,currency,effect_receipt_id,source_kind,source_ref,policy_version,service_id,posting_state)
 values(j,m,'INR',effect,k,src,s.policy_version,svc,'posted');
 insert into finance_journal_entries(transaction_id,merchant_scope_id,line_no,ledger_account_id,signed_minor,currency,owner_participant_id)
 values(j,m,1,payable,amount,'INR',creator),(j,m,2,clearing,-amount,'INR',null);
 insert into settlement_allocations(settlement_observation_id,split_instruction_id,provider_line_ref,amount_minor,journal_transaction_id)
 values(src,s.id,'ccb-controlled-full',amount,j);
 update split_instructions set state='settled',revision=revision+1 where id=s.id;
 update campaign_allocation_heads set settled_minor=amount,revision=revision+1,updated_at=now() where obligation_id=s.obligation_id;
 update financial_party_summaries set settled_minor=settled_minor+amount,revision=revision+1,updated_at=now()
 where merchant_scope_id=m and currency='INR' and participant_id=creator and purpose='earnings';
 if not found then raise exception 'missing earnings summary';end if;
 insert into financial_period_summaries as ps(merchant_scope_id,currency,purpose,period_kind,bucket_start,settled_minor)
 values(m,'INR','campaign','month',date_trunc('month',now() at time zone 'UTC')::date,amount)
 on conflict(merchant_scope_id,currency,purpose,period_kind,bucket_start,owner_ref) do update set
 settled_minor=ps.settled_minor+amount,revision=ps.revision+1,updated_at=now();
 insert into financial_history_items(participant_id,visibility_kind,source_kind,source_ref,occurred_at,safe_status,amount_minor,currency)
 values(creator,'owner',k,src,now(),'verified settlement',amount,'INR');
 perform p14_event(k,src,effect,null,svc);
 return 'settled';
end$$;
revoke all on function ccb_private.p14_evidence(jsonb,text) from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile,ccb_finance_runtime;
grant execute on function ccb_private.p14_evidence(jsonb,text) to ccb_p14_controlled;

-- Export the same safe, bounded transaction projection only. Require both rights and retain an audit record.
create function ccb_private.p14_export() returns jsonb language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare g uuid:=current_admin_permission('finance.export'); actor uuid; rows_ jsonb; result uuid;
begin
 if g is null or current_admin_permission('finance.inspect') is null or p12_merchant() is null then raise insufficient_privilege;end if;
 select admin_id into strict actor from admin_permission_grants where id=g and revoked_at is null for share;
 rows_:=p14_admin()->'transactions';
 insert into financial_export_requests(actor_admin_id,permission_grant_id,purpose,filters_digest,row_limit,state,completed_at,row_count)
 values(actor,g,'internal-collection-review',command_digest('["collections",50]'),50,'completed',now(),jsonb_array_length(rows_)) returning id into result;
 insert into financial_audit_events(actor_account_id,actor_admin_id,grant_ref,operation_ref,source_ref,action,outcome,safe_details,occurred_at)
 values(current_account_id(),actor,g,result,result,'export','completed',jsonb_build_object('count',jsonb_array_length(rows_)),now());
 return rows_;
end$$;
revoke all on function ccb_private.p14_export() from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_finance_runtime,ccb_p14_controlled;
grant execute on function ccb_private.p14_export() to ccb_p02_profile;

