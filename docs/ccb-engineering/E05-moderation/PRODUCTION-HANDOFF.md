# E05 handoff for DA01–DA10

## Canonical data

Use the existing single Supabase PostgreSQL database and canonical E01 accounts/organizations, E02 relationships, E03 messages, E04 reviews and B10/B11 collaborations. Model each typed target with referential integrity to its authoritative record. Use a checked discriminated union or supported typed references with a database-enforced exactly-one-target constraint. Revalidate correlation between any message and its conversation and between a review and its completion evidence.

- **Report.** Immutable ID and separate safe, unpredictable reference, reporter side and participant ID, submitting user, typed target, target party, category, explanation, UTC submission timestamp, state, monotonic revision, optional assignee, optional active request and safe resolution. Organization members share the reporting party. Actual member attribution remains internal.
- **Evidence.** Case ID, source kind and exact source ID, minimum factual description, optional source timestamp and selected literal excerpt, capture time and future integrity/version reference. Bound cardinality per target. Source records remain independent.
- **Operations and audit.** Case ID, actor ID, operation identity, action, expected revision, authoritative timestamp and typed payload. Case notes, responses, information requests and decisions preserve their original text inside case-scoped data. Generic events omit it. Evidence opening records actor, case, operation, time and revision without adding sensitive text. Separate role, routing and display fields.
- **Decision.** Immutable operation/decision reference, actor, case, type, factual reason, optional internal note, safe notice, time and revision. A future appeal can reference a decision or restriction and the affected party with a separate authorized review history.
- **Restriction.** Immutable ID, originating decision and case, affected party, scope, optional exact review reference, issuing actor, effective timestamp and safe notice. Reversal stores actor, time and reversing decision. Active state is derived from an unreversed action. The local implementation has no automatic expiry. Evaluate all independent applied restrictions.
- **Events.** Stable type, aggregate, actor, organization or party metadata, nullable recipient, timestamp and revision. Internal case metadata and delivery-safe projections require separate access.

## Authorization

Every reporter operation authenticates the current actor and membership, binds the report to an allowed interaction and verifies exact target and evidence references. Own case listings use party membership and return only safe reporter fields. Additional information requires a current request. Normal history and message access continue to follow E02/E03. A report path after blocking grants only the evidence and scope allowed by the specific operation. Any future suspended-user entry point needs independent authentication and report-only authorization.

Resolve reviewers through trusted Admin authentication on every queue row, detail, evidence read or command. Evidence access goes through a case-scoped audited server operation. RLS should deny generic access to underlying private conversations and raw evidence. Restrict sensitive fields even after row authorization. Reported-party notices disclose only the approved consequence, time and safe wording. Reviewer logout and role changes must revoke open evidence sessions.

## Transactions and indexes

Bind idempotency to actor and operation. Compare canonical command fingerprint, preserve a deduplicated receipt and protect active-incident deduplication with transactional uniqueness or a serialized incident lookup. Apply revision checks for assignment, transitions, requests and responses, decision, evidence capture and reversal. Acquire relevant membership, pair/case and resource locks in a consistent order. Submit case and evidence together. Commit a decision, restriction, reputation invalidation and the outbox together. A send, new connection or invitation racing a restriction must evaluate it under the same production consistency boundary. Reversal targets one live restriction and cannot discard concurrent independent restrictions.

Index immutable report/reference, reporter party plus time and ID, queue status/type/assignment plus time and ID as measured, canonical target, case plus evidence ID, case plus ordered audit sequence, actor plus operation and active affected party/scope. Use exact review indexes for E04 visibility and affected aggregate rebuild. Paginate queue and history without returning evidence blobs. Enforce authoritative snapshots or transactional projection repair as appropriate for high-read reputation summaries. Add expiration indexes only if timed enforcement is approved.

## Integration decisions

E06 must reuse current profile restrictions. E07 cannot make essential reporting or blocking a subscription feature. E09 and E10 own any approved financial consequences in their own authorization and transaction models. E11 consumes minimized status events, enforcement notices and approved expiry jobs through a transactional outbox, with current recipient checks. Maintain old versions and audited correction records where policy requires them.

Set case evidence redaction, encrypted storage and backups, reviewer read auditing, access revocation, retention/deletion, legal preservation, appeal, escalation and closure policies before production. Browser storage and the simulated reviewer identity do not supply production tamper resistance, individualized reviewer roles or cross-device coordination. No migration or physical SQL is included.


## E12 integration

Local E12 extends the shared participant contracts to Agent organizations. See [E12 implementation](../E12-participants/README.md) and [the generalized production handoff](../E12-participants/PRODUCTION-HANDOFF.md) for ownership, recipient eligibility, legacy relationships and verification.

## E11 notification integration

Committed source evidence can feed E11 using typed resource and ownership references. Co-commit the permanent source transition, idempotent receipt and publication intent, then recheck current source access independently at the notification boundary. [E11 transactional outbox and notification handoff](../E11-notifications/PRODUCTION-HANDOFF.md)

