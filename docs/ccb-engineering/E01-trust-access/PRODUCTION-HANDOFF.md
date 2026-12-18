# E01 handoff for DA01–DA10

## Local workspace boundary

The Creator–Brand application owns the development-only demo Admin workspace (`/demo-admin`) and same-origin browser repository. E05 moderation and E10 financial administration extend this local workspace. The review component calls a typed source for the queue, selected detail, commands and invalidation. The local source resolves the reviewer session and delegates to the existing request service. During production integration, the same contracts can be connected to authenticated server calls and database transactions. That integration belongs to a separate phase.

## Ownership and reconciliation

Design target is the existing single Supabase database after E01–E11. Resolve an authenticated human through the existing Supabase user and Creator session registry. Preserve Creator profile IDs, permanent public CCB identifiers, optional linked registration and existing customer-facing identifiers. Use the existing Admin identity and session policy as inputs to production design. Resolve the current Admin principal on the server for each authorized read and command. An Admin principal has its own namespace. Never identify an Admin by an applicant-supplied role.

Match B07 campaigns by immutable owner Brand ID. Keep an explicit bridge for the two legacy fixture names. Reconcile client_profiles, registration snapshots, receipt mappings and existing Brand campaign keys before attaching a production tenant. Client receipts and historical contacts do not establish control of an organization. Quarantine collisions, missing ownership and ambiguous historical name/email joins for human reconciliation. The domain list and fixture proof records are demonstration data. Do not import fixture accounts, grants or proof to production.

## Logical records

Names below describe the proposed grain for later reconciliation. UUID means an opaque immutable server-issued key. Timestamps are UTC timestamptz. Fields are required unless marked optional. Server timestamps, revisions and ownership columns are immutable to clients.

| Record | Fields and constraints | Relationships |
| --- | --- | --- |
| Auth identity (existing) | subject UUID PK, provider email text, verified email reference optional, active account state. Derive verification from the trusted provider's current matching email. | One human may have one existing Creator profile and many memberships. OAuth and password sign-in use the same identity resolver. |
| Creator/public identity (existing) | creator profile ID PK, user reference unique, public CCB identifier/handle unique within its namespace. Preserve existing registration allocation and lifecycle. | Public identifiers resolve public profiles, never workspace privileges. |
| Admin identity/session (existing) | admin_id existing key, server-managed credential version, session nonce hash, expiry and revocation under existing session policy. Future scoped permission for review. | One Admin can authorize many decisions. Auth and administrative actors remain distinguishable in the audit. |
| Brand organization | org_id UUID PK, display_name text 1–140, active boolean, legacy workspace mapping optional unique. | One organization has many members, requests and domain proofs. A typed display name cannot select an existing tenant. Provision a new isolated onboarding organization and first owner through a trusted transaction. |
| Membership | org_id + user_id composite unique, role owner/member, active boolean, created_at, changed_at, revision positive integer. | FKs to organization and auth subject. Preserve initial owner, guard the final active owner on future team changes. A membership links an identity to a tenant independently of access eligibility. |
| Domain evidence | evidence_id UUID PK, org_id FK, normalized ASCII domain, verification method, provider reference, checked_at, expires_at optional, revoked_at optional, policy_version integer. | Proof must bind the exact tenant and host. Recheck provider signature, binding, age and revocation. DNS/MX availability alone cannot prove company affiliation. Raw verification material restricted to the service. |
| Access request | request_id UUID PK, owner_id FK, org_id FK, applicant_name text 1–100, business_name 1–140, email_snapshot max 254, verified_email_ref optional, contact_number max 24 with 7–15 digits, industry key max 60, country key max 60, state key max 70, city 1–100, public_https_url optional max 512, description 1–1500, reason 1–1000, consent=true, consent version and timestamp, status enum, created_at, updated_at, revision positive integer. | Tenant and subject come from verified context, separate from the submitted business name. Save the current application on submission. A later verified-email binding must still match the immutable submitted address. Country/state pairing and industry are validated against the release taxonomy. |
| Decision history | request_id + revision unique, actor namespace + key, operation_id, previous_status optional only for submission, new_status, occurred_at, applicant_explanation max 1000, private_note optional max 1500. | Append-only FK to request and resolved actor. Keep private columns off all applicant grants. Support safe applicant response and withdrawal. |
| Individual exception | exception_id UUID PK (local request_id), request_id unique FK, subject_id, org_id, exact verified email, status active/revoked, source_decision_revision, granted_at, revoked_at optional. | Reference exact approved decision. One current applicable grant per subject/org/email. Historical approvals remain auditable. Composite consistency with request owner/tenant. |
| Operation receipt | actor namespace/key + operation_id unique, command fingerprint, result request_id/revision, created_at. | Bind normalized payload, target and expected revision. Same payload replay returns its receipt without another mutation. Conflicting payload fails. |
| Domain event / outbox | event_id UUID or deterministic request_id/revision, request_id FK, aggregate_revision, type enum, actor namespace/key, recipient subject, org_id, occurred_at. Outbox adds attempts, due_at, acknowledged_at optional. | Unique logical event. Keep addresses, phone, private notes, business description and moderation evidence out of payloads. Future consumers resolve permissible display context at delivery. |

## Access and RLS operation matrix

Enforce row policies with trusted auth identity plus a restricted server command boundary. Apply column grants/security-invoker projections for record types with private columns. A role with table-level SELECT would defeat column redaction. Check the same predicates for API, realtime, exports, file links and cache reads.

| Resource | Applicant / Creator | Brand member | Authorized Admin | Server |
| --- | --- | --- | --- | --- |
| Identity and membership | Read minimal self state | Read own applicable membership | Verification projection for assigned case | Provision/change, recheck status and ownership |
| Org-private campaigns, contacts, payments | Denied without current tenant access | Read/write only scoped tenant rows under the feature permission and current eligibility | Access reviewer role grants no general business access | Check tenant on all joins; deny obsolete session/cache |
| Requests | Submit, read own safe status, respond or withdraw by restricted command | Same self predicate. Other members have no access to the application | Page narrow queue, fetch selected details, act within allowed transition | Validate fields and consent, immutable subject/tenant, enforce revision and duplicates |
| Audit and private notes | Only public explanation, state and date for own request | Same | Read full authorized case history | Append only with command; no direct update/delete |
| Domain proof and grants | Computed self eligibility only | Applicable tenant/individual result | Review/approve/revoke by scoped command | Validate provider proof; insert/revoke grants atomically |
| Receipts and outbox | No direct access | No direct access | Case history via safe projection | Write receipt/event with mutation; restricted processing workers read/ack outbox |

## Transactions and concurrency

1. Derive subject from server session. Use provider-authenticated email semantics without rewriting mailbox aliases. Canonicalize host and lock the subject/tenant application context. Verify target and current membership/account. Resolve the operation key before checking the expected revision for a retry. Recheck authorization before returning a replay result.
2. New submission atomically stores the form, consent and submitted/pending audit revisions, one requested event and receipt. Enforce a partial unique active application for subject/tenant including approved while its exception remains active. Preserve previous rejected, withdrawn and revoked requests.
3. Review commands lock the request and verify expected revision/current state. Approval also locks current identity/verified address, tenant membership, proof/grant context. In one commit write status, immutable decision, scoped grant, receipt and outbox. Concurrent approve/reject/revoke uses ordered locks and optimistic revision comparison; retry serialization failures with the same key.
4. Revoke under the same lock family. Historical approval survives. Drop current access as of commit. Invalidate cached permissions on email/identity changes, membership/account suspension, proof expiry/revocation and organization closure. Use short-lived session-bound caches keyed by tenant and authorization revision. Re-evaluate every protected operation and subscription. Invalidate client views on sign-out and reconnect.
5. Use the outbox for E11 only after an authoritative commit. Deliver at least once, deduplicate by event/recipient/channel, enforce current recipient permission and persist retry checkpoints. E01 records events locally and sends no messages.

## Retrieval, protection and retention

- Unique membership (subject, org), request (subject, org, created_at desc, request_id), partial active-request uniqueness, unique grant (request), indexed grant (subject, org, verified_email, state). These support workspace evaluation, status and duplicate prevention.
- Queue reads use (status, updated_at desc, request_id) and a matching all-status order with bounded cursor pagination. Search indexed normalized applicant/business names after measuring volume and locale behavior. Use aggregate counts or a transactionally maintained status summary. Read sensitive detail by request_id only after authorization. Decision/receipt/event indexes support chronological audit, replay and outbox dispatch.
- Apply origin/CSRF protection, session rotation, verified identity binding, bounded payloads, safe links, consent versioning, per-subject/IP/tenant submission throttles, escalating human verification and abuse monitoring. Use uniform unauthenticated outcomes to protect account enumeration. Record aggregate abuse signals and safe reason codes. Exclude form payloads, secrets and private notes from routine logs.
- Minimize retention of contact details and private notes. Define policy windows and legal holds with the data owner before deployment. Separate eligibility records from optional contact data so deletion/anonymization can preserve required audit integrity. Restrict staff reads and log privileged access. Never store uploaded identity documents, payment data or external media here.
- Reconcile current production schema, RLS, grants, tenant ownership, session revocation, indexes, public-ID allocations and provider evidence before migration design. Run backfill dry-runs and transactional isolation tests on a controlled copy. Live schema and provider behavior have not been assumed or modified.



## E12 integration

Local E12 extends the shared participant contracts to Agent organizations. See [E12 implementation](../E12-participants/README.md) and [the generalized production handoff](../E12-participants/PRODUCTION-HANDOFF.md) for ownership, recipient eligibility, legacy relationships and verification.

## E11 notification integration

Committed source evidence can feed E11 using typed resource and ownership references. Co-commit the permanent source transition, idempotent receipt and publication intent, then recheck current source access independently at the notification boundary. [E11 transactional outbox and notification handoff](../E11-notifications/PRODUCTION-HANDOFF.md)

