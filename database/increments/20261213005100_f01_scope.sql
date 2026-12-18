-- Versioned deliverable instructions, optional case evidence and authenticated navigation.
alter table ccb_private.delivery_amendments
 add column prior_requirements text, add column next_requirements text,
 alter column proposed_date drop not null,
 add constraint amendment_content check(proposed_date is not null or next_requirements is not null),
 add constraint amendment_instructions check(next_requirements is null or length(btrim(next_requirements)) between 1 and 2000);

do $patch$
declare src text;changed text;
begin
 src:=pg_get_functiondef('ccb_private.f01_read(uuid,text,uuid,integer,boolean)'::regprocedure);
 changed:=replace(src,$a$'title',title,'day',due_date$a$,$b$'title',title,'day',due_date,'requirements',requirements,'revision',revision$b$);
 if changed=src then raise exception 'amendment units';end if;
 src:=changed;
 changed:=replace(src,$a$'title',d.title,'prior',a.prior_date$a$,$b$'title',d.title,'previous',a.prior_requirements,'instructions',a.next_requirements,'prior',a.prior_date$b$);
 if changed=src then raise exception 'amendment history';end if;
 execute changed;
 src:=pg_get_functiondef('ccb_private.f01_write(uuid,text,uuid,uuid,bigint,text,jsonb,uuid)'::regprocedure);
 changed:=replace(src,$a$day_:=(v->>'day')::date;
   select * into strict d$a$,$b$day_:=nullif(v->>'day','')::date;
   select * into strict d$b$);
 if changed=src then raise exception 'amendment date';end if;
 src:=changed;
 changed:=replace(src,$a$if day_ is not distinct from d.due_date or day_<(now() at time zone 'Asia/Kolkata')::date then raise exception 'invalid date';end if;
   insert into delivery_amendments(id,agreement_id$a$,$b$if (v-array['day','body','unit','instructions','unitRevision'])<>'{}'::jsonb then raise exception 'unsupported change';end if;
   if v?'unitRevision' and (v->>'unitRevision')::bigint is distinct from d.revision then raise exception 'stale unit';end if;
   if v?'instructions' and (not v?'unitRevision' or nullif(btrim(v->>'instructions'),'') is null or d.requirements=btrim(v->>'instructions')) then raise exception 'invalid instructions';end if;
   day_:=coalesce(day_,d.due_date);
   if (day_ is not distinct from d.due_date and not v?'instructions') or (day_ is distinct from d.due_date and day_<(now() at time zone 'Asia/Kolkata')::date) then raise exception 'invalid date';end if;
   insert into delivery_amendments(prior_requirements,next_requirements,id,agreement_id$b$);
 if changed=src then raise exception 'amendment fields';end if;
 src:=changed;
 changed:=replace(src,'values(id_,ag.id,d.id,rev+1',$q$values(case when v?'instructions' then d.requirements end,btrim(v->>'instructions'),id_,ag.id,d.id,rev+1$q$);
 if changed=src then raise exception 'amendment values';end if;
 src:=changed;
 changed:=replace(src,'if a.proposed_date<','if a.proposed_date is distinct from a.prior_date and a.proposed_date<');
 if changed=src then raise exception 'amendment expiry';end if;
 src:=changed;
 changed:=replace(src,'set due_date=a.proposed_date,revision=revision+1 where id=a.unit_id','set due_date=a.proposed_date,requirements=coalesce(a.next_requirements,requirements),revision=revision+1 where (a.next_requirements is null or requirements=a.prior_requirements) and id=a.unit_id');
 if changed=src then raise exception 'amendment acceptance';end if;
 src:=changed;
 changed:=replace(src,'where deliverable_id=a.unit_id and state=', 'where a.proposed_date is distinct from a.prior_date and deliverable_id=a.unit_id and state=');
 if changed=src then raise exception 'amendment commitment';end if;
 execute changed;
end$patch$;

-- The submitted excerpt is the sole external material visible through audited inspection.
create function ccb_private.f01_attach(p uuid,c uuid,expected bigint,note uuid,ver bigint,op uuid) returns uuid language plpgsql security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare ac uuid:=lock_actor(p,true);w moderation_cases%rowtype;t professional_notes%rowtype;d text;receipt operation_receipts%rowtype;item uuid;
begin
 select * into strict w from moderation_cases where id=c and reporter_account_id=ac and reporter_participant_id=p for update;
 if op is null or not coalesce(workspace_test_access(p) and p09_owner(p),false) then raise insufficient_privilege; end if;
 d:=command_digest(jsonb_build_array(p,c,expected,note,ver));
 select * into receipt from operation_receipts where actor_account_id=ac and operation_id=op;
 if found then
  if receipt.command_type<>'external-evidence' or receipt.normalized_payload_fingerprint<>d then raise exception 'operation reused';end if;
  return receipt.result_ref;
 end if;
 if w.revision is distinct from expected or w.status not in ('submitted','needs-information') then raise exception 'case unavailable';end if;
 select * into strict t from professional_notes where id=note and owner_id=p and revision=ver and not archived and kind='external-feedback' for update;
 if not f01_allowed(p,'external-feedback',t.collaboration_id) or nullif(btrim(t.body),'') is null then raise insufficient_privilege;end if;
 select id into item from moderation_case_evidence where case_id=c and source_kind='external-feedback' and source_ref=t.id and source_revision=t.revision;
 if not found then
  insert into moderation_case_evidence(case_id,source_kind,source_ref,fact_summary,selected_excerpt,captured_at,source_revision,integrity_reference)
  values(c,'external-feedback',t.id,'Self-reported external feedback · unverified · '||t.dated||' · '||t.title,t.body,clock_timestamp(),t.revision,command_digest(jsonb_build_array(d,t.title,t.dated,t.body))) returning id into item;
 end if;
 insert into operation_receipts(actor_account_id,operation_id,command_type,target_ref,normalized_payload_fingerprint,result_ref,result_revision) values(ac,op,'external-evidence',c,d,item,w.revision);
 return item;
end$$;
create function ccb_private.f01_case_notes(p uuid,c uuid,n int) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
declare ac uuid:=current_account_id();w moderation_cases%rowtype;
begin
 if n is null or n not between 0 and 10000 or not coalesce(workspace_test_access(p) and p09_owner(p),false) then raise insufficient_privilege; end if;
 select * into strict w from moderation_cases where id=c and reporter_account_id=ac and reporter_participant_id=p;
 return jsonb_build_object('shared',array(select fact_summary from moderation_case_evidence where case_id=c and source_kind='external-feedback' order by captured_at desc limit 20),
 'available',array(select jsonb_build_object('id',t.id,'revision',t.revision,'title',t.title,'day',t.dated,'body',t.body)
 from professional_notes t where t.owner_id=p and t.kind='external-feedback' and not t.archived and w.status in ('submitted','needs-information')
 and not exists(select from moderation_case_evidence e where e.case_id=c and e.source_kind='external-feedback' and e.source_ref=t.id and e.source_revision=t.revision)
 order by t.dated desc,t.id limit 11 offset n));
end$$;
create function ccb_private.f01_notice_thread(p uuid,item uuid,seq bigint) returns uuid language sql stable security definer set search_path=pg_catalog,ccb_private,pg_temp as $$
 select t.relationship_id from notifications n join conversations t on n.source_ref=t.id
 where n.id=item and n.scope_id=p15_current(p) and n.sort_sequence=seq and n.destination_key='Messages' and n.kind='message-received'
 and p15_visible(n,n.scope_id) and can_read_conversation(t.id,p)
$$;
revoke all on function ccb_private.f01_attach(uuid,uuid,bigint,uuid,bigint,uuid),ccb_private.f01_case_notes(uuid,uuid,int),ccb_private.f01_notice_thread(uuid,uuid,bigint) from public,anon,authenticated,service_role,ccb_workspace_runtime,ccb_p02_profile;
grant execute on function ccb_private.f01_attach(uuid,uuid,bigint,uuid,bigint,uuid),ccb_private.f01_notice_thread(uuid,uuid,bigint) to ccb_p02_profile;
grant execute on function ccb_private.f01_case_notes(uuid,uuid,int) to ccb_workspace_runtime;

